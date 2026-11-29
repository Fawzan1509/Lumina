import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  classifySubtitleCodec,
  getSubtitleExtractionGuidance,
  inspectMatroskaContainerBytes,
  type MatroskaExtractedCue,
} from '../src/utils/embeddedSubtitles';
import type { EmbeddedSubtitleTrackInfo, MediaChapter } from '../src/types/media';

const PROTECTED_EXTENSIONS = new Set(['.m4p', '.ismv', '.isma', '.wmv']);

function readEbmlVint(buf: Buffer, pos: number): { len: number; val: number; rawId: number } | null {
  if (pos >= buf.length) return null;
  const first = buf[pos];
  if (first === 0) return null;
  let mask = 0x80;
  let len = 1;
  while (len <= 8 && (first & mask) === 0) {
    mask >>= 1;
    len += 1;
  }
  if (len > 8 || pos + len > buf.length) return null;
  let val = first & (mask - 1);
  let rawId = first;
  for (let i = 1; i < len; i += 1) {
    val = val * 256 + buf[pos + i];
    rawId = rawId * 256 + buf[pos + i];
  }
  return { len, val, rawId };
}

function readEbmlHeaderAt(fd: number, offset: number): { id: number; dataOffset: number; size: number; nextOffset: number } | null {
  const probe = Buffer.alloc(16);
  const bytesRead = fs.readSync(fd, probe, 0, 16, offset);
  if (bytesRead < 2) return null;
  const sub = probe.subarray(0, bytesRead);
  const idInfo = readEbmlVint(sub, 0);
  if (!idInfo) return null;
  const szInfo = readEbmlVint(sub, idInfo.len);
  if (!szInfo) return null;
  const dataOffset = offset + idInfo.len + szInfo.len;
  const unknownSize = szInfo.val >= 0x00ffffffffffffff;
  return {
    id: idInfo.rawId,
    dataOffset,
    size: unknownSize ? -1 : szInfo.val,
    nextOffset: unknownSize ? -1 : dataOffset + szInfo.val,
  };
}

/**
 * Safely probes MKV/WebM container headers (Tracks + Chapters) by reading only the tiny
 * metadata elements via file seeks rather than loading multi-GB video files into RAM.
 */
export function probeMatroskaMetadataChunked(filePath: string): {
  subtitles: EmbeddedSubtitleTrackInfo[];
  chapters: MediaChapter[];
} {
  const fd = fs.openSync(filePath, 'r');
  try {
    const stat = fs.fstatSync(fd);
    const sig = Buffer.alloc(4);
    if (fs.readSync(fd, sig, 0, 4, 0) < 4) return { subtitles: [], chapters: [] };
    if (sig[0] !== 0x1a || sig[1] !== 0x45 || sig[2] !== 0xdf || sig[3] !== 0xa3) {
      return { subtitles: [], chapters: [] };
    }

    const ebml = readEbmlHeaderAt(fd, 0);
    if (!ebml || ebml.nextOffset <= 0) return { subtitles: [], chapters: [] };
    const segment = readEbmlHeaderAt(fd, ebml.nextOffset);
    if (!segment || segment.id !== 0x18538067) return { subtitles: [], chapters: [] };

    const segEnd = segment.size > 0 ? Math.min(stat.size, segment.dataOffset + segment.size) : stat.size;
    let cursor = segment.dataOffset;

    const collectedChunks: Buffer[] = [];
    // Re-wrap extracted Info/Tracks/Chapters elements under a synthetic Segment for parser reuse
    while (cursor < segEnd) {
      const child = readEbmlHeaderAt(fd, cursor);
      if (!child || child.size < 0 || child.size > 16 * 1024 * 1024) break;
      if (child.id === 0x1654ae6b || child.id === 0x1043a770) {
        // Tracks or Chapters
        const hdrLen = child.dataOffset - cursor;
        const fullLen = hdrLen + child.size;
        const buf = Buffer.alloc(fullLen);
        fs.readSync(fd, buf, 0, fullLen, cursor);
        collectedChunks.push(buf);
      } else if (child.id === 0x1f43b675 && collectedChunks.length > 0) {
        // Reached first Cluster after metadata headers; stop early unless SeekHead put Tracks/Chapters later
        // Still allow up to 64 MB scan if only Chapters wasn't hit yet
        if (cursor > 64 * 1024 * 1024) break;
      }
      if (child.nextOffset <= cursor) break;
      cursor = child.nextOffset;
    }

    if (collectedChunks.length === 0) return { subtitles: [], chapters: [] };

    // Prepend minimal EBML + Segment header (unknown size) so inspectMatroskaContainerBytes parses cleanly
    const ebmlHeader = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x84, 0x42, 0x82, 0x81, 0x6d]);
    const segUnknown = Buffer.from([0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
    const combined = Buffer.concat([ebmlHeader, segUnknown, ...collectedChunks]);
    return inspectMatroskaContainerBytes(combined);
  } finally {
    fs.closeSync(fd);
  }
}

