// Lumina Media Player — dual-subtitle language learning utilities
import type {
  EmbeddedSubtitleTrackInfo,
  LanguageLearningPreferences,
  StudyCard,
  SubtitleCue,
  SubtitleTrack,
} from '../types/media';
import { formatTime } from './libraryUtils';

export const DEFAULT_LANGUAGE_LEARNING_PREFS: LanguageLearningPreferences = {
  enabled: false,
  primaryLanguage: 'English',
  secondaryLanguage: 'Spanish',
  pauseOnLineClick: true,
  preservePitch: true,
  autoMatchDualSubtitles: true,
};

export const LANGUAGE_SLOW_SPEED_OPTIONS = [0.5, 0.65, 0.75, 0.85, 1, 1.25, 1.5, 2] as const;

export const COMMON_SUBTITLE_LANGUAGES = [
  'English',
  'Spanish',
  'French',
  'German',
  'Japanese',
  'Korean',
  'Chinese',
  'Portuguese',
  'Italian',
  'Arabic',
  'Hindi',
  'Russian',
] as const;

const LANGUAGE_ALIASES: Record<string, string[]> = {
  English: ['en', 'eng', 'english', 'en-us', 'en-gb'],
  Spanish: ['es', 'spa', 'esp', 'spanish', 'espanol', 'español', 'es-es', 'es-la'],
  French: ['fr', 'fre', 'fra', 'french', 'francais', 'français'],
  German: ['de', 'ger', 'deu', 'german', 'deutsch'],
  Japanese: ['ja', 'jp', 'jpn', 'japanese', 'nihongo', '日本語'],
  Korean: ['ko', 'kor', 'korean', '한국어'],
  Chinese: ['zh', 'chi', 'zho', 'cmn', 'chinese', 'mandarin', '中文'],
  Portuguese: ['pt', 'por', 'portuguese', 'pt-br', 'pt-pt', 'português'],
  Italian: ['it', 'ita', 'italian', 'italiano'],
  Arabic: ['ar', 'ara', 'arabic', 'العربية'],
  Hindi: ['hi', 'hin', 'hindi', 'हिन्दी'],
  Russian: ['ru', 'rus', 'russian', 'русский'],
};

/**
 * Infers a clean human-readable language name from a track title, language code, or filename.
 */
export function inferLanguageFromLabelOrFile(
  labelOrFileName: string,
  explicitCode?: string
): string {
  const candidates = [explicitCode || '', labelOrFileName || '']
    .map((v) => v.trim())
    .filter(Boolean);

  for (const raw of candidates) {
    const lower = raw.toLowerCase();
    // Exact or token-level match (".es.", "[es]", "(Spanish)", etc.)
    const tokens = lower.split(/[\s._()[\]\-/\\]+/).filter(Boolean);
    for (const [canonical, aliases] of Object.entries(LANGUAGE_ALIASES)) {
      if (aliases.includes(lower) || tokens.some((tok) => aliases.includes(tok))) {
        return canonical;
      }
    }
  }

  if (explicitCode && explicitCode.trim() && explicitCode.trim().toLowerCase() !== 'und') {
    return explicitCode.trim();
  }
  return 'Unknown';
}

export function languagesMatch(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  const normA = inferLanguageFromLabelOrFile(a, a).toLowerCase();
  const normB = inferLanguageFromLabelOrFile(b, b).toLowerCase();
  if (normA === 'unknown' || normB === 'unknown') {
    return a.trim().toLowerCase() === b.trim().toLowerCase();
  }
  return normA === normB;
}

export interface DualSubtitleCandidate {
  id: string;
  label: string;
  language: string;
  origin: 'embedded' | 'external' | 'builtin' | 'ai-generated';
  track?: SubtitleTrack;
  embeddedInfo?: EmbeddedSubtitleTrackInfo;
  embeddedOrdinal?: number;
}

export interface DualTrackSelectionResult {
  primary: DualSubtitleCandidate | null;
  secondary: DualSubtitleCandidate | null;
  missingPrimary: boolean;
  missingSecondary: boolean;
  /** True only when embedded or local external subtitles do not cover requested dual languages */
  recommendAiGeneration: boolean;
}

function originPriority(origin: DualSubtitleCandidate['origin']): number {
  switch (origin) {
    case 'embedded':
      return 4;
    case 'external':
      return 3;
    case 'builtin':
      return 2;
    case 'ai-generated':
      return 1;
  }
}

/**
 * Selects primary and secondary subtitle tracks cleanly, always preferring embedded
 * container tracks and local external files before offering offline AI generation.
 */
export function selectDualSubtitleTracks(
  candidates: DualSubtitleCandidate[],
  primaryLang: string,
  secondaryLang: string
): DualTrackSelectionResult {
  if (candidates.length === 0) {
    return {
      primary: null,
      secondary: null,
      missingPrimary: true,
      missingSecondary: true,
      recommendAiGeneration: true,
    };
  }

  const sorted = [...candidates].sort((a, b) => originPriority(b.origin) - originPriority(a.origin));

  const primaryExact = sorted.find((c) => languagesMatch(c.language, primaryLang));
  const primaryFallback = primaryExact ?? sorted[0] ?? null;

  const secondaryExact = sorted.find(
    (c) => c.id !== primaryFallback?.id && languagesMatch(c.language, secondaryLang)
  );
  const secondaryFallback =
    secondaryExact ??
    sorted.find((c) => c.id !== primaryFallback?.id) ??
    null;

  const missingPrimary = !primaryExact;
  const missingSecondary = !secondaryExact;
  return {
    primary: primaryFallback,
    secondary: secondaryFallback,
    missingPrimary,
    missingSecondary,
    recommendAiGeneration: !primaryFallback || !secondaryFallback || (missingPrimary && missingSecondary),
  };
}

