import type {
  LocalCoverCandidate,
  MediaItem,
  MetadataAuditIssue,
  MissingFieldKind,
} from '../types/media';

export const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif']);

const PRIORITY_COVER_NAMES = [
  'cover',
  'folder',
  'poster',
  'front',
  'album',
  'artwork',
  'thumb',
  'fanart',
  'backdrop',
];

export function isImageFileName(fileName: string): boolean {
  const idx = fileName.lastIndexOf('.');
  if (idx < 0) return false;
  return IMAGE_EXTENSIONS.has(fileName.slice(idx + 1).toLowerCase());
}

function normalizeFolder(folder?: string): string {
  return (folder ?? '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').toLowerCase();
}

function stripExt(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim().toLowerCase();
}

/**
 * Scores a local image candidate against a media item based on folder proximity
 * and standard desktop cover-art filenames (cover.jpg, folder.jpg, poster.png, <file>.jpg).
 */
export function scoreCoverCandidate(
  item: Pick<MediaItem, 'fileName' | 'folderPath' | 'title' | 'album'>,
  candidate: LocalCoverCandidate
): number {
  const itemFolder = normalizeFolder(item.folderPath);
  const candFolder = normalizeFolder(candidate.folderPath);
  if (!itemFolder || !candFolder) return 0;

  const sameFolder = itemFolder === candFolder;
  const parentFolder =
    itemFolder.includes('/') &&
    itemFolder.slice(0, itemFolder.lastIndexOf('/')) === candFolder;

  if (!sameFolder && !parentFolder) return 0;

  let score = sameFolder ? 50 : 20;
  const candBase = stripExt(candidate.fileName);
  const mediaBase = stripExt(item.fileName);
  const titleBase = item.title.trim().toLowerCase();
  const albumBase = (item.album ?? '').trim().toLowerCase();

  if (candBase === mediaBase || candBase === `${mediaBase}-poster`) {
    score += 100;
  } else if (albumBase && candBase === albumBase) {
    score += 85;
  } else if (titleBase && candBase === titleBase) {
    score += 80;
  } else {
    const priorityIdx = PRIORITY_COVER_NAMES.findIndex(
      (name) => candBase === name || candBase.startsWith(`${name}-`) || candBase.startsWith(`${name}_`)
    );
    if (priorityIdx >= 0) {
      score += 70 - priorityIdx * 5;
    } else {
      score += 10;
    }
  }

  return score;
}

