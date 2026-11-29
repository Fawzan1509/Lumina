// Lumina Media Player — home theater 10-foot overlay
import {
  BatteryCharging,
  Gamepad2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem, PlaybackSnapshot } from '../types/media';
import type { BatterySaverPolicy } from '../utils/batterySaver';
import { formatTime } from '../utils/libraryUtils';
import { moveTheaterFocusIndex } from '../utils/spokenMedia';
import { MediaArtwork } from './MediaArtwork';

interface HomeTheaterOverlayProps {
  open: boolean;
  library: MediaItem[];
  currentItem: MediaItem | null;
  snapshot: PlaybackSnapshot;
  audioDelaySec: number;
  subtitleDelaySec: number;
  sleepRemainingSec: number | null;
  batteryPolicy: BatterySaverPolicy;
  highContrast?: boolean;
  onClose: () => void;
  onPlayItem: (item: MediaItem) => void;
  onTogglePlayPause: () => void;
  onSkip: (deltaSec: number) => void;
  onVolumeChange: (vol: number) => void;
  onChangeAudioDelay: (delaySec: number) => void;
  onChangeSubtitleDelay: (delaySec: number) => void;
  onSetSleepTimer: (mins: number | null) => void;
}

export function HomeTheaterOverlay({
  open,
  library,
  currentItem,
  snapshot,
  audioDelaySec,
  subtitleDelaySec,
  sleepRemainingSec,
  batteryPolicy,
  highContrast = false,
  onClose,
  onPlayItem,
  onTogglePlayPause,
  onSkip,
  onVolumeChange,
  onChangeAudioDelay,
  onChangeSubtitleDelay,
  onSetSleepTimer,
}: HomeTheaterOverlayProps) {
  const featuredItems = useMemo(() => {
    const videos = library.filter((m) => m.kind === 'video');
    const audio = library.filter((m) => m.kind === 'audio');
    return [...videos, ...audio].slice(0, 12);
  }, [library]);

  const [focusedIdx, setFocusedIdx] = useState(0);
  const [gamepadName, setGamepadName] = useState<string | null>(null);
  const lastPadInputRef = useRef<number>(0);

  // Keyboard 10-foot TV navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFocusedIdx((i) => moveTheaterFocusIndex(i, featuredItems.length, 4, 'right'));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFocusedIdx((i) => moveTheaterFocusIndex(i, featuredItems.length, 4, 'left'));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedIdx((i) => moveTheaterFocusIndex(i, featuredItems.length, 4, 'down'));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedIdx((i) => moveTheaterFocusIndex(i, featuredItems.length, 4, 'up'));
      } else if (e.key === 'Enter') {
        const activeEl = document.activeElement as HTMLElement | null;
        if (activeEl && activeEl.tagName === 'BUTTON' && activeEl.closest('[data-testid="home-theater-overlay"]')) {
          return;
        }
        e.preventDefault();
        const chosen = featuredItems[focusedIdx];
        if (chosen) onPlayItem(chosen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, featuredItems, focusedIdx, onClose, onPlayItem]);

  // Game-controller (Gamepad API) polling ONLY when Home Theater Mode is open (slower interval in Battery Saver)
  useEffect(() => {
    if (!open || typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const intervalMs = batteryPolicy.isActive ? 280 : 120;
    const timer = window.setInterval(() => {
      const pads = navigator.getGamepads();
      const pad = Array.from(pads).find((p) => p && p.connected);
      if (!pad) {
        setGamepadName(null);
        return;
      }
      setGamepadName(pad.id);
      const now = Date.now();
      if (now - lastPadInputRef.current < 220) return;

      const axX = pad.axes[0] ?? 0;
      const axY = pad.axes[1] ?? 0;
      const dLeft = pad.buttons[14]?.pressed || axX < -0.6;
      const dRight = pad.buttons[15]?.pressed || axX > 0.6;
      const dUp = pad.buttons[12]?.pressed || axY < -0.6;
      const dDown = pad.buttons[13]?.pressed || axY > 0.6;
      const aBtn = pad.buttons[0]?.pressed;
      const bBtn = pad.buttons[1]?.pressed;
      const xBtn = pad.buttons[2]?.pressed;

      if (dRight) {
        lastPadInputRef.current = now;
        setFocusedIdx((i) => moveTheaterFocusIndex(i, featuredItems.length, 4, 'right'));
      } else if (dLeft) {
        lastPadInputRef.current = now;
        setFocusedIdx((i) => moveTheaterFocusIndex(i, featuredItems.length, 4, 'left'));
      } else if (dDown) {
        lastPadInputRef.current = now;
        setFocusedIdx((i) => moveTheaterFocusIndex(i, featuredItems.length, 4, 'down'));
      } else if (dUp) {
        lastPadInputRef.current = now;
        setFocusedIdx((i) => moveTheaterFocusIndex(i, featuredItems.length, 4, 'up'));
      } else if (aBtn) {
        lastPadInputRef.current = now;
        const chosen = featuredItems[focusedIdx];
        if (chosen) onPlayItem(chosen);
      } else if (xBtn) {
        lastPadInputRef.current = now;
        onTogglePlayPause();
      } else if (bBtn) {
        lastPadInputRef.current = now;
        onClose();
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [open, batteryPolicy.isActive, featuredItems, focusedIdx, onPlayItem, onTogglePlayPause, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Home Theater TV Mode"
      data-testid="home-theater-overlay"
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden p-6 sm:p-10 text-white ${
        highContrast ? 'bg-black' : 'bg-[#0C0D12]'
      }`}
    >
      {/* Top 10-foot Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#66B2FF]">
            Home Theater Mode · Keyboard &amp; Controller Ready
          </p>
          <h1 className="mt-1 font-display text-[26px] sm:text-[32px] font-semibold tracking-tight">
            {currentItem ? currentItem.title : 'Choose Something to Watch or Listen'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {batteryPolicy.isActive && (
            <span className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500/20 px-4 py-2 text-[13px] font-semibold text-emerald-200">
              <BatteryCharging className="h-4 w-4" aria-hidden="true" />
              Battery Saving Respected
            </span>
          )}
          <span className="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-2 text-[13px] text-white/85">
            <Gamepad2 className="h-4 w-4 text-[#66B2FF]" aria-hidden="true" />
            <span>{gamepadName ? 'Controller Active' : 'Arrows + Enter / Gamepad'}</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            data-testid="home-theater-close-btn"
            aria-label="Exit Home Theater Mode"
            className="inline-flex h-12 items-center gap-2 rounded-2xl bg-white/14 px-5 text-[15px] font-semibold hover:bg-white/25 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#66B2FF]"
          >
            <X className="h-5 w-5" />
            <span>Exit TV Mode</span>
          </button>
        </div>
      </header>

      {/* Large Remote-Friendly Tiles */}
      <div className="my-6 flex-1 overflow-y-auto pr-1">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {featuredItems.map((item, idx) => {
            const focused = idx === focusedIdx;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFocusedIdx(idx);
                  onPlayItem(item);
                }}
                data-testid={`theater-card-${idx}`}
                className={`group flex flex-col overflow-hidden rounded-2xl border-2 text-left transition-transform focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#66B2FF] ${
                  focused
                    ? `border-[#66B2FF] bg-[#1E2436] ${batteryPolicy.reduceUiAnimations ? '' : 'scale-[1.03] shadow-2xl'}`
                    : 'border-white/12 bg-white/[0.06] hover:border-white/35'
                }`}
              >
                <div className="aspect-video w-full overflow-hidden bg-black">
                  <MediaArtwork
                    src={item.artworkUrl}
                    title={item.title}
                    kind={item.kind}
                    aspect="video"
                  />
                </div>
                <div className="p-4">
                  <p className="truncate font-display text-[17px] font-semibold text-white">
                    {item.title}
                  </p>
                  <p className="mt-1 truncate text-[13px] text-white/65">
                    {item.showTitle
                      ? `${item.showTitle} · S${item.seasonNumber ?? 1}E${item.episodeNumber ?? 1}`
                      : item.director || item.artist || item.kind.toUpperCase()}
                    {item.durationSec > 0 ? ` · ${formatTime(item.durationSec)}` : ''}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Large TV Bottom Control Deck: Transport + Audio/Sub Delay + Sleep Timer */}
      <footer className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-xl">
        {/* Giant Transport Buttons */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onSkip(-15)}
            aria-label="Rewind 15 seconds"
            className="flex h-13 items-center gap-1.5 rounded-2xl bg-white/14 px-4 text-[15px] font-semibold hover:bg-white/24 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#66B2FF]"
          >
            <RotateCcw className="h-5 w-5" />
            <span>-15s</span>
          </button>
          <button
            type="button"
            onClick={onTogglePlayPause}
            aria-label={snapshot.status === 'playing' ? 'Pause playback' : 'Play playback'}
            data-testid="theater-play-pause-btn"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-[#0071E3] text-white shadow-lg hover:bg-[#0077ED] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
          >
            {snapshot.status === 'playing' ? (
              <Pause className="h-6 w-6 fill-current" />
            ) : (
              <Play className="ml-0.5 h-6 w-6 fill-current" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onSkip(15)}
            aria-label="Skip forward 15 seconds"
            className="flex h-13 items-center gap-1.5 rounded-2xl bg-white/14 px-4 text-[15px] font-semibold hover:bg-white/24 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#66B2FF]"
          >
            <span>+15s</span>
            <RotateCw className="h-5 w-5" />
          </button>
          <div className="hidden items-center gap-2 pl-2 sm:flex">
            <Volume2 className="h-5 w-5 text-white/80" />
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={snapshot.volume}
              aria-label="Home Theater volume"
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="lumina-slider w-28"
            />
          </div>
        </div>

        {/* Audio Delay, Subtitle Delay & Sleep Timer */}
        <div className="flex flex-wrap items-center gap-4 text-[13px]">
          <div className="flex items-center gap-1.5 rounded-xl bg-black/35 px-3 py-2">
            <span className="text-white/70">Audio Sync:</span>
            <button
              type="button"
              data-testid="theater-audio-delay-minus"
              onClick={() => onChangeAudioDelay(Math.round((audioDelaySec - 0.1) * 10) / 10)}
              className="rounded bg-white/15 px-2 py-0.5 font-mono-tabular hover:bg-white/25"
            >
              -100ms
            </button>
            <span className="min-w-[54px] text-center font-mono-tabular text-[#66B2FF]">
              {Math.round(audioDelaySec * 1000)}ms
            </span>
            <button
              type="button"
              data-testid="theater-audio-delay-plus"
              onClick={() => onChangeAudioDelay(Math.round((audioDelaySec + 0.1) * 10) / 10)}
              className="rounded bg-white/15 px-2 py-0.5 font-mono-tabular hover:bg-white/25"
            >
              +100ms
            </button>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl bg-black/35 px-3 py-2">
            <span className="text-white/70">Sub Sync:</span>
            <button
              type="button"
              data-testid="theater-sub-delay-minus"
              onClick={() => onChangeSubtitleDelay(Math.round((subtitleDelaySec - 0.1) * 10) / 10)}
              className="rounded bg-white/15 px-2 py-0.5 font-mono-tabular hover:bg-white/25"
            >
              -0.1s
            </button>
            <span className="min-w-[44px] text-center font-mono-tabular text-[#66B2FF]">
              {subtitleDelaySec >= 0 ? `+${subtitleDelaySec.toFixed(1)}` : subtitleDelaySec.toFixed(1)}s
            </span>
            <button
              type="button"
              data-testid="theater-sub-delay-plus"
              onClick={() => onChangeSubtitleDelay(Math.round((subtitleDelaySec + 0.1) * 10) / 10)}
              className="rounded bg-white/15 px-2 py-0.5 font-mono-tabular hover:bg-white/25"
            >
              +0.1s
            </button>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl bg-black/35 px-3 py-2">
            <Moon className="h-4 w-4 text-amber-300" aria-hidden="true" />
            {[30, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSetSleepTimer(m)}
                className="rounded bg-white/15 px-2.5 py-0.5 font-medium hover:bg-white/25"
              >
                {m}m
              </button>
            ))}
            {sleepRemainingSec !== null && (
              <button
                type="button"
                onClick={() => onSetSleepTimer(null)}
                className="rounded bg-red-500/25 px-2 py-0.5 text-red-200"
              >
                {Math.ceil(sleepRemainingSec / 60)}m ×
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
