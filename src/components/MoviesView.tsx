import {
  ArrowDownUp,
  Check,
  Cpu,
  FilePlus2,
  Film,
  Folder,
  FolderPlus,
  FolderTree,
  Heart,
  ImagePlus,
  LayoutGrid,
  ListPlus,
  MoreHorizontal,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import type {
  LibrarySortField,
  MediaFolder,
  MediaItem,
  Playlist,
  SortDirection,
} from '../types/media';
import { formatTime, getContinueWatchingItems, getRecentlyPlayedItems } from '../utils/libraryUtils';
import { buildExplorerFolderTree } from '../utils/smartPlaylists';
import { MediaArtwork } from './MediaArtwork';

interface MoviesViewProps {
  movies: MediaItem[];
  totalMovieCount: number;
  allMovies: MediaItem[];
  folders: MediaFolder[];
  selectedFolderId: string | null;
  activeItemId: string | null;
  searchQuery: string;
  sortField: LibrarySortField;
  sortDirection: SortDirection;
  playlists: Playlist[];
  watchedThresholdPct: number;
  showWatchedBadges: boolean;
  showVlcSetupHint?: boolean;
  onSelectFolder: (folderId: string | null) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onAssignFolder: (itemId: string, folderId: string | undefined) => void;
  onSearchChange: (q: string) => void;
  onSortFieldChange: (field: LibrarySortField) => void;
  onToggleSortDirection: () => void;
  onPlayMovie: (item: MediaItem) => void;
  onAddFiles: () => void;
  onAddFolder: () => void;
  onRemoveItem: (item: MediaItem) => void;
  onToggleFavorite?: (itemId: string) => void;
  onToggleWatched?: (itemId: string) => void;
  onEnqueueItem: (item: MediaItem, next?: boolean) => void;
  onAddToPlaylist: (playlistId: string, itemId: string) => void;
  onEditMetadata: (item: MediaItem) => void;
  onRestoreSamples: () => void;
  onDropFiles: (files: FileList) => void;
  onOpenVlcSetup?: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export const MoviesView = memo(function MoviesView({
  movies,
  totalMovieCount,
  allMovies,
  folders,
  selectedFolderId,
  activeItemId,
  searchQuery,
  sortField,
  sortDirection,
  playlists,
  watchedThresholdPct,
  showWatchedBadges,
  showVlcSetupHint,
  onSelectFolder,
  onCreateFolder,
  onDeleteFolder,
  onAssignFolder,
  onSearchChange,
  onSortFieldChange,
  onToggleSortDirection,
  onPlayMovie,
  onAddFiles,
  onAddFolder,
  onRemoveItem,
  onToggleFavorite,
  onToggleWatched,
  onEnqueueItem,
  onAddToPlaylist,
  onEditMetadata,
  onRestoreSamples,
  onDropFiles,
  onOpenVlcSetup,
  searchInputRef,
}: MoviesViewProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [browseLayout, setBrowseLayout] = useState<'grid' | 'tree'>('grid');

  const explorerBuckets = useMemo(() => buildExplorerFolderTree(movies), [movies]);

  const moviePlaylists = playlists.filter((p) => p.kind !== 'music');
  const showShelves = !selectedFolderId && !searchQuery.trim() && totalMovieCount > 0;
  const continueWatching = showShelves ? getContinueWatchingItems(allMovies, 6) : [];
  const recentlyPlayedMovies = showShelves ? getRecentlyPlayedItems(allMovies, 'video', 6) : [];

  const handleCreateFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    onCreateFolder(trimmed);
    setNewFolderName('');
    setCreatingFolder(false);
  };

  return (
    <section
      aria-label="Movies Library"
      className={`relative flex-1 px-6 py-6 sm:px-9 sm:py-8 ${
        isDragging ? 'ring-2 ring-inset ring-[#0071E3]/60 bg-[#0071E3]/[0.03]' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files?.length) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Header Row */}
      <div className="flex flex-col gap-4 pb-6 border-b border-black/[0.06] dark:border-white/[0.07] sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
            Movies
          </h1>
          <p className="mt-1 text-[13px] text-neutral-500 dark:text-neutral-400">
            {totalMovieCount === 0
              ? 'Local video library'
              : `${totalMovieCount} ${totalMovieCount === 1 ? 'movie' : 'movies'} · Stored locally on this PC`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onAddFiles}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-black/[0.1] bg-white px-3.5 text-[13px] font-medium text-[#1D1D1F] shadow-2xs transition-colors hover:bg-neutral-50 active:scale-[0.99] dark:border-white/[0.12] dark:bg-[#1E1E24] dark:text-[#F5F5F7] dark:hover:bg-[#27272F] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
          >
            <FilePlus2 className="h-4 w-4 opacity-75" strokeWidth={1.8} aria-hidden="true" />
            <span>Add Files</span>
          </button>

          <button
            type="button"
            onClick={onAddFolder}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0071E3] px-4 text-[13px] font-medium text-white shadow-xs transition-colors hover:bg-[#0077ED] active:scale-[0.99] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111114]"
          >
            <FolderPlus className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            <span>Add Folder</span>
          </button>
        </div>
      </div>

      {/* First-Run Native VLC Runtime Hint (only when running Electron desktop without VLC runtime detected) */}
      {showVlcSetupHint && onOpenVlcSetup && (
        <div
          data-testid="vlc-runtime-setup-banner"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0071E3]/25 bg-[#0071E3]/[0.06] px-4 py-2.5 text-[12.5px] text-[#1D1D1F] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/[0.12] dark:text-[#E5E5EA]"
        >
          <span className="flex items-center gap-2">
            <Cpu className="h-4 w-4 shrink-0 text-[#0071E3] dark:text-[#66B2FF]" aria-hidden="true" />
            <span>
              <strong>Embedded Browser Fallback active</strong> — configure your bundled or installed VLC runtime to play MKV, AVI, MOV, and other VLC-supported formats inside Lumina.
            </span>
          </span>
          <button
            type="button"
            onClick={onOpenVlcSetup}
            className="text-[12px] font-medium text-[#0071E3] hover:underline dark:text-[#66B2FF] whitespace-nowrap"
          >
            Set Up VLC Runtime
          </button>
        </div>
      )}

      {/* Movie Folders Organization Strip */}
      <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Movie folders">
        <button
          type="button"
          onClick={() => onSelectFolder(null)}
          aria-pressed={selectedFolderId === null}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
            selectedFolderId === null
              ? 'bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#111114]'
              : 'bg-black/[0.045] text-neutral-700 hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-neutral-300 dark:hover:bg-white/[0.11]'
          }`}
        >
          <span>All Movies</span>
          <span className="font-mono-tabular text-[11px] opacity-70">{allMovies.length}</span>
        </button>

        {folders.map((folder) => {
          const count = allMovies.filter((m) => m.collectionFolderId === folder.id).length;
          const active = selectedFolderId === folder.id;
          return (
            <div key={folder.id} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => onSelectFolder(active ? null : folder.id)}
                aria-pressed={active}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
                  active
                    ? 'bg-[#0071E3] text-white'
                    : 'bg-black/[0.045] text-neutral-700 hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-neutral-300 dark:hover:bg-white/[0.11]'
                }`}
              >
                <Folder className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                <span>{folder.name}</span>
                <span className="font-mono-tabular text-[11px] opacity-75">{count}</span>
              </button>
              {active && (
                <button
                  type="button"
                  onClick={() => onDeleteFolder(folder.id)}
                  aria-label={`Delete folder "${folder.name}"`}
                  title="Remove folder (keeps movies in library)"
                  className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}

        {creatingFolder ? (
          <form onSubmit={handleCreateFolderSubmit} className="inline-flex items-center gap-1.5">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name..."
              aria-label="New movie folder name"
              autoFocus
              className="h-8 w-40 rounded-lg border border-[#0071E3] bg-white px-2.5 text-[12.5px] text-[#1D1D1F] focus:outline-none dark:bg-[#1E1E25] dark:text-white"
            />
            <button
              type="submit"
              disabled={!newFolderName.trim()}
              className="h-8 rounded-lg bg-[#0071E3] px-2.5 text-[12px] font-medium text-white hover:bg-[#0077ED] disabled:opacity-40"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingFolder(false);
                setNewFolderName('');
              }}
              aria-label="Cancel folder creation"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setCreatingFolder(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-black/[0.15] px-2.5 text-[12px] font-medium text-neutral-600 hover:border-[#0071E3] hover:text-[#0071E3] dark:border-white/[0.16] dark:text-neutral-400 dark:hover:border-[#66B2FF] dark:hover:text-[#66B2FF] transition-colors"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Folder</span>
          </button>
        )}
      </div>

      {/* Search & Sort Toolbar */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search movies, directors, years..."
            aria-label="Search movies"
            className="h-9 w-full rounded-lg border border-black/[0.09] bg-[#F5F5F7]/75 pl-9 pr-8 text-[13px] text-[#1D1D1F] placeholder:text-neutral-400 focus:border-[#0071E3] focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#1A1A20] dark:text-[#F5F5F7] dark:placeholder:text-neutral-500 dark:focus:bg-[#1E1E25]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear movie search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Movies layout"
            className="inline-flex items-center rounded-lg bg-black/[0.05] p-0.5 dark:bg-white/[0.07]"
          >
            <button
              type="button"
              onClick={() => setBrowseLayout('grid')}
              aria-pressed={browseLayout === 'grid'}
              className={`inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[12px] font-medium ${
                browseLayout === 'grid'
                  ? 'bg-white text-[#1D1D1F] shadow-xs dark:bg-[#2A2A32] dark:text-white'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setBrowseLayout('tree')}
              aria-pressed={browseLayout === 'tree'}
              className={`inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[12px] font-medium ${
                browseLayout === 'tree'
                  ? 'bg-white text-[#1D1D1F] shadow-xs dark:bg-[#2A2A32] dark:text-white'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              <FolderTree className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Folders</span>
            </button>
          </div>

          <label
            htmlFor="movies-sort-select"
            className="text-[12px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap"
          >
            Sort by
          </label>
          <select
            id="movies-sort-select"
            value={sortField}
            onChange={(e) => onSortFieldChange(e.target.value as LibrarySortField)}
            className="h-9 rounded-lg border border-black/[0.09] bg-white px-2.5 text-[13px] text-[#1D1D1F] dark:border-white/[0.1] dark:bg-[#1A1A20] dark:text-[#F5F5F7]"
          >
            <option value="addedAt">Recently Added</option>
            <option value="title">Title</option>
            <option value="year">Year</option>
            <option value="duration">Duration</option>
          </select>
          <button
            type="button"
            onClick={onToggleSortDirection}
            aria-label={`Sort direction: ${sortDirection === 'asc' ? 'ascending' : 'descending'}`}
            title={sortDirection === 'asc' ? 'Ascending' : 'Descending'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-black/[0.09] bg-white text-neutral-600 hover:bg-neutral-50 dark:border-white/[0.1] dark:bg-[#1A1A20] dark:text-neutral-300 dark:hover:bg-[#24242C]"
          >
            <ArrowDownUp className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>
      </div>

      {/* Continue Watching & Recently Played Daily Shelves */}
      {showShelves && (continueWatching.length > 0 || recentlyPlayedMovies.length > 0) && (
        <div className="mt-6 space-y-6">
          {continueWatching.length > 0 && (
            <section aria-label="Continue Watching" data-testid="continue-watching-shelf">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-[16px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Continue Watching
                </h2>
                <span className="text-[12px] text-neutral-500 dark:text-neutral-400">
                  Pick up right where you paused
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {continueWatching.map((movie) => {
                  const pct =
                    movie.durationSec > 0
                      ? Math.min(100, Math.round((movie.resumePositionSec / movie.durationSec) * 100))
                      : 0;
                  return (
                    <div
                      key={`cw-${movie.id}`}
                      className="group flex items-center gap-3 rounded-xl border border-black/[0.08] bg-[#F5F5F7]/70 p-2.5 transition-colors hover:border-[#0071E3]/40 dark:border-white/[0.09] dark:bg-[#191920]"
                    >
                      <button
                        type="button"
                        onClick={() => onPlayMovie(movie)}
                        className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-black"
                      >
                        <MediaArtwork
                          src={movie.artworkUrl}
                          title={movie.title}
                          kind="video"
                          aspect="video"
                          className="h-full w-full"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Play className="h-5 w-5 fill-white text-white" />
                        </div>
                        {/* Progress Ring Overlay */}
                        <svg
                          className="absolute right-1.5 top-1.5 h-6 w-6 -rotate-90 drop-shadow"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <circle cx="12" cy="12" r="9" fill="rgba(0,0,0,0.45)" stroke="rgba(255,255,255,0.25)" strokeWidth="2.5" />
                          <circle
                            cx="12"
                            cy="12"
                            r="9"
                            fill="none"
                            stroke="#0071E3"
                            strokeWidth="2.5"
                            strokeDasharray={`${Math.round((pct / 100) * 56.5)} 56.5`}
                          />
                        </svg>
                        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
                          <div className="h-full bg-[#0071E3]" style={{ width: `${pct}%` }} />
                        </div>
                      </button>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onPlayMovie(movie)}
                          className="block max-w-full truncate text-left text-[13.5px] font-semibold text-[#1D1D1F] hover:text-[#0071E3] dark:text-[#F5F5F7] dark:hover:text-[#66B2FF]"
                        >
                          {movie.title}
                        </button>
                        <p className="mt-0.5 font-mono-tabular text-[11.5px] text-[#0071E3] dark:text-[#66B2FF]">
                          Resume at {formatTime(movie.resumePositionSec)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(movie)}
                        aria-label={`Remove "${movie.title}" from library (keeps original file)`}
                        title="Remove from library (never deletes original file)"
                        className="shrink-0 rounded-lg px-2 py-1.5 text-[11px] font-medium text-neutral-500 hover:bg-red-50 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {recentlyPlayedMovies.length > 0 && (
            <section aria-label="Recently Played" data-testid="recently-played-movies-shelf">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-[16px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Recently Played
                </h2>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {recentlyPlayedMovies.map((movie) => (
                  <button
                    key={`rp-v-${movie.id}`}
                    type="button"
                    onClick={() => onPlayMovie(movie)}
                    className="flex w-52 shrink-0 items-center gap-2.5 rounded-xl border border-black/[0.08] bg-white p-2 text-left hover:border-[#0071E3]/45 dark:border-white/[0.09] dark:bg-[#191920]"
                  >
                    <div className="h-11 w-16 shrink-0 overflow-hidden rounded-md bg-black">
                      <MediaArtwork
                        src={movie.artworkUrl}
                        title={movie.title}
                        kind="video"
                        aspect="video"
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {movie.title}
                      </p>
                      <p className="truncate font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400">
                        {formatTime(movie.durationSec)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Empty States */}
      {totalMovieCount === 0 ? (
        <div className="mt-14 flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.12] bg-[#F5F5F7]/55 px-6 py-16 text-center dark:border-white/[0.12] dark:bg-[#17171C]">
          <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-black/[0.05] text-neutral-500 dark:bg-white/[0.07] dark:text-neutral-300">
            <Film className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-[19px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Your Movies library is empty
          </h2>
          <p className="mt-1.5 max-w-md text-[14px] leading-relaxed text-neutral-500 dark:text-neutral-400">
            Add local video files or scan a folder. Your media stays strictly on your computer and is never uploaded or altered.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onAddFolder}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0071E3] px-4 text-[13px] font-medium text-white hover:bg-[#0077ED] transition-colors"
            >
              <FolderPlus className="h-4 w-4" />
              <span>Add Folder</span>
            </button>
            <button
              type="button"
              onClick={onAddFiles}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-black/[0.1] bg-white px-4 text-[13px] font-medium text-[#1D1D1F] hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#1E1E24] dark:text-[#F5F5F7] dark:hover:bg-[#27272F] transition-colors"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>Add Files</span>
            </button>
            <button
              type="button"
              onClick={onRestoreSamples}
              className="inline-flex h-10 items-center gap-2 rounded-lg px-4 text-[13px] font-medium text-[#0071E3] hover:bg-[#0071E3]/10 transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Load Sample Library</span>
            </button>
          </div>
        </div>
      ) : movies.length === 0 ? (
        <div className="mt-14 flex flex-col items-center justify-center py-12 text-center">
          <p className="text-[15px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
            {searchQuery
              ? `No movies match “${searchQuery}”`
              : 'This movie folder is empty'}
          </p>
          <p className="mt-1 text-[13px] text-neutral-500 dark:text-neutral-400">
            {searchQuery
              ? 'Try another title, director, or year.'
              : 'Open the menu on any movie card to move it into this folder.'}
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onSelectFolder(null);
            }}
            className="mt-3 text-[13px] font-medium text-[#0071E3] hover:underline"
          >
            Show all movies
          </button>
        </div>
      ) : browseLayout === 'tree' ? (
        <div className="mt-6 space-y-4" data-testid="movies-explorer-tree">
          {explorerBuckets.map((bucket) => (
            <div
              key={bucket.folderPath}
              className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/60 p-4 dark:border-white/[0.09] dark:bg-[#191920]"
            >
              <div className="flex items-center gap-2 text-[13px] font-semibold">
                <Folder className="h-4 w-4 text-[#0071E3]" />
                <span className="truncate">{bucket.folderPath}</span>
                <span className="font-mono-tabular text-[11px] text-neutral-500">
                  ({bucket.items.length})
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {bucket.items.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onPlayMovie(m)}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-left text-[12.5px] hover:bg-neutral-50 dark:bg-[#22222A] dark:hover:bg-[#2A2A34]"
                  >
                    <span className="truncate font-medium">{m.title}</span>
                    <span className="font-mono-tabular text-[11px] text-neutral-500">
                      {formatTime(m.durationSec)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Larger, Spacious Cinema Poster Grid */
        <div
          className="mt-6 grid grid-cols-1 gap-7 sm:grid-cols-2 xl:grid-cols-3"
          data-testid="movies-grid"
        >
          {movies.map((movie) => {
            const watchedRatio =
              movie.durationSec > 0 ? movie.resumePositionSec / movie.durationSec : 0;
            const isWatched =
              movie.manualWatched !== undefined
                ? movie.manualWatched
                : watchedRatio * 100 >= watchedThresholdPct;
            const hasResume = movie.resumePositionSec > 1 && movie.durationSec > 0 && !isWatched;
            const progressPct = hasResume
              ? Math.min(100, watchedRatio * 100)
              : 0;
            const isCurrent = activeItemId === movie.id;

            return (
              <article key={movie.id} className="media-card-contain group relative flex flex-col">
                {/* Large Consistent Poster Card */}
                <div
                  className={`relative overflow-hidden rounded-2xl border bg-neutral-100 shadow-[0_2px_10px_rgba(0,0,0,0.05)] transition-all duration-200 group-hover:shadow-[0_12px_30px_rgba(0,0,0,0.12)] dark:bg-[#1B1B20] dark:group-hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)] ${
                    isCurrent
                      ? 'border-[#0071E3]/60 ring-2 ring-[#0071E3]/25'
                      : 'border-black/[0.08] dark:border-white/[0.09]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onPlayMovie(movie)}
                    aria-label={
                      hasResume
                        ? `Resume "${movie.title}" from ${formatTime(movie.resumePositionSec)}`
                        : `Play "${movie.title}"`
                    }
                    className="relative block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0071E3]"
                  >
                    <MediaArtwork
                      src={movie.artworkUrl}
                      title={movie.title}
                      kind="video"
                      aspect="video"
                      className="transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                    />

                    {/* Subtle Hover Play Button */}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors duration-200 group-hover:bg-black/28">
                      <span className="flex h-13 w-13 items-center justify-center rounded-full bg-white/95 text-[#1D1D1F] opacity-0 shadow-xl backdrop-blur-md transition-all duration-200 scale-95 group-hover:scale-100 group-hover:opacity-100">
                        <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
                      </span>
                    </div>

                    {/* Watched subtle checkmark top-right */}
                    {showWatchedBadges && isWatched && (
                      <span
                        title="Watched"
                        className="pointer-events-none absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    )}

                    {/* Duration scrim bottom-right */}
                    {movie.durationSec > 0 && (
                      <span className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-md bg-black/70 px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-white backdrop-blur-sm">
                        {formatTime(movie.durationSec)}
                      </span>
                    )}

                    {/* Resume progress bar */}
                    {hasResume && (
                      <div
                        className="absolute inset-x-0 bottom-0 h-1 bg-white/25"
                        aria-label={`Watched ${Math.round(progressPct)}%`}
                      >
                        <div
                          className="h-full bg-[#0071E3]"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    )}
                  </button>
                </div>

                {/* Clean Unboxed Metadata Below Poster */}
                <div className="mt-3 flex items-start justify-between gap-2 px-0.5">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onPlayMovie(movie)}
                      className="block max-w-full truncate text-left font-display text-[15.5px] font-semibold tracking-tight text-[#1D1D1F] hover:text-[#0071E3] dark:text-[#F5F5F7] dark:hover:text-[#66B2FF] transition-colors"
                    >
                      {movie.title}
                    </button>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12.5px] text-neutral-500 dark:text-neutral-400">
                      {movie.director && <span>{movie.director}</span>}
                      {movie.director && (movie.year || movie.genre) && (
                        <span aria-hidden="true">·</span>
                      )}
                      {movie.year && <span className="tabular-nums">{movie.year}</span>}
                      {movie.year && movie.genre && <span aria-hidden="true">·</span>}
                      {movie.genre && <span>{movie.genre}</span>}
                      {!movie.director && !movie.year && !movie.genre && (
                        <span className="truncate">{movie.codecLabel ?? 'Local Video'}</span>
                      )}
                    </div>

                    {hasResume && (
                      <p className="mt-1 font-mono-tabular text-[11.5px] font-medium text-[#0071E3] dark:text-[#66B2FF]">
                        Resume at {formatTime(movie.resumePositionSec)}
                      </p>
                    )}

                    {isCurrent && (
                      <p className="mt-1 text-[11.5px] font-medium text-[#0071E3] dark:text-[#66B2FF]">
                        Currently playing
                      </p>
                    )}

                    {movie.needsRelocate && (
                      <p className="mt-1 text-[11.5px] text-amber-600 dark:text-amber-400">
                        Needs local file re-link
                      </p>
                    )}
                  </div>

                  {/* Direct Favorite, Remove from Library + Card Actions Menu */}
                  <div className="relative flex shrink-0 items-center gap-0.5">
                    {onToggleFavorite && (
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(movie.id)}
                        aria-label={movie.isFavorite ? `Remove "${movie.title}" from favorites` : `Favorite "${movie.title}"`}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                          movie.isFavorite
                            ? 'text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10'
                            : 'text-neutral-400 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        <Heart className={`h-3.5 w-3.5 ${movie.isFavorite ? 'fill-current' : ''}`} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveItem(movie)}
                      aria-label={`Remove "${movie.title}" from library (keeps real file)`}
                      title="Remove from library (keeps real file on disk)"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 focus-visible:opacity-100 dark:hover:bg-red-500/10 dark:hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuId(openMenuId === movie.id ? null : movie.id)
                      }
                      aria-label={`More actions for "${movie.title}"`}
                      aria-expanded={openMenuId === movie.id}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F] dark:hover:bg-white/[0.08] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>

                    {openMenuId === movie.id && (
                      <div
                        role="menu"
                        className="absolute right-0 top-9 z-30 w-56 rounded-xl border border-black/[0.09] bg-white p-1.5 shadow-xl dark:border-white/[0.11] dark:bg-[#22222A]"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onEnqueueItem(movie, true);
                            setOpenMenuId(null);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#1D1D1F] hover:bg-black/[0.05] dark:text-[#F5F5F7] dark:hover:bg-white/[0.08]"
                        >
                          <ListPlus className="h-4 w-4 opacity-70" />
                          <span>Play Next</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onEnqueueItem(movie, false);
                            setOpenMenuId(null);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#1D1D1F] hover:bg-black/[0.05] dark:text-[#F5F5F7] dark:hover:bg-white/[0.08]"
                        >
                          <ListPlus className="h-4 w-4 opacity-70" />
                          <span>Add to Queue</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onEditMetadata(movie);
                            setOpenMenuId(null);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#1D1D1F] hover:bg-black/[0.05] dark:text-[#F5F5F7] dark:hover:bg-white/[0.08]"
                        >
                          <ImagePlus className="h-4 w-4 opacity-70" />
                          <span>Edit Artwork &amp; Metadata</span>
                        </button>
                        {onToggleWatched && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              onToggleWatched(movie.id);
                              setOpenMenuId(null);
                            }}
                            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#1D1D1F] hover:bg-black/[0.05] dark:text-[#F5F5F7] dark:hover:bg-white/[0.08]"
                          >
                            <Check className="h-4 w-4 opacity-70" />
                            <span>
                              {movie.manualWatched
                                ? 'Mark as Unwatched'
                                : 'Mark as Watched'}
                            </span>
                          </button>
                        )}

                        {folders.length > 0 && (
                          <div className="my-1 border-t border-black/[0.07] pt-1 dark:border-white/[0.08]">
                            <p className="px-2.5 py-1 text-[11px] font-medium text-neutral-400">
                              Move to Folder
                            </p>
                            {folders.map((folder) => {
                              const inFolder = movie.collectionFolderId === folder.id;
                              return (
                                <button
                                  key={folder.id}
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    onAssignFolder(
                                      movie.id,
                                      inFolder ? undefined : folder.id
                                    );
                                    setOpenMenuId(null);
                                  }}
                                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-[#1D1D1F] hover:bg-black/[0.05] dark:text-[#F5F5F7] dark:hover:bg-white/[0.08]"
                                >
                                  <span className="truncate">{folder.name}</span>
                                  {inFolder && (
                                    <Check className="h-3.5 w-3.5 shrink-0 text-[#0071E3]" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {moviePlaylists.length > 0 && (
                          <div className="my-1 border-t border-black/[0.07] pt-1 dark:border-white/[0.08]">
                            <p className="px-2.5 py-1 text-[11px] font-medium text-neutral-400">
                              Add to Playlist
                            </p>
                            {moviePlaylists.map((pl) => (
                              <button
                                key={pl.id}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  onAddToPlaylist(pl.id, movie.id);
                                  setOpenMenuId(null);
                                }}
                                className="block w-full truncate rounded-lg px-2.5 py-1.5 text-left text-[13px] text-[#1D1D1F] hover:bg-black/[0.05] dark:text-[#F5F5F7] dark:hover:bg-white/[0.08]"
                              >
                                {pl.name}
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="my-1 border-t border-black/[0.07] pt-1 dark:border-white/[0.08]">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              onRemoveItem(movie);
                              setOpenMenuId(null);
                            }}
                            aria-label={`Remove "${movie.title}" from library`}
                            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                          >
                            <Trash2 className="h-4 w-4" />
                            <span>Remove from Library</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
});
