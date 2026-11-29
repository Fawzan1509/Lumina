// Lumina Media Player — podcasts & audiobooks view
import {
  Bookmark,
  BookOpen,
  Headphones,
  Moon,
  Pause,
  Play,
  Podcast,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { MediaItem, PlaybackSnapshot } from '../types/media';
import { formatTime } from '../utils/libraryUtils';
import {
  classifySpokenMedia,
  SPOKEN_PLAYBACK_SPEEDS,
  splitMusicAndSpokenLibrary,
} from '../utils/spokenMedia';
import { MediaArtwork } from './MediaArtwork';

interface PodcastsAudiobooksViewProps {
  library: MediaItem[];
  currentItem: MediaItem | null;
  snapshot: PlaybackSnapshot;
  sleepRemainingSec: number | null;
  onPlayItem: (item: MediaItem, queueIds?: string[]) => void;
  onTogglePlayPause: () => void;
  onSeek: (sec: number) => void;
  onSkip: (deltaSec: number) => void;
  onPlaybackRateChange: (rate: number) => void;
  onSetSleepTimer: (mins: number | null) => void;
  onSetSpokenKind: (itemId: string, kind: 'podcast' | 'audiobook' | 'music') => void;
  onAddBookmark: (itemId: string, label: string, timeSec: number) => void;
  onDeleteBookmark: (itemId: string, bookmarkId: string) => void;
}

export function PodcastsAudiobooksView({
  library,
  currentItem,
  snapshot,
  sleepRemainingSec,
  onPlayItem,
  onTogglePlayPause,
  onSeek,
  onSkip,
  onPlaybackRateChange,
  onSetSleepTimer,
  onSetSpokenKind,
  onAddBookmark,
  onDeleteBookmark,
}: PodcastsAudiobooksViewProps) {
  const { podcasts, audiobooks, ordinaryMusic } = useMemo(
    () => splitMusicAndSpokenLibrary(library),
    [library]
  );
  const [tab, setTab] = useState<'all' | 'podcast' | 'audiobook'>('all');
  const [assignId, setAssignId] = useState('');
  const [assignType, setAssignType] = useState<'podcast' | 'audiobook'>('podcast');
  const [bookmarkLabel, setBookmarkLabel] = useState('');

  const spokenItems = useMemo(() => {
    if (tab === 'podcast') return podcasts;
    if (tab === 'audiobook') return audiobooks;
    return [...podcasts, ...audiobooks].sort(
      (a, b) => (b.lastPlayedAt ?? b.addedAt) - (a.lastPlayedAt ?? a.addedAt)
    );
  }, [tab, podcasts, audiobooks]);

  const activeSpokenItem =
    currentItem &&
    (classifySpokenMedia(currentItem) === 'podcast' ||
      classifySpokenMedia(currentItem) === 'audiobook')
      ? currentItem
      : null;

  return (
    <section
      aria-label="Podcasts and Audiobooks"
      data-testid="spoken-media-view"
      className="mx-auto max-w-6xl px-6 py-7 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0071E3]/12 text-[#0071E3] dark:text-[#66B2FF]">
            <Headphones className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
              Podcasts &amp; Audiobooks
            </h1>
            <p className="text-[12.5px] text-neutral-500 dark:text-neutral-400">
              Chapters, bookmarks, sleep timer, precise resume, and speed controls kept separate from your Music mixes.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl bg-black/[0.05] p-1 dark:bg-white/[0.07]">
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`rounded-lg px-3 py-1 text-[12px] font-medium ${
              tab === 'all' ? 'bg-white text-[#1D1D1F] shadow-2xs dark:bg-[#2A2A34] dark:text-white' : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            All ({podcasts.length + audiobooks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('podcast')}
            className={`rounded-lg px-3 py-1 text-[12px] font-medium ${
              tab === 'podcast' ? 'bg-white text-[#1D1D1F] shadow-2xs dark:bg-[#2A2A34] dark:text-white' : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            Podcasts ({podcasts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('audiobook')}
            className={`rounded-lg px-3 py-1 text-[12px] font-medium ${
              tab === 'audiobook' ? 'bg-white text-[#1D1D1F] shadow-2xs dark:bg-[#2A2A34] dark:text-white' : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            Audiobooks ({audiobooks.length})
          </button>
        </div>
      </div>

      {/* Label audio file manually as Podcast or Audiobook */}
      {ordinaryMusic.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.07] bg-[#F5F5F7]/75 px-4 py-3 text-[12px] dark:border-white/[0.08] dark:bg-[#18181E]">
          <span className="font-medium text-neutral-700 dark:text-neutral-300">
            Label any imported audio track as Podcast or Audiobook (separates progress from Music mixes):
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Choose audio item to label"
              value={assignId}
              onChange={(e) => setAssignId(e.target.value)}
              data-testid="spoken-assign-select"
              className="h-8 max-w-[210px] rounded-lg border border-black/[0.1] bg-white px-2.5 text-[12px] dark:border-white/[0.12] dark:bg-[#121216]"
            >
              <option value="">Choose audio file...</option>
              {ordinaryMusic.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({a.artist || a.fileName})
                </option>
              ))}
            </select>
            <select
              aria-label="Spoken category"
              value={assignType}
              onChange={(e) => setAssignType(e.target.value as 'podcast' | 'audiobook')}
              className="h-8 rounded-lg border border-black/[0.1] bg-white px-2 text-[12px] dark:border-white/[0.12] dark:bg-[#121216]"
            >
              <option value="podcast">Podcast</option>
              <option value="audiobook">Audiobook</option>
            </select>
            <button
              type="button"
              disabled={!assignId}
              data-testid="spoken-assign-btn"
              onClick={() => {
                if (!assignId) return;
                onSetSpokenKind(assignId, assignType);
                setAssignId('');
              }}
              className="h-8 rounded-lg bg-[#0071E3] px-3 font-medium text-white disabled:opacity-45 hover:bg-[#0077ED]"
            >
              Move to Mode
            </button>
          </div>
        </div>
      )}

      {/* Active Spoken Audio Deck */}
      {activeSpokenItem && (
        <div
          data-testid="spoken-active-deck"
          className="rounded-2xl border border-[#0071E3]/25 bg-white p-5 shadow-sm space-y-4 dark:border-[#0A84FF]/30 dark:bg-[#17171D]"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <MediaArtwork
                src={activeSpokenItem.artworkUrl}
                title={activeSpokenItem.title}
                kind="audio"
                aspect="square"
                className="h-14 w-14 shrink-0 rounded-xl"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#0071E3] dark:text-[#66B2FF]">
                  Now Listening · {classifySpokenMedia(activeSpokenItem)}
                </p>
                <h2 className="truncate font-display text-[17px] font-semibold text-[#1D1D1F] dark:text-white">
                  {activeSpokenItem.title}
                </h2>
                <p className="font-mono-tabular text-[12px] text-neutral-500">
                  {formatTime(snapshot.currentTimeSec)} /{' '}
                  {formatTime(snapshot.durationSec || activeSpokenItem.durationSec)}
                </p>
              </div>
            </div>

            {/* Skip -15s / Play / +30s */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSkip(-15)}
                data-testid="spoken-skip-back-15"
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-black/[0.06] px-3 font-mono-tabular text-[12px] font-medium hover:bg-black/[0.1] dark:bg-white/[0.09] dark:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>-15s</span>
              </button>
              <button
                type="button"
                onClick={onTogglePlayPause}
                aria-label={snapshot.status === 'playing' ? 'Pause spoken audio' : 'Play spoken audio'}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0071E3] text-white shadow-sm hover:bg-[#0077ED]"
              >
                {snapshot.status === 'playing' ? (
                  <Pause className="h-4.5 w-4.5 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4.5 w-4.5 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onSkip(30)}
                data-testid="spoken-skip-fwd-30"
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-black/[0.06] px-3 font-mono-tabular text-[12px] font-medium hover:bg-black/[0.1] dark:bg-white/[0.09] dark:text-white"
              >
                <span>+30s</span>
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Speed + Sleep Timer + Bookmarks */}
          <div className="grid grid-cols-1 gap-4 border-t border-black/[0.07] pt-3.5 md:grid-cols-3 dark:border-white/[0.08]">
            {/* Speed */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-neutral-400">
                Listening Speed
              </p>
              <div className="flex flex-wrap gap-1">
                {SPOKEN_PLAYBACK_SPEEDS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onPlaybackRateChange(r)}
                    className={`h-7 rounded-lg px-2 font-mono-tabular text-[11.5px] ${
                      Math.abs(snapshot.playbackRate - r) < 0.02
                        ? 'bg-[#0071E3] text-white font-semibold'
                        : 'bg-black/[0.05] text-neutral-700 dark:bg-white/[0.08] dark:text-neutral-200'
                    }`}
                  >
                    {r}×
                  </button>
                ))}
              </div>
            </div>

            {/* Sleep Timer */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-neutral-400">
                <Moon className="mr-1 inline h-3 w-3" />
                Sleep Timer {sleepRemainingSec ? `(${Math.ceil(sleepRemainingSec / 60)}m left)` : ''}
              </p>
              <div className="flex flex-wrap gap-1">
                {[15, 30, 45, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onSetSleepTimer(m)}
                    className="h-7 rounded-lg bg-black/[0.05] px-2.5 text-[11.5px] font-medium hover:bg-black/[0.1] dark:bg-white/[0.08] dark:text-neutral-200"
                  >
                    {m}m
                  </button>
                ))}
                {sleepRemainingSec !== null && (
                  <button
                    type="button"
                    onClick={() => onSetSleepTimer(null)}
                    className="h-7 rounded-lg bg-red-500/15 px-2.5 text-[11.5px] text-red-500"
                  >
                    Off
                  </button>
                )}
              </div>
            </div>

            {/* Bookmarks + Chapters */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-neutral-400">
                <Bookmark className="mr-1 inline h-3 w-3" />
                Bookmarks &amp; Chapters
              </p>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={bookmarkLabel}
                  onChange={(e) => setBookmarkLabel(e.target.value)}
                  placeholder={`Note @ ${formatTime(snapshot.currentTimeSec)}`}
                  className="h-7.5 min-w-0 flex-1 rounded-lg border border-black/[0.1] bg-white px-2 text-[11.5px] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    onAddBookmark(
                      activeSpokenItem.id,
                      bookmarkLabel.trim() || `Chapter note @ ${formatTime(snapshot.currentTimeSec)}`,
                      Math.round(snapshot.currentTimeSec * 10) / 10
                    );
                    setBookmarkLabel('');
                  }}
                  className="h-7.5 rounded-lg bg-[#0071E3] px-2.5 text-[11.5px] font-medium text-white"
                >
                  Save
                </button>
              </div>
              <div className="max-h-24 space-y-1 overflow-y-auto">
                {(activeSpokenItem.chapters ?? []).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSeek(ch.startSec)}
                    className="flex w-full items-center justify-between rounded bg-black/[0.04] px-2 py-1 text-[11px] dark:bg-white/[0.06]"
                  >
                    <span className="truncate">{ch.title}</span>
                    <span className="font-mono-tabular text-[#0071E3] dark:text-[#66B2FF]">
                      {formatTime(ch.startSec)}
                    </span>
                  </button>
                ))}
                {(activeSpokenItem.bookmarks ?? []).map((bm) => (
                  <div
                    key={bm.id}
                    className="flex items-center justify-between rounded bg-black/[0.04] px-2 py-1 text-[11px] dark:bg-white/[0.06]"
                  >
                    <button
                      type="button"
                      onClick={() => onSeek(bm.timeSec)}
                      className="flex flex-1 items-center justify-between text-left"
                    >
                      <span className="truncate">{bm.label}</span>
                      <span className="font-mono-tabular text-[#0071E3] dark:text-[#66B2FF] ml-2">
                        {formatTime(bm.timeSec)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteBookmark(activeSpokenItem.id, bm.id)}
                      aria-label="Delete spoken bookmark"
                      className="ml-1.5 text-neutral-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* List of Podcasts / Audiobooks */}
      {spokenItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.12] bg-white/70 px-6 py-14 text-center dark:border-white/[0.12] dark:bg-[#16161B]">
          <Podcast className="h-9 w-9 text-[#0071E3]/70 dark:text-[#66B2FF]" aria-hidden="true" />
          <h2 className="mt-3 font-display text-[16px] font-semibold text-[#1D1D1F] dark:text-white">
            No Podcasts or Audiobooks Labeled Yet
          </h2>
          <p className="mt-1.5 max-w-md text-[12.5px] text-neutral-500 dark:text-neutral-400">
            Import files from a <code className="font-mono-tabular">Podcasts/</code> or{' '}
            <code className="font-mono-tabular">Audiobooks/</code> folder, or label any audio track above to keep its chapters, speed, and resume position separate from Music.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {spokenItems.map((item) => {
            const cat = classifySpokenMedia(item);
            const pct =
              item.durationSec > 0
                ? Math.min(100, Math.round((item.resumePositionSec / item.durationSec) * 100))
                : 0;
            return (
              <article
                key={item.id}
                data-testid={`spoken-card-${item.id}`}
                className="flex items-center justify-between gap-4 rounded-2xl border border-black/[0.08] bg-white p-4 dark:border-white/[0.09] dark:bg-[#18181E]"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <MediaArtwork
                    src={item.artworkUrl}
                    title={item.title}
                    kind="audio"
                    aspect="square"
                    className="h-14 w-14 shrink-0 rounded-xl"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      {cat === 'audiobook' ? (
                        <BookOpen className="h-3.5 w-3.5 text-[#0071E3]" aria-hidden="true" />
                      ) : (
                        <Podcast className="h-3.5 w-3.5 text-[#0071E3]" aria-hidden="true" />
                      )}
                      <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#0071E3] dark:text-[#66B2FF]">
                        {cat}
                      </span>
                    </div>
                    <h3 className="truncate font-display text-[14.5px] font-semibold text-[#1D1D1F] dark:text-white">
                      {item.title}
                    </h3>
                    <p className="truncate font-mono-tabular text-[11.5px] text-neutral-500">
                      {item.resumePositionSec > 1
                        ? `Resume ${formatTime(item.resumePositionSec)} (${pct}%)`
                        : formatTime(item.durationSec)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onPlayItem(item)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 text-[12px] font-medium text-white hover:bg-[#0077ED]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{item.resumePositionSec > 1 ? 'Resume' : 'Listen'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetSpokenKind(item.id, 'music')}
                    title="Move back to regular Music"
                    className="h-9 rounded-xl bg-black/[0.05] px-2.5 text-[11px] text-neutral-600 hover:bg-black/[0.1] dark:bg-white/[0.08] dark:text-neutral-300"
                  >
                    Music
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
