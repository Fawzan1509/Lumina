import {
  ArrowDown,
  ArrowUp,
  ListVideo,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import type { MediaItem, RepeatMode } from '../types/media';
import { formatTime } from '../utils/libraryUtils';
import { MediaArtwork } from './MediaArtwork';

interface QueueDrawerProps {
  open: boolean;
  currentItem: MediaItem | null;
  queueItems: MediaItem[];
  shuffle: boolean;
  repeatMode: RepeatMode;
  onClose: () => void;
  onPlayQueueIndex: (index: number) => void;
  onRemoveQueueIndex: (index: number) => void;
  onMoveQueueItem: (fromIndex: number, toIndex: number) => void;
  onClearQueue: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
}

export function QueueDrawer({
  open,
  currentItem,
  queueItems,
  shuffle,
  repeatMode,
  onClose,
  onPlayQueueIndex,
  onRemoveQueueIndex,
  onMoveQueueItem,
  onClearQueue,
  onToggleShuffle,
  onCycleRepeat,
}: QueueDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Up Next playback queue"
    >
      <div
        className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 flex h-full w-full max-w-sm flex-col border-l border-black/[0.08] bg-white shadow-2xl dark:border-white/[0.09] dark:bg-[#18181E]">
        <div className="flex items-center justify-between border-b border-black/[0.07] px-5 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <ListVideo className="h-4 w-4 text-[#0071E3]" aria-hidden="true" />
            <h2 className="font-display text-[15px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Up Next
            </h2>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle queue shuffle"
              aria-pressed={shuffle}
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                shuffle
                  ? 'bg-[#0071E3]/12 text-[#0071E3]'
                  : 'text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10'
              }`}
            >
              <Shuffle className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}`}
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                repeatMode !== 'off'
                  ? 'bg-[#0071E3]/12 text-[#0071E3]'
                  : 'text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="h-4 w-4" />
              ) : (
                <Repeat className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close playback queue"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Now Playing */}
          {currentItem && (
            <div>
              <p className="mb-2 text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
                Now Playing
              </p>
              <div className="flex items-center gap-3 rounded-xl bg-[#0071E3]/[0.07] p-2.5 dark:bg-[#0071E3]/[0.15]">
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg">
                  <MediaArtwork
                    src={currentItem.artworkUrl}
                    title={currentItem.title}
                    kind={currentItem.kind}
                    aspect="square"
                    className="h-full w-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {currentItem.title}
                  </p>
                  <p className="truncate text-[12px] text-neutral-500 dark:text-neutral-400">
                    {currentItem.kind === 'audio'
                      ? currentItem.artist ?? 'Unknown Artist'
                      : currentItem.director ?? 'Movie'}
                  </p>
                </div>
                <span className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400">
                  {formatTime(currentItem.durationSec)}
                </span>
              </div>
            </div>
          )}

          {/* Queued Items */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
                Playing Next ({queueItems.length})
              </p>
              {queueItems.length > 0 && (
                <button
                  type="button"
                  onClick={onClearQueue}
                  className="text-[12px] font-medium text-[#0071E3] hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            {queueItems.length === 0 ? (
              <p className="rounded-xl border border-dashed border-black/[0.1] px-4 py-8 text-center text-[13px] text-neutral-500 dark:border-white/[0.1] dark:text-neutral-400">
                Queue is empty. Add movies or tracks from the library menu to line them up here.
              </p>
            ) : (
              <div className="space-y-1.5">
                {queueItems.map((item, idx) => (
                  <div
                    key={`${item.id}-${idx}`}
                    className="group flex items-center gap-2.5 rounded-xl p-2 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                  >
                    <button
                      type="button"
                      onClick={() => onPlayQueueIndex(idx)}
                      aria-label={`Play "${item.title}" now`}
                      className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg"
                    >
                      <MediaArtwork
                        src={item.artworkUrl}
                        title={item.title}
                        kind={item.kind}
                        aspect="square"
                        className="h-full w-full"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100">
                        <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                      </span>
                    </button>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {item.title}
                      </p>
                      <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                        {item.kind === 'audio'
                          ? item.artist ?? 'Unknown Artist'
                          : item.director ?? 'Movie'}{' '}
                        · {formatTime(item.durationSec)}
                      </p>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveQueueItem(idx, idx - 1)}
                        aria-label={`Move "${item.title}" up in queue`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 hover:bg-black/5 hover:text-[#1D1D1F] disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === queueItems.length - 1}
                        onClick={() => onMoveQueueItem(idx, idx + 1)}
                        aria-label={`Move "${item.title}" down in queue`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 hover:bg-black/5 hover:text-[#1D1D1F] disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveQueueIndex(idx)}
                        aria-label={`Remove "${item.title}" from queue`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
