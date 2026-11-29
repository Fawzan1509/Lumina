// Lumina Media Player — TV shows & seasons view
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Edit3,
  FilePlus2,
  FolderPlus,
  Play,
  SkipForward,
  Tv,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { MediaItem } from '../types/media';
import { formatTime } from '../utils/libraryUtils';
import {
  getResolvedEpisodeMeta,
  groupTvShows,
  isItemWatched,
  isTvEpisodeItem,
} from '../utils/tvShows';
import { MediaArtwork } from './MediaArtwork';

interface TvShowsViewProps {
  library: MediaItem[];
  watchedThresholdPct: number;
  activeItemId: string | null;
  onPlayEpisode: (episode: MediaItem, seasonQueueIds: string[]) => void;
  onUpdateEpisodeMeta: (
    itemId: string,
    patch: Partial<
      Pick<
        MediaItem,
        'isTvEpisode' | 'showTitle' | 'seasonNumber' | 'episodeNumber' | 'episodeTitle' | 'manualWatched'
      >
    >
  ) => void;
  onMarkSeasonWatched: (episodeIds: string[], watched: boolean) => void;
  onAddFiles: () => void;
  onAddFolder: () => void;
}

export function TvShowsView({
  library,
  watchedThresholdPct,
  activeItemId,
  onPlayEpisode,
  onUpdateEpisodeMeta,
  onMarkSeasonWatched,
  onAddFiles,
  onAddFolder,
}: TvShowsViewProps) {
  const shows = useMemo(
    () => groupTvShows(library, watchedThresholdPct),
    [library, watchedThresholdPct]
  );

  const nonTvVideos = useMemo(
    () => library.filter((m) => m.kind === 'video' && !isTvEpisodeItem(m)),
    [library]
  );

  const [selectedShowKey, setSelectedShowKey] = useState<string | null>(null);
  const [selectedSeasonNum, setSelectedSeasonNum] = useState<number | null>(null);
  const [editingEpId, setEditingEpId] = useState<string | null>(null);
  const [draftShow, setDraftShow] = useState('');
  const [draftSeason, setDraftSeason] = useState('1');
  const [draftEpNum, setDraftEpNum] = useState('1');
  const [draftEpTitle, setDraftEpTitle] = useState('');
  const [promoteVideoId, setPromoteVideoId] = useState('');

  const activeShow = useMemo(
    () => shows.find((s) => s.showKey === selectedShowKey) ?? null,
    [shows, selectedShowKey]
  );

  const activeSeason = useMemo(() => {
    if (!activeShow) return null;
    if (selectedSeasonNum !== null) {
      const found = activeShow.seasons.find((s) => s.seasonNumber === selectedSeasonNum);
      if (found) return found;
    }
    return activeShow.seasons[0] ?? null;
  }, [activeShow, selectedSeasonNum]);

  const startEdit = (ep: MediaItem) => {
    const meta = getResolvedEpisodeMeta(ep);
    setEditingEpId(ep.id);
    setDraftShow(meta.showTitle);
    setDraftSeason(String(meta.seasonNumber));
    setDraftEpNum(String(meta.episodeNumber));
    setDraftEpTitle(meta.episodeTitle);
  };

  const saveEdit = (epId: string) => {
    const season = Math.max(0, Number.parseInt(draftSeason, 10) || 1);
    const episode = Math.max(1, Number.parseInt(draftEpNum, 10) || 1);
    const nextShow = draftShow.trim() || 'Untitled Show';
    onUpdateEpisodeMeta(epId, {
      isTvEpisode: true,
      showTitle: nextShow,
      seasonNumber: season,
      episodeNumber: episode,
      episodeTitle: draftEpTitle.trim() || `Episode ${episode}`,
    });
    setSelectedShowKey(nextShow.toLowerCase());
    setSelectedSeasonNum(season);
    setEditingEpId(null);
  };

  return (
    <section
      aria-label="TV Shows Library"
      data-testid="tv-shows-view"
      className="mx-auto max-w-6xl px-6 py-7 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {activeShow ? (
            <button
              type="button"
              onClick={() => {
                setSelectedShowKey(null);
                setSelectedSeasonNum(null);
                setEditingEpId(null);
              }}
              aria-label="Back to all TV shows"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-black/[0.06] px-3 text-[12.5px] font-medium hover:bg-black/[0.1] dark:bg-white/[0.08] dark:hover:bg-white/[0.14]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>All Shows</span>
            </button>
          ) : (
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0071E3]/12 text-[#0071E3] dark:text-[#66B2FF]">
              <Tv className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
          )}
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
              {activeShow ? activeShow.showTitle : 'TV Shows'}
            </h1>
            <p className="text-[12.5px] text-neutral-500 dark:text-neutral-400">
              {activeShow
                ? `${activeShow.seasons.length} season${activeShow.seasons.length === 1 ? '' : 's'} · ${activeShow.watchedCount}/${activeShow.episodeCount} episodes watched`
                : 'Auto-grouped shows, seasons, and episodes with per-episode resume, audio, subtitles, and bookmarks.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddFiles}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-black/[0.1] bg-white px-3 text-[12.5px] font-medium hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#1E1E24] dark:text-[#F5F5F7]"
          >
            <FilePlus2 className="h-4 w-4 opacity-75" aria-hidden="true" />
            <span>Add Episodes</span>
          </button>
          <button
            type="button"
            onClick={onAddFolder}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#0077ED]"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            <span>Add Series Folder</span>
          </button>
        </div>
      </div>

      {/* Assign any unmatched local video as a TV episode */}
      {!activeShow && nonTvVideos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.07] bg-[#F5F5F7]/75 px-4 py-3 text-[12px] dark:border-white/[0.08] dark:bg-[#18181E]">
          <span className="font-medium text-neutral-700 dark:text-neutral-300">
            Have a series file with incomplete filename metadata? Group any library video into TV Shows:
          </span>
          <div className="flex items-center gap-2">
            <select
              aria-label="Choose video to classify as TV episode"
              value={promoteVideoId}
              onChange={(e) => setPromoteVideoId(e.target.value)}
              data-testid="tv-promote-select"
              className="h-8 max-w-[230px] rounded-lg border border-black/[0.1] bg-white px-2.5 text-[12px] dark:border-white/[0.12] dark:bg-[#121216]"
            >
              <option value="">Select video...</option>
              {nonTvVideos.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title} ({v.fileName})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!promoteVideoId}
              data-testid="tv-promote-btn"
              onClick={() => {
                if (!promoteVideoId) return;
                const target = nonTvVideos.find((v) => v.id === promoteVideoId);
                if (!target) return;
                const cleanShow = target.title || 'My Series';
                onUpdateEpisodeMeta(target.id, {
                  isTvEpisode: true,
                  showTitle: cleanShow,
                  seasonNumber: 1,
                  episodeNumber: 1,
                  episodeTitle: target.title || 'Episode 1',
                });
                setPromoteVideoId('');
              }}
              className="h-8 rounded-lg bg-[#0071E3] px-3 font-medium text-white disabled:opacity-45 hover:bg-[#0077ED]"
            >
              Assign as S01E01
            </button>
          </div>
        </div>
      )}

      {/* Show Detail Page (Season tabs + Episode list) */}
      {activeShow && activeSeason ? (
        <div data-testid="tv-show-detail" className="space-y-5">
          {/* Season Tabs + Season Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.07] pb-3 dark:border-white/[0.08]">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Seasons">
              {activeShow.seasons.map((season) => {
                const isSelected = season.seasonNumber === activeSeason.seasonNumber;
                return (
                  <button
                    key={season.seasonNumber}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedSeasonNum(season.seasonNumber)}
                    data-testid={`tv-season-tab-${season.seasonNumber}`}
                    className={`inline-flex h-8.5 items-center gap-2 rounded-xl px-3.5 text-[12.5px] font-medium transition-colors ${
                      isSelected
                        ? 'bg-[#0071E3] text-white'
                        : 'bg-black/[0.05] text-neutral-700 hover:bg-black/[0.09] dark:bg-white/[0.07] dark:text-neutral-300'
                    }`}
                  >
                    <span>{season.label}</span>
                    <span className="font-mono-tabular text-[11px] opacity-80">
                      {season.watchedCount}/{season.totalCount}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeSeason.episodes.length > 0 && (
                <button
                  type="button"
                  data-testid="tv-play-next-btn"
                  onClick={() => {
                    const nextEp =
                      activeSeason.episodes.find(
                        (e) => !isItemWatched(e, watchedThresholdPct)
                      ) ?? activeSeason.episodes[0];
                    const idx = activeSeason.episodes.findIndex((e) => e.id === nextEp.id);
                    onPlayEpisode(
                      nextEp,
                      activeSeason.episodes.slice(idx + 1).map((e) => e.id)
                    );
                  }}
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-[#0071E3] px-3 text-[12px] font-medium text-white hover:bg-[#0077ED]"
                >
                  <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Play Next Episode</span>
                </button>
              )}
              <button
                type="button"
                data-testid="tv-mark-season-watched-btn"
                onClick={() => {
                  const allWatched = activeSeason.watchedCount === activeSeason.totalCount;
                  onMarkSeasonWatched(
                    activeSeason.episodes.map((e) => e.id),
                    !allWatched
                  );
                }}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-black/[0.06] px-3 text-[12px] font-medium hover:bg-black/[0.1] dark:bg-white/[0.09] dark:text-white"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {activeSeason.watchedCount === activeSeason.totalCount
                    ? 'Mark Season Unwatched'
                    : 'Mark Season Watched'}
                </span>
              </button>
            </div>
          </div>

          {/* Episodes Grid / Rows */}
          <div className="space-y-3">
            {activeSeason.episodes.map((ep, epIndex) => {
              const meta = getResolvedEpisodeMeta(ep);
              const watched = isItemWatched(ep, watchedThresholdPct);
              const progressPct =
                ep.durationSec > 0
                  ? Math.min(100, Math.round((ep.resumePositionSec / ep.durationSec) * 100))
                  : 0;
              const isPlayingNow = activeItemId === ep.id;
              const isEditing = editingEpId === ep.id;
              const nextQueueIds = activeSeason.episodes.slice(epIndex + 1).map((x) => x.id);

              return (
                <article
                  key={ep.id}
                  data-testid={`tv-episode-card-${ep.id}`}
                  className={`rounded-2xl border p-4 transition-colors ${
                    isPlayingNow
                      ? 'border-[#0071E3]/50 bg-[#0071E3]/[0.05] dark:bg-[#0071E3]/[0.1]'
                      : 'border-black/[0.08] bg-white dark:border-white/[0.09] dark:bg-[#18181E]'
                  }`}
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <button
                        type="button"
                        onClick={() => onPlayEpisode(ep, nextQueueIds)}
                        aria-label={`Play ${meta.showTitle} S${meta.seasonNumber}E${meta.episodeNumber}: ${meta.episodeTitle}`}
                        className="relative w-32 shrink-0 overflow-hidden rounded-xl border border-black/[0.08] bg-neutral-900 dark:border-white/[0.1]"
                      >
                        <MediaArtwork
                          src={ep.artworkUrl}
                          title={meta.episodeTitle}
                          kind="video"
                          aspect="video"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity hover:opacity-100">
                          <Play className="h-5 w-5 fill-white text-white" />
                        </span>
                      </button>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-[#0071E3]/12 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-[#0071E3] dark:text-[#66B2FF]">
                            S{String(meta.seasonNumber).padStart(2, '0')}E
                            {String(meta.episodeNumber).padStart(2, '0')}
                          </span>
                          <h3 className="truncate font-display text-[14.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                            {meta.episodeTitle}
                          </h3>
                          {watched && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Watched
                            </span>
                          )}
                          {!meta.metadataComplete && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-medium text-amber-700 dark:text-amber-300">
                              <AlertTriangle className="h-3 w-3" />
                              Needs Metadata Check
                            </span>
                          )}
                        </div>

                        <p className="truncate text-[11.5px] text-neutral-500 dark:text-neutral-400">
                          {ep.fileName}
                          {ep.durationSec > 0 ? ` · ${formatTime(ep.durationSec)}` : ''}
                          {ep.preferredSubtitleLanguage
                            ? ` · Sub: ${ep.preferredSubtitleLanguage}`
                            : ''}
                          {ep.cinemaProfile?.audioTrackId !== undefined
                            ? ` · Audio #${ep.cinemaProfile.audioTrackId}`
                            : ''}
                          {(ep.bookmarks?.length ?? 0) > 0 && (
                            <span className="ml-2 inline-flex items-center gap-0.5 text-[#0071E3] dark:text-[#66B2FF]">
                              <Bookmark className="h-3 w-3 inline" /> {ep.bookmarks?.length}
                            </span>
                          )}
                        </p>

                        {/* Watched / Resume Progress Bar */}
                        <div className="flex items-center gap-2 pt-0.5">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.12]">
                            <div
                              className={`h-full rounded-full transition-all ${
                                watched ? 'bg-emerald-500' : 'bg-[#0071E3]'
                              }`}
                              style={{ width: `${watched ? 100 : progressPct}%` }}
                            />
                          </div>
                          <span className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400">
                            {watched
                              ? '100%'
                              : ep.resumePositionSec > 1
                              ? `Resume ${formatTime(ep.resumePositionSec)}`
                              : 'Unwatched'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPlayEpisode(ep, nextQueueIds)}
                        data-testid={`tv-play-ep-${ep.id}`}
                        className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-[#0071E3] px-3 text-[12px] font-medium text-white hover:bg-[#0077ED]"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>{ep.resumePositionSec > 1 && !watched ? 'Resume' : 'Play'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateEpisodeMeta(ep.id, { manualWatched: !watched })
                        }
                        aria-label={watched ? 'Mark episode unwatched' : 'Mark episode watched'}
                        className="h-8.5 rounded-xl bg-black/[0.05] px-2.5 text-[11.5px] font-medium hover:bg-black/[0.1] dark:bg-white/[0.08] dark:hover:bg-white/[0.14]"
                      >
                        {watched ? 'Unwatched' : 'Mark Watched'}
                      </button>
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingEpId(null) : startEdit(ep))}
                        aria-label="Edit show season episode info"
                        data-testid={`tv-edit-ep-${ep.id}`}
                        className="flex h-8.5 w-8.5 items-center justify-center rounded-xl bg-black/[0.05] text-neutral-600 hover:bg-black/[0.1] dark:bg-white/[0.08] dark:text-neutral-300"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Manual Episode Metadata Correction Panel */}
                  {isEditing && (
                    <div
                      data-testid="tv-edit-panel"
                      className="mt-3 grid grid-cols-1 gap-2.5 border-t border-black/[0.07] pt-3 sm:grid-cols-4 dark:border-white/[0.08]"
                    >
                      <label className="text-[11px] font-medium text-neutral-500">
                        Show Title
                        <input
                          type="text"
                          value={draftShow}
                          onChange={(e) => setDraftShow(e.target.value)}
                          data-testid="tv-edit-show-input"
                          className="mt-1 h-8 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 text-[12px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                        />
                      </label>
                      <label className="text-[11px] font-medium text-neutral-500">
                        Season #
                        <input
                          type="number"
                          min={0}
                          value={draftSeason}
                          onChange={(e) => setDraftSeason(e.target.value)}
                          data-testid="tv-edit-season-input"
                          className="mt-1 h-8 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 text-[12px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                        />
                      </label>
                      <label className="text-[11px] font-medium text-neutral-500">
                        Episode #
                        <input
                          type="number"
                          min={1}
                          value={draftEpNum}
                          onChange={(e) => setDraftEpNum(e.target.value)}
                          data-testid="tv-edit-episode-input"
                          className="mt-1 h-8 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 text-[12px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                        />
                      </label>
                      <label className="text-[11px] font-medium text-neutral-500">
                        Episode Title
                        <input
                          type="text"
                          value={draftEpTitle}
                          onChange={(e) => setDraftEpTitle(e.target.value)}
                          data-testid="tv-edit-title-input"
                          className="mt-1 h-8 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 text-[12px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                        />
                      </label>
                      <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-4">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateEpisodeMeta(ep.id, { isTvEpisode: false });
                            setEditingEpId(null);
                          }}
                          className="h-8 rounded-lg px-3 text-[11.5px] text-neutral-500 hover:bg-black/5"
                        >
                          Remove from TV Shows
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingEpId(null)}
                          className="h-8 rounded-lg px-3 text-[11.5px]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(ep.id)}
                          data-testid="tv-edit-save-btn"
                          className="h-8 rounded-lg bg-[#0071E3] px-3.5 text-[11.5px] font-medium text-white hover:bg-[#0077ED]"
                        >
                          Save Episode Info
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      ) : shows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.12] bg-white/70 px-6 py-16 text-center dark:border-white/[0.12] dark:bg-[#16161B]">
          <Tv className="h-10 w-10 text-[#0071E3]/70 dark:text-[#66B2FF]" aria-hidden="true" />
          <h2 className="mt-3 font-display text-[17px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            No TV Episodes Grouped Yet
          </h2>
          <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-neutral-500 dark:text-neutral-400">
            Import episodes named like <code className="font-mono-tabular">Show.S01E01.mkv</code> or folders like{' '}
            <code className="font-mono-tabular">Show Name/Season 1/</code>, or assign any existing video above.
          </p>
        </div>
      ) : (
        /* Shows Grid */
        <div
          data-testid="tv-shows-grid"
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          {shows.map((show) => {
            const pct =
              show.episodeCount > 0
                ? Math.round((show.watchedCount / show.episodeCount) * 100)
                : 0;
            return (
              <button
                key={show.showKey}
                type="button"
                onClick={() => {
                  setSelectedShowKey(show.showKey);
                  setSelectedSeasonNum(show.seasons[0]?.seasonNumber ?? 1);
                }}
                data-testid={`tv-show-card-${show.showKey}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-black/[0.08] bg-white text-left shadow-xs transition-all hover:shadow-md dark:border-white/[0.09] dark:bg-[#18181E]"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-neutral-900">
                  <MediaArtwork
                    src={show.artworkUrl}
                    title={show.showTitle}
                    kind="video"
                    aspect="video"
                  />
                  <span className="absolute right-2.5 bottom-2.5 rounded-lg bg-black/75 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-white backdrop-blur-xs">
                    {show.seasons.length} Season{show.seasons.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between gap-2 p-4">
                  <div>
                    <h3 className="truncate font-display text-[15.5px] font-semibold text-[#1D1D1F] group-hover:text-[#0071E3] dark:text-[#F5F5F7] dark:group-hover:text-[#66B2FF]">
                      {show.showTitle}
                    </h3>
                    <p className="mt-0.5 text-[12px] text-neutral-500 dark:text-neutral-400">
                      {show.watchedCount}/{show.episodeCount} episodes watched ({pct}%)
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.12]">
                      <div
                        className="h-full rounded-full bg-[#0071E3]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    {show.incompleteCount > 0 && (
                      <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        {show.incompleteCount} episode{show.incompleteCount === 1 ? '' : 's'} with incomplete metadata
                      </p>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
