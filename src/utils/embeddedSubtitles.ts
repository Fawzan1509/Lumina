// Lumina Media Player — embedded container subtitle inspection & extraction
import type { EmbeddedSubtitleTrackInfo, MediaChapter } from '../types/media';

export function classifySubtitleCodec(codecIdOrFourCC: string): {
  format: EmbeddedSubtitleTrackInfo['format'];
  isImageBased: boolean;
  extractableToText: boolean;
  codecLabel: string;
} {
  const norm = codecIdOrFourCC.trim().toLowerCase();
  if (norm === 's_text/utf8' || norm === 'subt' || norm === 'srt') {
    return {
      format: 'srt',
      isImageBased: false,
      extractableToText: true,
      codecLabel: 'SubRip (SRT)',
    };
  }
  if (norm === 's_text/ass' || norm === 'ass ') {
    return {
      format: 'ass',
      isImageBased: false,
      extractableToText: true,
      codecLabel: 'SubStation Alpha (ASS)',
    };
  }
  if (norm === 's_text/ssa' || norm === 'ssa ') {
    return {
      format: 'ssa',
      isImageBased: false,
      extractableToText: true,
      codecLabel: 'SubStation Alpha (SSA)',
    };
  }
  if (norm === 's_text/webvtt' || norm === 'wvtt') {
    return {
      format: 'vtt',
      isImageBased: false,
      extractableToText: true,
      codecLabel: 'WebVTT',
    };
  }
  if (norm === 'tx3g') {
    return {
      format: 'tx3g',
      isImageBased: false,
      extractableToText: true,
      codecLabel: 'MPEG-4 Timed Text (tx3g)',
    };
  }
  if (norm === 's_hdmv/pgs' || norm === 'pgss' || norm.includes('pgs')) {
    return {
      format: 'pgs',
      isImageBased: true,
      extractableToText: false,
      codecLabel: 'HDMV PGS (Bitmap)',
    };
  }
  if (norm === 's_vobsub' || norm === 'dvds' || norm === 'spu ' || norm.includes('vobsub')) {
    return {
      format: 'dvd',
      isImageBased: true,
      extractableToText: false,
      codecLabel: 'DVD VobSub (Bitmap)',
    };
  }
  return {
    format: 'unknown',
    isImageBased: false,
    extractableToText: false,
    codecLabel: codecIdOrFourCC || 'Unknown Subtitle Codec',
  };
}

export function formatEmbeddedTrackLabel(track: EmbeddedSubtitleTrackInfo): string {
  const parts = [track.title || track.language || 'Unknown Track'];
  if (track.language && track.title && !track.title.toLowerCase().includes(track.language.toLowerCase())) {
    parts.push(`[${track.language.toUpperCase()}]`);
  }
  parts.push(track.format.toUpperCase());
  if (track.isDefault) parts.push('Default');
  if (track.isForced) parts.push('Forced');
  if (track.isImageBased) parts.push('Bitmap / OCR needed for text export');
  return parts.join(' · ');
}

export function getSubtitleExtractionGuidance(
  track: EmbeddedSubtitleTrackInfo,
  rawError?: string
): string {
  if (track.isImageBased) {
    return `${track.codec} tracks are bitmap images (${track.format.toUpperCase()}). Direct text extraction is not supported; playback works via libVLC, and converting images into editable .SRT text requires a separate OCR tool.`;
  }
  if (rawError) {
    const lower = rawError.toLowerCase();
    if (lower.includes('eacces') || lower.includes('eperm') || lower.includes('permission')) {
      return 'Output folder write permission was denied. Choose a writable export folder such as Documents or Downloads.';
    }
    if (lower.includes('drm') || lower.includes('protected') || lower.includes('encrypted')) {
      return 'This file appears encrypted or copy-protected, so subtitle streams cannot be exported.';
    }
    return rawError;
  }
  return `Extract as .${track.format === 'ass' || track.format === 'ssa' ? 'ass' : track.format === 'vtt' ? 'vtt' : 'srt'} without modifying the source video.`;
}

// ============================================================================
// Pure Matroska / EBML Subtitle Track & Chapter Inspector + Extractor
// ============================================================================

function readVintLength(buf: Uint8Array, pos: number): { length: number; value: number; rawId: number } | null {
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
  return { length: len, value: val, rawId };
}

function readEbmlId(buf: Uint8Array, pos: number): { length: number; id: number } | null {
  const v = readVintLength(buf, pos);
  if (!v) return null;
  return { length: v.length, id: v.rawId };
}

function readUnsignedInt(buf: Uint8Array, start: number, len: number): number {
  let res = 0;
  for (let i = 0; i < len; i += 1) {
    res = res * 256 + buf[start + i];
  }
  return res;
}

