// Lumina Media Player — offline AI subtitles modal
import {
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  Cpu,
  Pause,
  Play,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  MediaItem,
  SubtitleCue,
  SubtitleTrack,
  WhisperJobProgress,
  WhisperPreferences,
  WhisperRuntimeStatus,
} from '../types/media';
import { formatSrtTimestamp, WHISPER_AI_NOTICE, WHISPER_MODEL_CATALOG } from '../utils/whisperManager';

interface AiSubtitlesModalProps {
  open: boolean;
  item: MediaItem | null;
  targetSlotLabel?: string;
  whisperPrefs: WhisperPreferences;
  whisperStatus: WhisperRuntimeStatus | null;
  jobProgress: WhisperJobProgress | null;
  batterySaverActive: boolean;
  isMediaPlaying: boolean;
  onClose: () => void;
  onUpdateWhisperPrefs: (patch: Partial<WhisperPreferences>) => void;
  onStartJob: () => Promise<void>;
  onPauseJob: () => Promise<void>;
  onResumeJob: () => Promise<void>;
  onCancelJob: () => Promise<void>;
  onAttachReviewedCues: (track: SubtitleTrack, savedToDisk: boolean) => void;
  onSaveSrtToDisk: (cues: SubtitleCue[]) => Promise<{ ok: boolean; outputPath?: string; error?: string }>;
  onOpenAiSettings: () => void;
}

