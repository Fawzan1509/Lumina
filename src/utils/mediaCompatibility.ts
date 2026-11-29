import type {
  MediaCompatibilityReport,
  MediaItem,
  NativeVlcRuntimeInfo,
} from '../types/media';

const FOURCC_MAP: Record<string, string> = {
  avc1: 'H.264 / AVC',
  h264: 'H.264 / AVC',
  x264: 'H.264 / AVC',
  hvc1: 'HEVC / H.265',
  hev1: 'HEVC / H.265',
  hevc: 'HEVC / H.265',
  h265: 'HEVC / H.265',
  vp08: 'VP8',
  vp80: 'VP8',
  vp09: 'VP9',
  vp90: 'VP9',
  av01: 'AV1',
  mp4v: 'MPEG-4 Visual',
  xvid: 'MPEG-4 Visual (Xvid)',
  divx: 'MPEG-4 Visual (DivX)',
  dx50: 'MPEG-4 Visual (DivX 5)',
  fmp4: 'MPEG-4 Visual (FFmpeg)',
  mjpg: 'Motion JPEG',
  wmv3: 'WMV9 / VC-1',
  mp4a: 'AAC',
  aac: 'AAC',
  mpga: 'MP3 (MPEG Audio)',
  mp3: 'MP3 (MPEG Audio)',
  '.mp3': 'MP3 (MPEG Audio)',
  flac: 'FLAC (Lossless)',
  opus: 'Opus',
  vorb: 'Vorbis',
  ac3: 'Dolby Digital (AC-3)',
  'a52 ': 'Dolby Digital (AC-3)',
  eac3: 'Dolby Digital Plus (E-AC-3)',
  dts: 'DTS',
  'dts ': 'DTS',
  alac: 'Apple Lossless (ALAC)',
  sowt: 'PCM (Uncompressed)',
  twos: 'PCM (Uncompressed)',
  araw: 'PCM (Uncompressed)',
  fl32: 'PCM Float 32-bit',
  wma2: 'Windows Media Audio',
};

export function formatFourCC(rawCode: string | number | undefined): string {
  if (rawCode === undefined || rawCode === null) return 'Unknown';
  let str: string;
  if (typeof rawCode === 'number') {
    if (rawCode === 0) return 'Unknown';
    str = String.fromCharCode(
      rawCode & 0xff,
      (rawCode >> 8) & 0xff,
      (rawCode >> 16) & 0xff,
      (rawCode >> 24) & 0xff
    );
  } else {
    str = rawCode;
  }
  const normalized = str.replace(/\0/g, '').trim().toLowerCase();
  if (!normalized) return 'Unknown';
  return FOURCC_MAP[normalized] ?? str.replace(/\0/g, '').trim().toUpperCase();
}

