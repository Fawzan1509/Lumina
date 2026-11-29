// Lumina Media Player — smart playlists, duplicate finder & explorer folder buckets
import type { MediaItem } from '../types/media';
import { buildMediaDedupKey } from './libraryUtils';
import { isSpokenMediaItem } from './spokenMedia';

export type SmartPlaylistId =
  | 'smart-recent'
  | 'smart-most-played'
  | 'smart-never-played'
  | 'smart-long-tracks'
  | 'smart-favorites';

export interface SmartPlaylistDefinition {
  id: SmartPlaylistId;
  name: string;
  description: string;
  items: MediaItem[];
}

export const MOOD_PRESETS = ['Calm', 'Focus', 'Workout', 'Night Drive'] as const;

export function buildSmartPlaylists(library: MediaItem[]): SmartPlaylistDefinition[] {
  // Keep podcast & audiobook progress/history isolated from ordinary music mixes
  const mediaOnly = library.filter((i) => !isSpokenMediaItem(i));

  const recentlyAdded = [...mediaOnly]
    .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
    .slice(0, 12);

  const mostPlayed = [...mediaOnly]
    .filter((i) => (i.playCount ?? 0) > 0 || Boolean(i.lastPlayedAt))
    .sort(
      (a, b) =>
        (b.playCount ?? 1) - (a.playCount ?? 1) ||
        (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0)
    )
    .slice(0, 12);

  const neverPlayed = mediaOnly.filter(
    (i) => !(i.playCount && i.playCount > 0) && !i.lastPlayedAt && i.resumePositionSec < 1
  );

  const longTracks = mediaOnly
    .filter((i) => (i.durationSec || 0) >= 240)
    .sort((a, b) => (b.durationSec || 0) - (a.durationSec || 0));

  const favorites = mediaOnly.filter((i) => Boolean(i.isFavorite));

  return [
    {
      id: 'smart-recent',
      name: 'Recently Added',
      description: 'Newest movies and audio tracks scanned into Lumina',
      items: recentlyAdded,
    },
    {
      id: 'smart-most-played',
      name: 'Most Played',
      description: 'Your highest-rotation movies and songs',
      items: mostPlayed,
    },
    {
      id: 'smart-never-played',
      name: 'Never Played',
      description: 'Items sitting unplayed in your library',
      items: neverPlayed,
    },
    {
      id: 'smart-long-tracks',
      name: 'Long Tracks',
      description: 'Audio & cinema runs 4 minutes or longer',
      items: longTracks,
    },
    {
      id: 'smart-favorites',
      name: 'Favorites',
      description: 'Movies and music tracks marked with a heart',
      items: favorites,
    },
  ];
}

export interface DuplicateGroup {
  key: string;
  label: string;
  items: MediaItem[];
}

export function findLibraryDuplicates(library: MediaItem[]): DuplicateGroup[] {
  const byKey = new Map<string, MediaItem[]>();

  for (const item of library) {
    // Primary group by exact normalized filename+kind or path so cross-folder duplicates surface too
    const looseKey = `name:${item.kind}:${item.fileName.trim().toLowerCase()}`;
    const exactKey = buildMediaDedupKey({
      localFilePath: item.localFilePath,
      fileName: item.fileName,
      fileSizeBytes: item.fileSizeBytes,
      kind: item.kind,
    });
    const key = item.fileSizeBytes && item.fileSizeBytes > 0 ? exactKey : looseKey;
    const list = byKey.get(key) ?? [];
    list.push(item);
    byKey.set(key, list);
  }

  const groups: DuplicateGroup[] = [];
  for (const [key, items] of byKey.entries()) {
    if (items.length > 1) {
      groups.push({
        key,
        label: items[0].title || items[0].fileName,
        items: [...items].sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0)),
      });
    }
  }
  return groups;
}

/**
 * Remaps an old missing folder or drive prefix (e.g. `D:\Movies\...` -> `E:\Archive\Movies\...`)
 * so users can repair moved drives without losing watch history, bookmarks, or playlists.
 */
export function remapMissingFilePath(
  existingPath: string | undefined,
  oldPrefix: string,
  newPrefix: string
): string | undefined {
  if (!existingPath || !oldPrefix.trim() || !newPrefix.trim()) return existingPath;
  const normExisting = existingPath.replace(/\//g, '\\');
  const normOld = oldPrefix.replace(/\//g, '\\').replace(/\\+$/, '');
  const normNew = newPrefix.replace(/\//g, '\\').replace(/\\+$/, '');
  if (normExisting.toLowerCase().startsWith(normOld.toLowerCase())) {
    return `${normNew}${normExisting.slice(normOld.length)}`;
  }
  return existingPath;
}

export interface ExplorerFolderBucket {
  folderPath: string;
  folderName: string;
  items: MediaItem[];
}

export function buildExplorerFolderTree(items: MediaItem[]): ExplorerFolderBucket[] {
  const buckets = new Map<string, MediaItem[]>();
  for (const item of items) {
    let dir = 'Built-in / Root';
    if (item.localFilePath) {
      const idx = Math.max(item.localFilePath.lastIndexOf('\\'), item.localFilePath.lastIndexOf('/'));
      if (idx > 0) dir = item.localFilePath.slice(0, idx);
    } else if (item.folderPath) {
      dir = item.folderPath;
    }
    const existing = buckets.get(dir) ?? [];
    existing.push(item);
    buckets.set(dir, existing);
  }

  return Array.from(buckets.entries())
    .map(([folderPath, list]) => {
      const parts = folderPath.split(/[\\/]/).filter(Boolean);
      return {
        folderPath,
        folderName: parts[parts.length - 1] || folderPath,
        items: list,
      };
    })
    .sort((a, b) => a.folderPath.localeCompare(b.folderPath));
}
