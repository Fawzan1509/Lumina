import {
  Activity,
  AlertCircle,
  BatteryCharging,
  ListVideo,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { memo, useEffect, useState } from 'react';
import type {
  MediaItem,
  PlaybackSnapshot,
  RepeatMode,
  VisualizerThemeId,
} from '../types/media';
import type { BatterySaverPolicy } from '../utils/batterySaver';
import { formatTime } from '../utils/libraryUtils';
import { MediaArtwork } from './MediaArtwork';

interface MiniPlayerBarProps {
  item: MediaItem | null;
  snapshot: PlaybackSnapshot;
  shuffle: boolean;
  repeatMode: RepeatMode;
  queueCount: number;
  batteryPolicy: BatterySaverPolicy;
  visualizerEnabled: boolean;
  visualizerTheme?: VisualizerThemeId;
  sleepRemainingSec?: number | null;
  focusMode?: boolean;
  getVisualizerLevels?: (bars?: number) => number[];
  onTogglePlayPause: () => void;
  onSeek: (timeSec: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onPlaybackRateChange: (rate: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleBatterySaver: () => void;
  onOpenQueue: () => void;
  onOpenCompatibility: () => void;
  onCopyPlaybackReport: () => void;
  onEnterMiniPlayer?: () => void;
  onToggleFocusMode?: () => void;
  onExpandVideo?: () => void;
  onPlayQuickSample?: () => void;
}

const RATES = [0.75, 1, 1.25, 1.5, 2];

export const MiniPlayerBar = memo(function MiniPlayerBar({
  item,
  snapshot,
  shuffle,
  repeatMode,
  queueCount,
  batteryPolicy,
  visualizerEnabled,
  visualizerTheme = 'bars',
  sleepRemainingSec = null,
  focusMode = false,
  getVisualizerLevels,
  onTogglePlayPause,
  onSeek,
  onPrev,
  onNext,
  onVolumeChange,
  onToggleMute,
  onPlaybackRateChange,
  onToggleShuffle,
  onCycleRepeat,
  onToggleBatterySaver,
  onOpenQueue,
  onOpenCompatibility,
  onCopyPlaybackReport,
  onEnterMiniPlayer,
  onToggleFocusMode,
  onExpandVideo,
  onPlayQuickSample,
}: MiniPlayerBarProps) {
  const [levels, setLevels] = useState<number[]>([0.2, 0.35, 0.25, 0.4, 0.2]);

  const showVisualizer = visualizerEnabled && !batteryPolicy.suspendVisualizer;

  // Strictly stops visualizer timer when paused, idle, or Battery-Saving Mode is active
  useEffect(() => {
    if (!showVisualizer || snapshot.status !== 'playing' || !getVisualizerLevels) {
      return;
    }
    const timer = window.setInterval(() => {
      setLevels(getVisualizerLevels(5));
    }, 120);
    return () => window.clearInterval(timer);
  }, [showVisualizer, snapshot.status, getVisualizerLevels]);

  const duration = item ? snapshot.durationSec || item.durationSec || 0 : 0;
  const progressPct =
    duration > 0 ? Math.min(100, (snapshot.currentTimeSec / duration) * 100) : 0;
  const effectiveVolume = snapshot.muted ? 0 : snapshot.volume;
  const volumePct = Math.round(effectiveVolume * 100);
  const isBoosted = effectiveVolume > 1.005;

  const statusText = !item
    ? 'Select a movie or track to start playing'
    : snapshot.status === 'loading'
    ? 'Loading...'
    : snapshot.status === 'error'
    ? snapshot.errorMessage || 'Playback error'
    : snapshot.status === 'ended'
    ? 'Ended'
    : item.kind === 'audio'
    ? `${item.artist ?? 'Unknown Artist'}${item.album ? ` · ${item.album}` : ''}`
    : `${item.director ?? 'Movie'}${item.year ? ` · ${item.year}` : ''}`;

  const cycleRate = () => {
    const idx = RATES.indexOf(snapshot.playbackRate);
    const next = RATES[(idx + 1) % RATES.length];
    onPlaybackRateChange(next);
  };

  return (
    <div
      role="region"
      aria-label="Now playing controls"
      data-testid="mini-player-bar"
      data-playback-status={item ? snapshot.status : 'idle'}
      data-battery-saving={batteryPolicy.isActive ? 'true' : 'false'}
      className="z-30 shrink-0 border-t border-black/[0.08] bg-white/[0.98] px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#16161B]/[0.98] sm:px-6"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2 md:grid md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.45fr)_minmax(0,1.25fr)] md:items-center md:gap-4">
        {/* Left: Artwork + Title & Artist */}
        <div className="flex min-w-0 items-center gap-3">
          {item ? (
            <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-black/[0.08] shadow-xs dark:border-white/[0.09]">
              <MediaArtwork
                src={item.artworkUrl}
                title={item.title}
                kind={item.kind}
                aspect="square"
                className="h-full w-full"
              />
            </div>
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-black/[0.07] bg-[#F5F5F7] text-neutral-400 dark:border-white/[0.08] dark:bg-[#22222A] dark:text-neutral-500">
              <Music className="h-4 w-4" aria-hidden="true" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                {item ? item.title : 'Now Playing'}
              </p>

              {/* Built-in Plugin-Free Visualizer Themes (automatically paused in Battery-Saving Mode) */}
              {item && showVisualizer && snapshot.status === 'playing' && (
                <span
                  aria-hidden="true"
                  data-testid="audio-visualizer-bars"
                  data-visualizer-theme={visualizerTheme}
                  className="inline-flex h-3.5 items-end gap-[2px] shrink-0"
                >
                  {visualizerTheme === 'pulse' ? (
                    <span
                      className="inline-block h-3 w-3 rounded-full bg-[#0071E3] dark:bg-[#4EA4FF] transition-transform duration-100"
                      style={{ transform: `scale(${0.65 + (levels[0] ?? 0.3) * 0.65})` }}
                    />
                  ) : visualizerTheme === 'minimal' ? (
                    <span className="h-1.5 w-8 overflow-hidden rounded-full bg-black/15 dark:bg-white/15">
                      <span
                        className="block h-full rounded-full bg-[#0071E3] dark:bg-[#4EA4FF]"
                        style={{ width: `${Math.max(15, Math.round((levels[1] ?? 0.4) * 100))}%` }}
                      />
                    </span>
                  ) : (
                    levels.map((lv, i) => (
                      <span
                        key={i}
                        className={`${
                          visualizerTheme === 'wave' ? 'w-[3px] rounded-sm' : 'w-[2.5px] rounded-full'
                        } bg-[#0071E3] dark:bg-[#4EA4FF] transition-[height] duration-100`}
                        style={{ height: `${Math.max(22, Math.round(lv * 100))}%` }}
                      />
                    ))
                  )}
                </span>
              )}

              {item?.kind === 'video' && onExpandVideo && (
                <button
                  type="button"
                  onClick={onExpandVideo}
                  aria-label="Expand video player"
                  title="Open cinema player"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-black/5 hover:text-[#0071E3] dark:text-neutral-400 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <p
                className={`flex min-w-0 items-center gap-1.5 truncate text-[12px] ${
                  snapshot.status === 'error'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                {snapshot.status === 'loading' && (
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[#0071E3]" />
                )}
                {snapshot.status === 'error' && (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">{statusText}</span>
              </p>
              {snapshot.status === 'error' && (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenCompatibility}
                    className="text-[11.5px] font-medium text-[#0071E3] hover:underline dark:text-[#66B2FF]"
                  >
                    Details
                  </button>
                  <button
                    type="button"
                    onClick={onCopyPlaybackReport}
                    className="text-[11.5px] font-medium text-red-600 hover:underline dark:text-red-400"
                  >
                    Report Problem
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Center: Transport & Seek */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              aria-pressed={shuffle}
              title="Shuffle"
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
                shuffle
                  ? 'bg-[#0071E3]/12 text-[#0071E3] dark:text-[#66B2FF]'
                  : 'text-neutral-500 hover:bg-black/5 hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-white'
              }`}
            >
              <Shuffle className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              disabled={!item}
              aria-label="Previous item"
              title="Previous"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#1D1D1F] hover:bg-black/5 disabled:opacity-35 dark:text-[#F5F5F7] dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (item) {
                  onTogglePlayPause();
                } else {
                  onPlayQuickSample?.();
                }
              }}
              disabled={!item && !onPlayQuickSample}
              aria-label={snapshot.status === 'playing' ? 'Pause' : 'Play'}
              title={snapshot.status === 'playing' ? 'Pause (Space)' : 'Play (Space)'}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1D1D1F] text-white shadow-xs transition-transform hover:scale-[1.04] active:scale-[0.97] disabled:opacity-35 dark:bg-[#F5F5F7] dark:text-[#111114] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#17171C]"
            >
              {snapshot.status === 'playing' ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={!item}
              aria-label="Next item"
              title="Next"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#1D1D1F] hover:bg-black/5 disabled:opacity-35 dark:text-[#F5F5F7] dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}`}
              title={`Repeat: ${repeatMode}`}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
                repeatMode !== 'off'
                  ? 'bg-[#0071E3]/12 text-[#0071E3] dark:text-[#66B2FF]'
                  : 'text-neutral-500 hover:bg-black/5 hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-white'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="h-3.5 w-3.5" />
              ) : (
                <Repeat className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <div className="flex w-full items-center gap-2.5">
            <span className="w-9 text-right font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400">
              {item ? formatTime(snapshot.currentTimeSec) : '0:00'}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              disabled={!item}
              value={item ? Math.min(snapshot.currentTimeSec, duration || 1) : 0}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Seek track position"
              className="lumina-slider flex-1 disabled:opacity-40"
              style={{
                background: `linear-gradient(to right, #0071E3 ${progressPct}%, rgba(128,128,136,0.26) 0%)`,
                borderRadius: '9999px',
              }}
            />
            <span className="w-9 font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400">
              {item ? formatTime(duration) : '0:00'}
            </span>
          </div>
        </div>

        {/* Right: Battery-Saving Toggle, Speed, Volume (up to 200%), Compatibility & Queue */}
        <div className="hidden items-center justify-end gap-1 md:flex">
          <button
            type="button"
            onClick={onToggleBatterySaver}
            aria-pressed={batteryPolicy.isActive}
            aria-label={`Battery-saving mode: ${batteryPolicy.statusLabel}${
              batteryPolicy.isActive ? ' (active)' : ''
            }`}
            title={`Battery Saving: ${batteryPolicy.statusLabel}. ${batteryPolicy.detailLabel}`}
            data-testid="mini-battery-saver-toggle"
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
              batteryPolicy.isActive
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'text-neutral-600 hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/10'
            }`}
          >
            <BatteryCharging className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden xl:inline">
              {batteryPolicy.effectiveState === 'following-windows-active'
                ? 'Windows Saver'
                : batteryPolicy.isActive
                ? 'Battery Saving'
                : 'Eco'}
            </span>
          </button>

          <button
            type="button"
            onClick={cycleRate}
            aria-label={`Playback speed ${snapshot.playbackRate}x, click to cycle`}
            title="Cycle playback speed ([ / ])"
            className="h-8 rounded-lg px-2 font-mono-tabular text-[12px] font-medium text-neutral-600 hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
          >
            {snapshot.playbackRate}×
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={snapshot.muted ? 'Unmute' : 'Mute'}
            title={snapshot.muted ? 'Unmute (M)' : 'Mute (M)'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
          >
            {snapshot.muted || snapshot.volume === 0 ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={effectiveVolume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            aria-label="Audio volume (up to 200% boost)"
            title={`Volume: ${volumePct}%`}
            className="lumina-slider w-16 lg:w-20"
            style={{
              background: `linear-gradient(to right, ${
                isBoosted ? '#F59E0B' : '#0071E3'
              } ${(effectiveVolume / 2) * 100}%, rgba(128,128,136,0.26) 0%)`,
              borderRadius: '9999px',
            }}
          />

          <span
            className={`w-9 font-mono-tabular text-[11px] text-right ${
              isBoosted
                ? 'font-semibold text-amber-600 dark:text-amber-400'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            {volumePct}%
          </span>

          {sleepRemainingSec !== null && sleepRemainingSec > 0 && (
            <span
              title="Sleep timer countdown"
              className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono-tabular text-[11px] font-medium text-amber-700 dark:text-amber-300"
            >
              <Moon className="h-3 w-3" />
              {Math.ceil(sleepRemainingSec / 60)}m
            </span>
          )}

          {onToggleFocusMode && (
            <button
              type="button"
              onClick={onToggleFocusMode}
              aria-pressed={focusMode}
              title="Focus Mode (hide sidebar distractions)"
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                focusMode
                  ? 'bg-[#0071E3]/15 text-[#0071E3] dark:text-[#66B2FF]'
                  : 'text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10'
              }`}
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </button>
          )}

          {onEnterMiniPlayer && (
            <button
              type="button"
              onClick={onEnterMiniPlayer}
              aria-label="Open compact always-on-top Mini Player"
              title="Mini Player Mode (always-on-top artwork, queue & lyrics)"
              data-testid="enter-mini-player-btn"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
            >
              <PictureInPicture2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCompatibility}
            aria-label="Open media compatibility diagnostics"
            title="Media Compatibility & Codecs"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
          >
            <Activity className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenQueue}
            aria-label={`Open playback queue (${queueCount} items)`}
            title="Up Next queue (Q)"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-neutral-600 hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
          >
            <ListVideo className="h-4 w-4" />
            <span className="font-mono-tabular">{queueCount}</span>
          </button>
        </div>
      </div>
    </div>
  );
});
