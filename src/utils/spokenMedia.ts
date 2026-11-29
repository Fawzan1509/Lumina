// Lumina Media Player — podcast & audiobook classification utilities
import type { MediaItem } from '../types/media';

export type SpokenMediaCategory = 'podcast' | 'audiobook' | 'music';

const PODCAST_KEYWORDS = /\b(podcast|ep\d+|episode\s*\d+|interview|talk\s*show|radio)\b/i;
const AUDIOBOOK_KEYWORDS = /\b(audiobook|chapter\s*\d+|unabridged|narrated|book\s*\d+|part\s*\d+)\b/i;

/**
 * Classifies an audio item into 'podcast', 'audiobook', or 'music' using explicit user label first,
 * then folder path, genre tags, filename patterns, and spoken-length heuristics (>= 25 min).
 */
export function classifySpokenMedia(item: MediaItem): SpokenMediaCategory {
  if (item.spokenKind) return item.spokenKind;
  if (item.kind !== 'audio') return 'music';

  const haystack = `${item.genre || ''} ${item.folderPath || ''} ${item.album || ''} ${item.title || ''} ${item.fileName || ''}`;
  if (AUDIOBOOK_KEYWORDS.test(haystack)) return 'audiobook';
  if (PODCAST_KEYWORDS.test(haystack)) return 'podcast';
  if ((item.durationSec || 0) >= 25 * 60 && (item.chapters?.length ?? 0) > 0) {
    return 'audiobook';
  }
  return 'music';
}

export function isSpokenMediaItem(item: MediaItem): boolean {
  const cat = classifySpokenMedia(item);
  return cat === 'podcast' || cat === 'audiobook';
}

/**
 * Keeps podcast and audiobook progress/history isolated from ordinary music playback & smart music mixes.
 */
export function splitMusicAndSpokenLibrary(library: MediaItem[]): {
  ordinaryMusic: MediaItem[];
  podcasts: MediaItem[];
  audiobooks: MediaItem[];
} {
  const ordinaryMusic: MediaItem[] = [];
  const podcasts: MediaItem[] = [];
  const audiobooks: MediaItem[] = [];

  for (const item of library) {
    if (item.kind !== 'audio') continue;
    const cat = classifySpokenMedia(item);
    if (cat === 'podcast') podcasts.push(item);
    else if (cat === 'audiobook') audiobooks.push(item);
    else ordinaryMusic.push(item);
  }
  return { ordinaryMusic, podcasts, audiobooks };
}

export const SPOKEN_PLAYBACK_SPEEDS = [0.75, 1, 1.15, 1.25, 1.5, 1.75, 2] as const;

export type TheaterNavDirection = 'left' | 'right' | 'up' | 'down';

export function moveTheaterFocusIndex(
  currentIndex: number,
  totalItems: number,
  columns: number,
  direction: TheaterNavDirection
): number {
  if (totalItems <= 0) return 0;
  const cols = Math.max(1, columns);
  const clamped = Math.max(0, Math.min(totalItems - 1, currentIndex));
  switch (direction) {
    case 'left':
      return Math.max(0, clamped - 1);
    case 'right':
      return Math.min(totalItems - 1, clamped + 1);
    case 'up':
      return Math.max(0, clamped - cols);
    case 'down':
      return Math.min(totalItems - 1, clamped + cols);
  }
}