export function AiSubtitlesModal({
  open,
  item,
  targetSlotLabel,
  whisperPrefs,
  whisperStatus,
  jobProgress,
  batterySaverActive,
  isMediaPlaying,
  onClose,
  onUpdateWhisperPrefs,
  onStartJob,
  onPauseJob,
  onResumeJob,
  onCancelJob,
  onAttachReviewedCues,
  onSaveSrtToDisk,
  onOpenAiSettings,
}: AiSubtitlesModalProps) {
  const [editableCues, setEditableCues] = useState<SubtitleCue[]>([]);
  const [savingMsg, setSavingMsg] = useState<string | null>(null);

  useEffect(() => {
    if (jobProgress?.stage === 'completed' && Array.isArray(jobProgress.cues)) {
      setEditableCues(jobProgress.cues);
    }
  }, [jobProgress]);

  if (!open || !item) return null;

  const isRunning =
    jobProgress &&
    ['queued', 'extracting-audio', 'vad', 'transcribing', 'paused'].includes(jobProgress.stage);
  const selectedModelMeta = WHISPER_MODEL_CATALOG.find((m) => m.id === whisperPrefs.modelId);
  const downloadedModel = whisperStatus?.models.find((m) => m.id === whisperPrefs.modelId);

  const handleSaveAndAttach = async () => {
    if (editableCues.length === 0) return;
    let savedToDisk = false;
    let labelSuffix = 'AI Offline';
    if (item.localFilePath && window.luminaDesktop?.saveAiSubtitleSrt) {
      const res = await onSaveSrtToDisk(editableCues);
      if (res.ok) {
        savedToDisk = true;
        labelSuffix = `AI · ${res.outputPath?.split(/[\\/]/).pop() ?? 'SRT'}`;
      } else {
        setSavingMsg(res.error || 'Could not save .srt next to video; attached inside library.');
      }
    }
    const langCodeLabel = whisperPrefs.language === 'auto' ? 'Auto' : whisperPrefs.language.toUpperCase();
    onAttachReviewedCues(
      {
        id: `ai-sub-${Date.now()}`,
        label: `AI Subtitles (${langCodeLabel}) · ${labelSuffix}`,
        format: 'srt',
        sourceName: `${item.title}.srt`,
        language: whisperPrefs.language === 'auto' ? 'Unknown' : langCodeLabel,
        origin: 'ai-generated',
        cues: editableCues,
      },
      savedToDisk
    );
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-sub-title"
      data-testid="ai-subtitles-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-black/[0.09] bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#18181D]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-black/[0.07] px-6 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0071E3]/12 text-[#0071E3] dark:text-[#66B2FF]">
              <Sparkles className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2
                id="ai-sub-title"
                className="font-display text-[17px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
              >
                Generate AI Subtitles (Offline Local Engine)
                {targetSlotLabel ? ` · ${targetSlotLabel}` : ''}
              </h2>
              <p className="text-[12px] text-neutral-500 dark:text-neutral-400">
                Runs locally via <code className="font-mono-tabular">whisper.cpp</code> — audio never leaves your PC.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Subtitles"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Accuracy Notice */}
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.08] p-3 text-[12px] leading-relaxed text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{WHISPER_AI_NOTICE}</p>
          </div>

          {/* Model Tier Options */}
          <div>
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-neutral-400">
              Select Local Model
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {WHISPER_MODEL_CATALOG.map((model) => {
                const status = whisperStatus?.models.find((m) => m.id === model.id);
                const selected = whisperPrefs.modelId === model.id;
                return (
                  <button
                    key={model.id}
                    type="button"
                    disabled={Boolean(isRunning)}
                    onClick={() => onUpdateWhisperPrefs({ modelId: model.id })}
                    className={`flex flex-col rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? 'border-[#0071E3] bg-[#0071E3]/[0.07] dark:bg-[#0A84FF]/[0.15]'
                        : 'border-black/[0.09] hover:bg-black/[0.02] dark:border-white/[0.1]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[12.5px] font-semibold text-[#1D1D1F] dark:text-white">
                        {model.label}
                      </span>
                      <span className="font-mono-tabular text-[10.5px] text-neutral-500">
                        ~{model.sizeMb} MB
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                      {model.badge}
                    </p>
                    <p className="mt-1.5 text-[11px] font-medium">
                      {status?.downloaded ? (
                        <span className="text-emerald-600 dark:text-emerald-400">Downloaded</span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">Needs download</span>
                      )}
                    </p>
                  </button>
                );
              })}
            </div>
            {selectedModelMeta?.highResourceWarning && (
              <p className="mt-2 text-[11.5px] text-amber-600 dark:text-amber-300">
                Note: {selectedModelMeta.highResourceWarning}
              </p>
            )}
          </div>

          {/* Language, Compute & VAD Options */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-black/[0.07] bg-[#F5F5F7]/70 p-3.5 text-[12px] dark:border-white/[0.08] dark:bg-[#1E1E26] sm:grid-cols-3">
            <div>
              <label className="block font-medium text-neutral-500">Language</label>
              <select
                value={whisperPrefs.language}
                onChange={(e) => onUpdateWhisperPrefs({ language: e.target.value })}
                disabled={Boolean(isRunning)}
                className="mt-1 h-8 w-full rounded-lg border border-black/[0.1] bg-white px-2 text-[#1D1D1F] dark:border-white/[0.1] dark:bg-[#25252E] dark:text-white"
              >
                <option value="auto">Auto-detect</option>
                <option value="en">English</option>
                <option value="es">Spanish</option>
                <option value="fr">French</option>
                <option value="de">German</option>
                <option value="ja">Japanese</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-neutral-500">Hardware Acceleration</label>
              <select
                value={whisperPrefs.computeMode}
                onChange={(e) =>
                  onUpdateWhisperPrefs({ computeMode: e.target.value as 'auto' | 'cpu' | 'gpu' })
                }
                disabled={Boolean(isRunning)}
                className="mt-1 h-8 w-full rounded-lg border border-black/[0.1] bg-white px-2 text-[#1D1D1F] dark:border-white/[0.1] dark:bg-[#25252E] dark:text-white"
              >
                <option value="auto">
                  Auto ({whisperStatus?.gpuAvailable ? 'GPU when efficient' : 'CPU Fallback'})
                </option>
                <option value="cpu">CPU Only (Safe Fallback)</option>
                <option value="gpu" disabled={!whisperStatus?.gpuAvailable}>
                  Prefer GPU ({whisperStatus?.gpuName || 'Unavailable'})
                </option>
              </select>
            </div>
            <div className="flex flex-col justify-end">
              <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] dark:text-neutral-200">
                <input
                  type="checkbox"
                  checked={whisperPrefs.useVad}
                  disabled={Boolean(isRunning)}
                  onChange={(e) => onUpdateWhisperPrefs({ useVad: e.target.checked })}
                />
                <span>Voice Activity Detection (VAD)</span>
              </label>
              <span className="mt-0.5 text-[10.5px] text-neutral-500">
                Skips silent parts automatically
              </span>
            </div>
          </div>

          {/* Battery-Saver & Isolation Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/[0.07] px-3.5 py-2.5 text-[12px] dark:border-white/[0.08]">
            <div className="flex items-center gap-2">
              {batterySaverActive ? (
                <BatteryCharging className="h-4 w-4 text-emerald-600" />
              ) : (
                <Cpu className="h-4 w-4 text-[#0071E3]" />
              )}
              <span>
                {batterySaverActive
                  ? whisperPrefs.pauseOnBatterySaver
                    ? 'Battery-Saving Mode active: AI generation pauses until battery saver turns off.'
                    : 'Battery-Saving Mode active: using smallest model & lowered process priority.'
                  : isMediaPlaying && !whisperPrefs.allowDuringPlayback
                  ? 'Playback isolation active: pause playback first or allow background generation in settings.'
                  : 'Isolated worker ready (only runs when requested).'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAiSettings();
              }}
              className="text-[11.5px] font-medium text-[#0071E3] hover:underline dark:text-[#66B2FF]"
            >
              Manage Models &amp; Storage
            </button>
          </div>

          {/* Live Job Progress */}
          {jobProgress && (
            <div className="rounded-xl border border-[#0071E3]/25 bg-[#0071E3]/[0.05] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="font-semibold">{jobProgress.message}</span>
                <span className="font-mono-tabular text-[#0071E3]">
                  {jobProgress.progressPct}%
                  {jobProgress.etaSec !== null && jobProgress.etaSec > 0
                    ? ` · ~${jobProgress.etaSec}s left`
                    : ''}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-[#0071E3] transition-[width]"
                  style={{ width: `${jobProgress.progressPct}%` }}
                />
              </div>
              {isRunning && (
                <div className="flex items-center gap-2 pt-1">
                  {jobProgress.stage === 'paused' ? (
                    <button
                      type="button"
                      onClick={() => void onResumeJob()}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-[#0071E3] px-2.5 text-[11.5px] font-medium text-white"
                    >
                      <Play className="h-3 w-3" /> Resume
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onPauseJob()}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-black/15 px-2.5 text-[11.5px] font-medium dark:border-white/15"
                    >
                      <Pause className="h-3 w-3" /> Pause
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void onCancelJob()}
                    className="inline-flex h-7 items-center gap-1 rounded-md text-[11.5px] font-medium text-red-600 hover:bg-red-50 px-2.5 dark:text-red-400"
                  >
                    <X className="h-3 w-3" /> Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Review & Edit Cues Before Saving */}
          {editableCues.length > 0 && (
            <div className="space-y-2 border-t border-black/[0.07] pt-3 dark:border-white/[0.08]">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  Review &amp; Edit Subtitles ({editableCues.length} cues)
                </p>
              </div>
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {editableCues.map((cue, idx) => (
                  <div
                    key={cue.id}
                    className="flex items-start gap-2 rounded-lg border border-black/[0.07] bg-white p-2 text-[12px] dark:border-white/[0.08] dark:bg-[#1E1E26]"
                  >
                    <div className="w-28 shrink-0 space-y-1 font-mono-tabular text-[11px]">
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        aria-label={`Cue ${idx + 1} start seconds`}
                        value={cue.startSec}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setEditableCues((prev) =>
                            prev.map((c) => (c.id === cue.id ? { ...c, startSec: v } : c))
                          );
                        }}
                        className="w-full rounded border border-black/10 px-1.5 py-0.5 dark:border-white/10 dark:bg-[#25252E]"
                      />
                      <span className="block text-[10px] text-neutral-400">
                        {formatSrtTimestamp(cue.startSec)}
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      aria-label={`Cue ${idx + 1} subtitle text`}
                      value={cue.text}
                      onChange={(e) => {
                        const v = e.target.value;
                        setEditableCues((prev) =>
                          prev.map((c) => (c.id === cue.id ? { ...c, text: v } : c))
                        );
                      }}
                      className="flex-1 rounded border border-black/10 px-2 py-1 text-[12px] dark:border-white/10 dark:bg-[#25252E]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditableCues((prev) => prev.filter((c) => c.id !== cue.id))
                      }
                      aria-label="Remove subtitle line"
                      className="p-1 text-neutral-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {savingMsg && (
            <p className="text-[12px] text-amber-600 dark:text-amber-300">{savingMsg}</p>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.07] px-6 py-3.5 dark:border-white/[0.08]">
          {!downloadedModel?.downloaded || !whisperStatus?.cliAvailable ? (
            <p className="text-[11.5px] text-neutral-500">
              Model or whisper-cli needed?{' '}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAiSettings();
                }}
                className="font-medium text-[#0071E3] hover:underline"
              >
                Open AI Subtitles Settings
              </button>
            </p>
          ) : (
            <span className="text-[11.5px] text-neutral-500">
              Saves local <code className="font-mono-tabular">.srt</code> alongside your video.
            </span>
          )}

          <div className="flex items-center gap-2">
            {editableCues.length > 0 && (
              <button
                type="button"
                onClick={() => void handleSaveAndAttach()}
                data-testid="ai-sub-save-btn"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-[12.5px] font-medium text-white hover:bg-emerald-700"
              >
                <Save className="h-4 w-4" />
                <span>Save .SRT &amp; Attach</span>
              </button>
            )}
            <button
              type="button"
              disabled={Boolean(isRunning)}
              onClick={() => void onStartJob()}
              data-testid="ai-sub-start-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0071E3] px-4 text-[12.5px] font-medium text-white hover:bg-[#0077ED] disabled:opacity-45"
            >
              <Sparkles className="h-4 w-4" />
              <span>{isRunning ? 'Transcribing...' : 'Start Generation'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
