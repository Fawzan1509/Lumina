// Lumina Media Player — auto-backup snapshot utilities
import type {
  LuminaAutoBackupMeta,
  LuminaAutoBackupPayload,
  MediaFolder,
  MediaItem,
  Playlist,
  UserPreferences,
} from '../types/media';

export const AUTO_BACKUP_STORAGE_KEY = 'lumina.auto_backups.v1';
export const MAX_AUTO_BACKUPS = 5;

export interface StoredLocalBackupEntry {
  meta: LuminaAutoBackupMeta;
  payload: LuminaAutoBackupPayload;
}

export function createAutoBackupSnapshot(params: {
  appVersion: string;
  reason: string;
  preferences: UserPreferences;
  library: MediaItem[];
  playlists: Playlist[];
  folders: MediaFolder[];
  createdAt?: number;
  source?: 'browser' | 'desktop';
}): StoredLocalBackupEntry {
  const createdAt = params.createdAt ?? Date.now();
  const id = `bkp-${createdAt}-${Math.random().toString(36).slice(2, 7)}`;

  // Keep only non-sample or modified user library metadata cleanly serialized (strip ephemeral object URLs)
  const sanitizedLibrary = params.library.map((item) => ({
    ...item,
    sourceUrl: item.isSample ? item.sourceUrl : undefined,
    artworkUrl: item.artworkUrl?.startsWith('blob:') ? undefined : item.artworkUrl,
  }));

  const payload: LuminaAutoBackupPayload = {
    schemaVersion: 2,
    appVersion: params.appVersion,
    createdAt,
    reason: params.reason,
    preferences: params.preferences,
    library: sanitizedLibrary,
    playlists: params.playlists,
    folders: params.folders,
  };

  const resumeTrackedCount = sanitizedLibrary.filter(
    (item) => (item.resumePositionSec ?? 0) > 0 || Boolean(item.lastPlayedAt)
  ).length;

  const meta: LuminaAutoBackupMeta = {
    id,
    createdAt,
    reason: params.reason,
    itemCount: sanitizedLibrary.length,
    playlistCount: params.playlists.length,
    folderCount: params.folders.length,
    resumeTrackedCount,
    source: params.source ?? 'browser',
  };

  return { meta, payload };
}

/**
 * Generates a deterministic fingerprint so unchanged state does not flood rotating slots.
 */
export function computeBackupStateSignature(params: {
  preferences: UserPreferences;
  library: MediaItem[];
  playlists: Playlist[];
  folders: MediaFolder[];
}): string {
  const resumeMap = params.library.map((item) => ({
    id: item.id,
    r: Math.round((item.resumePositionSec ?? 0) * 10) / 10,
    lp: item.lastPlayedAt ?? 0,
  }));
  return JSON.stringify({
    p: params.preferences,
    libLen: params.library.length,
    res: resumeMap,
    pl: params.playlists.map((p) => [p.id, p.name, p.itemIds]),
    f: params.folders.map((f) => [f.id, f.name, f.kind]),
  });
}

export function loadLocalBackupHistory(): StoredLocalBackupEntry[] {
  try {
    const raw = window.localStorage.getItem(AUTO_BACKUP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredLocalBackupEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry) =>
        entry &&
        typeof entry === 'object' &&
        entry.meta &&
        entry.payload &&
        entry.payload.schemaVersion === 2
    );
  } catch {
    return [];
  }
}

export function appendLocalBackupEntry(
  entry: StoredLocalBackupEntry,
  existing: StoredLocalBackupEntry[] = loadLocalBackupHistory(),
  maxEntries: number = MAX_AUTO_BACKUPS
): StoredLocalBackupEntry[] {
  const next = [entry, ...existing.filter((item) => item.meta.id !== entry.meta.id)].slice(
    0,
    Math.max(1, maxEntries)
  );
  try {
    window.localStorage.setItem(AUTO_BACKUP_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Fallback: retain only latest snapshot if localStorage quota is tight
    try {
      window.localStorage.setItem(AUTO_BACKUP_STORAGE_KEY, JSON.stringify([entry]));
      return [entry];
    } catch {
      // Ignore quota errors cleanly
    }
  }
  return next;
}

export function isValidAutoBackupPayload(raw: unknown): raw is LuminaAutoBackupPayload {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<LuminaAutoBackupPayload>;
  return (
    candidate.schemaVersion === 2 &&
    typeof candidate.createdAt === 'number' &&
    Boolean(candidate.preferences) &&
    Array.isArray(candidate.library) &&
    Array.isArray(candidate.playlists) &&
    Array.isArray(candidate.folders)
  );
}