function formatMsSrt(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hrs = Math.floor(safe / 3600000);
  const mins = Math.floor((safe % 3600000) / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const millis = safe % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

function walkBufElements(
  buf: Buffer,
  start: number,
  end: number,
  onEl: (id: number, dStart: number, dEnd: number) => void
): void {
  let cursor = start;
  while (cursor < end) {
    const idInfo = readEbmlVint(buf, cursor);
    if (!idInfo) break;
    const szInfo = readEbmlVint(buf, cursor + idInfo.len);
    if (!szInfo) break;
    const dStart = cursor + idInfo.len + szInfo.len;
    const dEnd = szInfo.val >= 0x00ffffffffffffff ? end : Math.min(end, dStart + szInfo.val);
    if (dEnd < dStart) break;
    onEl(idInfo.rawId, dStart, dEnd);
    cursor = dEnd;
  }
}

/**
 * Streams through an MKV/WebM file cluster-by-cluster using bounded buffers to extract
 * a single text subtitle track into .srt / .vtt / .ass without touching the original file.
 */
export function extractMatroskaTrackStreaming(
  filePath: string,
  targetTrackNum: number,
  format: EmbeddedSubtitleTrackInfo['format']
): string {
  const fd = fs.openSync(filePath, 'r');
  try {
    const stat = fs.fstatSync(fd);
    const ebml = readEbmlHeaderAt(fd, 0);
    if (!ebml || ebml.nextOffset <= 0) return '';
    const segment = readEbmlHeaderAt(fd, ebml.nextOffset);
    if (!segment || segment.id !== 0x18538067) return '';

    const segEnd = segment.size > 0 ? Math.min(stat.size, segment.dataOffset + segment.size) : stat.size;
    let cursor = segment.dataOffset;
    let timestampScaleNs = 1_000_000;
    const cues: MatroskaExtractedCue[] = [];

    while (cursor < segEnd) {
      const child = readEbmlHeaderAt(fd, cursor);
      if (!child || child.size < 0) break;

      if (child.id === 0x1549a966 && child.size <= 1024 * 1024) {
        const buf = Buffer.alloc(child.size);
        fs.readSync(fd, buf, 0, child.size, child.dataOffset);
        walkBufElements(buf, 0, buf.length, (id, s, e) => {
          if (id === 0x2ad7b1) {
            let v = 0;
            for (let i = s; i < e; i += 1) v = v * 256 + buf[i];
            if (v > 0) timestampScaleNs = v;
          }
        });
      } else if (child.id === 0x1f43b675 && child.size <= 32 * 1024 * 1024) {
        const buf = Buffer.alloc(child.size);
        fs.readSync(fd, buf, 0, child.size, child.dataOffset);
        let clusterTimecode = 0;
        walkBufElements(buf, 0, buf.length, (cId, cs, ce) => {
          if (cId === 0xe7) {
            let v = 0;
            for (let i = cs; i < ce; i += 1) v = v * 256 + buf[i];
            clusterTimecode = v;
          } else if (cId === 0xa0) {
            let trackNum = 0;
            let relTc = 0;
            let durationTicks = 2500;
            let payload = '';
            walkBufElements(buf, cs, ce, (bgId, bs, be) => {
              if (bgId === 0xa1) {
                const tv = readEbmlVint(buf, bs);
                if (tv && bs + tv.len + 3 <= be) {
                  trackNum = tv.val;
                  relTc = ((buf[bs + tv.len] << 8) | buf[bs + tv.len + 1]) << 16 >> 16;
                  payload = buf.subarray(bs + tv.len + 3, be).toString('utf8').trim();
                }
              } else if (bgId === 0x9b) {
                let d = 0;
                for (let i = bs; i < be; i += 1) d = d * 256 + buf[i];
                durationTicks = d;
              }
            });
            if (trackNum === targetTrackNum && payload) {
              const startMs = Math.round(((clusterTimecode + relTc) * timestampScaleNs) / 1e6);
              const durationMs = Math.max(500, Math.round((durationTicks * timestampScaleNs) / 1e6));
              cues.push({ startMs, durationMs, text: payload });
            }
          } else if (cId === 0xa3) {
            const tv = readEbmlVint(buf, cs);
            if (tv && cs + tv.len + 3 <= ce && tv.val === targetTrackNum) {
              const relTc = ((buf[cs + tv.len] << 8) | buf[cs + tv.len + 1]) << 16 >> 16;
              const payload = buf.subarray(cs + tv.len + 3, ce).toString('utf8').trim();
              if (payload) {
                const startMs = Math.round(((clusterTimecode + relTc) * timestampScaleNs) / 1e6);
                cues.push({ startMs, durationMs: 2500, text: payload });
              }
            }
          }
        });
      }

      if (child.nextOffset <= cursor) break;
      cursor = child.nextOffset;
    }

    if (cues.length === 0) return '';
    if (format === 'vtt') {
      return (
        'WEBVTT\n\n' +
        cues
          .map(
            (c) =>
              `${formatMsSrt(c.startMs).replace(',', '.')} --> ${formatMsSrt(c.startMs + c.durationMs).replace(',', '.')}\n${c.text}`
          )
          .join('\n\n') +
        '\n'
      );
    }

    return (
      cues
        .map(
          (c, i) =>
            `${i + 1}\n${formatMsSrt(c.startMs)} --> ${formatMsSrt(c.startMs + c.durationMs)}\n${c.text}`
        )
        .join('\n\n') + '\n'
    );
  } finally {
    fs.closeSync(fd);
  }
}

function trySystemFfmpegExtract(
  filePath: string,
  subIndex: number,
  outPath: string
): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    execFile(
      'ffmpeg',
      ['-y', '-v', 'error', '-i', filePath, '-map', `0:s:${subIndex}`, outPath],
      { timeout: 30000 },
      (err, _stdout, stderr) => {
        if (err) {
          resolve({ ok: false, error: (stderr || err.message || 'Extraction failed').trim() });
        } else {
          resolve({ ok: true });
        }
      }
    );
  });
}

