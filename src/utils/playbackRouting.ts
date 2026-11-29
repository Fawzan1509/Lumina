import type { MediaKind } from '../types/media';

/**
 * Containers that Electron's Chromium media pipeline decodes natively on the GPU
 * (D3D11VA on Windows) at full frame rate with minimal CPU usage and instant
 * HTTP byte-range seeking — no MJPEG software transcoding needed.
 *
 * If a specific file uses an unsupported inner codec (e.g. AC-3/DTS/HEVC in MP4),
 * NativeLibVlcEngine automatically falls back to in-process libVLC on decode error.
 */
const DIRECT_GPU_VIDEO_EXTS = new Set(['.mp4', '.m4v', '.webm', '.ogv']);

const DIRECT_GPU_AUDIO_EXTS = new Set([
  '.mp3',
  '.flac',
  '.wav',
  '.ogg',
  '.opus',
  '.m4a',
  '.aac',
  '.weba',
]);

export type PlaybackRouteMode =
  | 'direct-gpu'
  | 'native-libvlc'
  | 'browser-fallback';

export function extractLowerExtension(fileNameOrPath: string): string {
  const clean = (fileNameOrPath || '').split('?')[0].split('#')[0].trim();
  const lastSlash = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\'));
  const base = lastSlash >= 0 ? clean.slice(lastSlash + 1) : clean;
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return '';
  return base.slice(dot).toLowerCase();
}

export function shouldPreferDirectGpuFastPath(
  fileNameOrPath: string,
  kind: MediaKind,
  forceLibVlc = false
): boolean {
  if (forceLibVlc) return false;
  const ext = extractLowerExtension(fileNameOrPath);
  if (!ext) return false;
  if (kind === 'audio') {
    return DIRECT_GPU_AUDIO_EXTS.has(ext);
  }
  return DIRECT_GPU_VIDEO_EXTS.has(ext);
}

/**
 * Verifies whether Chromium's built-in <video> decoder actually supports the primary
 * codec of a direct-GPU video container. Stock Electron binaries ship without
 * proprietary H.264/HEVC codecs (so <video> plays AAC/MP3 audio with videoWidth=0
 * and a pitch-black screen unless routed to bundled native libVLC).
 */
export function hasBrowserCodecSupportForDirectVideo(
  fileNameOrPath: string,
  kind: MediaKind,
  canPlayType?: (mime: string) => string
): boolean {
  if (kind !== 'video') return true;
  const ext = extractLowerExtension(fileNameOrPath);
  if (ext === '.webm' || ext === '.ogv') return true;
  if (ext === '.mp4' || ext === '.m4v') {
    if (!canPlayType) return true;
    const h264Support = canPlayType('video/mp4; codecs="avc1.42E01E"');
    return h264Support === 'probably' || h264Support === 'maybe';
  }
  return false;
}

export function getPlaybackRouteLabel(mode: PlaybackRouteMode): string {
  switch (mode) {
    case 'direct-gpu':
      return 'Embedded Native (GPU Direct)';
    case 'native-libvlc':
      return 'Embedded Native libVLC';
    case 'browser-fallback':
      return 'Embedded Browser Fallback (Limited Formats)';
  }
}

export function getDirectMediaMimeType(fileNameOrPath: string): string {
  const ext = extractLowerExtension(fileNameOrPath);
  switch (ext) {
    case '.mp4':
    case '.m4v':
      return 'video/mp4';
    case '.webm':
      return 'video/webm';
    case '.ogv':
      return 'video/ogg';
    case '.mp3':
      return 'audio/mpeg';
    case '.flac':
      return 'audio/flac';
    case '.wav':
      return 'audio/wav';
    case '.ogg':
    case '.opus':
      return 'audio/ogg';
    case '.m4a':
      return 'audio/mp4';
    case '.aac':
      return 'audio/aac';
    case '.weba':
      return 'audio/webm';
    default:
      return 'application/octet-stream';
  }
}

export function buildOptimizedVlcTranscodeString(options: {
  batterySaving: boolean;
  viewportWidth?: number;
  viewportHeight?: number;
}): string {
  const rawW = options.viewportWidth && options.viewportWidth > 320 ? options.viewportWidth : 1600;
  const rawH = options.viewportHeight && options.viewportHeight > 240 ? options.viewportHeight : 900;

  if (options.batterySaving) {
    const maxW = Math.min(1280, Math.max(640, Math.round(rawW)));
    const maxH = Math.min(720, Math.max(360, Math.round(rawH)));
    return `vcodec=MJPG,venc=ffmpeg{strict=-2,qscale=7},threads=0,fps=20,maxwidth=${maxW},maxheight=${maxH}`;
  }

  const maxW = Math.min(1600, Math.max(960, Math.round(rawW)));
  const maxH = Math.min(900, Math.max(540, Math.round(rawH)));
  return `vcodec=MJPG,venc=ffmpeg{strict=-2,qscale=5},threads=0,fps=30,maxwidth=${maxW},maxheight=${maxH}`;
}
