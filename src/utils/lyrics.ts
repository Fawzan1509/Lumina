// Lumina Media Player — synced LRC & plain lyrics parser
import type { LrcLyricLine } from '../types/media';

export function isSyncedLrcContent(raw: string): boolean {
  return /\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/.test(raw);
}

/**
 * Parses both synced `.lrc` timestamps (`[01:23.45]Line`) and plain text lyrics cleanly.
 */
export function parseLyricsText(raw: string): LrcLyricLine[] {
  if (!raw || !raw.trim()) return [];
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const parsed: LrcLyricLine[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Skip LRC metadata headers like [ar:...] [ti:...]
    if (/^\[(ar|ti|al|by|offset|length):/i.test(trimmed)) continue;

    const tags = [...trimmed.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (tags.length > 0) {
      const lyricText = trimmed.replace(/\[[^\]]+\]/g, '').trim();
      if (!lyricText) continue;
      for (const m of tags) {
        const mins = Number(m[1]) || 0;
        const secs = Number(m[2]) || 0;
        const fracRaw = m[3] ?? '0';
        const ms = Number(fracRaw.padEnd(3, '0').slice(0, 3)) || 0;
        parsed.push({
          timeSec: Math.round((mins * 60 + secs + ms / 1000) * 1000) / 1000,
          text: lyricText,
        });
      }
    } else {
      parsed.push({
        timeSec: -1,
        text: trimmed,
      });
    }
  }

  const syncedOnly = parsed.filter((l) => l.timeSec >= 0).sort((a, b) => a.timeSec - b.timeSec);
  if (syncedOnly.length > 0) return syncedOnly;
  return parsed;
}

export function getActiveLyricIndex(lines: LrcLyricLine[], currentTimeSec: number): number {
  let activeIdx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].timeSec < 0) return -1;
    if (lines[i].timeSec <= currentTimeSec + 0.1) {
      activeIdx = i;
    } else {
      break;
    }
  }
  return activeIdx;
}
