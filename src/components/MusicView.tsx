import {
  ArrowDownUp,
  Check,
  Cpu,
  Disc3,
  FilePlus2,
  Folder,
  FolderPlus,
  FolderTree,
  Heart,
  ImagePlus,
  LayoutGrid,
  List,
  ListPlus,
  Mic2,
  MoreHorizontal,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import type {
  LibrarySortField,
  MediaFolder,
  MediaItem,
  PlaybackStatus,
  Playlist,
  SortDirection,
} from '../types/media';
import { formatTime, getRecentlyPlayedItems } from '../utils/libraryUtils';
import { MOOD_PRESETS, buildExplorerFolderTree } from '../utils/smartPlaylists';
import { MediaArtwork } from './MediaArtwork';

interface MusicViewProps {
  tracks: MediaItem[];
  totalTrackCount: number;
  allTracks: MediaItem[];
  folders: MediaFolder[];
  selectedFolderId: string | null;
  activeItemId: string | null;
  playbackStatus: PlaybackStatus;
  searchQuery: string;
  sortField: LibrarySortField;
  sortDirection: SortDirection;
  playlists: Playlist[];
  showVlcSetupHint?: boolean;
  onSelectFolder: (folderId: string | null) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onAssignFolder: (itemId: string, folderId: string | undefined) => void;
  onSearchChange: (q: string) => void;
  onSortFieldChange: (field: LibrarySortField) => void;
  onToggleSortDirection: () => void;
  onPlayTrack: (item: MediaItem, queueContext?: MediaItem[]) => void;
  onTogglePlayPause: () => void;
  onAddFiles: () => void;
  onAddFolder: () => void;
  onRemoveItem: (item: MediaItem) => void;
  onToggleFavorite?: (itemId: string) => void;
  onToggleMood?: (itemId: string, mood: string) => void;
  onLoadTrackLyrics?: (itemId: string, text: string) => void;
  onEnqueueItem: (item: MediaItem, next?: boolean) => void;
  onAddToPlaylist: (playlistId: string, itemId: string) => void;
  onEditMetadata: (item: MediaItem) => void;
  onRestoreSamples: () => void;
  onDropFiles: (files: FileList) => void;
  onOpenVlcSetup?: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export const MusicView = memo(function MusicView({
  tracks,
  totalTrackCount,
  allTracks,
  folders,
  selectedFolderId,
  activeItemId,
  playbackStatus,
  searchQuery,
  sortField,
  sortDirection,
  playlists,
  showVlcSetupHint,
  onSelectFolder,
  onCreateFolder,
  onDeleteFolder,
  onAssignFolder,
  onSearchChange,
  onSortFieldChange,
  onToggleSortDirection,
  onPlayTrack,
  onTogglePlayPause,
  onAddFiles,
  onAddFolder,
  onRemoveItem,
  onToggleFavorite,
  onToggleMood,
  onLoadTrackLyrics,
  onEnqueueItem,
  onAddToPlaylist,
  onEditMetadata,
  onRestoreSamples,
  onDropFiles,
  onOpenVlcSetup,
  searchInputRef,
}: MusicViewProps) {
  const [viewMode, setViewMode] = useState<'tracks' | 'albums' | 'tree'>('tracks');
  const [selectedAlbumKey, setSelectedAlbumKey] = useState<string | null>(null);
  const [selectedMood, setSelectedMood] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const musicPlaylists = playlists.filter((p) => p.kind !== 'movies');
  const filteredTracks = useMemo(
    () =>
      selectedMood
        ? tracks.filter((t) => (t.moods ?? []).includes(selectedMood))
        : tracks,
    [tracks, selectedMood]
  );
  const explorerBuckets = useMemo(() => buildExplorerFolderTree(filteredTracks), [filteredTracks]);
  const recentlyPlayedTracks =
    !selectedFolderId && !searchQuery.trim() && totalTrackCount > 0
      ? getRecentlyPlayedItems(allTracks, 'audio', 6)
      : [];

  const albums = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        album: string;
        artist: string;
        year?: number;
        artworkUrl?: string;
        tracks: MediaItem[];
      }
    >();
    for (const track of tracks) {
      const albumName = track.album || 'Single';
      const artistName = track.artist || 'Unknown Artist';
      const key = `${albumName}::${artistName}`;
      const existing = map.get(key);
      if (existing) {
        existing.tracks.push(track);
        if (!existing.artworkUrl && track.artworkUrl) {
          existing.artworkUrl = track.artworkUrl;
        }
      } else {
        map.set(key, {
          key,
          album: albumName,
          artist: artistName,
          year: track.year,
          artworkUrl: track.artworkUrl,
          tracks: [track],
        });
      }
    }
    return Array.from(map.values());
  }, [tracks]);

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
      aria-label="Music Library"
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
            Music
          </h1>
          <p className="mt-1 text-[13px] text-neutral-500 dark:text-neutral-400">
            {totalTrackCount === 0
              ? 'Local audio library'
              : `${totalTrackCount} ${totalTrackCount === 1 ? 'track' : 'tracks'} · ${albums.length} ${albums.length === 1 ? 'album' : 'albums'}`}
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

      {/* First-Run Native VLC Runtime Hint */}
      {showVlcSetupHint && onOpenVlcSetup && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0071E3]/25 bg-[#0071E3]/[0.06] px-4 py-2.5 text-[12.5px] text-[#1D1D1F] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/[0.12] dark:text-[#E5E5EA]">
          <span className="flex items-center gap-2">
            <Cpu className="h-4 w-4 shrink-0 text-[#0071E3] dark:text-[#66B2FF]" aria-hidden="true" />
            <span>
              <strong>Embedded Browser Fallback active</strong> — configure your bundled or installed VLC runtime for full VLC-supported audio formats inside Lumina.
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

      {/* Music Folders Organization Strip */}
      <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Music folders">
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
          <span>All Music</span>
          <span className="font-mono-tabular text-[11px] opacity-70">{allTracks.length}</span>
        </button>

        {folders.map((folder) => {
          const count = allTracks.filter((t) => t.collectionFolderId === folder.id).length;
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
                  title="Remove folder (keeps songs in library)"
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
              aria-label="New music folder name"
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

      {/* Controls Bar: Search + View Segmented Control + Sort */}
      <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search tracks, artists, albums..."
            aria-label="Search music"
            className="h-9 w-full rounded-lg border border-black/[0.09] bg-[#F5F5F7]/75 pl-9 pr-8 text-[13px] text-[#1D1D1F] placeholder:text-neutral-400 focus:border-[#0071E3] focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#1A1A20] dark:text-[#F5F5F7] dark:placeholder:text-neutral-500 dark:focus:bg-[#1E1E25]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear music search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Segmented View Toggle */}
          <div
            role="group"
            aria-label="Music layout"
            className="inline-flex items-center rounded-lg bg-black/[0.05] p-0.5 dark:bg-white/[0.07]"
          >
            <button
              type="button"
              onClick={() => setViewMode('tracks')}
              aria-pressed={viewMode === 'tracks'}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[12px] font-medium transition-colors whitespace-nowrap ${
                viewMode === 'tracks'
                  ? 'bg-white text-[#1D1D1F] shadow-xs dark:bg-[#2A2A32] dark:text-white'
                  : 'text-neutral-600 hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tracks</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('albums')}
              aria-pressed={viewMode === 'albums'}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[12px] font-medium transition-colors whitespace-nowrap ${
                viewMode === 'albums'
                  ? 'bg-white text-[#1D1D1F] shadow-xs dark:bg-[#2A2A32] dark:text-white'
                  : 'text-neutral-600 hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Albums</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              aria-pressed={viewMode === 'tree'}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[12px] font-medium transition-colors whitespace-nowrap ${
                viewMode === 'tree'
                  ? 'bg-white text-[#1D1D1F] shadow-xs dark:bg-[#2A2A32] dark:text-white'
                  : 'text-neutral-600 hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              <FolderTree className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Folders</span>
            </button>
          </div>

          {/* Sort */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="music-sort-select"
              className="text-[12px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap"
            >
              Sort by
            </label>
            <select
              id="music-sort-select"
              value={sortField}
              onChange={(e) => onSortFieldChange(e.target.value as LibrarySortField)}
              className="h-9 rounded-lg border border-black/[0.09] bg-white px-2.5 text-[13px] text-[#1D1D1F] dark:border-white/[0.1] dark:bg-[#1A1A20] dark:text-[#F5F5F7]"
            >
              <option value="addedAt">Recently Added</option>
              <option value="title">Title</option>
              <option value="artist">Artist</option>
              <option value="duration">Duration</option>
            </select>
            <button
              type="button"
              onClick={onToggleSortDirection}
              aria-label={`Sort direction: ${sortDirection === 'asc' ? 'ascending' : 'descending'}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-black/[0.09] bg-white text-neutral-600 hover:bg-neutral-50 dark:border-white/[0.1] dark:bg-[#1A1A20] dark:text-neutral-300 dark:hover:bg-[#24242C]"
            >
              <ArrowDownUp className="h-4 w-4" strokeWidth={1.8} />
            </button>
          </div>
        </div>
      </div>

      {/* Recently Played Audio Shelf */}
      {recentlyPlayedTracks.length > 0 && (
        <section
          aria-label="Recently Played Music"
          data-testid="recently-played-music-shelf"
          className="mt-5"
        >
          <h2 className="mb-2.5 font-display text-[15px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
            Recently Played
          </h2>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {recentlyPlayedTracks.map((track) => (
              <button
                key={`rp-a-${track.id}`}
                type="button"
                onClick={() => onPlayTrack(track, tracks)}
                className="flex w-52 shrink-0 items-center gap-2.5 rounded-xl border border-black/[0.08] bg-white p-2 text-left hover:border-[#0071E3]/45 dark:border-white/[0.09] dark:bg-[#191920]"
              >
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-black/[0.06] dark:border-white/[0.08]">
                  <MediaArtwork
                    src={track.artworkUrl}
                    title={track.title}
                    kind="audio"
                    aspect="square"
                    className="h-full w-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {track.title}
                  </p>
                  <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                    {track.artist ?? 'Unknown Artist'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Mood Filter Chips (Calm, Focus, Workout, Night Drive) */}
      {totalTrackCount > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Mood browsing">
          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-neutral-500 mr-1">
            <Sparkles className="h-3.5 w-3.5 text-[#0071E3]" /> Moods:
          </span>
          <button
            type="button"
            onClick={() => setSelectedMood(null)}
            className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium transition-colors ${
              !selectedMood
                ? 'bg-[#0071E3] text-white'
                : 'bg-black/[0.05] text-neutral-600 dark:bg-white/[0.07] dark:text-neutral-300'
            }`}
          >
            All
          </button>
          {MOOD_PRESETS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setSelectedMood(selectedMood === m ? null : m)}
              className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium transition-colors ${
                selectedMood === m
                  ? 'bg-[#0071E3] text-white'
                  : 'bg-black/[0.05] text-neutral-600 hover:bg-black/[0.09] dark:bg-white/[0.07] dark:text-neutral-300'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      )}

      {/* Empty States */}
      {totalTrackCount === 0 ? (
        <div className="mt-14 flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.12] bg-[#F5F5F7]/55 px-6 py-16 text-center dark:border-white/[0.12] dark:bg-[#17171C]">
          <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-black/[0.05] text-neutral-500 dark:bg-white/[0.07] dark:text-neutral-300">
            <Music className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-[19px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Your Music library is empty
          </h2>
          <p className="mt-1.5 max-w-md text-[14px] leading-relaxed text-neutral-500 dark:text-neutral-400">
            Import local audio files or a music folder. Metadata and folder structure are read locally without moving or uploading your files.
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
      ) : tracks.length === 0 ? (
        <div className="mt-14 flex flex-col items-center justify-center py-12 text-center">
          <p className="text-[15px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
            {searchQuery
              ? `No tracks match “${searchQuery}”`
              : 'This music folder is empty'}
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onSelectFolder(null);
            }}
            className="mt-3 text-[13px] font-medium text-[#0071E3] hover:underline"
          >
            Show all tracks
          </button>
        </div>
      ) : viewMode === 'tree' ? (
        <div className="mt-6 space-y-4" data-testid="music-explorer-tree">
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
              <div className="mt-2.5 space-y-1">
                {bucket.items.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onPlayTrack(t, filteredTracks)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-left text-[12.5px] hover:bg-neutral-50 dark:bg-[#22222A] dark:hover:bg-[#2A2A34]"
                  >
                    <span className="truncate font-medium">{t.title}</span>
                    <span className="font-mono-tabular text-[11px] text-neutral-500">
                      {formatTime(t.durationSec)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : viewMode === 'albums' ? (
        /* Albums Grid + Expandable Selected Album Tracklist */
        <div className="mt-6 space-y-6">
          {(() => {
            const activeAlbum = albums.find((a) => a.key === selectedAlbumKey);
            if (!activeAlbum) return null;
            const totalAlbSec = activeAlbum.tracks.reduce((s, t) => s + (t.durationSec || 0), 0);
            return (
              <div className="rounded-2xl border border-[#0071E3]/25 bg-[#F5F5F7]/75 p-5 dark:bg-[#191920]">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.07] pb-4 dark:border-white/[0.08]">
                  <div className="flex items-center gap-4">
                    <div className="h-20 w-20 overflow-hidden rounded-xl border border-black/10">
                      <MediaArtwork
                        src={activeAlbum.artworkUrl}
                        title={activeAlbum.album}
                        kind="audio"
                        aspect="square"
                      />
                    </div>
                    <div>
                      <h3 className="font-display text-[19px] font-semibold">{activeAlbum.album}</h3>
                      <p className="text-[13px] text-neutral-500">
                        {activeAlbum.artist}
                        {activeAlbum.year ? ` · ${activeAlbum.year}` : ''} · {activeAlbum.tracks.length} tracks · {formatTime(totalAlbSec)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onPlayTrack(activeAlbum.tracks[0], activeAlbum.tracks)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0071E3] px-4 text-[12.5px] font-medium text-white"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> Play Album
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedAlbumKey(null)}
                      className="h-9 rounded-lg px-3 text-[12px] text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      Close
                    </button>
                  </div>
                </div>
                <div className="mt-3 space-y-1">
                  {activeAlbum.tracks.map((tr, i) => (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => onPlayTrack(tr, activeAlbum.tracks)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                    >
                      <span className="truncate font-medium">
                        <span className="mr-2 font-mono-tabular text-neutral-400">{i + 1}.</span>
                        {tr.title}
                      </span>
                      <span className="font-mono-tabular text-[12px] text-neutral-500">
                        {formatTime(tr.durationSec)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          <div
            className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4"
            data-testid="music-albums-grid"
          >
            {albums.map((alb) => (
              <article key={alb.key} className="media-card-contain group flex flex-col">
                <div className="relative overflow-hidden rounded-2xl border border-black/[0.08] bg-neutral-100 shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition-shadow duration-200 group-hover:shadow-[0_10px_24px_rgba(0,0,0,0.12)] dark:border-white/[0.09] dark:bg-[#1B1B20]">
                  <button
                    type="button"
                    onClick={() => setSelectedAlbumKey(alb.key)}
                    aria-label={`Open album "${alb.album}" by ${alb.artist}`}
                    className="relative block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0071E3]"
                  >
                    <MediaArtwork
                      src={alb.artworkUrl}
                      title={alb.album}
                      kind="audio"
                      aspect="square"
                    />
                    <div className="absolute inset-0 flex items-end justify-end p-3 bg-black/0 transition-colors duration-200 group-hover:bg-black/22">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#1D1D1F] opacity-0 shadow-md transition-all duration-200 group-hover:opacity-100">
                        <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                      </span>
                    </div>
                  </button>
                </div>
                <h3 className="mt-2.5 truncate font-display text-[14.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {alb.album}
                </h3>
                <p className="truncate text-[12.5px] text-neutral-500 dark:text-neutral-400">
                  {alb.artist}
                  {alb.year ? ` · ${alb.year}` : ''}
                  {` · ${alb.tracks.length} ${alb.tracks.length === 1 ? 'track' : 'tracks'}`}
                </p>
              </article>
            ))}
          </div>
        </div>
      ) : (
        /* Spacious Tracks List with Clear Active-Track Highlight */
        <div className="mt-6 overflow-visible" data-testid="music-tracks-list">
          <div className="hidden grid-cols-[48px_minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.15fr)_76px_112px] items-center gap-3.5 border-b border-black/[0.07] px-3.5 pb-2.5 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-neutral-400 dark:border-white/[0.08] dark:text-neutral-500 md:grid">
            <span aria-hidden="true" />
            <span>Title</span>
            <span>Artist</span>
            <span>Album</span>
            <span className="text-right">Duration</span>
            <span className="text-right">Actions</span>
          </div>

          <div className="mt-1 space-y-1">
            {filteredTracks.map((track) => {
              const isCurrent = activeItemId === track.id;
              const isPlaying = isCurrent && playbackStatus === 'playing';
              const hasResume =
                track.resumePositionSec > 1 &&
                track.durationSec > 0 &&
                track.resumePositionSec < track.durationSec * 0.95;

              return (
                <div
                  key={track.id}
                  data-current-track={isCurrent ? 'true' : 'false'}
                  className={`media-card-contain group relative grid grid-cols-[48px_minmax(0,1fr)_auto_auto] items-center gap-3.5 rounded-xl px-3.5 py-3 transition-colors md:grid-cols-[48px_minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.15fr)_76px_112px] ${
                    isCurrent
                      ? 'bg-[#0071E3]/[0.09] ring-1 ring-[#0071E3]/20 dark:bg-[#0A84FF]/[0.15] dark:ring-[#0A84FF]/30'
                      : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  {/* Left Accent Bar for Currently Playing Track */}
                  {isCurrent && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[#0071E3] dark:bg-[#0A84FF]"
                    />
                  )}

                  {/* Album Artwork + Play/Pause Button */}
                  <button
                    type="button"
                    onClick={() =>
                      isCurrent ? onTogglePlayPause() : onPlayTrack(track, tracks)
                    }
                    aria-label={
                      isPlaying
                        ? `Pause "${track.title}"`
                        : `Play "${track.title}"`
                    }
                    className="relative h-11 w-11 overflow-hidden rounded-lg border border-black/[0.07] shadow-2xs dark:border-white/[0.09] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                  >
                    <MediaArtwork
                      src={track.artworkUrl}
                      title={track.title}
                      kind="audio"
                      aspect="square"
                      className="h-full w-full"
                    />
                    <span
                      className={`absolute inset-0 flex items-center justify-center bg-black/45 text-white transition-opacity ${
                        isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  {/* Title (+ Playing Indicator & Mobile Artist) */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track, tracks)}
                        className={`block max-w-full truncate text-left text-[14px] font-semibold transition-colors ${
                          isCurrent
                            ? 'text-[#0066CC] dark:text-[#66B2FF]'
                            : 'text-[#1D1D1F] hover:text-[#0071E3] dark:text-[#F5F5F7] dark:hover:text-[#66B2FF]'
                        }`}
                      >
                        {track.title}
                      </button>
                      {isCurrent && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0071E3] dark:text-[#66B2FF] shrink-0">
                          <Volume2 className="h-3 w-3" aria-hidden="true" />
                          <span>{isPlaying ? 'Playing' : 'Paused'}</span>
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-neutral-500 dark:text-neutral-400">
                      <span className="truncate md:hidden">
                        {track.artist || 'Unknown Artist'}
                      </span>
                      {hasResume && (
                        <span className="font-mono-tabular text-[11px] text-[#0071E3] dark:text-[#66B2FF]">
                          Resume {formatTime(track.resumePositionSec)}
                        </span>
                      )}
                      {!hasResume && track.needsRelocate && (
                        <span className="text-[11px] text-amber-600 dark:text-amber-400">
                          Needs file re-link
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Artist (desktop) */}
                  <div className="hidden truncate text-[13.5px] text-neutral-600 dark:text-neutral-300 md:block">
                    {track.artist || 'Unknown Artist'}
                  </div>

                  {/* Album (desktop) */}
                  <div className="hidden items-center gap-1.5 truncate text-[13px] text-neutral-500 dark:text-neutral-400 md:flex">
                    <Disc3 className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
                    <span className="truncate">{track.album || 'Single'}</span>
                  </div>

                  {/* Aligned Tabular Duration */}
                  <div className="text-right font-mono-tabular text-[12.5px] text-neutral-500 dark:text-neutral-400">
                    {track.durationSec > 0 ? formatTime(track.durationSec) : '—'}
                  </div>

                  {/* Direct Favorite, Remove from Library + Row Menu */}
                  <div className="relative flex items-center justify-end gap-1">
                    {onToggleFavorite && (
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(track.id)}
                        aria-label={track.isFavorite ? `Unfavorite "${track.title}"` : `Favorite "${track.title}"`}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                          track.isFavorite
                            ? 'text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10'
                            : 'text-neutral-400 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        <Heart className={`h-3.5 w-3.5 ${track.isFavorite ? 'fill-current' : ''}`} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveItem(track)}
                      aria-label={`Remove "${track.title}" from library (keeps real file)`}
                      title="Remove from library (never deletes real file on disk)"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 opacity-0 transition-all hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 focus-visible:opacity-100 dark:hover:bg-red-500/10 dark:hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuId(openMenuId === track.id ? null : track.id)
                      }
                      aria-label={`More actions for "${track.title}"`}
                      aria-expanded={openMenuId === track.id}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-black/[0.06] hover:text-[#1D1D1F] dark:hover:bg-white/[0.08] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>

                    {openMenuId === track.id && (
                      <div
                        role="menu"
                        className="absolute right-0 top-9 z-30 w-56 rounded-xl border border-black/[0.09] bg-white p-1.5 shadow-xl dark:border-white/[0.11] dark:bg-[#22222A]"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onEnqueueItem(track, true);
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
                            onEnqueueItem(track, false);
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
                            onEditMetadata(track);
                            setOpenMenuId(null);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#1D1D1F] hover:bg-black/[0.05] dark:text-[#F5F5F7] dark:hover:bg-white/[0.08]"
                        >
                          <ImagePlus className="h-4 w-4 opacity-70" />
                          <span>Edit Artwork & Metadata</span>
                        </button>

                        {folders.length > 0 && (
                          <div className="my-1 border-t border-black/[0.07] pt-1 dark:border-white/[0.08]">
                            <p className="px-2.5 py-1 text-[11px] font-medium text-neutral-400">
                              Move to Folder
                            </p>
                            {folders.map((folder) => {
                              const inFolder = track.collectionFolderId === folder.id;
                              return (
                                <button
                                  key={folder.id}
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    onAssignFolder(
                                      track.id,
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

                        {musicPlaylists.length > 0 && (
                          <div className="my-1 border-t border-black/[0.07] pt-1 dark:border-white/[0.08]">
                            <p className="px-2.5 py-1 text-[11px] font-medium text-neutral-400">
                              Add to Playlist
                            </p>
                            {musicPlaylists.map((pl) => (
                              <button
                                key={pl.id}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  onAddToPlaylist(pl.id, track.id);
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
                              onRemoveItem(track);
                              setOpenMenuId(null);
                            }}
                            aria-label={`Remove "${track.title}" from library`}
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
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
});
