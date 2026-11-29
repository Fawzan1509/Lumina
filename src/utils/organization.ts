// Lumina Media Player — smart collections, tags, audio profiles & auto-organize utilities
import type {
  AccessibilityPreferences,
  DeviceAudioProfile,
  DeviceAudioProfileKind,
  LocalCoverCandidate,
  MediaItem,
  SmartCollectionRule,
  SubtitleStyleProfileId,
  SubtitleStyleState,
} from '../types/media';
import { DEFAULT_AUDIO_PROCESSING, DEFAULT_EQUALIZER, applyEqualizerPreset } from './vlcEffects';
import { isItemWatched, parseEpisodeFromFileNameOrPath } from './tvShows';

export const PRESET_USER_TAGS = ['Favorite', 'Family', 'Workout', 'Study', 'Weekend'] as const;

export const DEFAULT_SMART_COLLECTIONS: SmartCollectionRule[] = [
  { id: 'sc-favorites', name: 'Favorites & Tagged', tag: 'Favorite' },
  { id: 'sc-family', name: 'Family Watchlist', tag: 'Family' },
  { id: 'sc-workout', name: 'Workout Energy', tag: 'Workout' },
  { id: 'sc-study', name: 'Study Sessions', tag: 'Study' },
  { id: 'sc-recent-7d', name: 'Recently Added (7 Days)', recentDays: 7 },
  { id: 'sc-most-played', name: 'Most Played', minPlayCount: 2 },
  { id: 'sc-unwatched', name: 'Unwatched Queue', watchedStatus: 'unwatched' },
  { id: 'sc-short-clips', name: 'Under 15 Minutes', maxDurationMin: 15 },
];

export const DEFAULT_ACCESSIBILITY_PREFS: AccessibilityPreferences = {
  enabled: false,
  largeControls: false,
  highContrast: false,
  reducedMotion: false,
  enhancedFocusRings: true,
  subtitleProfile: 'default',
};

export function createDefaultDeviceAudioProfiles(): Record<
  DeviceAudioProfileKind,
  DeviceAudioProfile
> {
  return {
    speakers: {
      label: 'Desktop Speakers',
      volume: 1.0,
      equalizer: { ...DEFAULT_EQUALIZER },
      audioProcessing: { ...DEFAULT_AUDIO_PROCESSING },
    },
    headphones: {
      label: 'Wired Headphones',
      volume: 0.75,
      equalizer: applyEqualizerPreset('music', true),
      audioProcessing: { ...DEFAULT_AUDIO_PROCESSING, normalization: true },
    },
    bluetooth: {
      label: 'Bluetooth Audio',
      volume: 0.85,
      equalizer: applyEqualizerPreset('voice', true),
      audioProcessing: { ...DEFAULT_AUDIO_PROCESSING, visualizerEnabled: false },
    },
    hdmi: {
      label: 'HDMI / TV Output',
      volume: 1.0,
      equalizer: applyEqualizerPreset('cinema', true),
      audioProcessing: { ...DEFAULT_AUDIO_PROCESSING },
    },
  };
}

/**
 * Classifies a Web Audio MediaDeviceInfo label into one of Lumina's 4 device profile buckets.
 */
export function classifyAudioOutputDeviceLabel(label: string): DeviceAudioProfileKind {
  const lower = (label || '').toLowerCase();
  if (/bluetooth|airpods|buds|wf-|wh-|bose|beats|jabra|sony\s*le|hands-free/.test(lower)) {
    return 'bluetooth';
  }
  if (/hdmi|displayport|spdif|nvidia high definition|amd high definition|tv|monitor|projector/.test(lower)) {
    return 'hdmi';
  }
  if (/headphone|headset|earphone|earbud|dac|iem/.test(lower)) {
    return 'headphones';
  }
  return 'speakers';
}

export function resolveSubtitleStyleForProfile(
  base: SubtitleStyleState,
  profile: SubtitleStyleProfileId
): SubtitleStyleState {
  if (profile === 'bright-scene') {
    return {
      ...base,
      textColor: 'yellow',
      backgroundOpacity: Math.max(0.88, base.backgroundOpacity),
      fontSize: base.fontSize === 'sm' ? 'md' : base.fontSize,
    };
  }
  if (profile === 'high-contrast-box') {
    return {
      ...base,
      textColor: 'white',
      backgroundOpacity: 0.96,
      fontSize: 'lg',
    };
  }
  return base;
}

/**
 * Evaluates a local Smart Collection rule against all library items without modifying source media.
 */
