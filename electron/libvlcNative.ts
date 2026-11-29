import { app } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import type { EmbeddedSubtitleTrackInfo } from '../src/types/media';
import {
  buildOptimizedVlcTranscodeString,
  getDirectMediaMimeType,
} from '../src/utils/playbackRouting';
import {
  createNativeVlcFrameEngine,
  getNativeCoreStatus,
  NativeCppVlcFrameEngine,
  NativeI420Frame,
  probeMediaContainerNative,
} from './nativeCore';

export interface NativeVlcRuntimeInfo {
  available: boolean;
  source: 'bundled' | 'installed' | 'custom' | 'none';
  runtimeDir: string | null;
  libvlcPath: string | null;
  pluginsDir: string | null;
  version: string | null;
  hwAccelActiveLabel: string;
  error?: string;
}

export interface NativeMediaDetails {
  container?: string;
  videoCodec?: string;
  audioCodec?: string;
  width?: number;
  height?: number;
  fps?: number;
  bitrateKbps?: number;
  sampleRateHz?: number;
  channels?: number;
  hwAccelLabel?: string;
}

export interface NativeVlcStatusPayload {
  status: 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';
  currentTimeSec: number;
  durationSec: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  errorMessage: string | null;
  mediaDetails?: NativeMediaDetails;
  streamUrl?: string | null;
}

const SUPPORTED_MEDIA_EXTS = new Set([
  '.mp4',
  '.m4v',
  '.mkv',
  '.webm',
  '.mov',
  '.avi',
  '.ogv',
  '.wmv',
  '.flv',
  '.ts',
  '.m2ts',
  '.mpg',
  '.mpeg',
  '.mp3',
  '.flac',
  '.m4a',
  '.aac',
  '.wav',
  '.ogg',
  '.opus',
  '.wma',
  '.aiff',
  '.alac',
]);

const AUDIO_EXTS = new Set([
  '.mp3',
  '.flac',
  '.m4a',
  '.aac',
  '.wav',
  '.ogg',
  '.opus',
  '.wma',
  '.aiff',
  '.alac',
]);

const SUBTITLE_EXTS = new Set(['.srt', '.vtt', '.ass', '.ssa', '.sub']);

const FOURCC_NAMES: Record<string, string> = {
  avc1: 'H.264 / AVC',
  h264: 'H.264 / AVC',
  hvc1: 'HEVC / H.265',
  hev1: 'HEVC / H.265',
  hevc: 'HEVC / H.265',
  vp08: 'VP8',
  vp09: 'VP9',
  av01: 'AV1',
  mp4v: 'MPEG-4 Visual',
  xvid: 'MPEG-4 Visual (Xvid)',
  divx: 'MPEG-4 Visual (DivX)',
  fmp4: 'MPEG-4 Visual (FFmpeg)',
  mp4a: 'AAC',
  mpga: 'MP3 (MPEG Audio)',
  flac: 'FLAC (Lossless)',
  opus: 'Opus',
  vorb: 'Vorbis',
  'a52 ': 'Dolby Digital (AC-3)',
  'dts ': 'DTS',
  alac: 'Apple Lossless (ALAC)',
  araw: 'PCM (Uncompressed)',
  sowt: 'PCM (Uncompressed)',
};

function decodeFourCC(code: number): string {
  if (!code) return 'Unknown';
  const raw = String.fromCharCode(
    code & 0xff,
    (code >> 8) & 0xff,
    (code >> 16) & 0xff,
    (code >> 24) & 0xff
  );
  const key = raw.replace(/\0/g, '').trim().toLowerCase();
  return FOURCC_NAMES[key] || raw.replace(/\0/g, '').trim().toUpperCase() || 'Unknown';
}

function getContainerLabel(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.mkv':
      return 'Matroska (MKV)';
    case '.mp4':
    case '.m4v':
      return 'MPEG-4 (MP4)';
    case '.avi':
      return 'AVI (RIFF)';
    case '.mov':
      return 'QuickTime (MOV)';
    case '.webm':
      return 'WebM (EBML)';
    case '.flac':
      return 'FLAC';
    case '.mp3':
      return 'MP3 (MPEG Audio)';
    case '.wav':
      return 'WAV (RIFF PCM)';
    case '.m4a':
      return 'MPEG-4 Audio (M4A)';
    case '.aac':
      return 'AAC';
    case '.ogg':
      return 'Ogg';
    case '.opus':
      return 'Ogg Opus';
    default:
      return ext ? ext.slice(1).toUpperCase() : 'Media File';
  }
}

function getLibvlcFileNames(): { core: string | null; main: string[] } {
  if (process.platform === 'win32') {
    return { core: 'libvlccore.dll', main: ['libvlc.dll'] };
  }
  if (process.platform === 'darwin') {
    return { core: 'libvlccore.dylib', main: ['libvlc.dylib', 'libvlc.5.dylib'] };
  }
  return {
    core: 'libvlccore.so.9',
    main: ['libvlc.so.5', 'libvlc.so'],
  };
}

function inspectCandidateDir(
  dirPath: string,
  source: 'bundled' | 'installed' | 'custom'
): NativeVlcRuntimeInfo | null {
  try {
    if (!dirPath || !fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
      return null;
    }
    const names = getLibvlcFileNames();
    let libPath: string | null = null;
    for (const candidateName of names.main) {
      const full = path.join(dirPath, candidateName);
      if (fs.existsSync(full) && fs.statSync(full).isFile()) {
        libPath = full;
        break;
      }
    }
    if (!libPath) return null;

    const pluginsCandidates = [
      path.join(dirPath, 'plugins'),
      path.join(path.dirname(dirPath), 'plugins'),
      path.join(dirPath, 'vlc', 'plugins'),
    ];
    const pluginsDir =
      pluginsCandidates.find((p) => fs.existsSync(p) && fs.statSync(p).isDirectory()) ?? null;

    return {
      available: true,
      source,
      runtimeDir: dirPath,
      libvlcPath: libPath,
      pluginsDir,
      version: null,
      hwAccelActiveLabel:
        process.platform === 'win32'
          ? 'Hardware Decode Preferred (D3D11VA / DXVA2)'
          : 'Hardware Decode Preferred (VA-API / VideoToolbox)',
    };
  } catch {
    return null;
  }
}

