// Lumina Media Player — offline whisper.cpp model catalog, VAD & policy utilities
import type { SubtitleCue, WhisperModelId, WhisperModelStatus, WhisperPreferences } from '../types/media';

export const WHISPER_AI_NOTICE =
  'AI-generated subtitles are created locally offline with whisper.cpp and may contain timing or transcription mistakes. Review and edit cues before saving.';

export interface WhisperCatalogEntry {
  id: WhisperModelId;
  label: string;
  badge: string;
  description: string;
  fileName: string;
  sizeMb: number;
  url: string;
  highResourceWarning?: string;
}

export const WHISPER_MODEL_CATALOG: WhisperCatalogEntry[] = [
  {
    id: 'tiny.en',
    label: 'Fast English',
    badge: 'tiny.en (Q5_1)',
    description: 'Compact quantized English model — fastest turnaround and lowest battery draw.',
    fileName: 'ggml-tiny.en-q5_1.bin',
    sizeMb: 32,
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en-q5_1.bin',
  },
  {
    id: 'base',
    label: 'Balanced Multilingual',
    badge: 'base (Q5_1)',
    description: 'Balanced quantized multilingual model for English and international films.',
    fileName: 'ggml-base-q5_1.bin',
    sizeMb: 60,
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin',
  },
  {
    id: 'small',
    label: 'High Accuracy',
    badge: 'small (Q5_1)',
    description: 'Higher accuracy multilingual transcription for noisy dialogue or heavy accents.',
    fileName: 'ggml-small-q5_1.bin',
    sizeMb: 190,
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin',
    highResourceWarning:
      'Uses noticeably more battery, RAM, and processing time — recommended when plugged into AC power.',
  },
];

export const DEFAULT_WHISPER_PREFERENCES: WhisperPreferences = {
  modelId: 'tiny.en',
  language: 'auto',
  computeMode: 'auto',
  useVad: true,
  pauseOnBatterySaver: true,
  allowDuringPlayback: false,
};

export function resolveWhisperExecutionPolicy(params: {
  prefs: WhisperPreferences;
  models: WhisperModelStatus[];
  batterySaverActive: boolean;
  isMediaPlaying: boolean;
  gpuAvailable: boolean;
}): {
  allowedToRun: boolean;
  shouldAutoPause: boolean;
  effectiveModelId: WhisperModelId;
  useGpu: boolean;
  reason?: string;
} {
  const { prefs, models, batterySaverActive, isMediaPlaying, gpuAvailable } = params;

  if (batterySaverActive && prefs.pauseOnBatterySaver) {
    return {
      allowedToRun: false,
      shouldAutoPause: true,
      effectiveModelId: prefs.modelId,
      useGpu: false,
      reason: 'Paused for Windows Battery-Saving Mode (configurable in AI Subtitles settings).',
    };
  }

  if (isMediaPlaying && !prefs.allowDuringPlayback) {
    return {
      allowedToRun: false,
      shouldAutoPause: false,
      effectiveModelId: prefs.modelId,
      useGpu: prefs.computeMode !== 'cpu' && gpuAvailable,
      reason: 'Isolated from active media playback. Pause playback or enable concurrent processing in AI Subtitles settings.',
    };
  }

  // On battery saver, prefer smallest downloaded model for power conservation
  let effectiveModelId = prefs.modelId;
  if (batterySaverActive) {
    const smallestDownloaded = WHISPER_MODEL_CATALOG.find((cat) =>
      models.some((m) => m.id === cat.id && m.downloaded)
    );
    if (smallestDownloaded) {
      effectiveModelId = smallestDownloaded.id;
    } else {
      effectiveModelId = 'tiny.en';
    }
  }

  const useGpu =
    prefs.computeMode === 'gpu'
      ? gpuAvailable
      : prefs.computeMode === 'auto'
      ? gpuAvailable && !batterySaverActive
      : false;

  return {
    allowedToRun: true,
    shouldAutoPause: false,
    effectiveModelId,
    useGpu,
  };
}

export interface SpeechSegment {
  startSec: number;
  endSec: number;
}

/**
 * Pure PCM 16-bit mono RMS Voice Activity Detector.
 * Splits speech regions while skipping prolonged silent intervals so whisper.cpp avoids wasting CPU/battery.
 */
export function detectSpeechRegions(
  pcm16: Int16Array,
  sampleRate = 16000,
  thresholdRms = 0.012,
  minSilenceSec = 1.0,
  padSec = 0.25
): { segments: SpeechSegment[]; speechRatio: number } {
  if (pcm16.length === 0 || sampleRate <= 0) {
    return { segments: [], speechRatio: 0 };
  }

  const windowSamples = Math.max(160, Math.floor(sampleRate * 0.1)); // 100ms windows
  const numWindows = Math.ceil(pcm16.length / windowSamples);
  const active = new Uint8Array(numWindows);
  let activeCount = 0;

  for (let w = 0; w < numWindows; w += 1) {
    const s = w * windowSamples;
    const e = Math.min(pcm16.length, s + windowSamples);
    let sumSq = 0;
    for (let i = s; i < e; i += 1) {
      const norm = pcm16[i] / 32768;
      sumSq += norm * norm;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, e - s));
    if (rms >= thresholdRms) {
      active[w] = 1;
      activeCount += 1;
    }
  }

  const minSilenceWindows = Math.max(1, Math.round(minSilenceSec / 0.1));
  const totalSec = pcm16.length / sampleRate;
  const rawSegments: SpeechSegment[] = [];

  let inSeg = false;
  let segStartW = 0;
  let silentStreak = 0;

  for (let w = 0; w < numWindows; w += 1) {
    if (active[w]) {
      if (!inSeg) {
        inSeg = true;
        segStartW = w;
      }
      silentStreak = 0;
    } else if (inSeg) {
      silentStreak += 1;
      if (silentStreak >= minSilenceWindows) {
        const endW = w - silentStreak + 1;
        rawSegments.push({
          startSec: Math.max(0, Math.round((segStartW * 0.1 - padSec) * 100) / 100),
          endSec: Math.min(totalSec, Math.round((endW * 0.1 + padSec) * 100) / 100),
        });
        inSeg = false;
        silentStreak = 0;
      }
    }
  }

  if (inSeg) {
    rawSegments.push({
      startSec: Math.max(0, Math.round((segStartW * 0.1 - padSec) * 100) / 100),
      endSec: Math.round(totalSec * 100) / 100,
    });
  }

  // Merge overlapping padded segments
  const merged: SpeechSegment[] = [];
  for (const seg of rawSegments) {
    const prev = merged[merged.length - 1];
    if (prev && seg.startSec <= prev.endSec) {
      prev.endSec = Math.max(prev.endSec, seg.endSec);
    } else {
      merged.push({ ...seg });
    }
  }

  return {
    segments: merged,
    speechRatio: Math.round((activeCount / numWindows) * 100) / 100,
  };
}

export function formatSrtTimestamp(sec: number): string {
  const safeMs = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(safeMs / 3600000);
  const m = Math.floor((safeMs % 3600000) / 60000);
  const s = Math.floor((safeMs % 60000) / 1000);
  const ms = safeMs % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function serializeCuesToSrt(cues: SubtitleCue[]): string {
  return (
    cues
      .map(
        (cue, idx) =>
          `${idx + 1}\n${formatSrtTimestamp(cue.startSec)} --> ${formatSrtTimestamp(cue.endSec)}\n${cue.text.trim()}`
      )
      .join('\n\n') + (cues.length > 0 ? '\n' : '')
  );
}