export function evaluateSmartCollection(
  library: MediaItem[],
  rule: SmartCollectionRule,
  watchedThresholdPct = 90,
  nowMs = Date.now()
): MediaItem[] {
  return library.filter((item) => {
    if (rule.tag) {
      const targetTag = rule.tag.trim().toLowerCase();
      const itemTags = (item.tags ?? []).map((t) => t.toLowerCase());
      const matchesFav = targetTag === 'favorite' && Boolean(item.isFavorite);
      if (!itemTags.includes(targetTag) && !matchesFav) return false;
    }

    if (rule.watchedStatus && rule.watchedStatus !== 'any') {
      const watched = isItemWatched(item, watchedThresholdPct);
      const inProgress = !watched && item.resumePositionSec > 1;
      if (rule.watchedStatus === 'watched' && !watched) return false;
      if (rule.watchedStatus === 'unwatched' && (watched || inProgress)) return false;
      if (rule.watchedStatus === 'in-progress' && !inProgress) return false;
    }

    if (typeof rule.recentDays === 'number' && rule.recentDays > 0) {
      const cutoff = nowMs - rule.recentDays * 24 * 60 * 60 * 1000;
      if ((item.addedAt || 0) < cutoff) return false;
    }

    if (typeof rule.minPlayCount === 'number' && rule.minPlayCount > 0) {
      if ((item.playCount ?? 0) < rule.minPlayCount) return false;
    }

    if (rule.genre?.trim()) {
      if (!(item.genre || '').toLowerCase().includes(rule.genre.trim().toLowerCase())) {
        return false;
      }
    }

    const durationMin = (item.durationSec || 0) / 60;
    if (typeof rule.minDurationMin === 'number' && durationMin < rule.minDurationMin) {
      return false;
    }
    if (typeof rule.maxDurationMin === 'number' && durationMin > rule.maxDurationMin) {
      return false;
    }

    if (typeof rule.yearMin === 'number' && (!item.year || item.year < rule.yearMin)) {
      return false;
    }
    if (typeof rule.yearMax === 'number' && (!item.year || item.year > rule.yearMax)) {
      return false;
    }

    return true;
  });
}

export interface AutoOrganizeSuggestion {
  itemId: string;
  fileName: string;
  currentTitle: string;
  proposedPatch: Partial<
    Pick<
      MediaItem,
      | 'title'
      | 'year'
      | 'genre'
      | 'artworkUrl'
      | 'isTvEpisode'
      | 'showTitle'
      | 'seasonNumber'
      | 'episodeNumber'
      | 'episodeTitle'
      | 'tags'
    >
  >;
  reasons: string[];
}

/**
 * Computes metadata-only organization suggestions cleanly without ever modifying, renaming,
 * moving, or deleting source media files on disk. Explicit user approval is required to apply.
 */
export function buildAutoOrganizeSuggestions(
  library: MediaItem[],
  coverCandidates: LocalCoverCandidate[]
): AutoOrganizeSuggestion[] {
  const suggestions: AutoOrganizeSuggestion[] = [];

  for (const item of library) {
    const patch: AutoOrganizeSuggestion['proposedPatch'] = {};
    const reasons: string[] = [];

    // 1. Clean release/codec clutter from title
    const cleaned = item.title
      .replace(/\b(1080p|2160p|720p|480p|x264|x265|hevc|h264|bluray|webrip|web-dl|aac|flac|ac3)\b/gi, '')
      .replace(/[._]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned && cleaned !== item.title && cleaned.length >= 2) {
      patch.title = cleaned;
      reasons.push(`Clean title -> "${cleaned}"`);
    }

    // 2. Suggest TV grouping if video looks like an ungrouped episode
    if (item.kind === 'video' && item.isTvEpisode === undefined) {
      const tv = parseEpisodeFromFileNameOrPath(item.fileName, item.folderPath);
      if (tv.isTvEpisode) {
        patch.isTvEpisode = true;
        patch.showTitle = tv.showTitle;
        patch.seasonNumber = tv.seasonNumber;
        patch.episodeNumber = tv.episodeNumber;
        patch.episodeTitle = tv.episodeTitle;
        reasons.push(
          `Group TV episode -> ${tv.showTitle} S${String(tv.seasonNumber).padStart(2, '0')}E${String(tv.episodeNumber).padStart(2, '0')}`
        );
      }
    }

    // 3. Suggest local folder cover art if missing
    if (!item.artworkUrl && item.folderPath) {
      const folderNorm = item.folderPath.toLowerCase();
      const baseStem = item.fileName.replace(/\.[^.]+$/, '').toLowerCase();
      const matched =
        coverCandidates.find(
          (c) =>
            c.folderPath.toLowerCase() === folderNorm &&
            c.fileName.replace(/\.[^.]+$/, '').toLowerCase() === baseStem
        ) || coverCandidates.find((c) => c.folderPath.toLowerCase() === folderNorm);
      if (matched) {
        patch.artworkUrl = matched.url;
        reasons.push(`Attach local artwork (${matched.fileName})`);
      }
    }

    // 4. Suggest genre from folder name when missing
    if (!item.genre?.trim() && item.folderPath) {
      const segs = item.folderPath.split(/[\\/]/).filter(Boolean);
      const hint = segs.find((s) =>
        /^(documentary|documentaries|sci-fi|comedy|drama|ambient|classical|jazz|electronic|workout|study|rock|indie)$/i.test(
          s
        )
      );
      if (hint) {
        const nice = hint.charAt(0).toUpperCase() + hint.slice(1);
        patch.genre = nice;
        reasons.push(`Suggest genre "${nice}" from folder`);
      }
    }

    if (reasons.length > 0) {
      suggestions.push({
        itemId: item.id,
        fileName: item.fileName,
        currentTitle: item.title,
        proposedPatch: patch,
        reasons,
      });
    }
  }

  return suggestions;
}