export interface AbLoopRange {
  enabled: boolean;
  startSec: number | null;
  endSec: number | null;
}

/**
 * Computes whether playback crossed the active Sentence Loop or A-B Loop boundary and needs a seek back.
 */
export function resolveLearningLoopSeekTarget(params: {
  currentTimeSec: number;
  subtitleDelaySec: number;
  sentenceLoopCue: SubtitleCue | null;
  abLoop: AbLoopRange;
}): number | null {
  const { currentTimeSec, subtitleDelaySec, sentenceLoopCue, abLoop } = params;
  if (!Number.isFinite(currentTimeSec)) return null;

  if (
    abLoop.enabled &&
    abLoop.startSec !== null &&
    abLoop.endSec !== null &&
    abLoop.endSec > abLoop.startSec + 0.15
  ) {
    if (currentTimeSec >= abLoop.endSec) {
      return Math.max(0, abLoop.startSec);
    }
    return null;
  }

  if (sentenceLoopCue) {
    const startWall = Math.max(0, sentenceLoopCue.startSec + subtitleDelaySec);
    const endWall = Math.max(startWall + 0.25, sentenceLoopCue.endSec + subtitleDelaySec);
    if (currentTimeSec >= endWall - 0.04) {
      return startWall;
    }
  }

  return null;
}

/**
 * Finds adjacent cue (previous or next) around the current playback timestamp for quick replay navigation.
 */
export function findAdjacentSubtitleCue(
  cues: SubtitleCue[],
  currentTimeSec: number,
  delaySec: number,
  direction: 'prev' | 'current' | 'next'
): SubtitleCue | null {
  if (!cues.length) return null;
  const effective = currentTimeSec - delaySec;
  const currentIdx = cues.findIndex(
    (cue) => effective >= cue.startSec && effective <= cue.endSec
  );

  if (direction === 'current') {
    if (currentIdx >= 0) return cues[currentIdx];
    const prior = [...cues].reverse().find((c) => c.startSec <= effective);
    return prior ?? cues[0];
  }

  if (direction === 'prev') {
    if (currentIdx > 0) return cues[currentIdx - 1];
    const before = [...cues].reverse().find((c) => c.endSec < effective - 0.05);
    return before ?? cues[0];
  }

  // direction === 'next'
  if (currentIdx >= 0 && currentIdx + 1 < cues.length) return cues[currentIdx + 1];
  const after = cues.find((c) => c.startSec > effective + 0.05);
  return after ?? cues[cues.length - 1];
}

export function filterStudyCards(cards: StudyCard[], query: string, mediaFilter = 'all'): StudyCard[] {
  const q = query.trim().toLowerCase();
  return cards.filter((card) => {
    if (mediaFilter !== 'all' && card.mediaItemId !== mediaFilter) {
      return false;
    }
    if (!q) return true;
    return (
      card.primaryLine.toLowerCase().includes(q) ||
      (card.secondaryLine ?? '').toLowerCase().includes(q) ||
      (card.note ?? '').toLowerCase().includes(q) ||
      card.mediaTitle.toLowerCase().includes(q) ||
      (card.primaryLanguage ?? '').toLowerCase().includes(q) ||
      (card.secondaryLanguage ?? '').toLowerCase().includes(q)
    );
  });
}

function escapeCsvCell(value: string): string {
  const neutralized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function exportStudyCardsCsv(cards: StudyCard[]): string {
  const header = [
    'Media Title',
    'Timestamp',
    'Primary Language',
    'Primary Line',
    'Secondary Language',
    'Secondary Line',
    'Study Note',
    'Created At',
  ].join(',');

  const rows = cards.map((c) =>
    [
      escapeCsvCell(c.mediaTitle),
      escapeCsvCell(formatTime(c.timestampSec)),
      escapeCsvCell(c.primaryLanguage ?? ''),
      escapeCsvCell(c.primaryLine),
      escapeCsvCell(c.secondaryLanguage ?? ''),
      escapeCsvCell(c.secondaryLine ?? ''),
      escapeCsvCell(c.note ?? ''),
      escapeCsvCell(new Date(c.createdAt).toISOString()),
    ].join(',')
  );

  return [header, ...rows].join('\r\n');
}

export function exportStudyCardsAnkiTsv(cards: StudyCard[]): string {
  const sanitizeTab = (val: string) =>
    val.replace(/[\r\n\t]+/g, ' ').trim();
  return cards
    .map((c) => {
      const front = sanitizeTab(c.primaryLine);
      const backParts = [sanitizeTab(c.secondaryLine || '')];
      if (c.note) backParts.push(`[Note: ${sanitizeTab(c.note)}]`);
      backParts.push(`(${sanitizeTab(c.mediaTitle)} @ ${formatTime(c.timestampSec)})`);
      const back = backParts.filter(Boolean).join(' · ');
      const tags = `lumina ${sanitizeTab(c.primaryLanguage || 'lang').replace(/\s+/g, '_')}`;
      return `${front}\t${back}\t${tags}`;
    })
    .join('\n');
}
