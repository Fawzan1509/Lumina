import {
  Check,
  Edit3,
  Film,
  ListMusic,
  Music,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { MediaItem, Playlist, PlaylistKind } from '../types/media';
import { formatTime } from '../utils/libraryUtils';
import { buildSmartPlaylists, type SmartPlaylistId } from '../utils/smartPlaylists';
import { MediaArtwork } from './MediaArtwork';

interface PlaylistsViewProps {
  playlists: Playlist[];
  selectedPlaylistId: string | null;
  allItems: MediaItem[];
  onSelectPlaylist: (id: string) => void;
  onCreatePlaylist: (name: string, kind: PlaylistKind) => void;
  onRenamePlaylist: (id: string, name: string) => void;
  onDeletePlaylist: (id: string) => void;
  onRemoveItemFromPlaylist: (playlistId: string, itemId: string) => void;
  onPlayPlaylist: (playlist: Playlist, startIndex?: number) => void;
}

export function PlaylistsView({
  playlists,
  selectedPlaylistId,
  allItems,
  onSelectPlaylist,
  onCreatePlaylist,
  onRenamePlaylist,
  onDeletePlaylist,
  onRemoveItemFromPlaylist,
  onPlayPlaylist,
}: PlaylistsViewProps) {
  const [filterKind, setFilterKind] = useState<'all' | 'movies' | 'music'>('all');
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<PlaylistKind>('music');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [selectedSmartId, setSelectedSmartId] = useState<SmartPlaylistId | null>(null);

  const smartPlaylists = useMemo(() => buildSmartPlaylists(allItems), [allItems]);
  const activeSmart = smartPlaylists.find((s) => s.id === selectedSmartId) ?? null;

  const visiblePlaylists = playlists.filter((pl) => {
    if (filterKind === 'all') return true;
    const resolvedKind = pl.kind ?? 'mixed';
    return resolvedKind === filterKind || resolvedKind === 'mixed';
  });

  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  const activePlaylist =
    visiblePlaylists.find((p) => p.id === selectedPlaylistId) ??
    visiblePlaylists[0] ??
    null;

  const activeItems = activePlaylist
    ? activePlaylist.itemIds
        .map((id) => itemMap.get(id))
        .filter((i): i is MediaItem => Boolean(i))
    : [];

  const totalDuration = activeItems.reduce((sum, i) => sum + (i.durationSec || 0), 0);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed, newKind);
    setNewName('');
    setShowCreateForm(false);
  };

  return (
    <section aria-label="Playlists" className="flex-1 px-6 py-6 sm:px-9 sm:py-8">
      <div className="flex flex-col gap-4 border-b border-black/[0.06] pb-6 dark:border-white/[0.07] sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
            Playlists
          </h1>
          <p className="mt-1 text-[13px] text-neutral-500 dark:text-neutral-400">
            {playlists.length} {playlists.length === 1 ? 'playlist' : 'playlists'} · Organized for movies and music
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Scope Filter */}
          <div
            role="group"
            aria-label="Filter playlists by type"
            className="inline-flex items-center rounded-lg bg-black/[0.05] p-0.5 dark:bg-white/[0.07]"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'movies', label: 'Movies' },
                { id: 'music', label: 'Music' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterKind(tab.id)}
                aria-pressed={filterKind === tab.id}
                className={`h-8 rounded-md px-3 text-[12px] font-medium transition-colors ${
                  filterKind === tab.id
                    ? 'bg-white text-[#1D1D1F] shadow-xs dark:bg-[#2A2A32] dark:text-white'
                    : 'text-neutral-600 hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0071E3] px-3.5 text-[13px] font-medium text-white shadow-xs transition-colors hover:bg-[#0077ED] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>New Playlist</span>
          </button>
        </div>
      </div>

      {/* Inline Create Playlist Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="mt-5 flex flex-col gap-2.5 rounded-xl border border-black/[0.09] bg-[#F5F5F7]/70 p-4 dark:border-white/[0.1] dark:bg-[#191920] sm:flex-row sm:items-center"
        >
          <label htmlFor="new-playlist-name" className="sr-only">
            Playlist name
          </label>
          <input
            id="new-playlist-name"
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Playlist name (e.g., Weekend Cinema or Focus Mix)"
            autoFocus
            className="h-9 flex-1 rounded-lg border border-black/[0.1] bg-white px-3 text-[13px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#23232B] dark:text-[#F5F5F7]"
          />
          <select
            aria-label="Playlist type"
            value={newKind}
            onChange={(e) => setNewKind(e.target.value as PlaylistKind)}
            className="h-9 rounded-lg border border-black/[0.1] bg-white px-2.5 text-[13px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#23232B] dark:text-[#F5F5F7]"
          >
            <option value="music">Music Playlist</option>
            <option value="movies">Movie Playlist</option>
            <option value="mixed">Mixed Playlist</option>
          </select>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={!newName.trim()}
              className="h-9 rounded-lg bg-[#0071E3] px-4 text-[13px] font-medium text-white hover:bg-[#0077ED] disabled:opacity-40"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreateForm(false);
                setNewName('');
              }}
              className="h-9 rounded-lg px-3 text-[13px] font-medium text-neutral-500 hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/10"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Dynamic Smart Playlists Shelf */}
      <div className="mt-5" data-testid="smart-playlists-section">
        <div className="mb-2.5 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#0071E3]" />
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.05em] text-neutral-500 dark:text-neutral-400">
            Smart Playlists
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {smartPlaylists.map((sp) => {
            const isSel = selectedSmartId === sp.id;
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => setSelectedSmartId(isSel ? null : sp.id)}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  isSel
                    ? 'border-[#0071E3] bg-[#0071E3]/10 dark:bg-[#0A84FF]/15'
                    : 'border-black/[0.08] bg-[#F5F5F7]/70 hover:border-[#0071E3]/40 dark:border-white/[0.08] dark:bg-[#191920]'
                }`}
              >
                <p className="truncate text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {sp.name}
                </p>
                <p className="mt-0.5 font-mono-tabular text-[11.5px] text-neutral-500 dark:text-neutral-400">
                  {sp.items.length} {sp.items.length === 1 ? 'item' : 'items'}
                </p>
              </button>
            );
          })}
        </div>

        {activeSmart && (
          <div className="mt-3 rounded-xl border border-[#0071E3]/25 bg-[#F5F5F7]/70 p-4 dark:bg-[#191920]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
              <div>
                <h3 className="text-[15px] font-semibold">{activeSmart.name}</h3>
                <p className="text-[12px] text-neutral-500">{activeSmart.description}</p>
              </div>
              <button
                type="button"
                disabled={activeSmart.items.length === 0}
                onClick={() =>
                  onPlayPlaylist(
                    {
                      id: activeSmart.id,
                      name: activeSmart.name,
                      kind: 'mixed',
                      itemIds: activeSmart.items.map((i) => i.id),
                      createdAt: 0,
                      updatedAt: 0,
                    },
                    0
                  )
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0071E3] px-3 text-[12px] font-medium text-white hover:bg-[#0077ED] disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Play Smart Playlist</span>
              </button>
            </div>
            {activeSmart.items.length === 0 ? (
              <p className="pt-3 text-[12px] text-neutral-500">No items match this smart rule yet.</p>
            ) : (
              <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {activeSmart.items.slice(0, 8).map((item, idx) => (
                  <button
                    key={`${activeSmart.id}-${item.id}`}
                    type="button"
                    onClick={() =>
                      onPlayPlaylist(
                        {
                          id: activeSmart.id,
                          name: activeSmart.name,
                          kind: 'mixed',
                          itemIds: activeSmart.items.map((i) => i.id),
                          createdAt: 0,
                          updatedAt: 0,
                        },
                        idx
                      )
                    }
                    className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-left text-[12.5px] hover:bg-neutral-50 dark:bg-[#22222A] dark:hover:bg-[#2A2A34]"
                  >
                    <span className="truncate font-medium">{item.title}</span>
                    <span className="font-mono-tabular text-[11px] text-neutral-500">
                      {formatTime(item.durationSec)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {visiblePlaylists.length === 0 ? (
        <div className="mt-14 flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.12] bg-[#F5F5F7]/50 px-6 py-16 text-center dark:border-white/[0.12] dark:bg-[#17171C]">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-black/[0.05] text-neutral-500 dark:bg-white/[0.07] dark:text-neutral-300">
            <ListMusic className="h-6 w-6" strokeWidth={1.6} />
          </div>
          <h2 className="mt-4 font-display text-[18px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            No playlists in this view
          </h2>
          <p className="mt-1.5 max-w-md text-[14px] text-neutral-500 dark:text-neutral-400">
            Group movies or music tracks into custom playlists for uninterrupted playback.
          </p>
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-[#0071E3] px-4 text-[13px] font-medium text-white hover:bg-[#0077ED]"
          >
            <Plus className="h-4 w-4" />
            <span>Create Playlist</span>
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
          {/* Playlist Selector Column */}
          <div className="space-y-1">
            {visiblePlaylists.map((pl) => {
              const selected = activePlaylist?.id === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => onSelectPlaylist(pl.id)}
                  className={`relative flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors ${
                    selected
                      ? 'bg-[#0071E3]/10 text-[#0066CC] dark:bg-[#0A84FF]/20 dark:text-[#66B2FF]'
                      : 'text-[#1D1D1F] hover:bg-black/[0.04] dark:text-[#E5E5EA] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {pl.kind === 'movies' ? (
                      <Film className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                    ) : (
                      <Music className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                    )}
                    <span className="truncate">{pl.name}</span>
                  </span>
                  <span className="ml-2 font-mono-tabular text-[12px] opacity-65">
                    {pl.itemIds.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Playlist Detail */}
          {activePlaylist && (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.06] pb-5 dark:border-white/[0.08]">
                <div className="min-w-0">
                  {editingId === activePlaylist.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (editValue.trim()) {
                          onRenamePlaylist(activePlaylist.id, editValue.trim());
                        }
                        setEditingId(null);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        aria-label="Rename playlist"
                        autoFocus
                        className="h-9 rounded-lg border border-[#0071E3] bg-white px-3 font-display text-[16px] font-semibold text-[#1D1D1F] dark:bg-[#23232B] dark:text-white"
                      />
                      <button
                        type="submit"
                        aria-label="Save playlist name"
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0071E3] text-white"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </form>
                  ) : (
                    <h2 className="font-display text-[22px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {activePlaylist.name}
                    </h2>
                  )}

                  <p className="mt-1 text-[13px] text-neutral-500 dark:text-neutral-400">
                    {activePlaylist.kind === 'movies'
                      ? 'Movie Playlist'
                      : activePlaylist.kind === 'music'
                      ? 'Music Playlist'
                      : 'Mixed Playlist'}
                    {' · '}
                    {activeItems.length} {activeItems.length === 1 ? 'item' : 'items'}
                    {totalDuration > 0 ? ` · ${formatTime(totalDuration)}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={activeItems.length === 0}
                    onClick={() => onPlayPlaylist(activePlaylist, 0)}
                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0071E3] px-4 text-[13px] font-medium text-white hover:bg-[#0077ED] disabled:opacity-40 whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Play All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(activePlaylist.id);
                      setEditValue(activePlaylist.name);
                    }}
                    aria-label={`Rename playlist "${activePlaylist.name}"`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-black/[0.09] bg-white text-neutral-600 hover:bg-neutral-50 dark:border-white/[0.1] dark:bg-[#1E1E24] dark:text-neutral-300"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePlaylist(activePlaylist.id)}
                    aria-label={`Delete playlist "${activePlaylist.name}"`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-black/[0.09] bg-white text-red-600 hover:bg-red-50 dark:border-white/[0.1] dark:bg-[#1E1E24] dark:text-red-400 dark:hover:bg-red-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {activeItems.length === 0 ? (
                <div className="mt-10 rounded-2xl border border-dashed border-black/[0.1] px-6 py-12 text-center dark:border-white/[0.1]">
                  <p className="text-[14px] text-neutral-500 dark:text-neutral-400">
                    This playlist has no items yet. Open the menu on any movie or track to add it here.
                  </p>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {activeItems.map((item, idx) => (
                    <div
                      key={`${item.id}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-5 text-right font-mono-tabular text-[12px] text-neutral-400">
                          {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => onPlayPlaylist(activePlaylist, idx)}
                          aria-label={`Play "${item.title}" from ${activePlaylist.name}`}
                          className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-black/[0.06] dark:border-white/[0.08]"
                        >
                          <MediaArtwork
                            src={item.artworkUrl}
                            title={item.title}
                            kind={item.kind}
                            aspect="square"
                            className="h-full w-full"
                          />
                        </button>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onPlayPlaylist(activePlaylist, idx)}
                            className="block max-w-full truncate text-left text-[14px] font-medium text-[#1D1D1F] hover:text-[#0071E3] dark:text-[#F5F5F7]"
                          >
                            {item.title}
                          </button>
                          <p className="truncate text-[12px] text-neutral-500 dark:text-neutral-400">
                            {item.kind === 'video'
                              ? `${item.director ?? 'Movie'}${item.year ? ` · ${item.year}` : ''}`
                              : `${item.artist ?? 'Unknown Artist'}${item.album ? ` · ${item.album}` : ''}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-tabular text-[12px] text-neutral-500 dark:text-neutral-400">
                          {formatTime(item.durationSec)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onRemoveItemFromPlaylist(activePlaylist.id, item.id)
                          }
                          aria-label={`Remove "${item.title}" from ${activePlaylist.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-black/[0.06] hover:text-red-600 dark:hover:bg-white/[0.08] dark:hover:text-red-400"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
