// Lumina Media Player — dual-subtitle language learning panel
import {
  BookOpen,
  Camera,
  Languages,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type {
  LanguageLearningPreferences,
  SubtitleCue,
  SubtitleTrack,
} from '../types/media';
import { formatTime } from '../utils/libraryUtils';
import {
  COMMON_SUBTITLE_LANGUAGES,
  type AbLoopRange,
  type DualSubtitleCandidate,
  type DualTrackSelectionResult,
  LANGUAGE_SLOW_SPEED_OPTIONS,
} from '../utils/languageLearning';
import { getActiveSubtitleCues } from '../utils/subtitles';

interface LanguageLearningPanelProps {
  prefs: LanguageLearningPreferences;
  candidates: DualSubtitleCandidate[];
  selectionGuidance: DualTrackSelectionResult;
  primaryTrack: SubtitleTrack | null;
  secondaryTrack: SubtitleTrack | null;
  currentTimeSec: number;
  subtitleDelaySec: number;
  playbackRate: number;
  sentenceLoopCue: SubtitleCue | null;
  abLoop: AbLoopRange;
  selectedCue: SubtitleCue | null;
  isPlaying: boolean;
  onClose: () => void;
  onUpdatePrefs: (patch: Partial<LanguageLearningPreferences>) => void;
  onSelectPrimaryCandidate: (candidateId: string) => void;
  onSelectSecondaryCandidate: (candidateId: string) => void;
  onLoadSubtitleSlotFile: (slot: 'primary' | 'secondary', file: File) => void;
  onClearSlot: (slot: 'primary' | 'secondary') => void;
  onOpenAiForSlot: (slot: 'primary' | 'secondary', languageHint: string) => void;
  onClickCue: (cue: SubtitleCue) => void;
  onReplayCue: (cue: SubtitleCue) => void;
  onToggleSentenceLoop: (cue?: SubtitleCue | null) => void;
  onSetAbStart: () => void;
  onSetAbEnd: () => void;
  onClearAbLoop: () => void;
  onPlaybackRateChange: (rate: number) => void;
  onSaveStudyCard: (options: { includeScreenshot: boolean; note?: string }) => void;
  onOpenStudyList: () => void;
}

export function LanguageLearningPanel({
  prefs,
  candidates,
  selectionGuidance,
  primaryTrack,
  secondaryTrack,
  currentTimeSec,
  subtitleDelaySec,
  playbackRate,
  sentenceLoopCue,
  abLoop,
  selectedCue,
  isPlaying,
  onClose,
  onUpdatePrefs,
  onSelectPrimaryCandidate,
  onSelectSecondaryCandidate,
  onLoadSubtitleSlotFile,
  onClearSlot,
  onOpenAiForSlot,
  onClickCue,
  onReplayCue,
  onToggleSentenceLoop,
  onSetAbStart,
  onSetAbEnd,
  onClearAbLoop,
  onPlaybackRateChange,
  onSaveStudyCard,
  onOpenStudyList,
}: LanguageLearningPanelProps) {
  const primaryFileRef = useRef<HTMLInputElement | null>(null);
  const secondaryFileRef = useRef<HTMLInputElement | null>(null);
  const [includeScreenshot, setIncludeScreenshot] = useState(true);
  const [noteDraft, setNoteDraft] = useState('');

  const activePrimaryCues = useMemo(() => {
    if (!primaryTrack) return [];
    return getActiveSubtitleCues(primaryTrack.cues, currentTimeSec, subtitleDelaySec);
  }, [primaryTrack, currentTimeSec, subtitleDelaySec]);

  const activeCueId = activePrimaryCues[0]?.id ?? selectedCue?.id ?? null;

  const missingSlotForAi = useMemo<'primary' | 'secondary' | null>(() => {
    if (!primaryTrack && selectionGuidance.missingPrimary) return 'primary';
    if (!secondaryTrack && selectionGuidance.missingSecondary) return 'secondary';
    if (!primaryTrack) return 'primary';
    if (!secondaryTrack) return 'secondary';
    return null;
  }, [primaryTrack, secondaryTrack, selectionGuidance]);

  const missingLanguageLabel =
    missingSlotForAi === 'secondary'
      ? prefs.secondaryLanguage
      : prefs.primaryLanguage;

  const transcriptCues = useMemo(() => {
    if (!primaryTrack?.cues.length) return [];
    const curIdx = primaryTrack.cues.findIndex((c) => c.id === activeCueId);
    if (curIdx < 0) return primaryTrack.cues.slice(0, 40);
    const start = Math.max(0, curIdx - 6);
    return primaryTrack.cues.slice(start, start + 34);
  }, [primaryTrack, activeCueId]);

  const getSecondaryForCue = (cue: SubtitleCue): string | undefined => {
    if (!secondaryTrack?.cues.length) return undefined;
    const mid = (cue.startSec + cue.endSec) / 2;
    const match = secondaryTrack.cues.find(
      (sc) => mid >= sc.startSec - 0.35 && mid <= sc.endSec + 0.35
    );
    return match?.text;
  };

  return (
    <div
      role="region"
      aria-label="Language Learning Mode controls"
      data-testid="language-learning-panel"
      className="flex max-h-[calc(100vh-10rem)] w-[370px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#16161D]/96 text-white shadow-2xl backdrop-blur-xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Languages className="h-4 w-4 text-[#66B2FF]" aria-hidden="true" />
          <h3 className="font-display text-[14px] font-semibold">Language Learning Mode</h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={prefs.enabled}
            aria-label="Toggle Language Learning Mode"
            data-testid="language-mode-switch"
            onClick={() => onUpdatePrefs({ enabled: !prefs.enabled })}
            className={`relative inline-flex h-5.5 w-10 items-center rounded-full transition-colors ${
              prefs.enabled ? 'bg-[#0071E3]' : 'bg-white/20'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                prefs.enabled ? 'translate-x-5.5' : 'translate-x-1'
              }`}
            />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close language learning panel"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-3.5 overflow-y-auto p-4 text-[12px]">
        {/* Dual Language Selectors + Track Sources */}
        <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-white/55">
              Dual Subtitles (Embedded &amp; Local First)
            </span>
          </div>

          {/* Primary Language */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11.5px] font-medium text-white/80">Primary</label>
              <select
                aria-label="Primary subtitle language"
                data-testid="primary-lang-select"
                value={prefs.primaryLanguage}
                onChange={(e) => onUpdatePrefs({ primaryLanguage: e.target.value })}
                className="h-7 rounded-lg border border-white/15 bg-[#1E1E26] px-2 text-[11.5px] text-white"
              >
                {COMMON_SUBTITLE_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Primary subtitle track"
                data-testid="primary-track-select"
                value={
                  candidates.find((c) => c.track?.id === primaryTrack?.id)?.id ??
                  (primaryTrack ? '__loaded__' : '')
                }
                onChange={(e) => {
                  if (e.target.value === '') onClearSlot('primary');
                  else if (e.target.value !== '__loaded__') onSelectPrimaryCandidate(e.target.value);
                }}
                className="h-7.5 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#1E1E26] px-2 text-[11.5px] text-white"
              >
                <option value="">Off / Select track...</option>
                {primaryTrack &&
                  !candidates.some((c) => c.track?.id === primaryTrack.id) && (
                    <option value="__loaded__">{primaryTrack.label}</option>
                  )}
                {candidates.map((c) => (
                  <option key={`p-${c.id}`} value={c.id}>
                    [{c.origin === 'embedded' ? 'Embedded' : c.origin === 'external' ? 'Local' : c.origin === 'ai-generated' ? 'AI' : 'Built-in'}] {c.language} · {c.label}
                  </option>
                ))}
              </select>
              <input
                ref={primaryFileRef}
                type="file"
                accept=".srt,.vtt,.ass,.ssa"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onLoadSubtitleSlotFile('primary', f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => primaryFileRef.current?.click()}
                title="Load local Primary subtitle file (.SRT/.VTT/.ASS)"
                className="inline-flex h-7.5 items-center gap-1 rounded-lg bg-white/12 px-2 text-[11px] hover:bg-white/20"
              >
                <Upload className="h-3 w-3" />
                <span>File</span>
              </button>
            </div>
          </div>

          {/* Secondary Language */}
          <div className="space-y-1 border-t border-white/10 pt-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11.5px] font-medium text-white/80">Secondary</label>
              <select
                aria-label="Secondary subtitle language"
                data-testid="secondary-lang-select"
                value={prefs.secondaryLanguage}
                onChange={(e) => onUpdatePrefs({ secondaryLanguage: e.target.value })}
                className="h-7 rounded-lg border border-white/15 bg-[#1E1E26] px-2 text-[11.5px] text-white"
              >
                {COMMON_SUBTITLE_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Secondary subtitle track"
                data-testid="secondary-track-select"
                value={
                  candidates.find((c) => c.track?.id === secondaryTrack?.id)?.id ??
                  (secondaryTrack ? '__loaded__' : '')
                }
                onChange={(e) => {
                  if (e.target.value === '') onClearSlot('secondary');
                  else if (e.target.value !== '__loaded__') onSelectSecondaryCandidate(e.target.value);
                }}
                className="h-7.5 min-w-0 flex-1 rounded-lg border border-white/15 bg-[#1E1E26] px-2 text-[11.5px] text-white"
              >
                <option value="">Off / Select track...</option>
                {secondaryTrack &&
                  !candidates.some((c) => c.track?.id === secondaryTrack.id) && (
                    <option value="__loaded__">{secondaryTrack.label}</option>
                  )}
                {candidates.map((c) => (
                  <option key={`s-${c.id}`} value={c.id}>
                    [{c.origin === 'embedded' ? 'Embedded' : c.origin === 'external' ? 'Local' : c.origin === 'ai-generated' ? 'AI' : 'Built-in'}] {c.language} · {c.label}
                  </option>
                ))}
              </select>
              <input
                ref={secondaryFileRef}
                type="file"
                accept=".srt,.vtt,.ass,.ssa"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onLoadSubtitleSlotFile('secondary', f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => secondaryFileRef.current?.click()}
                title="Load local Secondary subtitle file (.SRT/.VTT/.ASS)"
                className="inline-flex h-7.5 items-center gap-1 rounded-lg bg-white/12 px-2 text-[11px] hover:bg-white/20"
              >
                <Upload className="h-3 w-3" />
                <span>File</span>
              </button>
            </div>
          </div>

          {/* Offer local AI subtitles ONLY when needed */}
          {missingSlotForAi && (
            <div className="rounded-lg border border-[#0071E3]/30 bg-[#0071E3]/12 p-2.5 space-y-1.5">
              <p className="text-[11px] leading-snug text-white/85">
                No embedded or local subtitle track is loaded for{' '}
                <strong>{missingLanguageLabel}</strong> ({missingSlotForAi}). Generate offline subtitles locally if needed:
              </p>
              <button
                type="button"
                data-testid="language-generate-ai-btn"
                onClick={() => onOpenAiForSlot(missingSlotForAi, missingLanguageLabel)}
                className="inline-flex h-7.5 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0071E3] px-2.5 text-[11.5px] font-medium text-white hover:bg-[#0077ED]"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Generate Local AI Subtitles (whisper.cpp)</span>
              </button>
            </div>
          )}
        </div>

        {/* Playback Speed + Audio Pitch Preservation */}
        <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-white/55">
              Slow Playback &amp; Audio Pitch
            </span>
            <label className="flex items-center gap-1.5 text-[11px] text-white/85">
              <input
                type="checkbox"
                checked={prefs.preservePitch}
                onChange={(e) => onUpdatePrefs({ preservePitch: e.target.checked })}
                data-testid="preserve-pitch-toggle"
                className="h-3.5 w-3.5 rounded accent-[#0071E3]"
              />
              <span>Preserve Pitch</span>
            </label>
          </div>
          <div className="flex flex-wrap gap-1">
            {LANGUAGE_SLOW_SPEED_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => onPlaybackRateChange(rate)}
                data-testid={`lang-speed-${rate}`}
                className={`h-7 rounded-lg px-2 font-mono-tabular text-[11.5px] transition-colors ${
                  Math.abs(playbackRate - rate) < 0.02
                    ? 'bg-[#0071E3] text-white font-semibold'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                {rate}×
              </button>
            ))}
          </div>
        </div>

        {/* Sentence Loop & Custom A-B Loop */}
        <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-white/55">
              Sentence &amp; A-B Looping
            </span>
            <button
              type="button"
              onClick={() => onToggleSentenceLoop(selectedCue ?? activePrimaryCues[0] ?? null)}
              data-testid="sentence-loop-btn"
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-medium transition-colors ${
                sentenceLoopCue
                  ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40'
                  : 'bg-white/10 text-white/85 hover:bg-white/20'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{sentenceLoopCue ? 'Looping Sentence' : 'Loop Sentence'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSetAbStart}
              data-testid="ab-loop-set-a"
              className="h-7 flex-1 rounded-lg bg-white/10 px-2 font-mono-tabular text-[11px] hover:bg-white/20"
            >
              {abLoop.startSec !== null ? `A: ${formatTime(abLoop.startSec)}` : 'Set A'}
            </button>
            <button
              type="button"
              onClick={onSetAbEnd}
              data-testid="ab-loop-set-b"
              className="h-7 flex-1 rounded-lg bg-white/10 px-2 font-mono-tabular text-[11px] hover:bg-white/20"
            >
              {abLoop.endSec !== null ? `B: ${formatTime(abLoop.endSec)}` : 'Set B'}
            </button>
            <button
              type="button"
              onClick={onClearAbLoop}
              data-testid="ab-loop-clear"
              className="h-7 rounded-lg bg-white/10 px-2.5 text-[11px] text-white/75 hover:bg-white/20"
            >
              Clear
            </button>
          </div>
          {abLoop.enabled && abLoop.startSec !== null && abLoop.endSec !== null && (
            <p className="font-mono-tabular text-[11px] text-emerald-300">
              A-B Loop Active: {formatTime(abLoop.startSec)} → {formatTime(abLoop.endSec)}
            </p>
          )}
        </div>

        {/* Save Study Card + Jump to Study List */}
        <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-white/55">
              Save Study Card
            </span>
            <label className="flex items-center gap-1.5 text-[11px] text-white/80">
              <input
                type="checkbox"
                checked={includeScreenshot}
                onChange={(e) => setIncludeScreenshot(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#0071E3]"
              />
              <Camera className="h-3 w-3" aria-hidden="true" />
              <span>Screenshot</span>
            </label>
          </div>
          <input
            type="text"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Optional note or translation hint..."
            className="h-7.5 w-full rounded-lg border border-white/14 bg-black/30 px-2.5 text-[11.5px] text-white placeholder:text-white/40"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="save-study-card-btn"
              onClick={() => {
                onSaveStudyCard({
                  includeScreenshot,
                  note: noteDraft.trim() || undefined,
                });
                setNoteDraft('');
              }}
              className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0071E3] px-3 text-[11.5px] font-medium text-white hover:bg-[#0077ED]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Line to Study List</span>
            </button>
            <button
              type="button"
              data-testid="open-study-list-from-player-btn"
              onClick={onOpenStudyList}
              title="Open Study List"
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/12 px-2.5 text-[11.5px] hover:bg-white/20"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>List</span>
            </button>
          </div>
        </div>

        {/* Clickable Subtitle Lines */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-white/60">
            <span className="font-semibold uppercase tracking-[0.06em]">
              Subtitle Lines (Click to Pause &amp; Replay)
            </span>
            <span>{primaryTrack?.cues.length ?? 0} cues</span>
          </div>
          {transcriptCues.length === 0 ? (
            <p className="rounded-xl bg-white/[0.04] px-3 py-3 text-[11.5px] text-white/55">
              Load a primary subtitle track above to browse clickable lines.
            </p>
          ) : (
            <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
              {transcriptCues.map((cue) => {
                const isActive = cue.id === activeCueId;
                const secondaryText = getSecondaryForCue(cue);
                return (
                  <div
                    key={cue.id}
                    className={`rounded-lg border px-2.5 py-2 transition-colors ${
                      isActive
                        ? 'border-[#0071E3]/60 bg-[#0071E3]/20'
                        : 'border-white/8 bg-white/[0.04] hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onClickCue(cue)}
                        data-testid={`transcript-cue-${cue.id}`}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="font-mono-tabular text-[10.5px] text-[#66B2FF]">
                          {formatTime(cue.startSec)}
                        </span>
                        <p className="mt-0.5 text-[12px] font-medium leading-snug text-white">
                          {cue.text}
                        </p>
                        {secondaryText && (
                          <p className="mt-0.5 text-[11px] leading-snug text-white/65">
                            {secondaryText}
                          </p>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onReplayCue(cue)}
                        aria-label={`Replay line starting at ${formatTime(cue.startSec)}`}
                        title="Replay this line"
                        className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/12 text-white hover:bg-[#0071E3]"
                      >
                        {isActive && isPlaying ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