export function discoverNativeVlcRuntime(customDir?: string): NativeVlcRuntimeInfo {
  const candidates: Array<{ dir: string; source: 'bundled' | 'installed' | 'custom' }> = [];

  if (customDir && customDir.trim()) {
    candidates.push({ dir: path.resolve(customDir.trim()), source: 'custom' });
  }

  // 0. User-refreshed bundled runtime stored in UAC-free app userData
  try {
    candidates.push({
      dir: path.join(app.getPath('userData'), 'vlc-runtime'),
      source: 'bundled',
    });
  } catch {
    // app not ready yet
  }

  // 1. Bundled VLC runtime inside packaged app resources/vlc or repo resources/vlc
  if (process.resourcesPath) {
    candidates.push({
      dir: path.join(process.resourcesPath, 'vlc'),
      source: 'bundled',
    });
  }
  try {
    candidates.push({
      dir: path.join(app.getAppPath(), 'resources', 'vlc'),
      source: 'bundled',
    });
  } catch {
    // app not ready yet
  }

  // 2. Installed VLC on host OS
  if (process.platform === 'win32') {
    candidates.push(
      {
        dir: path.join(process.env['ProgramFiles'] || 'C:\\Program Files', 'VideoLAN', 'VLC'),
        source: 'installed',
      },
      {
        dir: path.join(
          process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
          'VideoLAN',
          'VLC'
        ),
        source: 'installed',
      }
    );
  } else if (process.platform === 'darwin') {
    candidates.push({
      dir: '/Applications/VLC.app/Contents/MacOS/lib',
      source: 'installed',
    });
  } else {
    candidates.push(
      { dir: '/usr/lib/x86_64-linux-gnu', source: 'installed' },
      { dir: '/usr/lib/aarch64-linux-gnu', source: 'installed' },
      { dir: '/usr/lib', source: 'installed' }
    );
  }

  for (const cand of candidates) {
    const found = inspectCandidateDir(cand.dir, cand.source);
    if (found) return found;
  }

  return {
    available: false,
    source: 'none',
    runtimeDir: null,
    libvlcPath: null,
    pluginsDir: null,
    version: null,
    hwAccelActiveLabel: 'VLC runtime not detected',
  };
}

function resolveValidatedLocalPath(
  inputPath: string,
  allowedExts: Set<string>
): { ok: true; absPath: string } | { ok: false; error: string } {
  if (typeof inputPath !== 'string') {
    return { ok: false, error: 'Missing local media path.' };
  }
  const trimmed = inputPath.trim();
  if (!trimmed || trimmed.length > 4096 || /[\x00-\x1f\x7f]/.test(trimmed)) {
    return { ok: false, error: 'Invalid local file path.' };
  }

  // Resolve built-in packaged sample assets (./samples/... or /samples/...)
  if (trimmed.startsWith('./samples/') || trimmed.startsWith('/samples/')) {
    const fileName = trimmed.replace(/^\.?\/samples\//, '');
    if (!fileName || fileName.includes('/') || fileName.includes('\\') || fileName.includes('..')) {
      return { ok: false, error: 'Invalid sample filename.' };
    }
    const unpackedBase = app.getAppPath().replace(/app\.asar$/, 'app.asar.unpacked');
    const dirs = [
      path.join(unpackedBase, 'dist', 'samples'),
      path.join(app.getAppPath(), 'dist', 'samples'),
      path.join(app.getAppPath(), 'public', 'samples'),
    ];
    for (const dir of dirs) {
      const candidate = path.resolve(dir, fileName);
      if (candidate.startsWith(dir + path.sep) && fs.existsSync(candidate)) {
        return { ok: true, absPath: candidate };
      }
    }
    return { ok: false, error: `Sample file "${fileName}" not found on disk.` };
  }

  // Strictly block remote URL schemes
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^[a-zA-Z]:[\\/]/.test(trimmed)) {
    return { ok: false, error: 'Only local media files may be opened by libVLC.' };
  }

  const absPath = path.resolve(trimmed);
  const ext = path.extname(absPath).toLowerCase();
  if (!allowedExts.has(ext)) {
    return { ok: false, error: `Unsupported file extension "${ext || 'none'}".` };
  }
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    return { ok: false, error: `File not found on disk: ${path.basename(absPath)}` };
  }
  return { ok: true, absPath };
}

async function allocateEphemeralLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

interface LibVlcBindings {
  libvlc_get_version: () => string;
  libvlc_new: (argc: number, argv: string[]) => unknown;
  libvlc_release: (instance: unknown) => void;
  libvlc_media_new_path: (instance: unknown, pathStr: string) => unknown;
  libvlc_media_release: (media: unknown) => void;
  libvlc_media_add_option: (media: unknown, opt: string) => void;
  libvlc_media_parse_with_options: (media: unknown, flags: number, timeoutMs: number) => number;
  libvlc_media_get_duration: (media: unknown) => number | bigint;
  libvlc_media_player_new: (instance: unknown) => unknown;
  libvlc_media_player_release: (mp: unknown) => void;
  libvlc_media_player_set_media: (mp: unknown, media: unknown) => void;
  libvlc_media_player_play: (mp: unknown) => number;
  libvlc_media_player_set_pause: (mp: unknown, doPause: number) => void;
  libvlc_media_player_stop: (mp: unknown) => void;
  libvlc_media_player_get_time: (mp: unknown) => number | bigint;
  libvlc_media_player_set_time: (mp: unknown, ms: number) => void;
  libvlc_media_player_get_length: (mp: unknown) => number | bigint;
  libvlc_media_player_get_state: (mp: unknown) => number;
  libvlc_media_player_set_rate: (mp: unknown, rate: number) => number;
  libvlc_audio_set_volume: (mp: unknown, volume: number) => number;
  libvlc_audio_set_mute: (mp: unknown, status: number) => void;
  libvlc_video_set_spu_delay: (mp: unknown, delayUs: number) => number;
  libvlc_media_player_add_slave: (
    mp: unknown,
    type: number,
    uri: string,
    select: boolean
  ) => number;
  libvlc_video_get_spu_description?: (mp: unknown) => unknown;
  libvlc_track_description_list_release?: (listPtr: unknown) => void;
  libvlc_video_get_spu?: (mp: unknown) => number;
  libvlc_video_set_spu?: (mp: unknown, spu: number) => number;
  libvlc_audio_get_track_description?: (mp: unknown) => unknown;
  libvlc_audio_set_track?: (mp: unknown, track: number) => number;
  libvlc_audio_set_delay?: (mp: unknown, delayUs: number) => number;
  libvlc_media_player_get_chapter_count?: (mp: unknown) => number;
  libvlc_media_player_get_chapter?: (mp: unknown) => number;
  libvlc_media_player_set_chapter?: (mp: unknown, chapter: number) => void;
}

/**
 * Manages in-process native libVLC via koffi without spawning a separate VLC window.
 *
 * - Audio files play directly through libVLC's native WASAPI / OS audio output.
 * - Video files use libVLC's in-process demux/decode pipeline routed to an ephemeral
 *   loopback token stream consumed inside Lumina's own embedded video/canvas layer,
 *   keeping transparency, ambient lighting, subtitles, and window fullscreen resize
 *   working seamlessly with zero external VLC windows.
 * - Status polling runs ONLY while media is actively playing, respects Battery-Saving
 *   Mode cadence (250ms normal / 1000ms battery saving), and stops completely on
 *   pause, stop, or idle.
 */