export interface BinaryContainerProbe {
  container: string;
  likelyVideoCodec?: string;
  likelyAudioCodec?: string;
  browserFallbackSupported: boolean;
}

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  const end = Math.min(bytes.length, start + len);
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function containsAsciiToken(bytes: Uint8Array, token: string): boolean {
  const maxScan = Math.min(bytes.length, 16384);
  const first = token.charCodeAt(0);
  for (let i = 0; i <= maxScan - token.length; i++) {
    if (bytes[i] !== first) continue;
    let match = true;
    for (let j = 1; j < token.length; j++) {
      if (bytes[i + j] !== token.charCodeAt(j)) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

/**
 * Inspects file header magic bytes + filename extension locally to determine
 * container format and probable codecs even before playback starts.
 */
export function probeBinaryContainerHeader(
  fileName: string,
  headerBytes?: Uint8Array
): BinaryContainerProbe {
  const ext = (fileName.split('.').pop() || '').toLowerCase();

  if (headerBytes && headerBytes.length >= 12) {
    // EBML header: 0x1A 0x45 0xDF 0xA3 -> Matroska (.mkv) or WebM (.webm)
    if (
      headerBytes[0] === 0x1a &&
      headerBytes[1] === 0x45 &&
      headerBytes[2] === 0xdf &&
      headerBytes[3] === 0xa3
    ) {
      const isWebm = ext === 'webm' || containsAsciiToken(headerBytes, 'webm');
      let videoCodec: string | undefined;
      let audioCodec: string | undefined;
      if (containsAsciiToken(headerBytes, 'V_MPEG4/ISO/AVC')) videoCodec = 'H.264 / AVC';
      else if (containsAsciiToken(headerBytes, 'V_MPEGH/ISO/HEVC'))
        videoCodec = 'HEVC / H.265';
      else if (containsAsciiToken(headerBytes, 'V_VP9')) videoCodec = 'VP9';
      else if (containsAsciiToken(headerBytes, 'V_VP8')) videoCodec = 'VP8';
      else if (containsAsciiToken(headerBytes, 'V_AV1')) videoCodec = 'AV1';

      if (containsAsciiToken(headerBytes, 'A_OPUS')) audioCodec = 'Opus';
      else if (containsAsciiToken(headerBytes, 'A_AAC')) audioCodec = 'AAC';
      else if (containsAsciiToken(headerBytes, 'A_VORBIS')) audioCodec = 'Vorbis';
      else if (containsAsciiToken(headerBytes, 'A_FLAC')) audioCodec = 'FLAC';
      else if (containsAsciiToken(headerBytes, 'A_AC3')) audioCodec = 'Dolby Digital (AC-3)';
      else if (containsAsciiToken(headerBytes, 'A_MPEG/L3')) audioCodec = 'MP3';

      return {
        container: isWebm ? 'WebM (EBML)' : 'Matroska (MKV)',
        likelyVideoCodec: videoCodec,
        likelyAudioCodec: audioCodec,
        browserFallbackSupported: isWebm,
      };
    }

    // RIFF header -> AVI or WAV
    if (readAscii(headerBytes, 0, 4) === 'RIFF') {
      const riffType = readAscii(headerBytes, 8, 4);
      if (riffType === 'AVI ') {
        let videoCodec = 'MPEG-4 / AVI Video';
        if (containsAsciiToken(headerBytes, 'XVID') || containsAsciiToken(headerBytes, 'xvid')) {
          videoCodec = 'MPEG-4 Visual (Xvid)';
        } else if (containsAsciiToken(headerBytes, 'FMP4')) {
          videoCodec = 'MPEG-4 Visual (FFmpeg)';
        } else if (containsAsciiToken(headerBytes, 'H264')) {
          videoCodec = 'H.264 / AVC';
        }
        return {
          container: 'AVI (RIFF)',
          likelyVideoCodec: videoCodec,
          likelyAudioCodec: 'MP3 / PCM Audio',
          browserFallbackSupported: false,
        };
      }
      if (riffType === 'WAVE') {
        return {
          container: 'WAV (RIFF PCM)',
          likelyAudioCodec: 'PCM (Uncompressed)',
          browserFallbackSupported: true,
        };
      }
    }

    // ISO BMFF (MP4 / M4V / M4A / MOV): bytes[4..7] === 'ftyp'
    if (readAscii(headerBytes, 4, 4) === 'ftyp') {
      const brand = readAscii(headerBytes, 8, 4).trim();
      const isMov = brand === 'qt' || ext === 'mov';
      const isAudioOnly = ext === 'm4a' || brand === 'M4A';
      return {
        container: isMov
          ? 'QuickTime (MOV)'
          : isAudioOnly
          ? 'MPEG-4 Audio (M4A)'
          : 'MPEG-4 (MP4)',
        likelyVideoCodec: isAudioOnly ? undefined : 'H.264 / HEVC (ISO BMFF)',
        likelyAudioCodec: 'AAC / ALAC',
        browserFallbackSupported: !isMov,
      };
    }

    // FLAC
    if (readAscii(headerBytes, 0, 4) === 'fLaC') {
      return {
        container: 'FLAC',
        likelyAudioCodec: 'FLAC (Lossless)',
        browserFallbackSupported: true,
      };
    }

    // Ogg (Vorbis / Opus)
    if (readAscii(headerBytes, 0, 4) === 'OggS') {
      const isOpus = containsAsciiToken(headerBytes, 'OpusHead') || ext === 'opus';
      return {
        container: isOpus ? 'Ogg Opus' : 'Ogg',
        likelyAudioCodec: isOpus ? 'Opus' : 'Vorbis',
        browserFallbackSupported: true,
      };
    }

    // MP3 (ID3 tag or MPEG frame sync 0xFF 0xE0+)
    if (
      readAscii(headerBytes, 0, 3) === 'ID3' ||
      (headerBytes[0] === 0xff && (headerBytes[1] & 0xe0) === 0xe0)
    ) {
      return {
        container: 'MP3 (MPEG Audio)',
        likelyAudioCodec: 'MP3 (MPEG-1 Layer III)',
        browserFallbackSupported: true,
      };
    }
  }

  // Extension fallback when no header bytes were provided
  switch (ext) {
    case 'mkv':
      return {
        container: 'Matroska (MKV)',
        likelyVideoCodec: 'Requires VLC runtime probe',
        likelyAudioCodec: 'Requires VLC runtime probe',
        browserFallbackSupported: false,
      };
    case 'avi':
      return {
        container: 'AVI (RIFF)',
        likelyVideoCodec: 'Requires VLC runtime probe',
        likelyAudioCodec: 'Requires VLC runtime probe',
        browserFallbackSupported: false,
      };
    case 'mov':
      return {
        container: 'QuickTime (MOV)',
        likelyVideoCodec: 'H.264 / ProRes / HEVC',
        likelyAudioCodec: 'AAC / PCM',
        browserFallbackSupported: false,
      };
    case 'mp4':
    case 'm4v':
      return {
        container: 'MPEG-4 (MP4)',
        likelyVideoCodec: 'H.264 / AVC',
        likelyAudioCodec: 'AAC',
        browserFallbackSupported: true,
      };
    case 'webm':
      return {
        container: 'WebM',
        likelyVideoCodec: 'VP9 / VP8 / AV1',
        likelyAudioCodec: 'Opus / Vorbis',
        browserFallbackSupported: true,
      };
    case 'flac':
      return {
        container: 'FLAC',
        likelyAudioCodec: 'FLAC (Lossless)',
        browserFallbackSupported: true,
      };
    case 'mp3':
      return {
        container: 'MP3 (MPEG Audio)',
        likelyAudioCodec: 'MP3',
        browserFallbackSupported: true,
      };
    case 'wav':
      return {
        container: 'WAV (RIFF)',
        likelyAudioCodec: 'PCM',
        browserFallbackSupported: true,
      };
    case 'aac':
    case 'm4a':
      return {
        container: ext === 'm4a' ? 'MPEG-4 Audio (M4A)' : 'AAC (ADTS)',
        likelyAudioCodec: 'AAC',
        browserFallbackSupported: true,
      };
    case 'ogg':
    case 'opus':
      return {
        container: ext === 'opus' ? 'Ogg Opus' : 'Ogg',
        likelyAudioCodec: ext === 'opus' ? 'Opus' : 'Vorbis',
        browserFallbackSupported: true,
      };
    default:
      return {
        container: ext ? ext.toUpperCase() : 'Unknown container',
        browserFallbackSupported: false,
      };
  }
}

export function buildCompatibilityReport(params: {
  item: MediaItem | null;
  engineId: 'native-libvlc' | 'html5';
  runtimeInfo: NativeVlcRuntimeInfo;
  hardwareAccelerationEnabled: boolean;
  batterySaverLabel: string;
  batterySaverActive: boolean;
  playbackError: string | null;
}): MediaCompatibilityReport {
  const {
    item,
    engineId,
    runtimeInfo,
    hardwareAccelerationEnabled,
    batterySaverLabel,
    batterySaverActive,
    playbackError,
  } = params;

  const probed = item ? probeBinaryContainerHeader(item.fileName) : null;
  const container =
    item?.mediaDetails?.container || probed?.container || 'No media selected';
  const videoCodec =
    item?.kind === 'audio'
      ? 'None (Audio Track)'
      : item?.mediaDetails?.videoCodec || probed?.likelyVideoCodec || '—';
  const audioCodec =
    item?.mediaDetails?.audioCodec || probed?.likelyAudioCodec || '—';

  let hardwareAccelerationStatus = 'Disabled (Software Decode)';
  if (hardwareAccelerationEnabled || batterySaverActive) {
    if (engineId === 'native-libvlc' && runtimeInfo.available) {
      hardwareAccelerationStatus =
        runtimeInfo.hwAccelActiveLabel || 'Hardware Decode Preferred (D3D11VA / DXVA2)';
    } else {
      hardwareAccelerationStatus =
        'GPU Hardware Decode Preferred (Chromium Media Pipeline)';
    }
  }

  let guidance: string | null = null;
  if (playbackError) {
    if (engineId === 'html5' && probed && !probed.browserFallbackSupported) {
      guidance =
        'This file container or codec is outside the limited Embedded Browser Fallback. Switch to Embedded Native libVLC (with the bundled or installed VLC runtime) to play it inside Lumina.';
    } else if (engineId === 'native-libvlc' && !runtimeInfo.available) {
      guidance =
        'The native libVLC runtime was not detected yet. Select your installed VLC folder in Preferences → VLC Runtime, or use Embedded Browser Fallback for MP4/WebM/MP3/FLAC/WAV.';
    }
  }

  return {
    fileName: item?.fileName ?? 'None',
    container,
    videoCodec,
    audioCodec,
    resolution: item?.resolution,
    sampleRateHz: item?.mediaDetails?.sampleRateHz,
    channels: item?.mediaDetails?.channels,
    hasEmbeddedArtwork: Boolean(item?.hasEmbeddedArtwork),
    engineLabel:
      engineId === 'native-libvlc'
        ? 'Embedded Native libVLC'
        : 'Embedded Browser Fallback (Limited Formats)',
    runtimeStatus: runtimeInfo.available
      ? `${runtimeInfo.source === 'bundled' ? 'Bundled' : 'Installed'} VLC Runtime${
          runtimeInfo.version ? ` (${runtimeInfo.version})` : ''
        }`
      : 'VLC runtime not detected (Fallback active)',
    hardwareAccelerationStatus,
    batterySavingStatus: batterySaverActive
      ? `${batterySaverLabel} (Active)`
      : batterySaverLabel,
    errorMessage: playbackError,
    guidance,
  };
}

/**
 * Produces a concise, copy-ready technical problem report containing only
 * playback diagnostics and file basename (without exposing user directory trees).
 */
export function formatPlaybackProblemReport(params: {
  report: MediaCompatibilityReport;
  appVersion: string;
  osPlatform?: string;
  arch?: string;
  playbackStatus?: string;
}): string {
  const { report, appVersion, osPlatform, arch, playbackStatus } = params;
  const basename = report.fileName.split(/[\\/]/).pop() || report.fileName;
  const lines = [
    'Lumina Media Player — Playback Problem Report',
    `Timestamp: ${new Date().toISOString()}`,
    `App Version: v${appVersion}`,
    `Platform: ${osPlatform || 'desktop'}${arch ? ` (${arch})` : ''}`,
    `Playback Engine: ${report.engineLabel}`,
    `VLC Runtime: ${report.runtimeStatus}`,
    `Hardware Acceleration: ${report.hardwareAccelerationStatus}`,
    `Battery Saving: ${report.batterySavingStatus}`,
    `File Name: ${basename}`,
    `Container: ${report.container}`,
    `Video Codec: ${report.videoCodec}`,
    `Audio Codec: ${report.audioCodec}`,
    `Resolution: ${report.resolution || '—'}`,
    `Sample Rate / Channels: ${report.sampleRateHz ? `${report.sampleRateHz} Hz` : '—'} / ${report.channels ?? '—'}`,
    `Playback Status: ${playbackStatus || 'unknown'}`,
    `Error Message: ${report.errorMessage || 'None reported'}`,
    ...(report.guidance ? [`Suggested Guidance: ${report.guidance}`] : []),
  ];
  return lines.join('\n');
}