export async function inspectFileSubtitlesAndChapters(
  filePath: string,
  libvlcTracks: EmbeddedSubtitleTrackInfo[] = []
): Promise<{ subtitles: EmbeddedSubtitleTrackInfo[]; chapters: MediaChapter[]; isProtected?: boolean }> {
  if (!filePath || !fs.existsSync(filePath)) {
    return { subtitles: [], chapters: [] };
  }
  const ext = path.extname(filePath).toLowerCase();
  if (PROTECTED_EXTENSIONS.has(ext)) {
    return { subtitles: libvlcTracks, chapters: [], isProtected: true };
  }

  let containerSubs: EmbeddedSubtitleTrackInfo[] = [];
  let chapters: MediaChapter[] = [];

  if (ext === '.mkv' || ext === '.webm') {
    try {
      const probed = probeMatroskaMetadataChunked(filePath);
      containerSubs = probed.subtitles;
      chapters = probed.chapters;
    } catch {
      // Fall back to libVLC tracks cleanly
    }
  }

  if (libvlcTracks.length === 0) {
    return { subtitles: containerSubs, chapters };
  }

  // Merge rich container flags (default/forced/streamIndex) with live libVLC SPU IDs cleanly
  const merged = libvlcTracks.map((vlcTrack, idx) => {
    const match = containerSubs[idx];
    const cls = classifySubtitleCodec(vlcTrack.codec || match?.codec || 'unknown');
    return {
      ...vlcTrack,
      streamIndex: match?.streamIndex ?? vlcTrack.streamIndex ?? idx + 1,
      language:
        vlcTrack.language && vlcTrack.language !== 'und'
          ? vlcTrack.language
          : match?.language || 'und',
      title: match?.title || vlcTrack.title,
      isDefault: match?.isDefault ?? vlcTrack.isDefault,
      isForced: match?.isForced ?? vlcTrack.isForced,
      format: match?.format ?? cls.format,
      isImageBased: match?.isImageBased ?? cls.isImageBased,
      extractableToText: match?.extractableToText ?? cls.extractableToText,
    };
  });

  return { subtitles: merged, chapters };
}

