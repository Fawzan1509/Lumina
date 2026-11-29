import type {
  LibrarySortField,
  MediaItem,
  MediaKind,
  SortDirection,
} from '../types/media';

export const VIDEO_EXTENSIONS = new Set([
  'mp4',
  'm4v',
  'mkv',
  'webm',
  'mov',
  'avi',
  'ogv',
  'mpg',
  'mpeg',
  'ts',
  'flv',
]);

export const AUDIO_EXTENSIONS = new Set([
  'mp3',
  'flac',
  'm4a',
  'aac',
  'wav',
  'ogg',
  'opus',
  'aiff',
  'wma',
]);

export function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase() : '';
}

export function classifyMediaFile(
  fileName: string,
  mimeType?: string
): MediaKind | null {
  const ext = getFileExtension(fileName);
  if (VIDEO_EXTENSIONS.has(ext)) return 'video';
  if (AUDIO_EXTENSIONS.has(ext)) return 'audio';
  if (mimeType?.startsWith('video/')) return 'video';
  if (mimeType?.startsWith('audio/')) return 'audio';
  return null;
}

export interface ParsedFileMetadata {
  title: string;
  artist?: string;
  album?: string;
  year?: number;
}

/**
 * Extracts clean title, artist, album, and year heuristics from local filenames
 * and optional relative folder paths (e.g., "Artist/Album/01 - Track.mp3" or "Movie Name (2023).mp4").
 */