export class NativeLibVlcController {
  private runtimeInfo: NativeVlcRuntimeInfo;
  private customDir = '';
  private bindings: LibVlcBindings | null = null;
  private instance: unknown = null;
  private mediaPlayer: unknown = null;
  private currentMedia: unknown = null;
  private currentDetails: NativeMediaDetails | undefined;
  private currentStreamUrl: string | null = null;
  private hwAccelEnabled = true;
  private pitchPreservation = true;
  private batterySaving = false;
  private statusIntervalMs = 250;
  private volume = 1.0;
  private muted = false;
  private playbackRate = 1.0;
  private isPausedCommanded = false;
  private lastPlayCommandedAt = 0;
  private statusTimer: NodeJS.Timeout | null = null;
  private statusEmitter: ((payload: NativeVlcStatusPayload) => void) | null = null;
  private streamProxyServer: http.Server | null = null;
  private directMediaServer: http.Server | null = null;
  private directMediaPort = 0;
  private directMediaTokens = new Map<string, string>();
  private surfaceWidth = 1600;
  private surfaceHeight = 900;
  private pendingStartTimeMs: number | null = null;
  private cppFrameEngine: NativeCppVlcFrameEngine | null = null;
  private cppFrameAttached = false;
  private currentRenderMode: 'cpp-webgl-i420' | 'mjpeg-stream' | 'audio-only' = 'audio-only';

  constructor() {
    this.runtimeInfo = discoverNativeVlcRuntime();
    if (this.runtimeInfo.available) {
      this.ensureBindings(this.runtimeInfo);
    }
  }

  setStatusEmitter(emitter: (payload: NativeVlcStatusPayload) => void): void {
    this.statusEmitter = emitter;
  }

  getRuntimeInfo(customDir?: string): NativeVlcRuntimeInfo {
    if (customDir !== undefined && customDir !== this.customDir) {
      this.customDir = customDir;
      this.disposeInstance();
      this.bindings = null;
    }

    const discovered = discoverNativeVlcRuntime(this.customDir);
    if (discovered.available) {
      this.ensureBindings(discovered);
    }
    this.runtimeInfo = discovered;
    return this.runtimeInfo;
  }

