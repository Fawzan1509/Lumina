// Lumina Media Player — compact floating mini-player widget
import {
  Disc3,
  ListMusic,
  Maximize2,
  Mic2,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { MediaItem, PlaybackSnapshot, SubtitleStyleState } from '../types/media';
import { formatTime } from '../utils/libraryUtils';
import { getActiveLyricIndex, parseLyricsText } from '../utils/lyrics';
import { MediaArtwork } from './MediaArtwork';

interface MiniPlayerWidgetProps {
  item: MediaItem | null;
  snapshot: PlaybackSnapshot;
  queueItems: MediaItem[];
  sleepRemainingSec: number | null;
  subtitleStyle?: SubtitleStyleState;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onSelectQueueItem: (item: MediaItem) => void;
  onLoadLyricsFile: (itemId: string, text: string) => void;
  onSetSleepTimer: (mins: number | null) => void;
  onExpandFull: () => void;
}

export function MiniPlayerWidget({
  item,
  snapshot,
  queueItems,
  sleepRemainingSec,
  onTogglePlayPause,
  onNext,
  onPrev,
  onSeek,
  onSelectQueueItem,
  onLoadLyricsFile,
  onSetSleepTimer,
  onExpandFull,
}: MiniPlayerWidgetProps) {
  const [tab, setTab] = useState<'controls' | 'queue' | 'lyrics'>('controls');
  const lrcInputRef = useRef<HTMLInputElement | null>(null);

  const lyricLines = useMemo(
    () => (item?.lyricsText ? parseLyricsText(item.lyricsText) : []),
    [item?.lyricsText]
  );
  const activeLyricIdx = useMemo(
    () => getActiveLyricIndex(lyricLines, snapshot.currentTimeSec),
    [lyricLines, snapshot.currentTimeSec]
  );

  const duration = item ? snapshot.durationSec || item.durationSec || 0 : 0;

  return (
    <div
      data-testid="mini-player-widget"
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#141418] text-[#F5F5F7] select-none"
    >
      {/* Top Drag-friendly Header */}
      <div className="flex items-center justify-between border-b border-white/[0.08] px-3.5 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <Disc3 className="h-4 w-4 shrink-0 text-[#0071E3]" />
          <span className="truncate text-[12px] font-semibold">Mini Player · Always on Top</span>
          {sleepRemainingSec !== null && sleepRemainingSec > 0 && (
            <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-tabular text-[10px] text-amber-300">
              <Moon className="h-2.5 w-2.5" />
              {Math.ceil(sleepRemainingSec / 60)}m
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onExpandFull}
          aria-label="Exit Mini Player"
          data-testid="mini-player-expand-btn"
          className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[11px] font-medium hover:bg-white/20"
        >
          <Maximize2 className="h-3 w-3" />
          <span>Expand</span>
        </button>
      </div>

      {/* Mode Tabs */}
      <div className="flex items-center justify-between border-b border-white/[0.06] px-3.5 py-1.5 text-[11.5px]">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTab('controls')}
            className={`rounded-md px-2.5 py-1 font-medium ${tab === 'controls' ? 'bg-[#0071E3] text-white' : 'text-neutral-400 hover:text-white'}`}
          >
            Now Playing
          </button>
          <button
            type="button"
            onClick={() => setTab('queue')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${tab === 'queue' ? 'bg-[#0071E3] text-white' : 'text-neutral-400 hover:text-white'}`}
          >
            <ListMusic className="h-3 w-3" />
            Queue ({queueItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('lyrics')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${tab === 'lyrics' ? 'bg-[#0071E3] text-white' : 'text-neutral-400 hover:text-white'}`}
          >
            <Mic2 className="h-3 w-3" />
            Lyrics
          </button>
        </div>

        <select
          aria-label="Sleep timer"
          value={sleepRemainingSec ? String(Math.ceil(sleepRemainingSec / 60)) : ''}
          onChange={(e) => onSetSleepTimer(e.target.value ? Number(e.target.value) : null)}
          className="rounded border border-white/15 bg-[#1E1E26] px-1.5 py-0.5 text-[11px] text-white"
        >
          <option value="">Sleep Off</option>
          <option value="15">15m</option>
          <option value="30">30m</option>
          <option value="45">45m</option>
          <option value="60">60m</option>
        </select>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5">
        {tab === 'controls' && (
          <div className="flex h-full flex-col justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-white/10">
                <MediaArtwork
                  src={item?.artworkUrl}
                  title={item?.title ?? 'Lumina'}
                  kind={item?.kind ?? 'audio'}
                  aspect="square"
                  className="h-full w-full"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold">
                  {item ? item.title : 'Nothing playing'}
                </p>
                <p className="truncate text-[12px] text-neutral-400">
                  {item?.artist || item?.director || 'Choose music or a movie'}
                </p>
                {activeLyricIdx >= 0 && lyricLines[activeLyricIdx] && (
                  <p className="mt-1 truncate text-[11.5px] font-medium text-[#66B2FF]">
                    ♪ {lyricLines[activeLyricIdx].text}
                  </p>
                )}
              </div>
            </div>

            {/* Scrub Bar */}
            <div>
              <input
                type="range"
                min={0}
                max={Math.max(1, duration)}
                step={0.5}
                value={Math.min(snapshot.currentTimeSec, duration || 1)}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Seek timeline"
                className="lumina-slider w-full"
              />
              <div className="mt-1 flex justify-between font-mono-tabular text-[11px] text-neutral-400">
                <span>{formatTime(snapshot.currentTimeSec)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* Transport */}
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onTogglePlayPause}
                aria-label={snapshot.status === 'playing' ? 'Pause' : 'Play'}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0071E3] text-white hover:bg-[#0077ED]"
              >
                {snapshot.status === 'playing' ? (
                  <Pause className="h-5 w-5 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-5 w-5 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={onNext}
                aria-label="Next"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {tab === 'queue' && (
          <div className="space-y-1.5">
            {queueItems.length === 0 ? (
              <p className="py-6 text-center text-[12px] text-neutral-400">Up Next queue is empty.</p>
            ) : (
              queueItems.map((qi) => (
                <button
                  key={qi.id}
                  type="button"
                  onClick={() => onSelectQueueItem(qi)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-2.5 py-2 text-left text-[12px] hover:bg-white/[0.09]"
                >
                  <span className="truncate font-medium">{qi.title}</span>
                  <span className="font-mono-tabular text-[11px] text-neutral-400">
                    {formatTime(qi.durationSec)}
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        {tab === 'lyrics' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-neutral-400">
                Supports synced .lrc &amp; plain text lyrics
              </span>
              {item && (
                <>
                  <input
                    ref={lrcInputRef}
                    type="file"
                    accept=".lrc,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f && item) {
                        void f.text().then((txt) => onLoadLyricsFile(item.id, txt));
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => lrcInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-[11px] hover:bg-white/20"
                  >
                    <Upload className="h-3 w-3" />
                    Load .lrc/.txt
                  </button>
                </>
              )}
            </div>
            {lyricLines.length === 0 ? (
              <p className="py-5 text-center text-[12px] text-neutral-400">
                No lyrics loaded for this track yet.
              </p>
            ) : (
              <div className="space-y-1.5 text-[12.5px]">
                {lyricLines.map((line, i) => (
                  <p
                    key={`${i}-${line.timeSec}`}
                    className={
                      i === activeLyricIdx
                        ? 'font-semibold text-[#66B2FF]'
                        : 'text-neutral-400'
                    }
                  >
                    {line.text}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