export function parseMetadataFromFileName(
  fileName: string,
  folderPath?: string,
  kind: MediaKind = 'video'
): ParsedFileMetadata {
  const baseName = fileName.replace(/\.[^.]+$/, '').trim();
  let cleaned = baseName
    .replace(/[._]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Extract trailing or bracketed year like (2024) or [2021]
  let year: number | undefined;
  const yearMatch = cleaned.match(/[([]((?:19|20)\d{2})[)\]]/);
  if (yearMatch) {
    year = Number(yearMatch[1]);
    cleaned = cleaned.replace(yearMatch[0], '').replace(/\s+/g, ' ').trim();
  }

  // Strip common leading track numbers like "01 - " or "02. "
  cleaned = cleaned.replace(/^\d{1,3}\s*[-–.]\s*/, '').trim();

  let artist: string | undefined;
  let album: string | undefined;
  let title = cleaned || baseName || 'Untitled Media';

  if (kind === 'audio') {
    const dashParts = cleaned.split(/\s+[-–]\s+/);
    if (dashParts.length >= 2) {
      artist = dashParts[0].trim();
      title = dashParts.slice(1).join(' - ').trim() || title;
    }

    if (folderPath) {
      const segments = folderPath
        .split('/')
        .map((s) => s.trim())
        .filter(Boolean);
      if (segments.length >= 2) {
        if (!artist) artist = segments[segments.length - 2];
        album = segments[segments.length - 1];
      } else if (segments.length === 1) {
        album = segments[0];
      }
    }
  }

  return {
    title,
    artist,
    album,
    year,
  };
}

export interface Id3Metadata {
  title?: string;
  artist?: string;
  album?: string;
  year?: number;
  artworkDataUrl?: string;
}

function decodeId3Text(bytes: Uint8Array, encoding: number): string {
  if (bytes.length === 0) return '';
  try {
    if (encoding === 0) {
      return new TextDecoder('iso-8859-1').decode(bytes).replace(/\0+$/, '').trim();
    }
    if (encoding === 1) {
      return new TextDecoder('utf-16').decode(bytes).replace(/\0+$/, '').trim();
    }
    if (encoding === 2) {
      return new TextDecoder('utf-16be').decode(bytes).replace(/\0+$/, '').trim();
    }
    return new TextDecoder('utf-8').decode(bytes).replace(/\0+$/, '').trim();
  } catch {
    return '';
  }
}

/**
 * Lightweight, bounds-checked ID3v2.3 / ID3v2.4 parser for local MP3 files.
 * Extracts title (TIT2), artist (TPE1), album (TALB), and year (TYER/TDRC).
 */
export function parseId3v2Header(buffer: ArrayBuffer): Id3Metadata {
  const result: Id3Metadata = {};
  const view = new Uint8Array(buffer);
  if (view.length < 10) return result;

  // Check "ID3" magic bytes
  if (view[0] !== 0x49 || view[1] !== 0x44 || view[2] !== 0x33) {
    return result;
  }

  const versionMajor = view[3];
  if (versionMajor !== 3 && versionMajor !== 4) return result;

  // Synchsafe 28-bit tag size
  const tagSize =
    ((view[6] & 0x7f) << 21) |
    ((view[7] & 0x7f) << 14) |
    ((view[8] & 0x7f) << 7) |
    (view[9] & 0x7f);

  const limit = Math.min(view.length, 10 + tagSize);
  let offset = 10;

  while (offset + 10 <= limit) {
    const frameId = String.fromCharCode(
      view[offset],
      view[offset + 1],
      view[offset + 2],
      view[offset + 3]
    );
    if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

    const frameSize =
      versionMajor === 4
        ? ((view[offset + 4] & 0x7f) << 21) |
          ((view[offset + 5] & 0x7f) << 14) |
          ((view[offset + 6] & 0x7f) << 7) |
          (view[offset + 7] & 0x7f)
        : (view[offset + 4] << 24) |
          (view[offset + 5] << 16) |
          (view[offset + 6] << 8) |
          view[offset + 7];

    offset += 10;
    if (frameSize <= 0 || offset + frameSize > limit) break;

    const frameBytes = view.subarray(offset, offset + frameSize);
    if (frameId === 'TIT2' || frameId === 'TPE1' || frameId === 'TALB' || frameId === 'TYER' || frameId === 'TDRC') {
      const encoding = frameBytes[0];
      const text = decodeId3Text(frameBytes.subarray(1), encoding);
      if (text) {
        if (frameId === 'TIT2') result.title = text;
        if (frameId === 'TPE1') result.artist = text;
        if (frameId === 'TALB') result.album = text;
        if (frameId === 'TYER' || frameId === 'TDRC') {
          const yr = Number(text.slice(0, 4));
          if (Number.isInteger(yr) && yr >= 1900 && yr <= 2100) {
            result.year = yr;
          }
        }
      }
    }

    offset += frameSize;
  }

  return result;
}

export function filterAndSortMedia(
  items: MediaItem[],
  kind: MediaKind,
  query: string,
  sortField: LibrarySortField,
  sortDirection: SortDirection
): MediaItem[] {
  const normalizedQuery = query.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (item.kind !== kind) return false;
    if (!normalizedQuery) return true;
    const haystack = [
      item.title,
      item.artist ?? '',
      item.album ?? '',
      item.director ?? '',
      item.genre ?? '',
      item.fileName,
      item.year ? String(item.year) : '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });

  const dir = sortDirection === 'asc' ? 1 : -1;

  return [...filtered].sort((a, b) => {
    switch (sortField) {
      case 'title':
        return a.title.localeCompare(b.title) * dir;
      case 'artist':
        return (a.artist ?? 'zzz').localeCompare(b.artist ?? 'zzz') * dir;
      case 'duration':
        return (a.durationSec - b.durationSec) * dir;
      case 'year':
        return ((a.year ?? 0) - (b.year ?? 0)) * dir;
      case 'addedAt':
      default:
        return (a.addedAt - b.addedAt) * dir;
    }
  });
}

/**
 * Computes a clean resume position to persist:
 * - Returns 0 if near the beginning (< 2s) or finished (>= 95% of duration).
 */
export function computeStoredResumePosition(
  currentTimeSec: number,
  durationSec: number
): number {
  if (!Number.isFinite(currentTimeSec) || !Number.isFinite(durationSec) || durationSec <= 0) {
    return 0;
  }
  if (currentTimeSec < 2) return 0;
  if (currentTimeSec / durationSec >= 0.95) return 0;
  return Math.round(currentTimeSec * 10) / 10;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Produces a stable normalized key for duplicate detection during folder/file imports.
 * Prefers exact normalized local disk path when available, falling back to name+size.
 */
export function buildMediaDedupKey(input: {
  localFilePath?: string;
  fileName: string;
  fileSizeBytes?: number;
  kind?: MediaKind;
}): string {
  if (input.localFilePath && input.localFilePath.trim()) {
    return `path:${input.localFilePath.trim().replace(/\//g, '\\').toLowerCase()}`;
  }
  const normalizedName = input.fileName.trim().toLowerCase();
  const sizePart =
    typeof input.fileSizeBytes === 'number' && input.fileSizeBytes > 0
      ? String(input.fileSizeBytes)
      : 'unknown';
  const kindPart = input.kind ?? 'media';
  return `file:${kindPart}:${normalizedName}:${sizePart}`;
}

export function deduplicateMediaCandidates<
  T extends {
    localFilePath?: string;
    fileName: string;
    fileSizeBytes?: number;
    kind?: MediaKind;
  },
>(candidates: T[], existingLibrary: MediaItem[]): { unique: T[]; duplicateCount: number } {
  const seenKeys = new Set<string>();
  for (const existing of existingLibrary) {
    seenKeys.add(
      buildMediaDedupKey({
        localFilePath: existing.localFilePath,
        fileName: existing.fileName,
        fileSizeBytes: existing.fileSizeBytes,
        kind: existing.kind,
      })
    );
  }

  const unique: T[] = [];
  let duplicateCount = 0;

  for (const candidate of candidates) {
    const key = buildMediaDedupKey(candidate);
    if (seenKeys.has(key)) {
      duplicateCount += 1;
      continue;
    }
    seenKeys.add(key);
    unique.push(candidate);
  }

  return { unique, duplicateCount };
}

/**
 * Videos with active watch progress (resumePositionSec >= 2s), ordered most recently played first.
 */
export function getContinueWatchingItems(library: MediaItem[], limit = 8): MediaItem[] {
  return [...library]
    .filter(
      (item) =>
        item.kind === 'video' &&
        (item.resumePositionSec ?? 0) >= 2 &&
        (item.durationSec <= 0 || item.resumePositionSec / item.durationSec < 0.95)
    )
    .sort((a, b) => (b.lastPlayedAt ?? b.addedAt) - (a.lastPlayedAt ?? a.addedAt))
    .slice(0, limit);
}

/**
 * Recently played items across all library or filtered by media kind, ordered newest playback first.
 */
export function getRecentlyPlayedItems(
  library: MediaItem[],
  kind?: MediaKind,
  limit = 10
): MediaItem[] {
  return [...library]
    .filter((item) => {
      if (kind && item.kind !== kind) return false;
      return Boolean(item.lastPlayedAt && item.lastPlayedAt > 0);
    })
    .sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0))
    .slice(0, limit);
}