export async function extractEmbeddedSubtitleTrack(params: {
  filePath: string;
  track: EmbeddedSubtitleTrackInfo;
  trackOrdinal: number;
  outputDir: string;
}): Promise<{ ok: boolean; outputPath?: string; error?: string }> {
  const { filePath, track, trackOrdinal, outputDir } = params;

  if (!filePath || !fs.existsSync(filePath)) {
    return { ok: false, error: 'Source media file could not be found on disk.' };
  }
  const ext = path.extname(filePath).toLowerCase();
  if (PROTECTED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: 'Protected / DRM media cannot have subtitle streams extracted.',
    };
  }
  if (track.isImageBased) {
    return {
      ok: false,
      error: getSubtitleExtractionGuidance(track),
    };
  }
  if (!track.extractableToText) {
    return {
      ok: false,
      error: `Unsupported subtitle codec (${track.codec}) for plain text export.`,
    };
  }

  try {
    await fs.promises.mkdir(outputDir, { recursive: true });
    await fs.promises.access(outputDir, fs.constants.W_OK);
  } catch (err) {
    return {
      ok: false,
      error: getSubtitleExtractionGuidance(
        track,
        err instanceof Error ? err.message : 'Output folder permission denied.'
      ),
    };
  }

  const baseName = path.parse(filePath).name;
  const langTag = track.language && track.language !== 'und' ? `.${track.language}` : '';
  const targetExt =
    track.format === 'ass' || track.format === 'ssa'
      ? 'ass'
      : track.format === 'vtt'
      ? 'vtt'
      : 'srt';
  const outPath = path.join(outputDir, `${baseName}${langTag}.extracted.${targetExt}`);

  // 1. Pure lossless Matroska/WebM extractor (zero external dependencies)
  if ((ext === '.mkv' || ext === '.webm') && track.streamIndex) {
    try {
      const content = extractMatroskaTrackStreaming(filePath, track.streamIndex, track.format);
      if (content.trim()) {
        await fs.promises.writeFile(outPath, content, 'utf8');
        return { ok: true, outputPath: outPath };
      }
    } catch (err) {
      return {
        ok: false,
        error: getSubtitleExtractionGuidance(
          track,
          err instanceof Error ? err.message : 'Unable to demux Matroska subtitle stream.'
        ),
      };
    }
  }

  // 2. Fallback to isolated local ffmpeg if installed on host for MP4 tx3g / other containers
  const ffRes = await trySystemFfmpegExtract(filePath, Math.max(0, trackOrdinal), outPath);
  if (ffRes.ok && fs.existsSync(outPath)) {
    return { ok: true, outputPath: outPath };
  }

  return {
    ok: false,
    error: ffRes.error?.includes('ENOENT')
      ? `Container (${ext.toUpperCase()}) text extraction requires MKV/WebM or a local ffmpeg binary. Playback of embedded tracks still works inside libVLC.`
      : getSubtitleExtractionGuidance(track, ffRes.error),
  };
}

const SIDECAR_SUBTITLE_EXTS = new Set(['.srt', '.vtt', '.ass', '.ssa']);
const MAX_SUBTITLE_BYTES = 4 * 1024 * 1024;

function inferSidecarLanguage(fileName: string): string {
  const lower = fileName.toLowerCase();
  const map: Record<string, string> = {
    en: 'English',
    eng: 'English',
    english: 'English',
    es: 'Spanish',
    spa: 'Spanish',
    esp: 'Spanish',
    spanish: 'Spanish',
    fr: 'French',
    fre: 'French',
    fra: 'French',
    french: 'French',
    de: 'German',
    ger: 'German',
    deu: 'German',
    german: 'German',
    ja: 'Japanese',
    jpn: 'Japanese',
    japanese: 'Japanese',
    ko: 'Korean',
    kor: 'Korean',
    korean: 'Korean',
    zh: 'Chinese',
    chi: 'Chinese',
    zho: 'Chinese',
    chinese: 'Chinese',
    pt: 'Portuguese',
    por: 'Portuguese',
    portuguese: 'Portuguese',
    it: 'Italian',
    ita: 'Italian',
    italian: 'Italian',
    ar: 'Arabic',
    ara: 'Arabic',
    arabic: 'Arabic',
    hi: 'Hindi',
    hin: 'Hindi',
    hindi: 'Hindi',
    ru: 'Russian',
    rus: 'Russian',
    russian: 'Russian',
  };
  const tokens = lower.split(/[\s._()[\]-]+/).filter(Boolean);
  for (const tok of tokens) {
    if (map[tok]) return map[tok];
  }
  return 'Unknown';
}

export async function discoverLocalSidecarSubtitles(
  mediaFilePath: string
): Promise<
  Array<{
    fileName: string;
    filePath: string;
    language: string;
    content: string;
    format: 'srt' | 'vtt' | 'ass';
  }>