export function findBestLocalCover(
  item: Pick<MediaItem, 'fileName' | 'folderPath' | 'title' | 'album'>,
  candidates: LocalCoverCandidate[]
): LocalCoverCandidate | null {
  let best: LocalCoverCandidate | null = null;
  let bestScore = 0;

  for (const cand of candidates) {
    const score = scoreCoverCandidate(item, cand);
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}

export function detectMissingFields(item: MediaItem): MissingFieldKind[] {
  const missing: MissingFieldKind[] = [];

  if (!item.artworkUrl) {
    missing.push('artwork');
  }

  if (item.kind === 'audio') {
    if (!item.artist || item.artist.trim().toLowerCase() === 'unknown artist') {
      missing.push('artist');
    }
    if (!item.album || item.album.trim().toLowerCase() === 'single') {
      missing.push('album');
    }
  } else {
    if (!item.director || !item.director.trim()) {
      missing.push('director');
    }
  }

  if (!item.year) {
    missing.push('year');
  }

  if (!item.genre || !item.genre.trim()) {
    missing.push('genre');
  }

  return missing;
}

export function auditLibraryItems(
  items: MediaItem[],
  coverCandidates: LocalCoverCandidate[]
): {
  issues: MetadataAuditIssue[];
  autoMatchedArtwork: Record<string, { url: string; fileName: string }>;
} {
  const issues: MetadataAuditIssue[] = [];
  const autoMatchedArtwork: Record<string, { url: string; fileName: string }> = {};

  for (const item of items) {
    let resolvedArtworkUrl = item.artworkUrl;
    let matchedCover: LocalCoverCandidate | null = null;

    if (!resolvedArtworkUrl && coverCandidates.length > 0) {
      matchedCover = findBestLocalCover(item, coverCandidates);
      if (matchedCover) {
        resolvedArtworkUrl = matchedCover.url;
        autoMatchedArtwork[item.id] = {
          url: matchedCover.url,
          fileName: matchedCover.fileName,
        };
      }
    }

    const effectiveItem: MediaItem = resolvedArtworkUrl
      ? { ...item, artworkUrl: resolvedArtworkUrl }
      : item;

    const missingFields = detectMissingFields(effectiveItem);
    if (missingFields.length > 0) {
      issues.push({
        itemId: item.id,
        missingFields,
        suggestedCoverUrl: matchedCover?.url,
        suggestedCoverFileName: matchedCover?.fileName,
      });
    }
  }

  return { issues, autoMatchedArtwork };
}

export interface ParsedExternalMetadata {
  title?: string;
  artist?: string;
  album?: string;
  director?: string;
  year?: number;
  genre?: string;
  artworkUrl?: string;
}

/**
 * Validates external artwork URLs strictly: allows https:, blob:, data:image/, or local / paths,
 * blocking insecure http:, javascript:, vbscript:, or unsafe data payloads.
 */
export function isSafeArtworkUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  if (trimmed.startsWith('./') && !trimmed.includes('..')) return true;
  if (trimmed.startsWith('blob:')) return true;
  if (trimmed.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractXmlTag(xml: string, tagName: string): string | undefined {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)</${tagName}>`, 'i');
  const match = xml.match(re);
  if (!match) return undefined;
  return (
    decodeXmlEntities(
      match[1]
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/<[^>]*>/g, '')
        .trim()
    ) || undefined
  );
}

/**
 * Parses local sidecar metadata files (.json or Kodi/Jellyfin-style .nfo XML).
 */
export function parseMetadataSidecar(
  content: string,
  fileName: string
): ParsedExternalMetadata | null {
  const trimmed = content.trim();
  if (!trimmed) return null;

  const isJson = fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('{');
  if (isJson) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const yearNum = Number(parsed.year);
      const rawArt =
        typeof parsed.artworkUrl === 'string'
          ? parsed.artworkUrl
          : typeof parsed.poster === 'string'
          ? parsed.poster
          : typeof parsed.cover === 'string'
          ? parsed.cover
          : undefined;

      return {
        title: typeof parsed.title === 'string' ? parsed.title.trim() : undefined,
        artist: typeof parsed.artist === 'string' ? parsed.artist.trim() : undefined,
        album: typeof parsed.album === 'string' ? parsed.album.trim() : undefined,
        director: typeof parsed.director === 'string' ? parsed.director.trim() : undefined,
        genre: typeof parsed.genre === 'string' ? parsed.genre.trim() : undefined,
        year: Number.isInteger(yearNum) && yearNum >= 1900 && yearNum <= 2100 ? yearNum : undefined,
        artworkUrl: rawArt && isSafeArtworkUrl(rawArt) ? rawArt.trim() : undefined,
      };
    } catch {
      return null;
    }
  }

  // XML / Kodi .nfo format
  const title = extractXmlTag(trimmed, 'title');
  const artist = extractXmlTag(trimmed, 'artist');
  const album = extractXmlTag(trimmed, 'album');
  const director = extractXmlTag(trimmed, 'director');
  const genre = extractXmlTag(trimmed, 'genre');
  const yearRaw = extractXmlTag(trimmed, 'year');
  const thumbRaw = extractXmlTag(trimmed, 'thumb') || extractXmlTag(trimmed, 'poster');

  const yearNum = yearRaw ? Number(yearRaw.slice(0, 4)) : NaN;
  const result: ParsedExternalMetadata = {
    title,
    artist,
    album,
    director,
    genre,
    year: Number.isInteger(yearNum) && yearNum >= 1900 && yearNum <= 2100 ? yearNum : undefined,
    artworkUrl: thumbRaw && isSafeArtworkUrl(thumbRaw) ? thumbRaw : undefined,
  };

  const hasAny = Object.values(result).some((v) => v !== undefined);
  return hasAny ? result : null;
}

export function formatMissingFieldLabel(field: MissingFieldKind): string {
  switch (field) {
    case 'artwork':
      return 'Artwork';
    case 'artist':
      return 'Artist';
    case 'album':
      return 'Album';
    case 'director':
      return 'Director';
    case 'year':
      return 'Year';
    case 'genre':
      return 'Genre';
  }
}
