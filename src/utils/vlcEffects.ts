import type {
  AudioEqualizerState,
  AudioProcessingState,
  EqualizerPresetId,
  SubtitleStyleState,
  VideoAspectMode,
  VideoCropMode,
  VideoEffectsState,
} from '../types/media';

export const EQUALIZER_BAND_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'] as const;
export const EQUALIZER_BAND_FREQS = [60, 230, 910, 3600, 14000] as const;

export const EQUALIZER_PRESETS: Record<
  Exclude<EqualizerPresetId, 'custom'>,
  { label: string; preampDb: number; bands: [number, number, number, number, number] }
> = {
  flat: {
    label: 'Flat',
    preampDb: 0,
    bands: [0, 0, 0, 0, 0],
  },
  cinema: {
    label: 'Movie',
    preampDb: 1.5,
    bands: [4.5, 1.5, 0, 2.5, 3.5],
  },
  music: {
    label: 'Music',
    preampDb: 0.5,
    bands: [3, 1, -0.5, 2, 3.5],
  },
  voice: {
    label: 'Vocal',
    preampDb: 2,
    bands: [-3, 1, 5, 4, 1],
  },
  bass: {
    label: 'Bass Boost',
    preampDb: 0,
    bands: [6.5, 4, 0, 0.5, 1],
  },
  night: {
    label: 'Night Mode',
    preampDb: 1,
    bands: [-4, 0, 3.5, 2.5, -2],
  },
};

export const DEFAULT_VIDEO_EFFECTS: VideoEffectsState = {
  videoOpacity: 1,
  ambientLightEnabled: true,
  ambientIntensity: 0.68,
  aspectMode: 'contain',
  cropMode: 'none',
  zoom: 1,
  brightness: 1,
  contrast: 1,
  saturation: 1,
  gamma: 1,
  hueDeg: 0,
};

export const DEFAULT_EQUALIZER: AudioEqualizerState = {
  enabled: false,
  preset: 'flat',
  preampDb: 0,
  bands: [0, 0, 0, 0, 0],
};

export const DEFAULT_AUDIO_PROCESSING: AudioProcessingState = {
  outputDeviceId: 'default',
  balance: 0,
  mono: false,
  normalization: false,
  visualizerEnabled: true,
  visualizerTheme: 'bars',
  gaplessPlayback: true,
  crossfadeSec: 0,
};

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyleState = {
  fontFamily: 'sans',
  fontSize: 'md',
  textColor: 'white',
  backgroundOpacity: 0.78,
  position: 'bottom',
};

export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 1;
  return Math.max(0, Math.min(2, Math.round(volume * 100) / 100));
}

export function dbToLinearGain(db: number): number {
  if (!Number.isFinite(db)) return 1;
  const clamped = Math.max(-24, Math.min(24, db));
  return Math.pow(10, clamped / 20);
}

export function buildVideoFilterCss(effects: VideoEffectsState): string {
  const parts: string[] = [];
  const gamma = Number.isFinite(effects.gamma) ? effects.gamma : 1;
  // Approximate display gamma curve smoothly using combined brightness & subtle contrast lift
  const effectiveBrightness = effects.brightness * Math.pow(gamma, 0.65);
  const effectiveContrast = effects.contrast * Math.pow(gamma, -0.18);

  if (Math.abs(effectiveBrightness - 1) > 0.005) {
    parts.push(`brightness(${effectiveBrightness.toFixed(2)})`);
  }
  if (Math.abs(effectiveContrast - 1) > 0.005) {
    parts.push(`contrast(${effectiveContrast.toFixed(2)})`);
  }
  if (Math.abs(effects.saturation - 1) > 0.005) {
    parts.push(`saturate(${effects.saturation.toFixed(2)})`);
  }
  if (Math.abs(effects.hueDeg) > 0.5) {
    parts.push(`hue-rotate(${Math.round(effects.hueDeg)}deg)`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function hasCustomVideoColorAdjustments(effects: VideoEffectsState): boolean {
  return (
    Math.abs(effects.brightness - 1) > 0.005 ||
    Math.abs(effects.contrast - 1) > 0.005 ||
    Math.abs(effects.saturation - 1) > 0.005 ||
    Math.abs((effects.gamma ?? 1) - 1) > 0.005 ||
    Math.abs(effects.hueDeg) > 0.5 ||
    Math.abs(effects.zoom - 1) > 0.005 ||
    effects.aspectMode !== 'contain' ||
    effects.cropMode !== 'none'
  );
}

export function getAspectModeLabel(mode: VideoAspectMode): string {
  switch (mode) {
    case 'contain':
      return 'Fit (Original)';
    case 'cover':
      return 'Fill Screen (No Bars)';
    case '16:9':
      return '16:9 Widescreen';
    case '4:3':
      return '4:3 Classic';
    case '21:9':
      return '21:9 CinemaScope';
  }
}

export function getCropClipPath(cropMode: VideoCropMode): string | undefined {
  switch (cropMode) {
    case '21:9':
      return 'inset(12% 0% 12% 0%)';
    case '16:9':
      return 'inset(4% 0% 4% 0%)';
    case '4:3':
      return 'inset(0% 12.5% 0% 12.5%)';
    default:
      return undefined;
  }
}

export function getVideoBoxStyle(
  aspectMode: VideoAspectMode,
  zoom: number,
  cropMode: VideoCropMode = 'none'
): {
  objectFit: 'contain' | 'cover' | 'fill';
  aspectRatio?: string;
  transform?: string;
  clipPath?: string;
} {
  const safeZoom = Math.max(1, Math.min(2, Number.isFinite(zoom) ? zoom : 1));
  const transform = safeZoom > 1.005 ? `scale(${safeZoom.toFixed(2)})` : undefined;
  const clipPath = getCropClipPath(cropMode);

  if (aspectMode === 'cover') {
    return { objectFit: 'cover', transform, clipPath };
  }
  if (aspectMode === '16:9') {
    return { objectFit: 'fill', aspectRatio: '16 / 9', transform, clipPath };
  }
  if (aspectMode === '4:3') {
    return { objectFit: 'fill', aspectRatio: '4 / 3', transform, clipPath };
  }
  if (aspectMode === '21:9') {
    return { objectFit: 'fill', aspectRatio: '21 / 9', transform, clipPath };
  }
  return { objectFit: 'contain', transform, clipPath };
}

export function applyEqualizerPreset(
  preset: Exclude<EqualizerPresetId, 'custom'>,
  enabled = true
): AudioEqualizerState {
  const def = EQUALIZER_PRESETS[preset];
  return {
    enabled,
    preset,
    preampDb: def.preampDb,
    bands: [...def.bands] as [number, number, number, number, number],
  };
}
