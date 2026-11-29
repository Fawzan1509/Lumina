// Lumina Media Player — side-by-side video compare modal
import {
  BatteryCharging,
  Columns2,
  Cpu,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem, SubtitleTrack } from '../types/media';
import { formatTime } from '../utils/libraryUtils';
import { getActiveSubtitleCues, parseSubtitleContent } from '../utils/subtitles';
import {
  COMPARE_SPEED_OPTIONS,
  computeCompareDriftCorrection,
  evaluateCompareResourcePolicy,
} from '../utils/videoCompare';

interface VideoCompareModalProps {
  open: boolean;
  videos: MediaItem[];
  batterySaverActive: boolean;
  onToggleBatterySaver: () => void;
  onClose: () => void;
}

export function VideoCompareModal({
  open,
  videos,
  batterySaverActive,
  onToggleBatterySaver,
  onClose,
}: VideoCompareModalProps) {
  const policy = useMemo(
    () =>
      evaluateCompareResourcePolicy({
        batterySaverActive,
        hardwareConcurrency:
          typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 4,
        deviceMemoryGb:
          typeof navigator !== 'undefined'
            ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
            : 8,
      }),
    [batterySaverActive]
  );

  const [itemAId, setItemAId] = useState<string>(() => videos[0]?.id ?? '');
  const [itemBId, setItemBId] = useState<string>(() => videos[1]?.id ?? videos[0]?.id ?? '');
  const [localUrlA, setLocalUrlA] = useState<string | null>(null);
  const [localUrlB, setLocalUrlB] = useState<string | null>(null);
  const [subTrackA, setSubTrackA] = useState<SubtitleTrack | null>(null);
  const [subTrackB, setSubTrackB] = useState<SubtitleTrack | null>(null);
  const [volA, setVolA] = useState(0.8);
  const [volB, setVolB] = useState(0.0);
  const [mutedA, setMutedA] = useState(false);
  const [mutedB, setMutedB] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [subtitleOffsetSec, setSubtitleOffsetSec] = useState(0);

  const videoARef = useRef<HTMLVideoElement | null>(null);
  const videoBRef = useRef<HTMLVideoElement | null>(null);
  const fileARef = useRef<HTMLInputElement | null>(null);
  const fileBRef = useRef<HTMLInputElement | null>(null);
  const subARef = useRef<HTMLInputElement | null>(null);
  const subBRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (localUrlA) URL.revokeObjectURL(localUrlA);
    };
  }, [localUrlA]);

  useEffect(() => {
    return () => {
      if (localUrlB) URL.revokeObjectURL(localUrlB);
    };
  }, [localUrlB]);

  useEffect(() => {
    if (!policy.allowed && playing) {
      videoARef.current?.pause();
      videoBRef.current?.pause();
      setPlaying(false);
    }
  }, [policy.allowed, playing]);

  useEffect(() => {
    if (videoARef.current) {
      videoARef.current.volume = mutedA ? 0 : volA;
      videoARef.current.playbackRate = playbackRate;
    }
    if (videoBRef.current) {
      videoBRef.current.volume = mutedB ? 0 : volB;
      videoBRef.current.playbackRate = playbackRate;
    }
  }, [volA, volB, mutedA, mutedB, playbackRate]);

  if (!open) return null;

  const srcA = localUrlA || videos.find((v) => v.id === itemAId)?.sourceUrl || '';
  const srcB = localUrlB || videos.find((v) => v.id === itemBId)?.sourceUrl || '';

  const handleLoadLocalVideo = (side: 'A' | 'B', file: File) => {
    const url = URL.createObjectURL(file);
    if (side === 'A') {
      if (localUrlA) URL.revokeObjectURL(localUrlA);
      setLocalUrlA(url);
    } else {
      if (localUrlB) URL.revokeObjectURL(localUrlB);
      setLocalUrlB(url);
    }
  };

  const handleLoadSubFile = async (side: 'A' | 'B', file: File) => {
    const txt = await file.text();
    const parsed = parseSubtitleContent(txt, file.name);
    if (side === 'A') setSubTrackA(parsed);
    else setSubTrackB(parsed);
  };

  const handleSyncTogglePlay = async () => {
    if (!policy.allowed) return;
    const va = videoARef.current;
    const vb = videoBRef.current;
    if (!va || !vb) return;
    if (playing) {
      va.pause();
      vb.pause();
      setPlaying(false);
    } else {
      vb.currentTime = va.currentTime;
      await Promise.allSettled([va.play(), vb.play()]);
      setPlaying(true);
    }
  };

  const handleSyncSeek = (target: number) => {
    const clamped = Math.max(0, durationSec > 0 ? Math.min(durationSec, target) : target);
    setCurrentSec(clamped);
    if (videoARef.current) videoARef.current.currentTime = clamped;
    if (videoBRef.current) videoBRef.current.currentTime = clamped;
  };

  const handleTimeUpdateA = () => {
    const va = videoARef.current;
    const vb = videoBRef.current;
    if (!va) return;
    setCurrentSec(va.currentTime || 0);
    if (Number.isFinite(va.duration) && va.duration > 0) {
      setDurationSec(va.duration);
    }
    if (vb && playing) {
      const fix = computeCompareDriftCorrection(va.currentTime, vb.currentTime, 0.15);
      if (fix !== null) vb.currentTime = fix;
    }
  };

  const cuesA = subTrackA
    ? getActiveSubtitleCues(subTrackA.cues, currentSec, subtitleOffsetSec)
    : [];
  const cuesB = subTrackB
    ? getActiveSubtitleCues(subTrackB.cues, currentSec, subtitleOffsetSec)
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Video Compare Mode"
      data-testid="video-compare-modal"
      className="fixed inset-0 z-50 flex flex-col bg-[#0F1015] text-white"
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-3.5">
        <div className="flex items-center gap-2.5">
          <Columns2 className="h-5 w-5 text-[#66B2FF]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-[16px] font-semibold">
              Video Compare Mode · Side-by-Side Sync
            </h2>
            <p className="text-[11.5px] text-white/60">
              Compare remasters, encodes, or subtitle translations with independent audio &amp; subtitle tracks.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {policy.limitedMode && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11.5px] text-amber-200">
              <Cpu className="h-3.5 w-3.5" />
              <span>Max {policy.maxPlaybackRate}×</span>
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Video Compare Mode"
            className="flex h-8.5 w-8.5 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Disabled State when Battery Saver Active or Low-Resource Host */}
      {!policy.allowed ? (
        <div
          data-testid="video-compare-blocked"
          className="flex flex-1 flex-col items-center justify-center px-6 text-center"
        >
          <BatteryCharging className="h-10 w-10 text-emerald-400" aria-hidden="true" />
          <h3 className="mt-3 font-display text-[19px] font-semibold">
            Dual-Stream Compare Suspended
          </h3>
          <p className="mt-1.5 max-w-md text-[13px] text-white/75">{policy.reason}</p>
          {batterySaverActive && (
            <button
              type="button"
              onClick={onToggleBatterySaver}
              className="mt-4 h-9 rounded-xl bg-[#0071E3] px-4 text-[12.5px] font-medium text-white hover:bg-[#0077ED]"
            >
              Turn Off Battery-Saving Mode
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Side-by-Side Comparison Stage */}
          <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
            {[
              {
                side: 'A' as const,
                itemId: itemAId,
                setItemId: setItemAId,
                clearLocalUrl: () => setLocalUrlA(null),
                src: srcA,
                ref: videoARef,
                fileRef: fileARef,
                subRef: subARef,
                vol: volA,
                setVol: setVolA,
                muted: mutedA,
                setMuted: setMutedA,
                subTrack: subTrackA,
                cues: cuesA,
                onTimeUpdate: handleTimeUpdateA,
              },
              {
                side: 'B' as const,
                itemId: itemBId,
                setItemId: setItemBId,
                clearLocalUrl: () => setLocalUrlB(null),
                src: srcB,
                ref: videoBRef,
                fileRef: fileBRef,
                subRef: subBRef,
                vol: volB,
                setVol: setVolB,
                muted: mutedB,
                setMuted: setMutedB,
                subTrack: subTrackB,
                cues: cuesB,
                onTimeUpdate: undefined,
              },
            ].map((pane) => (
              <div
                key={pane.side}
                data-testid={`compare-pane-${pane.side}`}
                className="flex flex-col rounded-2xl border border-white/12 bg-[#16171E] p-3 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-semibold text-[#66B2FF]">Version {pane.side}</span>
                  <select
                    aria-label={`Select library video for Version ${pane.side}`}
                    value={pane.itemId}
                    onChange={(e) => {
                      pane.clearLocalUrl();
                      pane.setItemId(e.target.value);
                    }}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-white/14 bg-black/40 px-2 text-[12px] text-white"
                  >
                    {videos.map((v) => (
                      <option key={`${pane.side}-${v.id}`} value={v.id}>
                        {v.title} ({v.fileName})
                      </option>
                    ))}
                  </select>
                  <input
                    ref={pane.fileRef}
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleLoadLocalVideo(pane.side, f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => pane.fileRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/10 px-2.5 text-[11px] hover:bg-white/20"
                  >
                    <Upload className="h-3 w-3" />
                    <span>File</span>
                  </button>
                </div>

                {/* Video + Independent Subtitle Box */}
                <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
                  <video
                    ref={pane.ref}
                    src={pane.src}
                    playsInline
                    onTimeUpdate={pane.onTimeUpdate}
                    className="h-full w-full object-contain"
                  />
                  {pane.cues.length > 0 && (
                    <div className="pointer-events-none absolute inset-x-4 bottom-3 flex flex-col items-center text-center">
                      {pane.cues.map((c) => (
                        <p
                          key={c.id}
                          className="rounded-md bg-black/80 px-3 py-1 text-[13px] font-medium text-white shadow"
                        >
                          {c.text}
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                {/* Independent Per-Side Volume + Subtitle Loader */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => pane.setMuted(!pane.muted)}
                      aria-label={`Mute Version ${pane.side}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10"
                    >
                      {pane.muted || pane.vol === 0 ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={pane.muted ? 0 : pane.vol}
                      aria-label={`Volume Version ${pane.side}`}
                      onChange={(e) => {
                        pane.setMuted(false);
                        pane.setVol(Number(e.target.value));
                      }}
                      className="lumina-slider w-24"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      ref={pane.subRef}
                      type="file"
                      accept=".srt,.vtt,.ass,.ssa"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleLoadSubFile(pane.side, f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => pane.subRef.current?.click()}
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-white/10 px-2.5 text-[11px] hover:bg-white/20"
                    >
                      <Upload className="h-3 w-3" />
                      <span>{pane.subTrack ? pane.subTrack.label : `Sub ${pane.side}`}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Synchronized Transport + Subtitle Timing Footer */}
          <footer className="border-t border-white/10 bg-[#15161D] px-6 py-3.5 space-y-2.5">
            <div className="flex items-center gap-3">
              <span className="w-12 text-right font-mono-tabular text-[12px] text-white/80">
                {formatTime(currentSec)}
              </span>
              <input
                type="range"
                min={0}
                max={durationSec || 1}
                step={0.05}
                value={currentSec}
                aria-label="Synchronized compare timeline"
                onChange={(e) => handleSyncSeek(Number(e.target.value))}
                className="lumina-slider flex-1"
              />
              <span className="w-12 font-mono-tabular text-[12px] text-white/60">
                {formatTime(durationSec)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 text-[12px]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSyncSeek(currentSec - 5)}
                  className="inline-flex h-8.5 items-center gap-1 rounded-lg bg-white/10 px-2.5 hover:bg-white/20"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>-5s</span>
                </button>
                <button
                  type="button"
                  data-testid="compare-sync-play-btn"
                  onClick={() => void handleSyncTogglePlay()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0071E3] px-4 font-semibold text-white hover:bg-[#0077ED]"
                >
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{playing ? 'Pause Sync' : 'Play Sync'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSyncSeek(currentSec + 5)}
                  className="inline-flex h-8.5 items-center gap-1 rounded-lg bg-white/10 px-2.5 hover:bg-white/20"
                >
                  <span>+5s</span>
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1">
                  <span className="text-white/60 mr-1">Speed:</span>
                  {COMPARE_SPEED_OPTIONS.filter((r) => r <= policy.maxPlaybackRate).map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setPlaybackRate(rate)}
                      className={`h-7 rounded-lg px-2 font-mono-tabular ${
                        playbackRate === rate ? 'bg-[#0071E3] text-white' : 'bg-white/10 text-white/80'
                      }`}
                    >
                      {rate}×
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-white/60">Sub Sync:</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSubtitleOffsetSec((s) => Math.max(-5, Math.round((s - 0.1) * 10) / 10))
                    }
                    className="h-7 rounded bg-white/10 px-2 font-mono-tabular"
                  >
                    -0.1s
                  </button>
                  <span className="w-11 text-center font-mono-tabular text-[#66B2FF]">
                    {subtitleOffsetSec >= 0 ? `+${subtitleOffsetSec.toFixed(1)}` : subtitleOffsetSec.toFixed(1)}s
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSubtitleOffsetSec((s) => Math.min(5, Math.round((s + 0.1) * 10) / 10))
                    }
                    className="h-7 rounded bg-white/10 px-2 font-mono-tabular"
                  >
                    +0.1s
                  </button>
                </div>
              </div>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