const textDecoder = new TextDecoder('utf-8');

function walkEbmlElements(
  buf: Uint8Array,
  start: number,
  end: number,
  onElement: (id: number, dataStart: number, dataEnd: number) => void
): void {
  let cursor = start;
  while (cursor < end) {
    const idInfo = readEbmlId(buf, cursor);
    if (!idInfo) break;
    const sizeInfo = readVintLength(buf, cursor + idInfo.length);
    if (!sizeInfo) break;
    const dataStart = cursor + idInfo.length + sizeInfo.length;
    // Unknown-size EBML Segment (0x01ffffffffffffff): clamp to buffer end
    const dataEnd =
      sizeInfo.value >= 0x00ffffffffffffff ? end : Math.min(end, dataStart + sizeInfo.value);
    if (dataEnd < dataStart) break;
    onElement(idInfo.id, dataStart, dataEnd);
    cursor = dataEnd;
  }
}

export interface MatroskaExtractedCue {
  startMs: number;
  durationMs: number;
  text: string;
}

export interface MatroskaInspectResult {
  subtitles: EmbeddedSubtitleTrackInfo[];
  chapters: MediaChapter[];
}

export function inspectMatroskaContainerBytes(bytes: Uint8Array): MatroskaInspectResult {
  if (
    bytes.length < 16 ||
    bytes[0] !== 0x1a ||
    bytes[1] !== 0x45 ||
    bytes[2] !== 0xdf ||
    bytes[3] !== 0xa3
  ) {
    return { subtitles: [], chapters: [] };
  }

  const subtitles: EmbeddedSubtitleTrackInfo[] = [];
  const chapters: MediaChapter[] = [];

  walkEbmlElements(bytes, 0, bytes.length, (topId, topStart, topEnd) => {
    if (topId !== 0x18538067) return; // Segment
    walkEbmlElements(bytes, topStart, topEnd, (segChildId, segStart, segEnd) => {
      if (segChildId === 0x1654ae6b) {
        // Tracks
        walkEbmlElements(bytes, segStart, segEnd, (trackEntryId, trStart, trEnd) => {
          if (trackEntryId !== 0xae) return; // TrackEntry
          let trackNum = 0;
          let trackType = 0;
          let codecId = '';
          let language = 'und';
          let title = '';
          let isDefault = false;
          let isForced = false;

          walkEbmlElements(bytes, trStart, trEnd, (fId, fStart, fEnd) => {
            if (fId === 0xd7) trackNum = readUnsignedInt(bytes, fStart, fEnd - fStart);
            else if (fId === 0x83) trackType = readUnsignedInt(bytes, fStart, fEnd - fStart);
            else if (fId === 0x86) codecId = textDecoder.decode(bytes.subarray(fStart, fEnd)).replace(/\0+$/, '');
            else if (fId === 0x22b59c) language = textDecoder.decode(bytes.subarray(fStart, fEnd)).replace(/\0+$/, '');
            else if (fId === 0x536e) title = textDecoder.decode(bytes.subarray(fStart, fEnd)).replace(/\0+$/, '');
            else if (fId === 0x88) isDefault = readUnsignedInt(bytes, fStart, fEnd - fStart) === 1;
            else if (fId === 0x55aa) isForced = readUnsignedInt(bytes, fStart, fEnd - fStart) === 1;
          });

          if (trackType === 0x11) {
            const cls = classifySubtitleCodec(codecId);
            subtitles.push({
              trackId: trackNum || subtitles.length + 1,
              streamIndex: trackNum || subtitles.length + 1,
              language: language || 'und',
              title: title || `Subtitle Track ${trackNum || subtitles.length + 1}`,
              codec: cls.codecLabel,
              format: cls.format,
              isDefault,
              isForced,
              isImageBased: cls.isImageBased,
              extractableToText: cls.extractableToText,
            });
          }
        });
      } else if (segChildId === 0x1043a770) {
        // Chapters
        walkEbmlElements(bytes, segStart, segEnd, (edId, edStart, edEnd) => {
          if (edId !== 0x45b9) return; // EditionEntry
          walkEbmlElements(bytes, edStart, edEnd, (atomId, atStart, atEnd) => {
            if (atomId !== 0xb6) return; // ChapterAtom
            let startNs = 0;
            let chapTitle = '';
            walkEbmlElements(bytes, atStart, atEnd, (cId, cStart, cEnd) => {
              if (cId === 0x91) startNs = readUnsignedInt(bytes, cStart, cEnd - cStart);
              else if (cId === 0x80) {
                walkEbmlElements(bytes, cStart, cEnd, (dId, dStart, dEnd) => {
                  if (dId === 0x85) {
                    chapTitle = textDecoder.decode(bytes.subarray(dStart, dEnd)).replace(/\0+$/, '');
                  }
                });
              }
            });
            chapters.push({
              id: `ch-${chapters.length + 1}`,
              title: chapTitle || `Chapter ${chapters.length + 1}`,
              startSec: Math.round((startNs / 1e9) * 10) / 10,
            });
          });
        });
      }
    });
  });

  return { subtitles, chapters };
}