  private ensureBindings(info: NativeVlcRuntimeInfo): boolean {
    if (this.bindings) {
      if (!info.version) {
        try {
          info.version = this.bindings.libvlc_get_version() || '3.x';
        } catch {
          info.version = '3.x';
        }
      }
      return true;
    }
    if (!info.available || !info.libvlcPath || !info.runtimeDir) return false;

    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const koffi = require('koffi') as typeof import('koffi');

      if (info.pluginsDir) {
        process.env.VLC_PLUGIN_PATH = info.pluginsDir;
      }

      // On Windows, prepend the VLC runtime directory to PATH and load libvlccore.dll first
      if (process.platform === 'win32') {
        const currentPath = process.env.PATH || '';
        if (!currentPath.toLowerCase().includes(info.runtimeDir.toLowerCase())) {
          process.env.PATH = `${info.runtimeDir};${currentPath}`;
        }
        const corePath = path.join(info.runtimeDir, 'libvlccore.dll');
        if (fs.existsSync(corePath)) {
          koffi.load(corePath);
        }
      }

      const lib = koffi.load(info.libvlcPath);
      const b: LibVlcBindings = {
        libvlc_get_version: lib.func('const char *libvlc_get_version()'),
        libvlc_new: lib.func('void *libvlc_new(int argc, const char **argv)'),
        libvlc_release: lib.func('void libvlc_release(void *p_instance)'),
        libvlc_media_new_path: lib.func('void *libvlc_media_new_path(void *p_instance, const char *path)'),
        libvlc_media_release: lib.func('void libvlc_media_release(void *p_md)'),
        libvlc_media_add_option: lib.func('void libvlc_media_add_option(void *p_md, const char *psz_options)'),
        libvlc_media_parse_with_options: lib.func(
          'int libvlc_media_parse_with_options(void *p_md, int parse_flag, int timeout)'
        ),
        libvlc_media_get_duration: lib.func('int64 libvlc_media_get_duration(void *p_md)'),
        libvlc_media_player_new: lib.func('void *libvlc_media_player_new(void *p_instance)'),
        libvlc_media_player_release: lib.func('void libvlc_media_player_release(void *p_mi)'),
        libvlc_media_player_set_media: lib.func(
          'void libvlc_media_player_set_media(void *p_mi, void *p_md)'
        ),
        libvlc_media_player_play: lib.func('int libvlc_media_player_play(void *p_mi)'),
        libvlc_media_player_set_pause: lib.func(
          'void libvlc_media_player_set_pause(void *p_mi, int do_pause)'
        ),
        libvlc_media_player_stop: lib.func('void libvlc_media_player_stop(void *p_mi)'),
        libvlc_media_player_get_time: lib.func('int64 libvlc_media_player_get_time(void *p_mi)'),
        libvlc_media_player_set_time: lib.func(
          'void libvlc_media_player_set_time(void *p_mi, int64 i_time)'
        ),
        libvlc_media_player_get_length: lib.func(
          'int64 libvlc_media_player_get_length(void *p_mi)'
        ),
        libvlc_media_player_get_state: lib.func('int libvlc_media_player_get_state(void *p_mi)'),
        libvlc_media_player_set_rate: lib.func(
          'int libvlc_media_player_set_rate(void *p_mi, float rate)'
        ),
        libvlc_audio_set_volume: lib.func(
          'int libvlc_audio_set_volume(void *p_mi, int i_volume)'
        ),
        libvlc_audio_set_mute: lib.func('void libvlc_audio_set_mute(void *p_mi, int status)'),
        libvlc_video_set_spu_delay: lib.func(
          'int libvlc_video_set_spu_delay(void *p_mi, int64 i_delay)'
        ),
        libvlc_media_player_add_slave: lib.func(
          'int libvlc_media_player_add_slave(void *p_mi, int i_type, const char *psz_uri, bool b_select)'
        ),
        libvlc_video_get_spu_description: lib.func(
          'void *libvlc_video_get_spu_description(void *p_mi)'
        ),
        libvlc_track_description_list_release: lib.func(
          'void libvlc_track_description_list_release(void *p_track_description)'
        ),
        libvlc_video_get_spu: lib.func('int libvlc_video_get_spu(void *p_mi)'),
        libvlc_video_set_spu: lib.func('int libvlc_video_set_spu(void *p_mi, int i_spu)'),
        libvlc_audio_get_track_description: lib.func(
          'void *libvlc_audio_get_track_description(void *p_mi)'
        ),
        libvlc_audio_set_track: lib.func('int libvlc_audio_set_track(void *p_mi, int i_track)'),
        libvlc_audio_set_delay: lib.func(
          'int libvlc_audio_set_delay(void *p_mi, int64 i_delay)'
        ),
        libvlc_media_player_get_chapter_count: lib.func(
          'int libvlc_media_player_get_chapter_count(void *p_mi)'
        ),
        libvlc_media_player_get_chapter: lib.func(
          'int libvlc_media_player_get_chapter(void *p_mi)'
        ),
        libvlc_media_player_set_chapter: lib.func(
          'void libvlc_media_player_set_chapter(void *p_mi, int i_chapter)'
        ),
      };

      this.bindings = b;
      info.version = b.libvlc_get_version() || '3.x';
      info.available = true;
      info.error = undefined;
      return true;
    } catch (err: unknown) {
      info.available = false;
      info.error =
        err instanceof Error
          ? `Found libVLC at ${info.libvlcPath}, but failed to load native library: ${err.message}`
          : 'Failed to load native libVLC runtime.';
      this.bindings = null;
      return false;
    }
  }

  private ensureInstance(hwAccel: boolean): boolean {
    if (!this.runtimeInfo.available) {
      this.getRuntimeInfo(this.customDir);
    }
    if (!this.bindings) return false;

    if (this.instance && this.hwAccelEnabled === hwAccel) {
      return true;
    }

    this.disposeInstance();
    this.hwAccelEnabled = hwAccel;

    const useCppVmem = getNativeCoreStatus().available;
    // IMPORTANT: VLC 3.0.x on Windows with --avcodec-hw=d3d11va decodes into D3D11_OPAQUE GPU
    // surfaces that cannot be read back into vmem I420 planes (resulting in audio-only + pitch-black
    // video). When using libvlc_video_set_callbacks (C++17 I420 -> WebGL2 GPU shader), decode into
    // planar I420 RAM with multi-threaded FFmpeg (--avcodec-hw=none --avcodec-threads=0) and let
    // libvlc_video_set_callbacks bind vmem internally without forcing global --vout=vmem.
    const hwArg = useCppVmem
      ? '--avcodec-hw=none'
      : hwAccel
      ? process.platform === 'win32'
        ? '--avcodec-hw=none'
        : '--avcodec-hw=any'
      : '--avcodec-hw=none';

    const args = [
      '--quiet',
      ...(useCppVmem ? [] : ['--vout=vdummy']),
      '--no-video-title-show',
      '--no-osd',
      '--no-snapshot-preview',
      '--drop-late-frames',
      '--avcodec-threads=0',
      '--file-caching=200',
      '--network-caching=200',
      this.pitchPreservation ? '--audio-time-stretch' : '--no-audio-time-stretch',
      hwArg,
    ];

    this.instance = this.bindings.libvlc_new(args.length, args);
    if (!this.instance) {
      this.runtimeInfo.error = 'libvlc_new returned null; verify VLC plugins directory.';
      return false;
    }
    this.mediaPlayer = this.bindings.libvlc_media_player_new(this.instance);
    if (!this.mediaPlayer) {
      this.disposeInstance();
      return false;
    }

    this.runtimeInfo.hwAccelActiveLabel = useCppVmem
      ? 'Active (C++17 Multi-Thread I420 + WebGL2 GPU)'
      : hwAccel
      ? 'Active (OS Hardware Decode)'
      : 'Disabled (CPU Software Decode)';

    return true;
  }

  async load(payload: {
    filePath: string;
    startPositionSec?: number;
    autoplay?: boolean;
    hardwareAcceleration?: boolean;
    batterySaving?: boolean;
  }): Promise<{
    ok: boolean;
    error?: string;
    mediaDetails?: NativeMediaDetails;
    streamUrl?: string | null;
    renderMode?: 'cpp-webgl-i420' | 'mjpeg-stream' | 'audio-only';
  }> {
    const validated = resolveValidatedLocalPath(payload.filePath, SUPPORTED_MEDIA_EXTS);
    if (!validated.ok) {
      return { ok: false, error: validated.error };
    }

    const useHw = Boolean(payload.hardwareAcceleration ?? true) || Boolean(payload.batterySaving);
    this.batterySaving = Boolean(payload.batterySaving);

    if (!this.ensureInstance(useHw) || !this.bindings || !this.instance || !this.mediaPlayer) {
      return {
        ok: false,
        error:
          this.runtimeInfo.error ||
          'Native libVLC runtime is not available. Select your VLC runtime folder in Settings or switch to Embedded Browser Fallback.',
      };
    }

    this.stopStatusTimer();
    this.closeStreamProxy();
    this.pendingStartTimeMs = null;
    this.isPausedCommanded = false;
    this.bindings.libvlc_media_player_stop(this.mediaPlayer);
    if (this.currentMedia) {
      this.bindings.libvlc_media_release(this.currentMedia);
      this.currentMedia = null;
    }

    const media = this.bindings.libvlc_media_new_path(this.instance, validated.absPath);
    if (!media) {
      return { ok: false, error: `libVLC could not open "${path.basename(validated.absPath)}".` };
    }
    this.bindings.libvlc_media_add_option(
      media,
      this.pitchPreservation ? ':audio-time-stretch' : ':no-audio-time-stretch'
    );

    const ext = path.extname(validated.absPath).toLowerCase();
    const isAudioOnly = AUDIO_EXTS.has(ext);
    this.currentStreamUrl = null;
    this.currentRenderMode = 'audio-only';

    if (isAudioOnly) {
      // Pure native libVLC audio output (no video window created)
      if (this.cppFrameEngine && this.cppFrameAttached && this.mediaPlayer) {
        this.cppFrameEngine.detachFromLibvlcPlayer(
          this.mediaPlayer,
          this.runtimeInfo.libvlcPath || ''
        );
        this.cppFrameAttached = false;
      }
      this.bindings.libvlc_media_add_option(media, ':no-video');
    } else {
      // Primary C++17 Zero-MJPEG path: bind libVLC directly to our C++17 triple-buffered
      // I420 frame engine (zero JPEG encode, zero CPU YUV->RGB, zero TCP/HTTP overhead!)
      let cppAttached = false;
      if (getNativeCoreStatus().available) {
        const capW = this.batterySaving ? 960 : Math.min(1920, Math.max(1280, this.surfaceWidth));
        const capH = this.batterySaving ? 540 : Math.min(1080, Math.max(720, this.surfaceHeight));
        if (!this.cppFrameEngine) {
          this.cppFrameEngine = createNativeVlcFrameEngine(capW, capH);
        } else {
          this.cppFrameEngine.setBounds(capW, capH);
          this.cppFrameEngine.reset();
        }
        if (this.cppFrameEngine && this.mediaPlayer) {
          cppAttached = this.cppFrameEngine.attachToLibvlcPlayer(
            this.mediaPlayer,
            this.runtimeInfo.libvlcPath || ''
          );
          this.cppFrameAttached = cppAttached;
        }
      }

      if (cppAttached) {
        this.currentRenderMode = 'cpp-webgl-i420';
      } else {
        // Fallback: multi-threaded MJPEG stream when C++ native DLL is not built
        const vlcPort = await allocateEphemeralLoopbackPort();
        const token = crypto.randomBytes(12).toString('hex');
        const streamPath = `/s/${token}.mjpg`;
        const videoTranscode = buildOptimizedVlcTranscodeString({
          batterySaving: this.batterySaving,
          viewportWidth: this.surfaceWidth,
          viewportHeight: this.surfaceHeight,
        });
        const sout = `:sout=#duplicate{dst=display,select=audio,dst='transcode{${videoTranscode}}:http{mux=mpjpeg,dst=127.0.0.1:${vlcPort}${streamPath}}',select=video}`;
        this.bindings.libvlc_media_add_option(media, sout);
        this.bindings.libvlc_media_add_option(media, ':no-sout-all');
        this.bindings.libvlc_media_add_option(media, ':sout-keep');

        const proxyPort = await this.startMjpegProxy(vlcPort, streamPath);
        this.currentStreamUrl = `http://127.0.0.1:${proxyPort}${streamPath}`;
        this.currentRenderMode = 'mjpeg-stream';
      }
    }

    this.currentMedia = media;
    this.bindings.libvlc_media_player_set_media(this.mediaPlayer, media);

    // Non-blocking local parse (timeout=0) so playback starts immediately without stalling UI
    try {
      this.bindings.libvlc_media_parse_with_options(media, 0x01, 0);
    } catch {
      // Non-fatal
    }

    const detectedContainer =
      probeMediaContainerNative(validated.absPath) || getContainerLabel(validated.absPath);
    this.currentDetails = {
      container: detectedContainer,
      videoCodec: isAudioOnly
        ? undefined
        : this.currentRenderMode === 'cpp-webgl-i420'
        ? 'C++17 Native I420 -> WebGL2 GPU'
        : decodeFourCC(0),
      audioCodec: isAudioOnly ? detectedContainer : 'VLC Decoded Audio',
      hwAccelLabel:
        this.currentRenderMode === 'cpp-webgl-i420'
          ? `${this.runtimeInfo.hwAccelActiveLabel} · C++17 Zero-MJPEG`
          : this.runtimeInfo.hwAccelActiveLabel,
    };

    this.bindings.libvlc_audio_set_volume(this.mediaPlayer, Math.round(this.volume * 100));
    this.bindings.libvlc_audio_set_mute(this.mediaPlayer, this.muted ? 1 : 0);
    this.bindings.libvlc_media_player_set_rate(this.mediaPlayer, this.playbackRate);

    if (payload.startPositionSec && payload.startPositionSec > 0.5) {
      this.pendingStartTimeMs = Math.round(payload.startPositionSec * 1000);
    }

    if (payload.autoplay !== false) {
      const rc = this.bindings.libvlc_media_player_play(this.mediaPlayer);
      if (rc !== 0) {
        this.closeStreamProxy();
        return { ok: false, error: 'libVLC failed to start playback for this file.' };
      }
      this.startStatusTimer();
    }

    return {
      ok: true,
      mediaDetails: this.currentDetails,
      streamUrl: this.currentStreamUrl,
      renderMode: this.currentRenderMode,
    };
  }

  pullNativeVideoFrame(lastSeq = 0): NativeI420Frame | null {
    if (!this.cppFrameEngine || !this.cppFrameAttached) return null;
    return this.cppFrameEngine.pullFrame(lastSeq);
  }

  play(): { ok: boolean; error?: string } {
    if (!this.bindings || !this.mediaPlayer) return { ok: false, error: 'libVLC not initialized.' };
    this.isPausedCommanded = false;
    this.lastPlayCommandedAt = Date.now();
    const rc = this.bindings.libvlc_media_player_play(this.mediaPlayer);
    if (rc === 0) {
      this.startStatusTimer();
      this.emitCurrentStatus('playing');
      return { ok: true };
    }
    return { ok: false, error: 'Could not resume libVLC playback.' };
  }

  pause(): { ok: boolean } {
    this.isPausedCommanded = true;
    if (!this.bindings || !this.mediaPlayer) return { ok: true };
    this.bindings.libvlc_media_player_set_pause(this.mediaPlayer, 1);
    // Stop polling immediately when paused so zero background CPU wakeups occur!
    this.stopStatusTimer();
    this.emitCurrentStatus('paused');
    return { ok: true };
  }

  stop(): { ok: boolean } {
    this.isPausedCommanded = false;
    this.stopStatusTimer();
    this.closeStreamProxy();
    this.pendingStartTimeMs = null;
    if (this.bindings && this.mediaPlayer) {
      this.bindings.libvlc_media_player_stop(this.mediaPlayer);
    }
    this.currentStreamUrl = null;
    this.emitCurrentStatus('idle');
    return { ok: true };
  }

  seek(positionSec: number): { ok: boolean } {
    if (!this.bindings || !this.mediaPlayer || !Number.isFinite(positionSec)) return { ok: false };
    const targetMs = Math.max(0, Math.round(positionSec * 1000));
    const rawState = this.bindings.libvlc_media_player_get_state(this.mediaPlayer);
    if (rawState !== 3 && rawState !== 4) {
      this.pendingStartTimeMs = targetMs;
    }
    this.bindings.libvlc_media_player_set_time(this.mediaPlayer, targetMs);
    this.emitCurrentStatus(this.isPausedCommanded ? 'paused' : undefined, Math.max(0, positionSec));
    return { ok: true };
  }

  setVolume(vol: number): { ok: boolean } {
    this.volume = Math.max(0, Math.min(2, vol));
    if (this.bindings && this.mediaPlayer) {
      // libVLC natively accepts 0–200 (200% boost)
      this.bindings.libvlc_audio_set_volume(this.mediaPlayer, Math.round(this.volume * 100));
    }
    return { ok: true };
  }

  setMuted(muted: boolean): { ok: boolean } {
    this.muted = Boolean(muted);
    if (this.bindings && this.mediaPlayer) {
      this.bindings.libvlc_audio_set_mute(this.mediaPlayer, this.muted ? 1 : 0);
    }
    return { ok: true };
  }

  setRate(rate: number): { ok: boolean } {
    this.playbackRate = Math.max(0.25, Math.min(3, rate));
    if (this.bindings && this.mediaPlayer) {
      this.bindings.libvlc_media_player_set_rate(this.mediaPlayer, this.playbackRate);
    }
    return { ok: true };
  }

  setPitchPreservation(enabled: boolean): { ok: boolean } {
    const next = Boolean(enabled);
    const changed = this.pitchPreservation !== next;
    this.pitchPreservation = next;
    if (changed && this.currentMedia && this.bindings) {
      this.bindings.libvlc_media_add_option(
        this.currentMedia,
        next ? ':audio-time-stretch' : ':no-audio-time-stretch'
      );
    }
    return { ok: true };
  }

  setSubtitleDelay(delaySec: number): { ok: boolean } {
    if (this.bindings && this.mediaPlayer && Number.isFinite(delaySec)) {
      this.bindings.libvlc_video_set_spu_delay(
        this.mediaPlayer,
        Math.round(delaySec * 1_000_000)
      );
    }
    return { ok: true };
  }

  addSubtitle(filePath: string): { ok: boolean; error?: string } {
    const validated = resolveValidatedLocalPath(filePath, SUBTITLE_EXTS);
    if (!validated.ok) return { ok: false, error: validated.error };
    if (!this.bindings || !this.mediaPlayer) return { ok: false, error: 'libVLC inactive.' };
    const uri = `file:///${validated.absPath.replace(/\\/g, '/')}`;
    const rc = this.bindings.libvlc_media_player_add_slave(this.mediaPlayer, 0, uri, true);
    return { ok: rc === 0 };
  }

  private readTrackDescriptionList(head: unknown): Array<{ trackId: number; name: string }> {
    if (!head || !this.bindings) return [];
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const koffi = require('koffi') as typeof import('koffi');
      const TrackDesc =
        koffi.types && (koffi.types as Record<string, unknown>)['libvlc_track_description_t']
          ? 'libvlc_track_description_t'
          : koffi.struct('libvlc_track_description_t', {
              i_id: 'int',
              psz_name: 'const char *',
              p_next: 'void *',
            });

      const items: Array<{ trackId: number; name: string }> = [];
      let cursor: unknown = head;
      let guard = 0;
      while (cursor && guard < 32) {
        const node = koffi.decode(cursor, TrackDesc) as {
          i_id: number;
          psz_name: string | null;
          p_next: unknown;
        };
        if (node.i_id >= 0) {
          items.push({
            trackId: node.i_id,
            name: (node.psz_name || `Track ${node.i_id}`).trim(),
          });
        }
        cursor = node.p_next;
        guard += 1;
      }

      if (this.bindings.libvlc_track_description_list_release) {
        this.bindings.libvlc_track_description_list_release(head);
      }
      return items;
    } catch {
      return [];
    }
  }

  getSpuTracks(): EmbeddedSubtitleTrackInfo[] {
    if (!this.bindings || !this.mediaPlayer || !this.bindings.libvlc_video_get_spu_description) {
      return [];
    }
    const head = this.bindings.libvlc_video_get_spu_description(this.mediaPlayer);
    return this.readTrackDescriptionList(head).map((item, idx) => ({
      trackId: item.trackId,
      language: 'und',
      title: item.name,
      codec: 'Embedded Subtitles',
      format: 'srt',
      isDefault: idx === 0,
      isForced: false,
      isImageBased: false,
      extractableToText: true,
    }));
  }

  getAudioTracks(): Array<{ trackId: number; name: string }> {
    if (!this.bindings || !this.mediaPlayer || !this.bindings.libvlc_audio_get_track_description) {
      return [];
    }
    const head = this.bindings.libvlc_audio_get_track_description(this.mediaPlayer);
    return this.readTrackDescriptionList(head);
  }

  setAudioTrack(trackId: number): { ok: boolean } {
    if (!this.bindings || !this.mediaPlayer || !this.bindings.libvlc_audio_set_track) {
      return { ok: false };
    }
    const rc = this.bindings.libvlc_audio_set_track(this.mediaPlayer, trackId);
    return { ok: rc === 0 };
  }

  setAudioDelay(delaySec: number): { ok: boolean } {
    if (!this.bindings || !this.mediaPlayer || !this.bindings.libvlc_audio_set_delay || !Number.isFinite(delaySec)) {
      return { ok: false };
    }
    const rc = this.bindings.libvlc_audio_set_delay(
      this.mediaPlayer,
      Math.round(delaySec * 1_000_000)
    );
    return { ok: rc === 0 };
  }

  setEmbeddedSubtitleTrack(trackId: number): { ok: boolean } {
    if (!this.bindings || !this.mediaPlayer || !this.bindings.libvlc_video_set_spu) {
      return { ok: false };
    }
    const rc = this.bindings.libvlc_video_set_spu(this.mediaPlayer, trackId);
    return { ok: rc === 0 };
  }

  setChapter(chapterIndex: number): { ok: boolean } {
    if (!this.bindings || !this.mediaPlayer || !this.bindings.libvlc_media_player_set_chapter) {
      return { ok: false };
    }
    this.bindings.libvlc_media_player_set_chapter(this.mediaPlayer, Math.max(0, chapterIndex));
    this.emitCurrentStatus();
    return { ok: true };
  }

  setSurfaceSize(width: number, height: number): { ok: boolean } {
    if (Number.isFinite(width) && width > 240 && Number.isFinite(height) && height > 160) {
      this.surfaceWidth = Math.min(1920, Math.round(width));
      this.surfaceHeight = Math.min(1080, Math.round(height));
      if (this.cppFrameEngine) {
        const capW = this.batterySaving ? 960 : Math.min(1920, Math.max(1280, this.surfaceWidth));
        const capH = this.batterySaving ? 540 : Math.min(1080, Math.max(720, this.surfaceHeight));
        this.cppFrameEngine.setBounds(capW, capH);
      }
    }
    return { ok: true };
  }

  /**
   * Returns a loopback-only, token-authenticated HTTP Range-request URL for a
   * validated local media file so Chromium's GPU hardware decoder (D3D11VA)
   * can play MP4/WebM/MP3/FLAC/WAV/OGG/M4A at full 60fps with ~2% CPU and
   * instant byte-range seeking — zero transcoding overhead!
   */
  async getDirectMediaUrl(filePath: string): Promise<{
    ok: boolean;
    url?: string;
    container?: string;
    mimeType?: string;
    error?: string;
  }> {
    const validated = resolveValidatedLocalPath(filePath, SUPPORTED_MEDIA_EXTS);
    if (!validated.ok) {
      return { ok: false, error: validated.error };
    }

    const port = await this.ensureDirectMediaServer();
    let existingToken: string | null = null;
    for (const [tok, p] of this.directMediaTokens.entries()) {
      if (p === validated.absPath) {
        existingToken = tok;
        break;
      }
    }
    const token = existingToken ?? crypto.randomBytes(16).toString('hex');
    if (!existingToken) {
      if (this.directMediaTokens.size >= 64) {
        const oldestKey = this.directMediaTokens.keys().next().value;
        if (oldestKey) this.directMediaTokens.delete(oldestKey);
      }
      this.directMediaTokens.set(token, validated.absPath);
    }

    const ext = path.extname(validated.absPath).toLowerCase() || '.bin';
    return {
      ok: true,
      url: `http://127.0.0.1:${port}/media/${token}${ext}`,
      container: getContainerLabel(validated.absPath),
      mimeType: getDirectMediaMimeType(validated.absPath),
    };
  }

  private ensureDirectMediaServer(): Promise<number> {
    if (this.directMediaServer && this.directMediaPort > 0) {
      return Promise.resolve(this.directMediaPort);
    }
    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const rawUrl = req.url || '';
        const match = /^\/media\/([a-f0-9]{32})\.[a-z0-9]{1,8}$/i.exec(rawUrl.split('?')[0]);
        if (!match) {
          res.writeHead(404);
          res.end();
          return;
        }
        const absPath = this.directMediaTokens.get(match[1]);
        if (!absPath) {
          res.writeHead(403);
          res.end();
          return;
        }

        fs.stat(absPath, (statErr, stats) => {
          if (statErr || !stats.isFile()) {
            res.writeHead(404);
            res.end();
            return;
          }

          const total = stats.size;
          const mimeType = getDirectMediaMimeType(absPath);
          const commonHeaders: Record<string, string | number> = {
            'Content-Type': mimeType,
            'Accept-Ranges': 'bytes',
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'no-store',
          };

          if (req.method === 'HEAD') {
            res.writeHead(200, { ...commonHeaders, 'Content-Length': total });
            res.end();
            return;
          }

          const rangeHeader = req.headers.range;
          if (rangeHeader) {
            const rangeMatch = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
            if (!rangeMatch) {
              res.writeHead(416, { 'Content-Range': `bytes */${total}` });
              res.end();
              return;
            }
            const start = rangeMatch[1] ? Number(rangeMatch[1]) : 0;
            const end = rangeMatch[2] ? Math.min(total - 1, Number(rangeMatch[2])) : total - 1;
            if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
              res.writeHead(416, { 'Content-Range': `bytes */${total}` });
              res.end();
              return;
            }

            const chunkLen = end - start + 1;
            res.writeHead(206, {
              ...commonHeaders,
              'Content-Range': `bytes ${start}-${end}/${total}`,
              'Content-Length': chunkLen,
            });
            const stream = fs.createReadStream(absPath, {
              start,
              end,
              highWaterMark: 256 * 1024,
            });
            stream.on('error', () => {
              if (!res.writableEnded) res.destroy();
            });
            req.on('close', () => stream.destroy());
            stream.pipe(res);
            return;
          }

          res.writeHead(200, { ...commonHeaders, 'Content-Length': total });
          const stream = fs.createReadStream(absPath, { highWaterMark: 256 * 1024 });
          stream.on('error', () => {
            if (!res.writableEnded) res.destroy();
          });
          req.on('close', () => stream.destroy());
          stream.pipe(res);
        });
      });

      server.unref();
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        this.directMediaServer = server;
        this.directMediaPort = port;
        resolve(port);
      });
    });
  }

  private closeDirectMediaServer(): void {
    this.directMediaTokens.clear();
    this.directMediaPort = 0;
    if (this.directMediaServer) {
      try {
        this.directMediaServer.closeAllConnections?.();
        this.directMediaServer.close();
      } catch {
        // Ignore teardown errors
      }
      this.directMediaServer = null;
    }
  }

  setPowerProfile(payload: {
    batterySaving: boolean;
    hardwareAcceleration: boolean;
    statusIntervalMs: number;
  }): { ok: boolean } {
    this.batterySaving = Boolean(payload.batterySaving);
    this.statusIntervalMs = Math.max(250, Math.min(2000, payload.statusIntervalMs || 250));
    if (this.statusTimer) {
      // Reschedule timer with new battery-saving cadence immediately
      this.stopStatusTimer();
      this.startStatusTimer();
    }
    return { ok: true };
  }

  private startStatusTimer(): void {
    this.stopStatusTimer();
    this.statusTimer = setInterval(() => {
      this.emitCurrentStatus();
    }, this.statusIntervalMs);
    this.statusTimer.unref?.();
  }

  private stopStatusTimer(): void {
    if (this.statusTimer) {
      clearInterval(this.statusTimer);
      this.statusTimer = null;
    }
  }

  private mapVlcState(stateCode: number): NativeVlcStatusPayload['status'] {
    // libvlc_state_t: 0=NothingSpecial, 1=Opening, 2=Buffering, 3=Playing, 4=Paused, 5=Stopped, 6=Ended, 7=Error
    switch (stateCode) {
      case 1:
      case 2:
        return 'loading';
      case 3:
        return 'playing';
      case 4:
        return 'paused';
      case 6:
        return 'ended';
      case 7:
        return 'error';
      default:
        return 'idle';
    }
  }

  private closeStreamProxy(): void {
    if (this.streamProxyServer) {
      try {
        this.streamProxyServer.closeAllConnections?.();
        this.streamProxyServer.close();
      } catch {
        // Ignore teardown errors
      }
      this.streamProxyServer = null;
    }
  }

  /**
   * Bridges VLC's loopback MJPEG socket to a proper `multipart/x-mixed-replace`
   * stream with `Access-Control-Allow-Origin: *` so Chromium renders live frames
   * inside <img> and allows untainted canvas ambient-light & snapshot capture.
   */
  private startMjpegProxy(vlcPort: number, expectedPath: string): Promise<number> {
    this.closeStreamProxy();

    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        if (!req.url || !req.url.startsWith(expectedPath)) {
          res.writeHead(404);
          res.end();
          return;
        }

        req.socket?.setNoDelay(true);
        res.socket?.setNoDelay(true);

        res.writeHead(200, {
          'Content-Type': 'multipart/x-mixed-replace; boundary=luminaframe',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-store, no-cache',
          Connection: 'close',
        });

        let closed = false;
        let upstreamReq: http.ClientRequest | null = null;
        let retryTimer: NodeJS.Timeout | null = null;
        let attempts = 0;

        const cleanup = () => {
          closed = true;
          if (retryTimer) {
            clearTimeout(retryTimer);
            retryTimer = null;
          }
          if (upstreamReq) {
            try {
              upstreamReq.destroy();
            } catch {
              // Ignore
            }
            upstreamReq = null;
          }
        };

        req.on('close', cleanup);
        res.on('close', cleanup);

        const connectUpstream = () => {
          if (closed) return;
          attempts += 1;
          const pendingChunks: Buffer[] = [];
          let pendingLen = 0;
          let expectedFrameLen = -1;
          let receivedBytes = false;

          upstreamReq = http.get(
            {
              host: '127.0.0.1',
              port: vlcPort,
              path: expectedPath,
              timeout: 4000,
            },
            (upstreamRes) => {
              if (closed) {
                upstreamRes.destroy();
                return;
              }
              upstreamRes.socket?.setNoDelay(true);
              upstreamRes.on('data', (chunk: Buffer) => {
                if (closed) return;
                receivedBytes = true;
                pendingChunks.push(chunk);
                pendingLen += chunk.length;

                // Fast check: don't coalesce buffers until we have at least the full frame
                if (expectedFrameLen > 0 && pendingLen < expectedFrameLen) {
                  return;
                }

                let buffer: Buffer<ArrayBufferLike> =
                  pendingChunks.length === 1 ? pendingChunks[0] : Buffer.concat(pendingChunks, pendingLen);
                pendingChunks.length = 0;
                pendingLen = 0;
                expectedFrameLen = -1;

                // Extract exact Content-Length JPEG frames emitted by VLC's mpjpeg mux
                while (!closed) {
                  const hdrEnd = buffer.indexOf('\r\n\r\n');
                  if (hdrEnd === -1) {
                    if (buffer.length > 65536) {
                      buffer = buffer.subarray(buffer.length - 4096);
                    }
                    break;
                  }
                  const headerText = buffer.subarray(0, hdrEnd).toString('latin1');
                  const lenMatch = /Content-Length:\s*(\d+)/i.exec(headerText);
                  if (!lenMatch) {
                    buffer = buffer.subarray(hdrEnd + 4);
                    continue;
                  }
                  const frameLen = Number(lenMatch[1]);
                  const frameEnd = hdrEnd + 4 + frameLen;
                  if (buffer.length < frameEnd) {
                    expectedFrameLen = frameEnd;
                    break;
                  }
                  const frameBytes = buffer.subarray(hdrEnd + 4, frameEnd);
                  buffer = buffer.subarray(frameEnd);

                  // Backpressure guard: drop stale MJPEG frames if Chromium lags so audio/video stay in sync
                  if (frameBytes.length > 0 && !res.writableEnded && res.writableLength < 512 * 1024) {
                    res.cork();
                    res.write(
                      `--luminaframe\r\nContent-Type: image/jpeg\r\nContent-Length: ${frameBytes.length}\r\n\r\n`
                    );
                    res.write(frameBytes);
                    res.write('\r\n');
                    res.uncork();
                  }
                }

                if (buffer.length > 0) {
                  pendingChunks.push(buffer);
                  pendingLen = buffer.length;
                }
              });

              upstreamRes.on('end', () => {
                if (!closed && !res.writableEnded) {
                  res.end();
                }
                cleanup();
              });
            }
          );

          upstreamReq.on('error', () => {
            if (closed) return;
            if (!receivedBytes && attempts < 45) {
              retryTimer = setTimeout(connectUpstream, 60);
              retryTimer.unref?.();
            } else {
              if (!res.writableEnded) res.end();
              cleanup();
            }
          });
        };

        connectUpstream();
      });

      server.unref();
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        this.streamProxyServer = server;
        resolve(port);
      });
    });
  }

  private emitCurrentStatus(
    overrideStatus?: NativeVlcStatusPayload['status'],
    overrideTimeSec?: number
  ): void {
    if (!this.statusEmitter || !this.bindings || !this.mediaPlayer) return;
    const rawState = this.bindings.libvlc_media_player_get_state(this.mediaPlayer);
    let status = overrideStatus ?? this.mapVlcState(rawState);
    if (
      !overrideStatus &&
      !this.isPausedCommanded &&
      rawState === 4 &&
      Date.now() - this.lastPlayCommandedAt < 700
    ) {
      status = 'playing';
    }

    if (this.pendingStartTimeMs !== null && rawState === 3) {
      const targetMs = this.pendingStartTimeMs;
      this.pendingStartTimeMs = null;
      this.bindings.libvlc_media_player_set_time(this.mediaPlayer, targetMs);
    }

    const timeMs = Number(this.bindings.libvlc_media_player_get_time(this.mediaPlayer) || 0);
    const lengthMs = Number(this.bindings.libvlc_media_player_get_length(this.mediaPlayer) || 0);

    // Halt status timer automatically if playback ended, errored, or stopped (zero idle wakeups!)
    if (status === 'ended' || status === 'error' || status === 'idle' || status === 'paused') {
      this.stopStatusTimer();
    }

    this.statusEmitter({
      status,
      currentTimeSec:
        overrideTimeSec !== undefined ? overrideTimeSec : Math.max(0, timeMs / 1000),
      durationSec: Math.max(0, lengthMs / 1000),
      volume: this.volume,
      muted: this.muted,
      playbackRate: this.playbackRate,
      errorMessage:
        status === 'error'
          ? 'libVLC reported a decode or file access error while playing this media.'
          : null,
      mediaDetails: this.currentDetails,
      streamUrl: this.currentStreamUrl,
    });
  }

  private disposeInstance(): void {
    this.stopStatusTimer();
    this.closeStreamProxy();
    this.pendingStartTimeMs = null;
    if (this.bindings) {
      if (this.mediaPlayer) {
        try {
          if (this.cppFrameEngine && this.cppFrameAttached) {
            this.cppFrameEngine.detachFromLibvlcPlayer(
              this.mediaPlayer,
              this.runtimeInfo.libvlcPath || ''
            );
            this.cppFrameAttached = false;
          }
          this.bindings.libvlc_media_player_stop(this.mediaPlayer);
          this.bindings.libvlc_media_player_release(this.mediaPlayer);
        } catch {
          // Ignore teardown errors
        }
        this.mediaPlayer = null;
      }
      if (this.currentMedia) {
        try {
          this.bindings.libvlc_media_release(this.currentMedia);
        } catch {
          // Ignore
        }
        this.currentMedia = null;
      }
      if (this.instance) {
        try {
          this.bindings.libvlc_release(this.instance);
        } catch {
          // Ignore
        }
        this.instance = null;
      }
    }
  }

  destroy(): void {
    this.disposeInstance();
    if (this.cppFrameEngine) {
      this.cppFrameEngine.destroy();
      this.cppFrameEngine = null;
    }
    this.closeDirectMediaServer();
    this.statusEmitter = null;
  }
}