> {
  if (!mediaFilePath || !fs.existsSync(mediaFilePath)) return [];
  const dir = path.dirname(mediaFilePath);
  const baseName = path.parse(mediaFilePath).name.toLowerCase();
  const searchDirs = [dir, path.join(dir, 'Subs'), path.join(dir, 'Subtitles')];
  const seenPaths = new Set<string>();
  const results: Array<{
    fileName: string;
    filePath: string;
    language: string;
    content: string;
    format: 'srt' | 'vtt' | 'ass';
  }> = [];

  for (const candidateDir of searchDirs) {
    if (!fs.existsSync(candidateDir)) continue;
    let entries: fs.Dirent[] = [];
    try {
      entries = await fs.promises.readdir(candidateDir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!SIDECAR_SUBTITLE_EXTS.has(ext)) continue;
      const stem = path.parse(entry.name).name.toLowerCase();
      const inRootDir = candidateDir === dir;
      if (inRootDir && stem !== baseName && !stem.startsWith(`${baseName}.`) && !stem.startsWith(`${baseName} `) && !stem.startsWith(`${baseName}_`) && !stem.startsWith(`${baseName}-`)) {
        continue;
      }

      const fullPath = path.join(candidateDir, entry.name);
      if (seenPaths.has(fullPath.toLowerCase())) continue;
      seenPaths.add(fullPath.toLowerCase());

      try {
        const stat = await fs.promises.stat(fullPath);
        if (stat.size <= 0 || stat.size > MAX_SUBTITLE_BYTES) continue;
        const content = await fs.promises.readFile(fullPath, 'utf8');
        const fmt: 'srt' | 'vtt' | 'ass' =
          ext === '.vtt' ? 'vtt' : ext === '.ass' || ext === '.ssa' ? 'ass' : 'srt';
        results.push({
          fileName: entry.name,
          filePath: fullPath,
          language: inferSidecarLanguage(entry.name),
          content,
          format: fmt,
        });
      } catch {
        // Ignore unreadable sidecar
      }
      if (results.length >= 16) return results;
    }
  }
  return results;
}

export async function readEmbeddedSubtitleContent(params: {
  filePath: string;
  track: EmbeddedSubtitleTrackInfo;
  trackOrdinal: number;
}): Promise<{
  ok: boolean;
  content?: string;
  fileName?: string;
  format?: 'srt' | 'vtt' | 'ass';
  language?: string;
  error?: string;
}> {
  const { filePath, track, trackOrdinal } = params;
  if (!filePath || !fs.existsSync(filePath)) {
    return { ok: false, error: 'Source media file could not be found on disk.' };
  }
  const ext = path.extname(filePath).toLowerCase();
  if (PROTECTED_EXTENSIONS.has(ext)) {
    return { ok: false, error: 'Protected media cannot have subtitle text read.' };
  }
  if (track.isImageBased) {
    return { ok: false, error: getSubtitleExtractionGuidance(track) };
  }
  if (!track.extractableToText) {
    return { ok: false, error: `Subtitle codec (${track.codec}) cannot be read as cue text.` };
  }

  const fmt: 'srt' | 'vtt' | 'ass' =
    track.format === 'ass' || track.format === 'ssa'
      ? 'ass'
      : track.format === 'vtt'
      ? 'vtt'
      : 'srt';
  const baseName = path.parse(filePath).name;
  const langCode = track.language && track.language !== 'und' ? track.language : 'track';
  const virtualFileName = `${baseName}.${langCode}.${fmt}`;
  const langLabel = inferSidecarLanguage(`${track.title || ''} ${langCode}`);

  if ((ext === '.mkv' || ext === '.webm') && track.streamIndex) {
    try {
      const content = extractMatroskaTrackStreaming(filePath, track.streamIndex, track.format);
      if (content.trim()) {
        return {
          ok: true,
          content,
          fileName: virtualFileName,
          format: fmt,
          language: langLabel !== 'Unknown' ? langLabel : track.language || 'Unknown',
        };
      }
    } catch {
      // Fall through cleanly
    }
  }

  // Fallback via temp extraction + immediate cleanup if ffmpeg exists locally
  const tmpDir = path.join(os.tmpdir(), `lumina-subread-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  try {
    await fs.promises.mkdir(tmpDir, { recursive: true });
    const tmpOut = path.join(tmpDir, `sub.${fmt}`);
    const ffRes = await trySystemFfmpegExtract(filePath, Math.max(0, trackOrdinal), tmpOut);
    if (ffRes.ok && fs.existsSync(tmpOut)) {
      const content = await fs.promises.readFile(tmpOut, 'utf8');
      return {
        ok: true,
        content,
        fileName: virtualFileName,
        format: fmt,
        language: langLabel !== 'Unknown' ? langLabel : track.language || 'Unknown',
      };
    }
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup failure
    }
  }

  return {
    ok: false,
    error: `Unable to extract readable text cues from "${track.title || track.codec}". Load a local .SRT/.VTT/.ASS file or use Offline AI Subtitles.`,
  };
}