function formatMsSrt(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hrs = Math.floor(safe / 3600000);
  const mins = Math.floor((safe % 3600000) / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const millis = safe % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

export function extractMatroskaTextSubtitles(
  bytes: Uint8Array,
  targetTrackNumber: number,
  targetFormat: EmbeddedSubtitleTrackInfo['format']
): string {
  const cues: MatroskaExtractedCue[] = [];

  walkEbmlElements(bytes, 0, bytes.length, (topId, topStart, topEnd) => {
    if (topId !== 0x18538067) return;
    let timestampScaleNs = 1_000_000;

    walkEbmlElements(bytes, topStart, topEnd, (segChildId, segStart, segEnd) => {
      if (segChildId === 0x1549a966) {
        // Segment Info -> TimestampScale (0x2ad7b1)
        walkEbmlElements(bytes, segStart, segEnd, (infoId, iStart, iEnd) => {
          if (infoId === 0x2ad7b1) {
            timestampScaleNs = readUnsignedInt(bytes, iStart, iEnd - iStart) || 1_000_000;
          }
        });
      } else if (segChildId === 0x1f43b675) {
        // Cluster
        let clusterTimecode = 0;
        walkEbmlElements(bytes, segStart, segEnd, (cId, cStart, cEnd) => {
          if (cId === 0xe7) {
            clusterTimecode = readUnsignedInt(bytes, cStart, cEnd - cStart);
          } else if (cId === 0xa0) {
            // BlockGroup
            let relTimecode = 0;
            let trackNum = 0;
            let durationTicks = 2500;
            let payload = '';

            walkEbmlElements(bytes, cStart, cEnd, (bgId, bStart, bEnd) => {
              if (bgId === 0xa1) {
                const trVint = readVintLength(bytes, bStart);
                if (trVint && bStart + trVint.length + 3 <= bEnd) {
                  trackNum = trVint.value;
                  const tcHi = bytes[bStart + trVint.length];
                  const tcLo = bytes[bStart + trVint.length + 1];
                  relTimecode = ((tcHi << 8) | tcLo) << 16 >> 16;
                  payload = textDecoder.decode(bytes.subarray(bStart + trVint.length + 3, bEnd)).trim();
                }
              } else if (bgId === 0x9b) {
                durationTicks = readUnsignedInt(bytes, bStart, bEnd - bStart);
              }
            });

            if (trackNum === targetTrackNumber && payload) {
              const startMs = Math.round(((clusterTimecode + relTimecode) * timestampScaleNs) / 1e6);
              const durationMs = Math.round((durationTicks * timestampScaleNs) / 1e6);
              cues.push({ startMs, durationMs: Math.max(500, durationMs), text: payload });
            }
          } else if (cId === 0xa3) {
            // SimpleBlock
            const trVint = readVintLength(bytes, cStart);
            if (trVint && cStart + trVint.length + 3 <= cEnd && trVint.value === targetTrackNumber) {
              const tcHi = bytes[cStart + trVint.length];
              const tcLo = bytes[cStart + trVint.length + 1];
              const relTimecode = ((tcHi << 8) | tcLo) << 16 >> 16;
              const payload = textDecoder.decode(bytes.subarray(cStart + trVint.length + 3, cEnd)).trim();
              if (payload) {
                const startMs = Math.round(((clusterTimecode + relTimecode) * timestampScaleNs) / 1e6);
                cues.push({ startMs, durationMs: 2500, text: payload });
              }
            }
          }
        });
      }
    });
  });

  if (cues.length === 0) return '';

  if (targetFormat === 'vtt') {
    const blocks = cues.map(
      (c) =>
        `${formatMsSrt(c.startMs).replace(',', '.')} --> ${formatMsSrt(c.startMs + c.durationMs).replace(',', '.')}\n${c.text}`
    );
    return `WEBVTT\n\n${blocks.join('\n\n')}\n`;
  }

  return (
    cues
      .map(
        (c, idx) =>
          `${idx + 1}\n${formatMsSrt(c.startMs)} --> ${formatMsSrt(c.startMs + c.durationMs)}\n${c.text}`
      )
      .join('\n\n') + '\n'
  );
}
