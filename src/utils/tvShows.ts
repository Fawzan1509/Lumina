// Lumina Media Player — TV show episode parsing & season grouping utilities
import type { MediaItem } from '../types/media';

export interface ParsedTvEpisodeMeta {
  isTvEpisode: boolean;
  showTitle: string;
  seasonNumber: number;
  episodeNumber: number;
  episodeTitle: string;
  metadataComplete: boolean;
}

export interface TvSeasonGroup {
  seasonNumber: number;
  label: string;
  episodes: MediaItem[];
  watchedCount: number;
  totalCount: number;
}

export interface TvShowGroup {
  showKey: string;
  showTitle: string;
  artworkUrl?: string;
  seasons: TvSeasonGroup[];
  episodeCount: number;
  watchedCount: number;
  incompleteCount: number;
}

function cleanDisplayTokens(raw: string): string {
  return raw
    .replace(/\[[^\]]*]/g, ' ')
    .replace(/[_.-]+/g, ' ')
    .replace(/\b(1080p|2160p|720p|480p|4k|x264|x265|hevc|h264|bluray|webrip|web-dl|aac|ac3|dts)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSeasonFolderName(segment: string): number | null {
  const m = segment.trim().match(/^(?:season|series|s)\s*0*(\d{1,3})$/i);
  if (!m) return null;
  const num = Number(m[1]);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

/**
 * Parses show title, season number, episode number, and episode title from filenames and folder paths.
 * Gracefully marks missing/ambiguous metadata with `metadataComplete: false`.
 */
export function parseEpisodeFromFileNameOrPath(
  fileName: string,
  folderPath?: string
): ParsedTvEpisodeMeta {
  const stem = fileName.replace(/\.[^.]+$/, '');

  // Pattern 1: S01E02 or s1e2 (with optional multi-word show title before & episode title after)
  const sxeMatch = stem.match(/^(.+?)[.\s_-]*[sS](\d{1,3})[eE](\d{1,4})(?:[.\s_-]+(.*))?$/);
  if (sxeMatch) {
    const showTitle = cleanDisplayTokens(sxeMatch[1]) || 'Untitled Show';
    const seasonNumber = Number(sxeMatch[2]);
    const episodeNumber = Number(sxeMatch[3]);
    const episodeTitle =
      cleanDisplayTokens(sxeMatch[4] || '') || `Episode ${episodeNumber}`;
    return {
      isTvEpisode: true,
      showTitle,
      seasonNumber,
      episodeNumber,
      episodeTitle,
      metadataComplete: showTitle !== 'Untitled Show',
    };
  }

  // Pattern 2: Leading S01E02 without show prefix -> infer show/season from folder path
  const leadSxe = stem.match(/^[sS](\d{1,3})[eE](\d{1,4})(?:[.\s_-]+(.*))?$/);
  if (leadSxe) {
    const folderSegs = (folderPath || '').split(/[\\/]/).filter(Boolean);
    const nonSeasonSegs = folderSegs.filter((s) => isSeasonFolderName(s) === null);
    const showFromFolder = cleanDisplayTokens(nonSeasonSegs[nonSeasonSegs.length - 1] || '');
    const seasonNumber = Number(leadSxe[1]);
    const episodeNumber = Number(leadSxe[2]);
    const episodeTitle =
      cleanDisplayTokens(leadSxe[3] || '') || `Episode ${episodeNumber}`;
    return {
      isTvEpisode: true,
      showTitle: showFromFolder || 'Needs Show Title',
      seasonNumber,
      episodeNumber,
      episodeTitle,
      metadataComplete: Boolean(showFromFolder),
    };
  }

  // Pattern 3: 1x05 / 02x12
  const xMatch = stem.match(/^(.+?)[.\s_-]+(\d{1,2})x(\d{1,3})(?:[.\s_-]+(.*))?$/i);
  if (xMatch) {
    const showTitle = cleanDisplayTokens(xMatch[1]) || 'Needs Show Title';
    const seasonNumber = Number(xMatch[2]);
    const episodeNumber = Number(xMatch[3]);
    const episodeTitle =
      cleanDisplayTokens(xMatch[4] || '') || `Episode ${episodeNumber}`;
    return {
      isTvEpisode: true,
      showTitle,
      seasonNumber,
      episodeNumber,
      episodeTitle,
      metadataComplete: showTitle !== 'Needs Show Title',
    };
  }

  // Pattern 4: Season folder context (e.g. `Breaking Show/Season 2/04 - Pilot.mp4` or `Episode 04`)
  const folderSegs = (folderPath || '').split(/[\\/]/).filter(Boolean);
  const seasonFromFolder = folderSegs.map(isSeasonFolderName).find((n) => n !== null);
  const epToken = stem.match(/(?:^|\b)(?:ep(?:isode)?\.?\s*)(\d{1,3})(?:[.\s_-]+(.*))?$/i);
  if (seasonFromFolder !== undefined && seasonFromFolder !== null) {
    const showSegs = folderSegs.filter((s) => isSeasonFolderName(s) === null);
    const showTitle = cleanDisplayTokens(showSegs[showSegs.length - 1] || '') || 'Needs Show Title';
    const leadNum = stem.match(/^(\d{1,3})(?:[.\s_-]+(.*))?$/);
    const episodeNumber = epToken
      ? Number(epToken[1])
      : leadNum
      ? Number(leadNum[1])
      : 0;
    const episodeTitle =
      cleanDisplayTokens((epToken?.[2] || leadNum?.[2] || stem)) ||
      (episodeNumber > 0 ? `Episode ${episodeNumber}` : stem);
    return {
      isTvEpisode: true,
      showTitle,
      seasonNumber: seasonFromFolder,
      episodeNumber: Math.max(1, episodeNumber || 1),
      episodeTitle,
      metadataComplete: episodeNumber > 0 && showTitle !== 'Needs Show Title',
    };
  }

  // Pattern 5: Explicit "Episode 03" in filename without season number
  const standaloneEp = stem.match(/^(.+?)[.\s_-]+(?:ep(?:isode)?\.?\s*)(\d{1,3})(?:[.\s_-]+(.*))?$/i);
  if (standaloneEp) {
    const showTitle = cleanDisplayTokens(standaloneEp[1]) || 'Needs Show Title';
    const episodeNumber = Number(standaloneEp[2]);
    const episodeTitle =
      cleanDisplayTokens(standaloneEp[3] || '') || `Episode ${episodeNumber}`;
    return {
      isTvEpisode: true,
      showTitle,
      seasonNumber: 1,
      episodeNumber,
      episodeTitle,
      metadataComplete: showTitle !== 'Needs Show Title',
    };
  }

  return {
    isTvEpisode: false,
    showTitle: '',
    seasonNumber: 1,
    episodeNumber: 1,
    episodeTitle: cleanDisplayTokens(stem) || fileName,
    metadataComplete: false,
  };
}

export function isItemWatched(item: MediaItem, watchedThresholdPct = 90): boolean {
  if (item.manualWatched !== undefined) return item.manualWatched;
  if (!item.durationSec || item.durationSec <= 0) return false;
  return (item.resumePositionSec / item.durationSec) * 100 >= watchedThresholdPct;
}

export function isTvEpisodeItem(item: MediaItem): boolean {
  if (item.kind !== 'video') return false;
  if (item.isTvEpisode === false) return false;
  if (item.isTvEpisode === true || Boolean(item.showTitle?.trim())) return true;
  return parseEpisodeFromFileNameOrPath(item.fileName, item.folderPath).isTvEpisode;
}

export function getResolvedEpisodeMeta(item: MediaItem): ParsedTvEpisodeMeta {
  const parsed = parseEpisodeFromFileNameOrPath(item.fileName, item.folderPath);
  const showTitle = item.showTitle?.trim() || parsed.showTitle || 'Needs Show Title';
  const seasonNumber =
    typeof item.seasonNumber === 'number' && Number.isFinite(item.seasonNumber) && item.seasonNumber >= 0
      ? item.seasonNumber
      : parsed.seasonNumber || 1;
  const episodeNumber =
    typeof item.episodeNumber === 'number' && Number.isFinite(item.episodeNumber) && item.episodeNumber > 0
      ? item.episodeNumber
      : parsed.episodeNumber || 1;
  const episodeTitle =
    item.episodeTitle?.trim() || parsed.episodeTitle || item.title || item.fileName;
  const metadataComplete =
    Boolean(showTitle && showTitle !== 'Needs Show Title') &&
    seasonNumber >= 0 &&
    episodeNumber > 0;
  return {
    isTvEpisode: true,
    showTitle,
    seasonNumber,
    episodeNumber,
    episodeTitle,
    metadataComplete,
  };
}

export function groupTvShows(
  library: MediaItem[],
  watchedThresholdPct = 90
): TvShowGroup[] {
  const episodes = library.filter(isTvEpisodeItem);
  const showMap = new Map<string, { title: string; artworkUrl?: string; items: MediaItem[] }>();

  for (const ep of episodes) {
    const meta = getResolvedEpisodeMeta(ep);
    const key = meta.showTitle.toLowerCase();
    const bucket = showMap.get(key) ?? {
      title: meta.showTitle,
      artworkUrl: ep.artworkUrl,
      items: [],
    };
    if (!bucket.artworkUrl && ep.artworkUrl) {
      bucket.artworkUrl = ep.artworkUrl;
    }
    bucket.items.push(ep);
    showMap.set(key, bucket);
  }

  const shows: TvShowGroup[] = [];
  for (const [showKey, bucket] of showMap.entries()) {
    const seasonMap = new Map<number, MediaItem[]>();
    let incompleteCount = 0;

    for (const ep of bucket.items) {
      const meta = getResolvedEpisodeMeta(ep);
      if (!meta.metadataComplete) incompleteCount += 1;
      const list = seasonMap.get(meta.seasonNumber) ?? [];
      list.push(ep);
      seasonMap.set(meta.seasonNumber, list);
    }

    const seasons: TvSeasonGroup[] = Array.from(seasonMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([seasonNumber, eps]) => {
        const sortedEps = [...eps].sort((a, b) => {
          const ma = getResolvedEpisodeMeta(a);
          const mb = getResolvedEpisodeMeta(b);
          return (
            ma.episodeNumber - mb.episodeNumber ||
            ma.episodeTitle.localeCompare(mb.episodeTitle)
          );
        });
        const watchedCount = sortedEps.filter((e) =>
          isItemWatched(e, watchedThresholdPct)
        ).length;
        return {
          seasonNumber,
          label: seasonNumber === 0 ? 'Specials' : `Season ${seasonNumber}`,
          episodes: sortedEps,
          watchedCount,
          totalCount: sortedEps.length,
        };
      });

    const watchedCount = seasons.reduce((acc, s) => acc + s.watchedCount, 0);
    const episodeCount = seasons.reduce((acc, s) => acc + s.totalCount, 0);
    shows.push({
      showKey,
      showTitle: bucket.title,
      artworkUrl: bucket.artworkUrl,
      seasons,
      episodeCount,
      watchedCount,
      incompleteCount,
    });
  }

  return shows.sort((a, b) => a.showTitle.localeCompare(b.showTitle));
}

export function findNextEpisode(
  library: MediaItem[],
  currentEpisode: MediaItem | null
): MediaItem | null {
  if (!currentEpisode || !isTvEpisodeItem(currentEpisode)) return null;
  const currentMeta = getResolvedEpisodeMeta(currentEpisode);
  const shows = groupTvShows(library);
  const show = shows.find((s) => s.showKey === currentMeta.showTitle.toLowerCase());
  if (!show) return null;

  const flatEpisodes = show.seasons.flatMap((s) => s.episodes);
  const idx = flatEpisodes.findIndex((e) => e.id === currentEpisode.id);
  if (idx >= 0 && idx + 1 < flatEpisodes.length) {
    return flatEpisodes[idx + 1];
  }
  return null;
}
