import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BatteryCharging,
  Bookmark,
  Camera,
  Captions,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Download,
  Expand,
  FastForward,
  FolderOpen,
  Info,
  Languages,
  ListVideo,
  Loader2,
  Maximize,
  Minimize,
  Monitor,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Save,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DesktopDisplayInfo, NativeAudioTrackInfo } from '../types/desktop';
import type {
  ActiveFullscreenKind,
  AmbientEdgeColors,
  AudioEqualizerState,
  CinemaScreenshotEntry,
  EmbeddedSubtitleTrackInfo,
  EngineCapabilities,
  EqualizerPresetId,
  FullscreenModePreference,
  MediaItem,
  PerMovieCinemaProfile,
  PlaybackSnapshot,
  StudyCard,
  SubtitleCue,
  SubtitleStyleState,
  SubtitleTrack,
  TimeRangeMarker,
  VideoAspectMode,
  VideoCropMode,
  VideoEffectsState,
  LanguageLearningPreferences,
} from '../types/media';
import { LanguageLearningPanel } from './LanguageLearningPanel';
import { NativeWebGLVideoCanvas } from './NativeWebGLVideoCanvas';
import {
  resolveLearningLoopSeekTarget,
  type AbLoopRange,
  type DualSubtitleCandidate,
  type DualTrackSelectionResult,
} from '../utils/languageLearning';
import {
  blendEdgeColors,
  buildAmbientGradient,
  DEFAULT_AMBIENT_COLORS,
  sampleEdgeColorsFromRgba,
} from '../utils/ambientColor';
import type { BatterySaverPolicy } from '../utils/batterySaver';
import {
  getActiveFullscreenLabel,
  getFullscreenModeLabel,
  resolveFullscreenTrigger,
  resolveVideoPlayerEscape,
} from '../utils/fullscreenMode';
import { formatFileSize, formatTime } from '../utils/libraryUtils';
import {
  formatSubtitleDelay,
  getActiveSubtitleCues,
} from '../utils/subtitles';
import {
  applyEqualizerPreset,
  buildVideoFilterCss,
  DEFAULT_EQUALIZER,
  DEFAULT_VIDEO_EFFECTS,
  EQUALIZER_BAND_LABELS,
  EQUALIZER_PRESETS,
  getAspectModeLabel,
  getVideoBoxStyle,
  hasCustomVideoColorAdjustments,
} from '../utils/vlcEffects';

interface VideoPlayerOverlayProps {
  item: MediaItem;
  snapshot: PlaybackSnapshot;
  capabilities: EngineCapabilities;
  effects: VideoEffectsState;
  equalizer: AudioEqualizerState;
  subtitleTrack: SubtitleTrack | null;
  secondarySubtitleTrack?: SubtitleTrack | null;
  subtitlesEnabled: boolean;
  subtitleDelaySec: number;
  subtitleStyle: SubtitleStyleState;
  languagePrefs?: LanguageLearningPreferences;
  dualSubtitleCandidates?: DualSubtitleCandidate[];
  dualTrackSelection?: DualTrackSelectionResult;
  seekStepSec: number;
  fullscreenMode: FullscreenModePreference;
  hideControlsInFullscreen: boolean;
  autoHideControlsSec: number;
  autoFullscreenOnVideo: boolean;
  screenshotFormat: 'png' | 'jpeg';
  batteryPolicy: BatterySaverPolicy;
  currentDisplay: DesktopDisplayInfo | null;
  hasNextInQueue: boolean;
  fullscreenTriggerRef?: React.MutableRefObject<(() => void) | null>;
  escapeHandlerRef?: React.MutableRefObject<(() => boolean) | null>;
  onAttachVideoRef: (el: HTMLVideoElement | null) => void;
  onClose: () => void;
  onTogglePlayPause: () => void;
  onPausePlayback?: () => void;
  onPlayPlayback?: () => void;
  onSeek: (timeSec: number) => void;
  onSkip: (deltaSec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onPlaybackRateChange: (rate: number) => void;
  onPlayNext: () => void;
  onReplay: () => void;
  onUpdateEffects: (patch: Partial<VideoEffectsState>) => void;
  onUpdateEqualizer: (eq: AudioEqualizerState) => void;
  onChangeFullscreenMode: (mode: FullscreenModePreference) => void;
  onToggleBatterySaver: () => void;
  onOpenCompatibility: () => void;
  onCopyPlaybackReport: () => void;
  onLoadSubtitleFile: (file: File) => void;
  onLoadSubtitleSlotFile?: (slot: 'primary' | 'secondary', file: File) => void;
  onToggleSubtitles: () => void;
  onSubtitleDelayChange: (delaySec: number) => void;
  onClearSubtitles: () => void;
  onClearSubtitleSlot?: (slot: 'primary' | 'secondary') => void;
  onUpdateLanguagePrefs?: (patch: Partial<LanguageLearningPreferences>) => void;
  onSelectDualCandidate?: (slot: 'primary' | 'secondary', candidateId: string) => void;
  onOpenAiSubtitlesForSlot?: (slot: 'primary' | 'secondary', languageHint: string) => void;
  onSaveStudyCard?: (card: Omit<StudyCard, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onOpenStudyList?: () => void;
  onOpenQueue: () => void;
  onRelocateFile: (item: MediaItem) => void;
  onSwitchToFallbackEngine: () => void;
  onNotify: (msg: string) => void;
  pipMode?: boolean;
  onTogglePip?: () => void;
  onCaptureScreenshotToGallery?: (entry: Omit<CinemaScreenshotEntry, 'id' | 'createdAt'>) => void;
  onAddBookmark?: (itemId: string, label: string, timeSec: number) => void;
  onDeleteBookmark?: (itemId: string, bookmarkId: string) => void;
  onSetIntroRange?: (itemId: string, range: TimeRangeMarker | undefined) => void;
  onSetCreditsRange?: (itemId: string, range: TimeRangeMarker | undefined) => void;
  onSaveCinemaProfile?: (itemId: string, profile: PerMovieCinemaProfile) => void;
  onSelectEmbeddedSubtitle?: (trackId: number) => void;
  onExtractEmbeddedSubtitle?: (track: EmbeddedSubtitleTrackInfo, ordinal: number) => void;
  onOpenAiSubtitles?: () => void;
  onJumpChapter?: (chapterIndex: number, startSec: number) => void;
  nextEpisodeItem?: MediaItem | null;
  onPlayNextEpisode?: () => void;
  audioTracks?: NativeAudioTrackInfo[];
  selectedAudioTrackId?: number | null;
  onSelectAudioTrack?: (trackId: number) => void;
}

const SPEED_OPTIONS = [0.5, 0.65, 0.75, 0.85, 1, 1.25, 1.5, 2];

const ASPECT_OPTIONS: { id: VideoAspectMode; label: string }[] = [
  { id: 'contain', label: 'Fit' },
  { id: 'cover', label: 'Fill Screen' },
  { id: '16:9', label: '16:9' },
  { id: '4:3', label: '4:3' },
  { id: '21:9', label: '21:9' },
];

const CROP_OPTIONS: { id: VideoCropMode; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: '16:9', label: '16:9' },
  { id: '21:9', label: '21:9' },
  { id: '4:3', label: '4:3' },
];

export const VideoPlayerOverlay = memo(function VideoPlayerOverlay({
  item,
  snapshot,
  capabilities,
  effects,
  equalizer,
  subtitleTrack,
  secondarySubtitleTrack = null,
  subtitlesEnabled,
  subtitleDelaySec,
  subtitleStyle,
  languagePrefs,
  dualSubtitleCandidates = [],
  dualTrackSelection,
  seekStepSec,
  fullscreenMode,
  hideControlsInFullscreen,
  autoHideControlsSec,
  autoFullscreenOnVideo,
  screenshotFormat,
  batteryPolicy,
  currentDisplay,
  hasNextInQueue,
  fullscreenTriggerRef,
  escapeHandlerRef,
  onAttachVideoRef,
  onClose,
  onTogglePlayPause,
  onPausePlayback,
  onPlayPlayback,
  onSeek,
  onSkip,
  onVolumeChange,
  onToggleMute,
  onPlaybackRateChange,
  onPlayNext,
  onReplay,
  onUpdateEffects,
  onUpdateEqualizer,
  onChangeFullscreenMode,
  onToggleBatterySaver,
  onOpenCompatibility,
  onCopyPlaybackReport,
  onLoadSubtitleFile,
  onLoadSubtitleSlotFile,
  onToggleSubtitles,
  onSubtitleDelayChange,
  onClearSubtitles,
  onClearSubtitleSlot,
  onUpdateLanguagePrefs,
  onSelectDualCandidate,
  onOpenAiSubtitlesForSlot,
  onSaveStudyCard,
  onOpenStudyList,
  onOpenQueue,
  onRelocateFile,
  onSwitchToFallbackEngine,
  onNotify,
  pipMode = false,
  onTogglePip,
  onCaptureScreenshotToGallery,
  onAddBookmark,
  onDeleteBookmark,
  onSetIntroRange,
  onSetCreditsRange,
  onSaveCinemaProfile,
  onSelectEmbeddedSubtitle,
  onExtractEmbeddedSubtitle,
  onOpenAiSubtitles,
  onJumpChapter,
  nextEpisodeItem = null,
  onPlayNextEpisode,
  audioTracks = [],
  selectedAudioTrackId = null,
  onSelectAudioTrack,
}: VideoPlayerOverlayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const nativeImgRef = useRef<HTMLImageElement | null>(null);
  const nativeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const subtitleInputRef = useRef<HTMLInputElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastLoopSeekAtRef = useRef<number>(0);

  const [activePopover, setActivePopover] = useState<
    'none' | 'effects' | 'subtitles' | 'language' | 'info' | 'speed' | 'chapters'
  >('none');
  const [selectedCue, setSelectedCue] = useState<SubtitleCue | null>(null);
  const [singleReplayCue, setSingleReplayCue] = useState<SubtitleCue | null>(null);
  const [sentenceLoopCue, setSentenceLoopCue] = useState<SubtitleCue | null>(null);
  const [abLoop, setAbLoop] = useState<AbLoopRange>({
    enabled: false,
    startSec: null,
    endSec: null,
  });
  const [bookmarkDraft, setBookmarkDraft] = useState('');
  const [selectedEmbeddedTrackId, setSelectedEmbeddedTrackId] = useState<number | null>(
    item.cinemaProfile?.subtitleTrackId ?? null
  );
  const [effectsTab, setEffectsTab] = useState<'video' | 'audio'>('video');
  const [domFullscreen, setDomFullscreen] = useState(false);
  const [windowFullscreen, setWindowFullscreen] = useState(false);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [rememberChoice, setRememberChoice] = useState(false);
  const ambientLayerRef = useRef<HTMLDivElement | null>(null);
  const ambientColorsRef = useRef<AmbientEdgeColors>(DEFAULT_AMBIENT_COLORS);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isHoveringControls, setIsHoveringControls] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const supportsWindowFullscreen = Boolean(
    typeof window !== 'undefined' && window.luminaDesktop?.setFullscreen
  );
  const isExternalVlc = Boolean(capabilities.isExternalVlc);
  const hasNativeCppSurface = Boolean(
    !isExternalVlc && snapshot.nativeVideoRenderMode === 'cpp-webgl-i420'
  );
  const hasNativeVideoStream = Boolean(
    !isExternalVlc && (hasNativeCppSurface || snapshot.nativeVideoStreamUrl)
  );

  const activeFullscreen: ActiveFullscreenKind = domFullscreen
    ? 'player'
    : windowFullscreen
    ? 'window'
    : 'none';
  const isFullscreen = activeFullscreen !== 'none';

  // Detect prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  // Track both browser Player Fullscreen and Electron Window Fullscreen independently
  useEffect(() => {
    const onFsChange = () => {
      setDomFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);

    let unsubElectronFs: (() => void) | undefined;
    if (window.luminaDesktop?.isFullscreen) {
      void window.luminaDesktop
        .isFullscreen()
        .then((res) => setWindowFullscreen(Boolean(res.fullscreen)))
        .catch(() => {});
      unsubElectronFs = window.luminaDesktop.onFullscreenChanged((payload) => {
        setWindowFullscreen(Boolean(payload.fullscreen));
      });
    }

    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      unsubElectronFs?.();
    };
  }, []);

  // Resize embedded libVLC video surface cleanly whenever viewport or window fullscreen changes
  useEffect(() => {
    const node = containerRef.current;
    if (!node || !window.luminaDesktop?.libvlcResizeSurface) return;

    const notifyResize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        void window.luminaDesktop
          ?.libvlcResizeSurface({
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          })
          .catch(() => {});
      }
    };

    notifyResize();
    const observer = new ResizeObserver(notifyResize);
    observer.observe(node);
    return () => observer.disconnect();
  }, [activeFullscreen]);

  const enterPlayerFullscreen = useCallback(async () => {
    try {
      if (windowFullscreen && window.luminaDesktop?.setFullscreen) {
        await window.luminaDesktop.setFullscreen(false);
        setWindowFullscreen(false);
      }
      if (containerRef.current && !document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        setDomFullscreen(true);
      }
    } catch {
      onNotify('Player fullscreen is restricted in this preview window.');
    }
  }, [windowFullscreen, onNotify]);

  const enterWindowFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setDomFullscreen(false);
      }
      if (window.luminaDesktop?.setFullscreen) {
        const res = await window.luminaDesktop.setFullscreen(true);
        setWindowFullscreen(Boolean(res.fullscreen));
        return;
      }
      // Graceful fallback outside Electron desktop
      if (containerRef.current && !document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        setDomFullscreen(true);
      }
    } catch {
      onNotify('Window fullscreen requires the installed Windows desktop app.');
    }
  }, [onNotify]);

  const exitActiveFullscreen = useCallback(async () => {
    try {
      if (windowFullscreen && window.luminaDesktop?.setFullscreen) {
        await window.luminaDesktop.setFullscreen(false);
        setWindowFullscreen(false);
      }
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setDomFullscreen(false);
      }
    } catch {
      // Ignore transient exit errors
    }
  }, [windowFullscreen]);

  const triggerFullscreen = useCallback(async () => {
    const outcome = resolveFullscreenTrigger({
      preference: fullscreenMode,
      activeFullscreen,
      isExternalVlc,
      supportsWindowFullscreen,
    });

    switch (outcome.action) {
      case 'unavailable':
        onNotify(outcome.reason);
        return;
      case 'exit':
        await exitActiveFullscreen();
        return;
      case 'prompt':
        setChooserOpen(true);
        setControlsVisible(true);
        return;
      case 'enter':
        if (outcome.kind === 'window') {
          await enterWindowFullscreen();
        } else {
          await enterPlayerFullscreen();
        }
        return;
    }
  }, [
    fullscreenMode,
    activeFullscreen,
    isExternalVlc,
    supportsWindowFullscreen,
    exitActiveFullscreen,
    enterWindowFullscreen,
    enterPlayerFullscreen,
    onNotify,
  ]);

  // Register global F shortcut and Escape handler callbacks for App.tsx
  useEffect(() => {
    if (!fullscreenTriggerRef) return;
    fullscreenTriggerRef.current = () => {
      void triggerFullscreen();
    };
    return () => {
      fullscreenTriggerRef.current = null;
    };
  }, [fullscreenTriggerRef, triggerFullscreen]);

  useEffect(() => {
    if (!escapeHandlerRef) return;
    escapeHandlerRef.current = () => {
      const action = resolveVideoPlayerEscape({
        fullscreenChooserOpen: chooserOpen,
        hasOpenPopover: activePopover !== 'none',
        activeFullscreen,
      });

      if (action === 'close-chooser') {
        setChooserOpen(false);
        return true;
      }
      if (action === 'close-popover') {
        setActivePopover('none');
        return true;
      }
      if (action === 'exit-fullscreen') {
        void exitActiveFullscreen();
        return true;
      }
      return false;
    };
    return () => {
      escapeHandlerRef.current = null;
    };
  }, [escapeHandlerRef, chooserOpen, activePopover, activeFullscreen, exitActiveFullscreen]);

  // Auto-enter fullscreen on video open if configured (skipping prompt mode)
  const autoFsTriggeredRef = useRef(false);
  useEffect(() => {
    if (
      autoFullscreenOnVideo &&
      !autoFsTriggeredRef.current &&
      !isExternalVlc &&
      fullscreenMode !== 'ask'
    ) {
      autoFsTriggeredRef.current = true;
      if (fullscreenMode === 'window' && supportsWindowFullscreen) {
        void enterWindowFullscreen();
      } else {
        void enterPlayerFullscreen();
      }
    }
  }, [
    autoFullscreenOnVideo,
    isExternalVlc,
    fullscreenMode,
    supportsWindowFullscreen,
    enterWindowFullscreen,
    enterPlayerFullscreen,
  ]);

  // Exit either fullscreen mode cleanly when closing the video overlay
  const handleCloseStage = useCallback(() => {
    if (isFullscreen || document.fullscreenElement) {
      void exitActiveFullscreen();
    }
    onClose();
  }, [isFullscreen, exitActiveFullscreen, onClose]);

  // Auto-hide controls cleanly in fullscreen (respecting hideControlsInFullscreen + autoHideControlsSec)
  const effectiveHideDelaySec = useMemo(() => {
    if (isFullscreen) {
      if (!hideControlsInFullscreen) return 0;
      return autoHideControlsSec > 0 ? autoHideControlsSec : 3;
    }
    return autoHideControlsSec;
  }, [isFullscreen, hideControlsInFullscreen, autoHideControlsSec]);

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (
      effectiveHideDelaySec <= 0 ||
      snapshot.status !== 'playing' ||
      activePopover !== 'none' ||
      chooserOpen ||
      isHoveringControls ||
      isExternalVlc
    ) {
      setControlsVisible(true);
      return;
    }
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, effectiveHideDelaySec * 1000);
  }, [
    effectiveHideDelaySec,
    snapshot.status,
    activePopover,
    chooserOpen,
    isHoveringControls,
    isExternalVlc,
  ]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHideControls();
  }, [scheduleHideControls]);

  useEffect(() => {
    scheduleHideControls();
    return () => {
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [scheduleHideControls]);

  // Real-time ambient-light edge color sampling — completely suspended during Battery-Saving Mode
  const ambientEffectivelyActive =
    effects.ambientLightEnabled &&
    !batteryPolicy.suspendAmbientLight &&
    effects.ambientIntensity > 0.01 &&
    capabilities.supportsAmbientSampling;

  useEffect(() => {
    const layer = ambientLayerRef.current;
    if (!ambientEffectivelyActive) {
      if (layer) layer.style.backgroundImage = 'none';
      return;
    }

    if (!sampleCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 16;
      c.height = 9;
      sampleCanvasRef.current = c;
    }

    const effectiveIntensity = prefersReducedMotion
      ? Math.min(effects.ambientIntensity, 0.45)
      : effects.ambientIntensity;

    const applyAmbientToDom = (colors: AmbientEdgeColors) => {
      const target = ambientLayerRef.current;
      if (target) {
        target.style.backgroundImage = buildAmbientGradient(colors, effectiveIntensity);
      }
    };

    const sampleOnce = () => {
      // C++17 WebGL2 mode pushes ambient colors directly from native YUV frames (no JS readback)
      if (hasNativeCppSurface) return;
      const canvas = sampleCanvasRef.current;
      if (!canvas) return;
      const nativeImg = hasNativeVideoStream ? nativeImgRef.current : null;
      const video = !hasNativeVideoStream ? videoElRef.current : null;
      const source =
        nativeImg && nativeImg.complete && nativeImg.naturalWidth > 0
          ? nativeImg
          : video && video.readyState >= 2 && video.videoWidth > 0
          ? video
          : null;
      if (!source) {
        return;
      }
      try {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const sampled = sampleEdgeColorsFromRgba(frame.data, canvas.width, canvas.height);
        const next = prefersReducedMotion
          ? sampled
          : blendEdgeColors(ambientColorsRef.current, sampled, 0.25);
        ambientColorsRef.current = next;
        applyAmbientToDom(next);
      } catch {
        // Ignore transient canvas read errors safely
      }
    };

    applyAmbientToDom(ambientColorsRef.current);
    sampleOnce();
    if (prefersReducedMotion || snapshot.status !== 'playing') {
      return;
    }

    // Update ambient glow directly on the DOM node at 4 Hz (zero React re-renders)
    const timer = window.setInterval(sampleOnce, 250);
    return () => window.clearInterval(timer);
  }, [
    ambientEffectivelyActive,
    effects.ambientIntensity,
    hasNativeCppSurface,
    hasNativeVideoStream,
    prefersReducedMotion,
    snapshot.status,
  ]);

  const handleCppAmbientRgb = useCallback(
    (rgb12: number[]) => {
      if (!ambientEffectivelyActive || rgb12.length < 12) return;
      const avg = (a: number, b: number) => Math.round((a + b) / 2);
      const sampled: AmbientEdgeColors = {
        top: { r: avg(rgb12[0], rgb12[3]), g: avg(rgb12[1], rgb12[4]), b: avg(rgb12[2], rgb12[5]) },
        right: { r: avg(rgb12[3], rgb12[9]), g: avg(rgb12[4], rgb12[10]), b: avg(rgb12[5], rgb12[11]) },
        bottom: { r: avg(rgb12[6], rgb12[9]), g: avg(rgb12[7], rgb12[10]), b: avg(rgb12[8], rgb12[11]) },
        left: { r: avg(rgb12[0], rgb12[6]), g: avg(rgb12[1], rgb12[7]), b: avg(rgb12[2], rgb12[8]) },
      };
      const next = prefersReducedMotion
        ? sampled
        : blendEdgeColors(ambientColorsRef.current, sampled, 0.28);
      ambientColorsRef.current = next;
      const target = ambientLayerRef.current;
      if (target) {
        const intensity = prefersReducedMotion
          ? Math.min(effects.ambientIntensity, 0.45)
          : effects.ambientIntensity;
        target.style.backgroundImage = buildAmbientGradient(next, intensity);
      }
    },
    [ambientEffectivelyActive, effects.ambientIntensity, prefersReducedMotion]
  );

  const captureFrameDataUrl = useCallback(
    (format: 'png' | 'jpeg', maxWidth?: number): string | null => {
      const nativeCanvas = hasNativeCppSurface ? nativeCanvasRef.current : null;
      const nativeImg = !hasNativeCppSurface && hasNativeVideoStream ? nativeImgRef.current : null;
      const video = !hasNativeVideoStream ? videoElRef.current : null;
      const source =
        nativeCanvas && nativeCanvas.width > 0
          ? nativeCanvas
          : nativeImg && nativeImg.complete && nativeImg.naturalWidth > 0
          ? nativeImg
          : video && video.videoWidth > 0
          ? video
          : null;
      const rawWidth =
        nativeCanvas && nativeCanvas.width > 0
          ? nativeCanvas.width
          : nativeImg && nativeImg.naturalWidth > 0
          ? nativeImg.naturalWidth
          : video?.videoWidth ?? 0;
      const rawHeight =
        nativeCanvas && nativeCanvas.height > 0
          ? nativeCanvas.height
          : nativeImg && nativeImg.naturalHeight > 0
          ? nativeImg.naturalHeight
          : video?.videoHeight ?? 0;

      if (!source || rawWidth === 0 || rawHeight === 0 || isExternalVlc) {
        return null;
      }

      try {
        const scale = maxWidth && rawWidth > maxWidth ? maxWidth / rawWidth : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(rawWidth * scale));
        canvas.height = Math.max(1, Math.round(rawHeight * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.filter = buildVideoFilterCss(effects);
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
        return canvas.toDataURL(mime, maxWidth ? 0.78 : 0.92);
      } catch {
        return null;
      }
    },
    [hasNativeCppSurface, hasNativeVideoStream, isExternalVlc, effects]
  );

  // Capture a frame snapshot (PNG or JPEG) from the embedded video surface
  const handleTakeSnapshot = () => {
    const dataUrl = captureFrameDataUrl(screenshotFormat);
    if (!dataUrl) {
      onNotify('Snapshot requires an active embedded video frame.');
      return;
    }
    const a = document.createElement('a');
    const safeName = item.title.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 40);
    a.href = dataUrl;
    a.download = `${safeName}-${Math.floor(snapshot.currentTimeSec)}s.${screenshotFormat}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    onCaptureScreenshotToGallery?.({
      itemId: item.id,
      movieTitle: item.title,
      timeSec: snapshot.currentTimeSec,
      format: screenshotFormat,
      dataUrl,
    });
    onNotify(`Saved ${screenshotFormat.toUpperCase()} snapshot of "${item.title}" to Gallery.`);
  };

  const activeCues = useMemo(() => {
    if (!subtitlesEnabled || !subtitleTrack) return [];
    return getActiveSubtitleCues(
      subtitleTrack.cues,
      snapshot.currentTimeSec,
      subtitleDelaySec
    );
  }, [subtitlesEnabled, subtitleTrack, snapshot.currentTimeSec, subtitleDelaySec]);

  const activeSecondaryCues = useMemo(() => {
    if (!subtitlesEnabled || !secondarySubtitleTrack) return [];
    if (!languagePrefs?.enabled && !secondarySubtitleTrack.cues.length) return [];
    return getActiveSubtitleCues(
      secondarySubtitleTrack.cues,
      snapshot.currentTimeSec,
      subtitleDelaySec
    );
  }, [
    subtitlesEnabled,
    secondarySubtitleTrack,
    languagePrefs?.enabled,
    snapshot.currentTimeSec,
    subtitleDelaySec,
  ]);

  const handlePauseAction = useCallback(() => {
    if (onPausePlayback) onPausePlayback();
    else if (snapshot.status === 'playing') onTogglePlayPause();
  }, [onPausePlayback, snapshot.status, onTogglePlayPause]);

  const handlePlayAction = useCallback(() => {
    if (onPlayPlayback) void onPlayPlayback();
    else if (snapshot.status !== 'playing') onTogglePlayPause();
  }, [onPlayPlayback, snapshot.status, onTogglePlayPause]);

  // Clicking any subtitle line pauses playback at that line's start so user can read, replay, or save it
  const handleClickSubtitleCue = useCallback(
    (cue: SubtitleCue) => {
      setSelectedCue(cue);
      setSingleReplayCue(null);
      setSentenceLoopCue(null);
      const targetSec = Math.max(0, cue.startSec + subtitleDelaySec);
      onSeek(targetSec);
      handlePauseAction();
      revealControls();
    },
    [subtitleDelaySec, onSeek, handlePauseAction, revealControls]
  );

  const handleReplaySubtitleCue = useCallback(
    (cue: SubtitleCue) => {
      setSelectedCue(cue);
      setSingleReplayCue(cue);
      lastLoopSeekAtRef.current = Date.now();
      const targetSec = Math.max(0, cue.startSec + subtitleDelaySec);
      handlePlayAction();
      onSeek(targetSec);
      revealControls();
    },
    [subtitleDelaySec, handlePlayAction, onSeek, revealControls]
  );

  const handleToggleSentenceLoop = useCallback(
    (cue?: SubtitleCue | null) => {
      if (sentenceLoopCue) {
        setSentenceLoopCue(null);
        return;
      }
      const target = cue ?? selectedCue ?? activeCues[0] ?? null;
      if (!target) {
        onNotify('Wait for or click a subtitle line to loop it.');
        return;
      }
      setSingleReplayCue(null);
      setSentenceLoopCue(target);
      onSeek(Math.max(0, target.startSec + subtitleDelaySec));
      handlePlayAction();
    },
    [sentenceLoopCue, selectedCue, activeCues, subtitleDelaySec, onSeek, handlePlayAction, onNotify]
  );

  const handleSaveStudyCardFromPlayer = useCallback(
    (options: { includeScreenshot: boolean; note?: string }) => {
      if (!onSaveStudyCard) return;
      const cue = selectedCue ?? activeCues[0] ?? null;
      const secondaryMatch =
        activeSecondaryCues[0]?.text ||
        (cue && secondarySubtitleTrack
          ? secondarySubtitleTrack.cues.find(
              (c) =>
                (cue.startSec + cue.endSec) / 2 >= c.startSec - 0.4 &&
                (cue.startSec + cue.endSec) / 2 <= c.endSec + 0.4
            )?.text
          : undefined);
      const primaryLine =
        cue?.text ||
        activeSecondaryCues[0]?.text ||
        `Scene note @ ${formatTime(snapshot.currentTimeSec)}`;
      const screenshotDataUrl = options.includeScreenshot
        ? captureFrameDataUrl('jpeg', 560) ?? undefined
        : undefined;

      onSaveStudyCard({
        mediaItemId: item.id,
        mediaTitle: item.title,
        timestampSec: Math.round((cue?.startSec ?? snapshot.currentTimeSec) * 10) / 10,
        primaryLine,
        secondaryLine: secondaryMatch,
        primaryLanguage:
          subtitleTrack?.language || languagePrefs?.primaryLanguage || undefined,
        secondaryLanguage:
          secondarySubtitleTrack?.language || languagePrefs?.secondaryLanguage || undefined,
        note: options.note,
        screenshotDataUrl,
      });
    },
    [
      onSaveStudyCard,
      selectedCue,
      activeCues,
      activeSecondaryCues,
      secondarySubtitleTrack,
      subtitleTrack,
      languagePrefs,
      snapshot.currentTimeSec,
      captureFrameDataUrl,
      item.id,
      item.title,
    ]
  );

  // Enforce single-line replay stop-at-end, Sentence Loop, and Custom A-B Loop seamlessly
  useEffect(() => {
    if (snapshot.status !== 'playing') return;
    const now = Date.now();
    if (now - lastLoopSeekAtRef.current < 260) return;

    if (singleReplayCue) {
      const endWall = Math.max(0.25, singleReplayCue.endSec + subtitleDelaySec);
      if (snapshot.currentTimeSec >= endWall - 0.04) {
        setSingleReplayCue(null);
        handlePauseAction();
        return;
      }
    }

    const seekTarget = resolveLearningLoopSeekTarget({
      currentTimeSec: snapshot.currentTimeSec,
      subtitleDelaySec,
      sentenceLoopCue,
      abLoop,
    });
    if (seekTarget !== null) {
      lastLoopSeekAtRef.current = now;
      onSeek(seekTarget);
    }
  }, [
    snapshot.status,
    snapshot.currentTimeSec,
    singleReplayCue,
    sentenceLoopCue,
    abLoop,
    subtitleDelaySec,
    handlePauseAction,
    onSeek,
  ]);

  const videoFilterCss = useMemo(() => buildVideoFilterCss(effects), [effects]);
  const videoBoxStyle = useMemo(
    () => getVideoBoxStyle(effects.aspectMode, effects.zoom, effects.cropMode),
    [effects.aspectMode, effects.zoom, effects.cropMode]
  );

  const duration = snapshot.durationSec || item.durationSec || 0;
  const remainingSec = Math.max(0, duration - snapshot.currentTimeSec);
  const progressPct = duration > 0 ? Math.min(100, (snapshot.currentTimeSec / duration) * 100) : 0;
  const effectiveVolume = snapshot.muted ? 0 : snapshot.volume;
  const volumePct = Math.round(effectiveVolume * 100);
  const isBoosted = effectiveVolume > 1.005;

  const isFillScreen = effects.aspectMode === 'cover';
  const showChrome =
    controlsVisible ||
    snapshot.status !== 'playing' ||
    activePopover !== 'none' ||
    chooserOpen ||
    isHoveringControls;

  const subtitleFontClass =
    subtitleStyle.fontFamily === 'serif'
      ? 'font-serif'
      : subtitleStyle.fontFamily === 'mono'
      ? 'font-mono-tabular'
      : 'font-sans';

  const subtitleSizeClass =
    subtitleStyle.fontSize === 'sm'
      ? 'text-[13px] sm:text-[14px]'
      : subtitleStyle.fontSize === 'lg'
      ? 'text-[18px] sm:text-[21px]'
      : subtitleStyle.fontSize === 'xl'
      ? 'text-[22px] sm:text-[26px]'
      : 'text-[15px] sm:text-[18px]';

  const subtitleColorClass =
    subtitleStyle.textColor === 'yellow'
      ? 'text-[#FFE875]'
      : subtitleStyle.textColor === 'cyan'
      ? 'text-[#9CE8FF]'
      : 'text-white';

  const subtitlePositionClass =
    subtitleStyle.position === 'top'
      ? 'top-16'
      : subtitleStyle.position === 'raised'
      ? showChrome
        ? 'bottom-32'
        : 'bottom-16'
      : showChrome
      ? 'bottom-28'
      : 'bottom-7';

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Video player: ${item.title}`}
      data-testid="video-player-stage"
      data-playback-status={snapshot.status}
      data-controls-visible={showChrome ? 'true' : 'false'}
      data-fullscreen={isFullscreen ? 'true' : 'false'}
      data-fullscreen-kind={activeFullscreen}
      data-ambient-active={ambientEffectivelyActive ? 'true' : 'false'}
      onMouseMove={revealControls}
      onMouseDown={revealControls}
      className={`fixed inset-0 z-50 overflow-hidden bg-black text-[#F5F5F7] select-none ${
        showChrome ? 'cursor-default' : 'cursor-none'
      }`}
    >
      {/* Ambient-Light Glow Backdrop (strictly behind video frame; updated directly via DOM ref) */}
      <div
        ref={ambientLayerRef}
        aria-hidden="true"
        data-testid="ambient-light-layer"
        data-ambient-enabled={ambientEffectivelyActive ? 'true' : 'false'}
        className="pointer-events-none absolute inset-0 transition-opacity duration-500 ease-out"
        style={{
          opacity: ambientEffectivelyActive ? 1 : 0,
        }}
      />

      {/* Full-Viewport Edge-to-Edge Video Stage */}
      <div
        className={`absolute inset-0 z-10 flex items-center justify-center overflow-hidden ${
          effects.videoOpacity < 0.99 ? 'cinema-transparency-grid' : ''
        }`}
        onDoubleClick={() => {
          if (!isExternalVlc) {
            void triggerFullscreen();
          }
        }}
      >
        {hasNativeCppSurface && (
          <NativeWebGLVideoCanvas
            mediaKey={item.id}
            isPlaying={snapshot.status === 'playing'}
            isLoading={snapshot.status === 'loading'}
            canvasRef={nativeCanvasRef}
            onCppAmbientRgb={handleCppAmbientRgb}
            onClick={() => {
              if (chooserOpen) {
                setChooserOpen(false);
                return;
              }
              if (activePopover !== 'none') {
                setActivePopover('none');
                return;
              }
              onTogglePlayPause();
            }}
            className={`transition-opacity duration-150 ${
              videoBoxStyle.aspectRatio
                ? 'max-h-full max-w-full'
                : 'h-full w-full'
            }`}
            style={{
              opacity: capabilities.supportsVideoOpacity ? effects.videoOpacity : 1,
              objectFit: videoBoxStyle.objectFit,
              aspectRatio: videoBoxStyle.aspectRatio,
              transform: videoBoxStyle.transform,
              clipPath: videoBoxStyle.clipPath,
              filter: videoFilterCss,
            }}
          />
        )}
        {!hasNativeCppSurface && hasNativeVideoStream && snapshot.nativeVideoStreamUrl && (
          <img
            ref={nativeImgRef}
            src={snapshot.nativeVideoStreamUrl}
            crossOrigin="anonymous"
            alt={item.title}
            draggable={false}
            onClick={() => {
              if (chooserOpen) {
                setChooserOpen(false);
                return;
              }
              if (activePopover !== 'none') {
                setActivePopover('none');
                return;
              }
              onTogglePlayPause();
            }}
            data-testid="cinema-native-vlc-surface"
            className={`transition-opacity duration-150 ${
              videoBoxStyle.aspectRatio
                ? 'max-h-full max-w-full'
                : 'h-full w-full'
            }`}
            style={{
              opacity: capabilities.supportsVideoOpacity ? effects.videoOpacity : 1,
              objectFit: videoBoxStyle.objectFit,
              aspectRatio: videoBoxStyle.aspectRatio,
              transform: videoBoxStyle.transform,
              clipPath: videoBoxStyle.clipPath,
              filter: videoFilterCss,
            }}
          />
        )}
        <video
          ref={(el) => {
            videoElRef.current = el;
            onAttachVideoRef(el);
          }}
          playsInline
          crossOrigin="anonymous"
          poster={item.artworkUrl}
          onClick={() => {
            if (chooserOpen) {
              setChooserOpen(false);
              return;
            }
            if (activePopover !== 'none') {
              setActivePopover('none');
              return;
            }
            onTogglePlayPause();
          }}
          data-testid="cinema-video-element"
          className={
            hasNativeVideoStream
              ? 'hidden'
              : `transition-opacity duration-150 ${
                  videoBoxStyle.aspectRatio
                    ? 'max-h-full max-w-full'
                    : 'h-full w-full'
                }`
          }
          style={{
            opacity: capabilities.supportsVideoOpacity ? effects.videoOpacity : 1,
            objectFit: videoBoxStyle.objectFit,
            aspectRatio: videoBoxStyle.aspectRatio,
            transform: videoBoxStyle.transform,
            clipPath: videoBoxStyle.clipPath,
            filter: videoFilterCss,
          }}
        />
      </div>

      {/* Subtle Opacity Readout when transparent */}
      {effects.videoOpacity < 0.99 &&
        capabilities.supportsVideoOpacity &&
        snapshot.status !== 'ended' &&
        snapshot.status !== 'error' && (
          <div className="pointer-events-none absolute left-5 top-16 z-20 rounded-lg bg-black/70 px-2.5 py-1 font-mono-tabular text-[11px] text-white/90">
            Video opacity {Math.round(effects.videoOpacity * 100)}%
          </div>
        )}

      {/* Crisp Dual Subtitles Overlay — completely unaffected by video opacity, clickable to pause & replay */}
      {(activeCues.length > 0 || activeSecondaryCues.length > 0) && snapshot.status !== 'error' && (
        <div
          aria-live="polite"
          data-testid="subtitle-overlay"
          className={`pointer-events-none absolute inset-x-6 z-20 flex flex-col items-center gap-1.5 text-center transition-[bottom,top] duration-200 ${subtitlePositionClass}`}
        >
          {activeCues.map((cue) => (
            <button
              key={cue.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClickSubtitleCue(cue);
              }}
              data-testid="primary-subtitle-cue"
              title="Click line to pause and replay"
              className={`pointer-events-auto max-w-3xl cursor-pointer whitespace-pre-line rounded-lg px-4 py-1.5 font-medium leading-snug shadow-md transition-transform hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${subtitleFontClass} ${subtitleSizeClass} ${subtitleColorClass} ${
                selectedCue?.id === cue.id ? 'ring-2 ring-[#66B2FF]' : ''
              }`}
              style={{
                backgroundColor: `rgba(0, 0, 0, ${subtitleStyle.backgroundOpacity})`,
                textShadow: '0 1px 4px rgba(0,0,0,0.85)',
              }}
            >
              {cue.text}
            </button>
          ))}

          {activeSecondaryCues.length > 0 && (
            <div
              data-testid="secondary-subtitle-overlay"
              className="flex flex-col items-center gap-1"
            >
              {activeSecondaryCues.map((cue) => (
                <button
                  key={`sec-${cue.id}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleClickSubtitleCue(cue);
                  }}
                  data-testid="secondary-subtitle-cue"
                  title="Secondary subtitle line — click to pause & replay"
                  className={`pointer-events-auto max-w-3xl cursor-pointer whitespace-pre-line rounded-lg border border-white/15 px-3.5 py-1 text-[14px] sm:text-[16px] font-normal leading-snug text-[#B8DCFF] shadow-md hover:border-[#66B2FF] ${subtitleFontClass}`}
                  style={{
                    backgroundColor: `rgba(10, 14, 24, ${Math.min(0.92, Math.max(0.58, subtitleStyle.backgroundOpacity))})`,
                    textShadow: '0 1px 3px rgba(0,0,0,0.85)',
                  }}
                >
                  {secondarySubtitleTrack?.language ? `${secondarySubtitleTrack.language}: ` : ''}
                  {cue.text}
                </button>
              ))}
            </div>
          )}

          {selectedCue && (
            <div
              data-testid="clicked-cue-bar"
              onClick={(e) => e.stopPropagation()}
              className="pointer-events-auto mt-1 inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-white/20 bg-[#14141B]/95 px-2.5 py-1 text-[11.5px] text-white shadow-xl"
            >
              <span className="font-mono-tabular text-[#66B2FF]">
                {formatTime(selectedCue.startSec)}
              </span>
              <button
                type="button"
                data-testid="replay-clicked-cue-btn"
                onClick={() => handleReplaySubtitleCue(selectedCue)}
                className="inline-flex h-6 items-center gap-1 rounded-md bg-[#0071E3] px-2 font-medium text-white hover:bg-[#0077ED]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Replay Line</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleSentenceLoop(selectedCue)}
                className={`inline-flex h-6 items-center gap-1 rounded-md px-2 font-medium ${
                  sentenceLoopCue?.id === selectedCue.id
                    ? 'bg-emerald-500/30 text-emerald-200'
                    : 'bg-white/12 text-white hover:bg-white/20'
                }`}
              >
                <span>{sentenceLoopCue?.id === selectedCue.id ? 'Stop Loop' : 'Loop'}</span>
              </button>
              {onSaveStudyCard && (
                <button
                  type="button"
                  data-testid="quick-save-cue-card-btn"
                  onClick={() => handleSaveStudyCardFromPlayer({ includeScreenshot: true })}
                  className="inline-flex h-6 items-center gap-1 rounded-md bg-white/12 px-2 font-medium text-white hover:bg-white/20"
                >
                  <span>Save Card</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedCue(null)}
                aria-label="Dismiss line controls"
                className="flex h-6 w-6 items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Floating Skip Intro / Skip Credits / Play Next Episode Prompts */}
      {snapshot.status !== 'error' && snapshot.status !== 'idle' && (
        <div className="pointer-events-none absolute right-6 bottom-28 z-30 flex flex-col items-end gap-2">
          {item.introRange &&
            snapshot.currentTimeSec >= item.introRange.startSec &&
            snapshot.currentTimeSec < item.introRange.endSec - 0.5 && (
              <button
                type="button"
                data-testid="skip-intro-btn"
                onClick={() => onSeek(item.introRange!.endSec)}
                className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-xl border border-white/25 bg-[#16161D]/92 px-4 text-[13px] font-semibold text-white shadow-xl hover:bg-[#0071E3]"
              >
                <FastForward className="h-4 w-4" aria-hidden="true" />
                <span>Skip Intro</span>
              </button>
            )}
          {item.creditsRange &&
            snapshot.currentTimeSec >= item.creditsRange.startSec &&
            snapshot.currentTimeSec < (duration || item.creditsRange.endSec) - 0.5 && (
              <button
                type="button"
                data-testid="skip-credits-btn"
                onClick={() => {
                  if (nextEpisodeItem && onPlayNextEpisode) onPlayNextEpisode();
                  else onSeek(item.creditsRange!.endSec);
                }}
                className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-xl border border-white/25 bg-[#16161D]/92 px-4 text-[13px] font-semibold text-white shadow-xl hover:bg-[#0071E3]"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                <span>{nextEpisodeItem ? 'Skip Credits · Next Ep' : 'Skip Credits'}</span>
              </button>
            )}
          {nextEpisodeItem && onPlayNextEpisode && (snapshot.status === 'ended' || remainingSec <= 10) && (
            <button
              type="button"
              data-testid="video-next-episode-btn"
              onClick={onPlayNextEpisode}
              className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-xl bg-[#0071E3] px-4 text-[13px] font-semibold text-white shadow-xl hover:bg-[#0077ED]"
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
              <span>Play Next: {nextEpisodeItem.episodeTitle || nextEpisodeItem.title}</span>
            </button>
          )}
        </div>
      )}

      {/* Ask Every Time Fullscreen Chooser Dialog */}
      {chooserOpen && !isExternalVlc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose fullscreen mode"
          data-testid="fullscreen-chooser-dialog"
          onMouseEnter={() => setIsHoveringControls(true)}
          onMouseLeave={() => setIsHoveringControls(false)}
          className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setChooserOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#181820]/96 p-5 text-white shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-[16px] font-semibold">
                  Choose Fullscreen Mode
                </h3>
                <p className="mt-1 text-[12px] text-white/65">
                  Press <kbd className="rounded bg-white/12 px-1.5 py-0.5 font-mono-tabular text-[11px]">Esc</kbd> anytime to leave fullscreen without closing the player.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChooserOpen(false)}
                aria-label="Cancel fullscreen choice"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                data-testid="choose-player-fullscreen"
                onClick={() => {
                  if (rememberChoice) onChangeFullscreenMode('player');
                  setChooserOpen(false);
                  void enterPlayerFullscreen();
                }}
                className="flex flex-col items-start rounded-xl border border-white/14 bg-white/[0.06] p-3.5 text-left transition-colors hover:border-[#0071E3] hover:bg-[#0071E3]/20"
              >
                <Maximize className="h-4.5 w-4.5 text-[#66B2FF]" aria-hidden="true" />
                <span className="mt-2 text-[13.5px] font-semibold text-white">
                  Player Fullscreen
                </span>
                <span className="mt-1 text-[11.5px] leading-relaxed text-white/65">
                  Expands the embedded video player viewport using in-app fullscreen.
                </span>
              </button>

              <button
                type="button"
                data-testid="choose-window-fullscreen"
                onClick={() => {
                  if (rememberChoice) onChangeFullscreenMode('window');
                  setChooserOpen(false);
                  void enterWindowFullscreen();
                }}
                className="flex flex-col items-start rounded-xl border border-white/14 bg-white/[0.06] p-3.5 text-left transition-colors hover:border-[#0071E3] hover:bg-[#0071E3]/20"
              >
                <Monitor className="h-4.5 w-4.5 text-[#66B2FF]" aria-hidden="true" />
                <span className="mt-2 text-[13.5px] font-semibold text-white">
                  Window Fullscreen
                </span>
                <span className="mt-1 text-[11.5px] leading-relaxed text-white/65">
                  {supportsWindowFullscreen
                    ? 'Removes the Windows app frame and fills the current display.'
                    : 'Uses Electron window fullscreen on Windows (falls back in browser preview).'}
                </span>
              </button>
            </div>

            {currentDisplay && (
              <p className="mt-3 text-[11.5px] text-white/55">
                Current display: {currentDisplay.label} ({currentDisplay.bounds.width}×{currentDisplay.bounds.height}) — fullscreen stays on this monitor only.
              </p>
            )}

            <label className="mt-4 flex items-center gap-2 text-[12px] text-white/75">
              <input
                type="checkbox"
                checked={rememberChoice}
                onChange={(e) => setRememberChoice(e.target.checked)}
                className="h-4 w-4 rounded accent-[#0071E3]"
              />
              <span>Remember my choice for next time</span>
            </label>
          </div>
        </div>
      )}

      {/* External VLC Fullscreen Notice (only if an external VLC session were ever active) */}
      {isExternalVlc &&
        snapshot.status !== 'loading' &&
        snapshot.status !== 'error' &&
        snapshot.status !== 'ended' && (
          <div
            data-testid="vlc-external-window-banner"
            className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#121218]/92 px-6 text-center backdrop-blur-sm"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#66B2FF]">
              External VLC Playback
            </p>
            <h3 className="mt-2 font-display text-[22px] font-semibold text-white">
              VLC Controls Its Own Fullscreen Window
            </h3>
            <p className="mt-2 max-w-md text-[13px] leading-relaxed text-white/70">
              When playing through an external VLC window, VLC manages its own fullscreen mode directly. Lumina’s in-app fullscreen controls are unavailable in external mode.
            </p>
          </div>
        )}

      {/* Loading State */}
      {snapshot.status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[2px]">
          <Loader2 className="h-9 w-9 animate-spin text-white" />
          <p className="mt-2.5 text-[13px] font-medium text-white/90">
            Loading media...
          </p>
        </div>
      )}

      {/* Ended State */}
      {snapshot.status === 'ended' && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/75 px-6 text-center backdrop-blur-sm">
          <p className="font-display text-[22px] font-semibold text-white">
            Finished watching
          </p>
          <p className="mt-1 text-[13.5px] text-white/70">{item.title}</p>
          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={onReplay}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-white/15 px-4 text-[13px] font-medium text-white hover:bg-white/25"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Replay</span>
            </button>
            {hasNextInQueue && (
              <button
                type="button"
                onClick={onPlayNext}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0071E3] px-4 text-[13px] font-medium text-white hover:bg-[#0077ED]"
              >
                <SkipForward className="h-4 w-4" />
                <span>Play Next</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Error State */}
      {snapshot.status === 'error' && (
        <div
          role="alert"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#121216]/95 px-6 text-center"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-400">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h3 className="mt-3 font-display text-[18px] font-semibold text-white">
            Unable to play media
          </h3>
          <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-white/75">
            {snapshot.errorMessage ||
              'This file could not be opened or its format is not supported by the active playback runtime.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {!item.isSample && (
              <button
                type="button"
                onClick={() => onRelocateFile(item)}
                className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#0071E3] px-4 text-[13px] font-medium text-white hover:bg-[#0077ED]"
              >
                <FolderOpen className="h-4 w-4" />
                <span>Relocate File</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenCompatibility}
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-white/14 px-4 text-[13px] font-medium text-white hover:bg-white/22"
            >
              <Activity className="h-4 w-4" />
              <span>Media Compatibility</span>
            </button>
            <button
              type="button"
              onClick={onCopyPlaybackReport}
              data-testid="video-report-problem-btn"
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-red-500/20 px-4 text-[13px] font-medium text-red-200 hover:bg-red-500/30"
            >
              <ClipboardCopy className="h-4 w-4" />
              <span>Report Playback Problem</span>
            </button>
            {capabilities.engineId === 'native-libvlc' && (
              <button
                type="button"
                onClick={onSwitchToFallbackEngine}
                className="inline-flex h-9 items-center gap-2 rounded-xl bg-white/10 px-4 text-[13px] font-medium text-white hover:bg-white/20"
              >
                <span>Try Browser Fallback</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCloseStage}
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-white/10 px-4 text-[13px] font-medium text-white hover:bg-white/20"
            >
              <span>Back to Library</span>
            </button>
          </div>
        </div>
      )}

      {/* Dedicated Compact Picture-in-Picture Floating Chrome */}
      {pipMode && (
        <>
          <div
            data-testid="pip-top-bar"
            className="absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 to-transparent px-3 py-2"
          >
            <span className="truncate text-[11.5px] font-semibold text-white/90">
              {item.title}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {onTogglePip && (
                <button
                  type="button"
                  data-testid="pip-return-btn"
                  onClick={onTogglePip}
                  title="Return to full player"
                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#0071E3] px-2 text-[11px] font-medium text-white hover:bg-[#0077ED]"
                >
                  <Maximize className="h-3 w-3" aria-hidden="true" />
                  <span>Return</span>
                </button>
              )}
              <button
                type="button"
                data-testid="pip-close-btn"
                onClick={async () => {
                  if (onTogglePip) onTogglePip();
                  await handleCloseStage();
                }}
                aria-label="Close Picture in Picture"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-red-500/80"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div
            data-testid="pip-bottom-bar"
            className="absolute inset-x-0 bottom-0 z-30 flex items-center justify-between gap-2 bg-gradient-to-t from-black/85 to-transparent px-3 py-2"
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSkip(-10)}
                aria-label="Rewind 10 seconds"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onTogglePlayPause}
                aria-label={snapshot.status === 'playing' ? 'Pause PiP video' : 'Play PiP video'}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111114]"
              >
                {snapshot.status === 'playing' ? (
                  <Pause className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onSkip(10)}
                aria-label="Skip forward 10 seconds"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            </div>
            <span className="font-mono-tabular text-[11px] text-white/80">
              {formatTime(snapshot.currentTimeSec)} / {formatTime(duration)}
            </span>
          </div>
        </>
      )}

      {/* Floating Top Cinema Bar */}
      {!pipMode && (
      <header
        onMouseEnter={() => setIsHoveringControls(true)}
        onMouseLeave={() => setIsHoveringControls(false)}
        className={`absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-4 bg-gradient-to-b from-black/82 via-black/42 to-transparent px-5 py-4 transition-all duration-300 ${
          showChrome
            ? 'opacity-100 translate-y-0'
            : 'pointer-events-none opacity-0 -translate-y-2'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={handleCloseStage}
            aria-label="Back to library"
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-white/12 px-3 text-[13px] font-medium text-white transition-colors hover:bg-white/22 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Library</span>
          </button>

          <div className="min-w-0">
            <h2 className="truncate font-display text-[15px] font-semibold tracking-tight text-white">
              {item.title}
            </h2>
            <p className="truncate text-[12px] text-white/68">
              {item.director ? `${item.director} · ` : ''}
              {item.year ? `${item.year} · ` : ''}
              {getAspectModeLabel(effects.aspectMode)}
              {isFullscreen ? ` · ${getActiveFullscreenLabel(activeFullscreen)}` : ''}
            </p>
          </div>
        </div>

        {/* Right Cinema Tools */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Clearly Labeled Battery-Saving Toggle */}
          <button
            type="button"
            onClick={onToggleBatterySaver}
            aria-pressed={batteryPolicy.isActive}
            aria-label={`Battery-saving mode: ${batteryPolicy.statusLabel}`}
            title={`Battery-Saving Mode (${batteryPolicy.statusLabel}) — ${batteryPolicy.detailLabel}`}
            data-testid="video-battery-saver-btn"
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
              batteryPolicy.isActive
                ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40 hover:bg-emerald-500/35'
                : 'bg-white/12 text-white hover:bg-white/22'
            }`}
          >
            <BatteryCharging className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">
              {batteryPolicy.isActive ? 'Battery Saving On' : 'Battery Saving'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover(activePopover === 'effects' ? 'none' : 'effects')
            }
            aria-expanded={activePopover === 'effects'}
            aria-label="Video and audio effects"
            className={`inline-flex h-9 items-center gap-2 rounded-xl px-3 text-[13px] font-medium transition-colors whitespace-nowrap ${
              activePopover === 'effects' ||
              hasCustomVideoColorAdjustments(effects) ||
              equalizer.enabled
                ? 'bg-[#0071E3] text-white'
                : 'bg-white/12 text-white hover:bg-white/22'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Effects & EQ</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover(activePopover === 'subtitles' ? 'none' : 'subtitles')
            }
            aria-expanded={activePopover === 'subtitles'}
            aria-label="Subtitles"
            className={`inline-flex h-9 items-center gap-2 rounded-xl px-3 text-[13px] font-medium transition-colors whitespace-nowrap ${
              activePopover === 'subtitles'
                ? 'bg-[#0071E3] text-white'
                : 'bg-white/12 text-white hover:bg-white/22'
            }`}
          >
            <Captions className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Subtitles</span>
          </button>

          {languagePrefs && onUpdateLanguagePrefs && (
            <button
              type="button"
              onClick={() => {
                const opening = activePopover !== 'language';
                setActivePopover(opening ? 'language' : 'none');
                if (opening && !languagePrefs.enabled) {
                  onUpdateLanguagePrefs({ enabled: true });
                }
              }}
              aria-expanded={activePopover === 'language'}
              aria-label="Language Learning Mode"
              title="Language Learning Mode: Dual subtitles, sentence loop, slow speed & study cards"
              data-testid="video-language-mode-btn"
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                activePopover === 'language' || languagePrefs.enabled
                  ? 'bg-[#0071E3] text-white'
                  : 'bg-white/12 text-white hover:bg-white/22'
              }`}
            >
              <Languages className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Study</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              setActivePopover(activePopover === 'chapters' ? 'none' : 'chapters')
            }
            aria-expanded={activePopover === 'chapters'}
            aria-label="Chapters and bookmarks"
            title="Chapters, Bookmarks & Skip Intro/Credits"
            data-testid="video-chapters-btn"
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
              activePopover === 'chapters'
                ? 'bg-[#0071E3] text-white'
                : 'bg-white/12 text-white hover:bg-white/22'
            }`}
          >
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            <span className="hidden lg:inline">Chapters</span>
          </button>

          {!isExternalVlc && onTogglePip && (
            <button
              type="button"
              onClick={onTogglePip}
              aria-pressed={pipMode}
              aria-label="Toggle Picture in Picture"
              title="Picture in Picture floating window"
              data-testid="video-pip-btn"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                pipMode
                  ? 'bg-[#0071E3] text-white'
                  : 'bg-white/12 text-white hover:bg-white/22'
              }`}
            >
              <PictureInPicture2 className="h-4 w-4" />
            </button>
          )}

          {!isExternalVlc && (
            <button
              type="button"
              onClick={handleTakeSnapshot}
              aria-label="Take video snapshot"
              title={`Save ${screenshotFormat.toUpperCase()} snapshot`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-white transition-colors hover:bg-white/22"
            >
              <Camera className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCompatibility}
            aria-label="Open media compatibility diagnostics"
            title="Media Compatibility & Codec Info"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-white transition-colors hover:bg-white/22"
          >
            <Activity className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setActivePopover(activePopover === 'info' ? 'none' : 'info')
            }
            aria-expanded={activePopover === 'info'}
            aria-label="Video information"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
              activePopover === 'info'
                ? 'bg-[#0071E3] text-white'
                : 'bg-white/12 text-white hover:bg-white/22'
            }`}
          >
            <Info className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenQueue}
            aria-label="Open up next queue"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-white transition-colors hover:bg-white/22"
          >
            <ListVideo className="h-4 w-4" />
          </button>
        </div>
      </header>
      )}

      {/* Floating Popovers (Always 100% opaque, crisp, high-contrast) */}
      {activePopover === 'effects' && (
        <div
          role="region"
          aria-label="Video and audio effects settings"
          onMouseEnter={() => setIsHoveringControls(true)}
          onMouseLeave={() => setIsHoveringControls(false)}
          className="absolute right-5 top-16 z-40 max-h-[calc(100vh-11rem)] w-[348px] overflow-y-auto rounded-2xl border border-white/14 bg-[#18181F]/96 p-4 text-white shadow-2xl"
        >
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div className="inline-flex rounded-lg bg-white/10 p-0.5">
              <button
                type="button"
                onClick={() => setEffectsTab('video')}
                className={`rounded-md px-3 py-1 text-[12px] font-medium transition-colors ${
                  effectsTab === 'video'
                    ? 'bg-white text-[#111114]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                Video
              </button>
              <button
                type="button"
                onClick={() => setEffectsTab('audio')}
                className={`rounded-md px-3 py-1 text-[12px] font-medium transition-colors ${
                  effectsTab === 'audio'
                    ? 'bg-white text-[#111114]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                Audio EQ
              </button>
            </div>
            <button
              type="button"
              onClick={() => setActivePopover('none')}
              aria-label="Close effects"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {effectsTab === 'video' ? (
            <div className="mt-4 space-y-4">
              {/* Framing / Fill Screen */}
              <div className="space-y-1.5">
                <p className="text-[12px] font-medium text-white/85">
                  Framing & Aspect Ratio
                </p>
                <div className="grid grid-cols-5 gap-1">
                  {ASPECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateEffects({ aspectMode: opt.id })}
                      className={`h-7 rounded-lg text-[11px] font-medium transition-colors ${
                        effects.aspectMode === opt.id
                          ? 'bg-[#0071E3] text-white'
                          : 'bg-white/10 text-white/80 hover:bg-white/18'
                      }`}
                    >
                      {opt.id === 'cover' ? 'Fill' : opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Crop */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-white/85">Crop</span>
                <div className="inline-flex gap-1">
                  {CROP_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateEffects({ cropMode: opt.id })}
                      className={`h-7 rounded-lg px-2 text-[11px] font-medium transition-colors ${
                        effects.cropMode === opt.id
                          ? 'bg-[#0071E3] text-white'
                          : 'bg-white/10 text-white/75 hover:bg-white/18'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Zoom */}
              <div className="space-y-1">
                <div className="flex justify-between text-[12px]">
                  <label htmlFor="video-zoom-slider" className="text-white/85">
                    Zoom
                  </label>
                  <span className="font-mono-tabular text-white/70">
                    {Math.round(effects.zoom * 100)}%
                  </span>
                </div>
                <input
                  id="video-zoom-slider"
                  type="range"
                  min={1}
                  max={2}
                  step={0.05}
                  value={effects.zoom}
                  onChange={(e) => onUpdateEffects({ zoom: Number(e.target.value) })}
                  className="lumina-slider w-full"
                  style={{
                    background: `linear-gradient(to right, #0071E3 ${(effects.zoom - 1) * 100}%, rgba(255,255,255,0.2) 0%)`,
                    borderRadius: '9999px',
                  }}
                />
              </div>

              {/* Video Transparency */}
              <div className="space-y-1.5 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between text-[12px]">
                  <label htmlFor="video-opacity-slider" className="font-medium text-white/90">
                    Video Transparency
                  </label>
                  <span className="font-mono-tabular text-white/70">
                    {Math.round(effects.videoOpacity * 100)}%
                  </span>
                </div>
                <input
                  id="video-opacity-slider"
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  disabled={!capabilities.supportsVideoOpacity}
                  value={effects.videoOpacity}
                  onChange={(e) =>
                    onUpdateEffects({ videoOpacity: Number(e.target.value) })
                  }
                  aria-label="Video image opacity"
                  className="lumina-slider w-full disabled:opacity-40"
                  style={{
                    background: `linear-gradient(to right, #0071E3 ${
                      ((effects.videoOpacity - 0.15) / 0.85) * 100
                    }%, rgba(255,255,255,0.2) 0%)`,
                    borderRadius: '9999px',
                  }}
                />
                <p className="text-[11px] leading-relaxed text-white/55">
                  {capabilities.videoOpacityNote}
                </p>
              </div>

              {/* Ambient Light */}
              <div className="space-y-2 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-[#66B2FF]" aria-hidden="true" />
                    <span className="text-[12.5px] font-medium text-white/90">
                      Ambient Light
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={effects.ambientLightEnabled}
                    aria-label="Toggle ambient light effect"
                    onClick={() =>
                      onUpdateEffects({
                        ambientLightEnabled: !effects.ambientLightEnabled,
                      })
                    }
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                      effects.ambientLightEnabled ? 'bg-[#0071E3]' : 'bg-white/20'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                        effects.ambientLightEnabled ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {batteryPolicy.suspendAmbientLight && effects.ambientLightEnabled && (
                  <p className="rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] text-emerald-200">
                    Paused while Battery-Saving Mode is active to eliminate real-time canvas sampling.
                  </p>
                )}

                <div className="flex items-center gap-2.5">
                  <input
                    id="ambient-intensity-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    disabled={!effects.ambientLightEnabled || batteryPolicy.suspendAmbientLight}
                    value={effects.ambientIntensity}
                    onChange={(e) =>
                      onUpdateEffects({ ambientIntensity: Number(e.target.value) })
                    }
                    aria-label="Ambient light intensity"
                    className="lumina-slider flex-1 disabled:opacity-40"
                    style={{
                      background: `linear-gradient(to right, #0071E3 ${
                        effects.ambientIntensity * 100
                      }%, rgba(255,255,255,0.2) 0%)`,
                      borderRadius: '9999px',
                    }}
                  />
                  <span className="w-9 text-right font-mono-tabular text-[11px] text-white/70">
                    {Math.round(effects.ambientIntensity * 100)}%
                  </span>
                </div>
              </div>

              {/* Color Adjustments */}
              <div className="space-y-2.5 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-white/85">
                    Color Adjustments
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEffects({
                        aspectMode: DEFAULT_VIDEO_EFFECTS.aspectMode,
                        cropMode: DEFAULT_VIDEO_EFFECTS.cropMode,
                        zoom: DEFAULT_VIDEO_EFFECTS.zoom,
                        brightness: DEFAULT_VIDEO_EFFECTS.brightness,
                        contrast: DEFAULT_VIDEO_EFFECTS.contrast,
                        saturation: DEFAULT_VIDEO_EFFECTS.saturation,
                        gamma: DEFAULT_VIDEO_EFFECTS.gamma,
                        hueDeg: DEFAULT_VIDEO_EFFECTS.hueDeg,
                        videoOpacity: 1,
                      })
                    }
                    className="text-[11px] font-medium text-[#66B2FF] hover:underline"
                  >
                    Reset Video
                  </button>
                </div>

                {(
                  [
                    {
                      label: 'Brightness',
                      key: 'brightness' as const,
                      min: 0.5,
                      max: 1.5,
                      step: 0.05,
                      display: `${Math.round(effects.brightness * 100)}%`,
                    },
                    {
                      label: 'Contrast',
                      key: 'contrast' as const,
                      min: 0.5,
                      max: 1.5,
                      step: 0.05,
                      display: `${Math.round(effects.contrast * 100)}%`,
                    },
                    {
                      label: 'Saturation',
                      key: 'saturation' as const,
                      min: 0,
                      max: 2,
                      step: 0.05,
                      display: `${Math.round(effects.saturation * 100)}%`,
                    },
                    {
                      label: 'Gamma',
                      key: 'gamma' as const,
                      min: 0.6,
                      max: 1.6,
                      step: 0.05,
                      display: effects.gamma.toFixed(2),
                    },
                  ] as const
                ).map((ctrl) => (
                  <div key={ctrl.key} className="space-y-1">
                    <div className="flex justify-between text-[11.5px]">
                      <span className="text-white/75">{ctrl.label}</span>
                      <span className="font-mono-tabular text-white/65">
                        {ctrl.display}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={effects[ctrl.key]}
                      aria-label={ctrl.label}
                      onChange={(e) =>
                        onUpdateEffects({ [ctrl.key]: Number(e.target.value) })
                      }
                      className="lumina-slider w-full"
                      style={{
                        background: 'rgba(255,255,255,0.2)',
                        borderRadius: '9999px',
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* Audio 5-Band Equalizer Tab */
            <div className="mt-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-white/90">
                  5-Band Equalizer
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={equalizer.enabled}
                  aria-label="Enable audio equalizer"
                  onClick={() =>
                    onUpdateEqualizer({ ...equalizer, enabled: !equalizer.enabled })
                  }
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    equalizer.enabled ? 'bg-[#0071E3]' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                      equalizer.enabled ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(EQUALIZER_PRESETS) as Exclude<EqualizerPresetId, 'custom'>[]).map(
                  (presetKey) => (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() =>
                        onUpdateEqualizer(applyEqualizerPreset(presetKey, true))
                      }
                      className={`h-7 rounded-lg px-2.5 text-[11px] font-medium transition-colors ${
                        equalizer.preset === presetKey && equalizer.enabled
                          ? 'bg-[#0071E3] text-white'
                          : 'bg-white/10 text-white/75 hover:bg-white/18'
                      }`}
                    >
                      {EQUALIZER_PRESETS[presetKey].label}
                    </button>
                  )
                )}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11.5px]">
                  <span className="text-white/80">Preamp</span>
                  <span className="font-mono-tabular text-white/70">
                    {equalizer.preampDb >= 0 ? `+${equalizer.preampDb}` : equalizer.preampDb} dB
                  </span>
                </div>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  disabled={!equalizer.enabled}
                  value={equalizer.preampDb}
                  aria-label="Equalizer preamp"
                  onChange={(e) =>
                    onUpdateEqualizer({
                      ...equalizer,
                      preset: 'custom',
                      preampDb: Number(e.target.value),
                    })
                  }
                  className="lumina-slider w-full disabled:opacity-40"
                  style={{
                    background: 'rgba(255,255,255,0.2)',
                    borderRadius: '9999px',
                  }}
                />
              </div>

              <div className="space-y-2 border-t border-white/10 pt-2.5">
                {EQUALIZER_BAND_LABELS.map((bandLabel, idx) => (
                  <div key={bandLabel} className="space-y-1">
                    <div className="flex justify-between text-[11.5px]">
                      <span className="font-mono-tabular text-white/75">{bandLabel}</span>
                      <span className="font-mono-tabular text-white/65">
                        {equalizer.bands[idx] >= 0
                          ? `+${equalizer.bands[idx]}`
                          : equalizer.bands[idx]}{' '}
                        dB
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      disabled={!equalizer.enabled}
                      value={equalizer.bands[idx]}
                      aria-label={`Equalizer ${bandLabel}`}
                      onChange={(e) => {
                        const nextBands = [...equalizer.bands] as [
                          number,
                          number,
                          number,
                          number,
                          number,
                        ];
                        nextBands[idx] = Number(e.target.value);
                        onUpdateEqualizer({
                          ...equalizer,
                          preset: 'custom',
                          bands: nextBands,
                        });
                      }}
                      className="lumina-slider w-full disabled:opacity-40"
                      style={{
                        background: 'rgba(255,255,255,0.2)',
                        borderRadius: '9999px',
                      }}
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-white/50">Embedded audio pipeline</span>
                <button
                  type="button"
                  onClick={() => onUpdateEqualizer(DEFAULT_EQUALIZER)}
                  className="text-[11px] font-medium text-[#66B2FF] hover:underline"
                >
                  Reset EQ
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {activePopover === 'subtitles' && (
        <div
          role="region"
          aria-label="Subtitle settings"
          onMouseEnter={() => setIsHoveringControls(true)}
          onMouseLeave={() => setIsHoveringControls(false)}
          className="absolute right-5 top-16 z-40 w-80 rounded-2xl border border-white/14 bg-[#18181F]/96 p-5 text-white shadow-2xl"
        >
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <h3 className="font-display text-[14px] font-semibold">Subtitles</h3>
            <button
              type="button"
              onClick={() => setActivePopover('none')}
              aria-label="Close subtitles menu"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <p className="truncate text-[13px] font-medium text-white">
                  {subtitleTrack ? subtitleTrack.label : 'No subtitle track loaded'}
                </p>
                {subtitleTrack && (
                  <p className="text-[11px] text-white/55">
                    {subtitleTrack.format.toUpperCase()} · {subtitleTrack.cues.length} cues
                  </p>
                )}
              </div>
              {subtitleTrack && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={subtitlesEnabled}
                  aria-label="Toggle subtitles display"
                  onClick={onToggleSubtitles}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    subtitlesEnabled ? 'bg-[#0071E3]' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                      subtitlesEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={subtitleInputRef}
                type="file"
                accept=".srt,.vtt,text/vtt,application/x-subrip"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onLoadSubtitleFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => subtitleInputRef.current?.click()}
                className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-xl bg-white/12 px-3 text-[12px] font-medium text-white hover:bg-white/20"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Load .SRT / .VTT</span>
              </button>
              {subtitleTrack && (
                <button
                  type="button"
                  onClick={onClearSubtitles}
                  aria-label="Unload subtitle track"
                  className="inline-flex h-9 items-center justify-center rounded-xl bg-white/8 px-3 text-[12px] text-white/75 hover:bg-white/15"
                >
                  Remove
                </button>
              )}
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-white/85">
                  Embedded Container Subtitles
                </span>
              </div>
              {item.embeddedSubtitles && item.embeddedSubtitles.length > 0 ? (
                <div className="max-h-36 space-y-1.5 overflow-y-auto">
                  {item.embeddedSubtitles.map((tr, idx) => {
                    const active = selectedEmbeddedTrackId === tr.trackId;
                    return (
                      <div
                        key={`${tr.trackId}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white/8 px-2.5 py-1.5 text-[11.5px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEmbeddedTrackId(tr.trackId);
                            onSelectEmbeddedSubtitle?.(tr.trackId);
                          }}
                          className={`min-w-0 flex-1 truncate text-left font-medium ${
                            active ? 'text-[#66B2FF]' : 'text-white'
                          }`}
                        >
                          {tr.title || tr.language.toUpperCase()} ({tr.format.toUpperCase()})
                          {tr.isForced ? ' · Forced' : ''}
                          {tr.isImageBased ? ' · Image/OCR' : ''}
                        </button>
                        {tr.extractableToText && onExtractEmbeddedSubtitle && (
                          <button
                            type="button"
                            onClick={() => onExtractEmbeddedSubtitle(tr, idx)}
                            title="Extract subtitle to local .srt/.ass"
                            className="shrink-0 rounded bg-[#0071E3] px-1.5 py-0.5 text-[10.5px] font-medium text-white hover:bg-[#0077ED]"
                          >
                            Extract
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] text-white/60">
                    No embedded subtitle track found inside this container.
                  </p>
                  {onOpenAiSubtitles && (
                    <button
                      type="button"
                      onClick={() => {
                        setActivePopover('none');
                        onOpenAiSubtitles();
                      }}
                      data-testid="video-generate-ai-sub-btn"
                      className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0071E3] px-3 text-[12px] font-medium text-white hover:bg-[#0077ED]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Generate AI Subtitles (Offline)</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3.5">
              <div className="flex items-center justify-between text-[12px]">
                <label htmlFor="subtitle-delay-slider" className="text-white/85 font-medium">
                  Subtitle Delay
                </label>
                <span
                  data-testid="subtitle-delay-value"
                  className="font-mono-tabular text-[#66B2FF]"
                >
                  {formatSubtitleDelay(subtitleDelaySec)}
                </span>
              </div>

              <input
                id="subtitle-delay-slider"
                type="range"
                min={-5}
                max={5}
                step={0.1}
                value={subtitleDelaySec}
                onChange={(e) => onSubtitleDelayChange(Number(e.target.value))}
                aria-label="Subtitle delay in seconds"
                className="lumina-slider w-full"
                style={{
                  background: 'rgba(255,255,255,0.2)',
                  borderRadius: '9999px',
                }}
              />

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onSubtitleDelayChange(
                      Math.max(-5, Math.round((subtitleDelaySec - 0.1) * 10) / 10)
                    )
                  }
                  className="h-8 flex-1 rounded-lg bg-white/10 font-mono-tabular text-[12px] hover:bg-white/20"
                >
                  -0.1s (G)
                </button>
                <button
                  type="button"
                  onClick={() => onSubtitleDelayChange(0)}
                  className="h-8 rounded-lg bg-white/10 px-3 text-[12px] hover:bg-white/20"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSubtitleDelayChange(
                      Math.min(5, Math.round((subtitleDelaySec + 0.1) * 10) / 10)
                    )
                  }
                  className="h-8 flex-1 rounded-lg bg-white/10 font-mono-tabular text-[12px] hover:bg-white/20"
                >
                  +0.1s (H)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activePopover === 'language' && languagePrefs && onUpdateLanguagePrefs && (
        <div
          onMouseEnter={() => setIsHoveringControls(true)}
          onMouseLeave={() => setIsHoveringControls(false)}
          className="absolute right-5 top-16 z-40"
        >
          <LanguageLearningPanel
            prefs={languagePrefs}
            candidates={dualSubtitleCandidates}
            selectionGuidance={
              dualTrackSelection ?? {
                primary: null,
                secondary: null,
                missingPrimary: !subtitleTrack,
                missingSecondary: !secondarySubtitleTrack,
                recommendAiGeneration: !subtitleTrack || !secondarySubtitleTrack,
              }
            }
            primaryTrack={subtitleTrack}
            secondaryTrack={secondarySubtitleTrack}
            currentTimeSec={snapshot.currentTimeSec}
            subtitleDelaySec={subtitleDelaySec}
            playbackRate={snapshot.playbackRate}
            sentenceLoopCue={sentenceLoopCue}
            abLoop={abLoop}
            selectedCue={selectedCue}
            isPlaying={snapshot.status === 'playing'}
            onClose={() => setActivePopover('none')}
            onUpdatePrefs={onUpdateLanguagePrefs}
            onSelectPrimaryCandidate={(id) => onSelectDualCandidate?.('primary', id)}
            onSelectSecondaryCandidate={(id) => onSelectDualCandidate?.('secondary', id)}
            onLoadSubtitleSlotFile={(slot, file) =>
              onLoadSubtitleSlotFile ? onLoadSubtitleSlotFile(slot, file) : onLoadSubtitleFile(file)
            }
            onClearSlot={(slot) =>
              onClearSubtitleSlot ? onClearSubtitleSlot(slot) : slot === 'primary' && onClearSubtitles()
            }
            onOpenAiForSlot={(slot, hint) => {
              setActivePopover('none');
              if (onOpenAiSubtitlesForSlot) onOpenAiSubtitlesForSlot(slot, hint);
              else onOpenAiSubtitles?.();
            }}
            onClickCue={handleClickSubtitleCue}
            onReplayCue={handleReplaySubtitleCue}
            onToggleSentenceLoop={handleToggleSentenceLoop}
            onSetAbStart={() =>
              setAbLoop((prev) => ({
                ...prev,
                startSec: Math.round(snapshot.currentTimeSec * 10) / 10,
                enabled:
                  prev.endSec !== null &&
                  prev.endSec > snapshot.currentTimeSec + 0.15,
              }))
            }
            onSetAbEnd={() => {
              const endVal = Math.round(snapshot.currentTimeSec * 10) / 10;
              setAbLoop((prev) => {
                const startVal =
                  prev.startSec !== null && prev.startSec < endVal - 0.15
                    ? prev.startSec
                    : Math.max(0, Math.round((endVal - 4) * 10) / 10);
                return { startSec: startVal, endSec: endVal, enabled: true };
              });
            }}
            onClearAbLoop={() => setAbLoop({ enabled: false, startSec: null, endSec: null })}
            onPlaybackRateChange={onPlaybackRateChange}
            onSaveStudyCard={handleSaveStudyCardFromPlayer}
            onOpenStudyList={() => {
              setActivePopover('none');
              onOpenStudyList?.();
            }}
          />
        </div>
      )}

      {activePopover === 'chapters' && (
        <div
          role="region"
          aria-label="Chapters bookmarks and skip ranges"
          onMouseEnter={() => setIsHoveringControls(true)}
          onMouseLeave={() => setIsHoveringControls(false)}
          className="absolute right-5 top-16 z-40 max-h-[calc(100vh-11rem)] w-84 overflow-y-auto rounded-2xl border border-white/14 bg-[#18181F]/96 p-4 text-white shadow-2xl space-y-4"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <h3 className="font-display text-[14px] font-semibold">
              Chapters, Bookmarks &amp; Skip
            </h3>
            <button
              type="button"
              onClick={() => setActivePopover('none')}
              aria-label="Close chapters menu"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-white/60 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Chapters */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-white/50">
              Chapters ({item.chapters?.length ?? 0})
            </p>
            {!item.chapters || item.chapters.length === 0 ? (
              <p className="text-[11.5px] text-white/55">No embedded chapters in this file.</p>
            ) : (
              item.chapters.map((ch, idx) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    if (onJumpChapter) onJumpChapter(idx, ch.startSec);
                    else onSeek(ch.startSec);
                  }}
                  className="flex w-full items-center justify-between rounded-lg bg-white/8 px-2.5 py-1.5 text-left text-[12px] hover:bg-white/15"
                >
                  <span className="truncate">{ch.title}</span>
                  <span className="font-mono-tabular text-[11px] text-[#66B2FF]">
                    {formatTime(ch.startSec)}
                  </span>
                </button>
              ))
            )}
          </div>

          {/* Named Bookmarks */}
          <div className="space-y-2 border-t border-white/10 pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-white/50">
              Bookmarks
            </p>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={bookmarkDraft}
                onChange={(e) => setBookmarkDraft(e.target.value)}
                placeholder='e.g. "Great scene"'
                className="h-8 flex-1 rounded-lg border border-white/15 bg-white/10 px-2.5 text-[12px] text-white placeholder:text-white/45"
              />
              <button
                type="button"
                onClick={() => {
                  const lbl = bookmarkDraft.trim() || `Scene @ ${formatTime(snapshot.currentTimeSec)}`;
                  onAddBookmark?.(item.id, lbl, Math.round(snapshot.currentTimeSec * 10) / 10);
                  setBookmarkDraft('');
                }}
                className="h-8 rounded-lg bg-[#0071E3] px-2.5 text-[11.5px] font-medium text-white hover:bg-[#0077ED]"
              >
                Save
              </button>
            </div>
            <div className="space-y-1">
              {(item.bookmarks ?? []).map((bm) => (
                <div
                  key={bm.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white/8 px-2.5 py-1.5 text-[12px]"
                >
                  <button
                    type="button"
                    onClick={() => onSeek(bm.timeSec)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left hover:text-[#66B2FF]"
                  >
                    <span className="truncate">{bm.label}</span>
                    <span className="font-mono-tabular text-[11px] text-white/60">
                      {formatTime(bm.timeSec)}
                    </span>
                  </button>
                  {onDeleteBookmark && (
                    <button
                      type="button"
                      onClick={() => onDeleteBookmark(item.id, bm.id)}
                      aria-label="Delete bookmark"
                      className="text-white/45 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Skip Intro / Credits Ranges */}
          <div className="space-y-2 border-t border-white/10 pt-3 text-[11.5px]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-white/50">
              Skip Intro &amp; Credits Ranges
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onSetIntroRange?.(item.id, {
                    startSec: Math.round(snapshot.currentTimeSec),
                    endSec: Math.round(
                      Math.min(duration || snapshot.currentTimeSec + 45, snapshot.currentTimeSec + 45)
                    ),
                  })
                }
                className="rounded-lg bg-white/10 px-2.5 py-1 hover:bg-white/20"
              >
                Mark Intro (+45s)
              </button>
              <button
                type="button"
                onClick={() =>
                  onSetCreditsRange?.(item.id, {
                    startSec: Math.round(snapshot.currentTimeSec),
                    endSec: Math.round(duration || snapshot.currentTimeSec + 120),
                  })
                }
                className="rounded-lg bg-white/10 px-2.5 py-1 hover:bg-white/20"
              >
                Mark Credits Here
              </button>
            </div>
          </div>

          {/* Per-Movie / Per-Episode Audio Track Selection */}
          {audioTracks.length > 0 && onSelectAudioTrack && (
            <div className="space-y-1.5 border-t border-white/10 pt-3 text-[11.5px]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-white/50">
                Audio Tracks ({audioTracks.length})
              </p>
              <div className="space-y-1">
                {audioTracks.map((atr) => (
                  <button
                    key={atr.trackId}
                    type="button"
                    data-testid={`audio-track-btn-${atr.trackId}`}
                    onClick={() => onSelectAudioTrack(atr.trackId)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left ${
                      selectedAudioTrackId === atr.trackId
                        ? 'bg-[#0071E3] text-white font-medium'
                        : 'bg-white/8 text-white/85 hover:bg-white/15'
                    }`}
                  >
                    <span className="truncate">{atr.name}</span>
                    <span className="font-mono-tabular text-[10.5px] opacity-75">
                      #{atr.trackId}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activePopover === 'info' && (
        <div
          role="region"
          aria-label="Video file information"
          onMouseEnter={() => setIsHoveringControls(true)}
          onMouseLeave={() => setIsHoveringControls(false)}
          className="absolute right-5 top-16 z-40 w-80 rounded-2xl border border-white/14 bg-[#18181F]/96 p-5 text-white shadow-2xl"
        >
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <h3 className="font-display text-[14px] font-semibold">Media Info</h3>
            <button
              type="button"
              onClick={() => setActivePopover('none')}
              aria-label="Close media info"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <dl className="mt-3 space-y-2.5 text-[12px]">
            <div className="flex justify-between gap-4">
              <dt className="text-white/55">File</dt>
              <dd className="truncate text-right text-white">{item.fileName}</dd>
            </div>
            {item.mediaDetails?.container && (
              <div className="flex justify-between gap-4">
                <dt className="text-white/55">Container</dt>
                <dd className="text-white">{item.mediaDetails.container}</dd>
              </div>
            )}
            {item.resolution && (
              <div className="flex justify-between gap-4">
                <dt className="text-white/55">Resolution</dt>
                <dd className="font-mono-tabular text-white">{item.resolution}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <dt className="text-white/55">Duration</dt>
              <dd className="font-mono-tabular text-white">{formatTime(duration)}</dd>
            </div>
            {item.fileSizeBytes && (
              <div className="flex justify-between gap-4">
                <dt className="text-white/55">Size</dt>
                <dd className="font-mono-tabular text-white">
                  {formatFileSize(item.fileSizeBytes)}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <dt className="text-white/55">Engine</dt>
              <dd className="text-right text-white">{snapshot.engineLabel}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-white/55">Fullscreen Mode</dt>
              <dd className="text-right text-white">{getFullscreenModeLabel(fullscreenMode)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-white/55">Battery Saving</dt>
              <dd className="text-right text-white">{batteryPolicy.statusLabel}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-white/55">HDR / FPS / Subtitles</dt>
              <dd className="text-right font-mono-tabular text-white">
                {item.mediaDetails?.hdrFormat || 'SDR'} · {item.mediaDetails?.fps ?? '—'} fps ·{' '}
                {item.embeddedSubtitles?.length ?? 0} sub
              </dd>
            </div>
            {item.totalWatchSec ? (
              <div className="flex justify-between gap-4">
                <dt className="text-white/55">Watch History</dt>
                <dd className="text-right font-mono-tabular text-white">
                  {formatTime(item.totalWatchSec)} total
                </dd>
              </div>
            ) : null}
          </dl>
          {onSaveCinemaProfile && (
            <button
              type="button"
              onClick={() =>
                onSaveCinemaProfile(item.id, {
                  subtitleTrackId: selectedEmbeddedTrackId,
                  aspectMode: effects.aspectMode,
                  brightness: effects.brightness,
                  playbackRate: snapshot.playbackRate,
                })
              }
              className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0071E3] text-[12px] font-medium text-white hover:bg-[#0077ED]"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Per-Movie Cinema Profile</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setActivePopover('none');
              onOpenCompatibility();
            }}
            className="mt-4 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-white/12 text-[12px] font-medium text-white hover:bg-white/20"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Open Media Compatibility</span>
          </button>
        </div>
      )}

      {/* Floating Bottom Transport Bar */}
      {!pipMode && (
      <footer
        onMouseEnter={() => setIsHoveringControls(true)}
        onMouseLeave={() => setIsHoveringControls(false)}
        className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/88 via-black/55 to-transparent px-5 pb-5 pt-10 transition-all duration-300 ${
          showChrome
            ? 'opacity-100 translate-y-0'
            : 'pointer-events-none opacity-0 translate-y-2'
        }`}
      >
        <div className="mx-auto max-w-5xl space-y-3">
          {/* Seek Bar */}
          <div className="flex items-center gap-3">
            <span className="w-12 text-right font-mono-tabular text-[12px] text-white/85">
              {formatTime(snapshot.currentTimeSec)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={Math.min(snapshot.currentTimeSec, duration || 1)}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Seek video timeline"
              className="lumina-slider flex-1"
              style={{
                background: `linear-gradient(to right, #0071E3 ${progressPct}%, rgba(255,255,255,0.24) 0%)`,
                borderRadius: '9999px',
              }}
            />
            <span className="w-14 font-mono-tabular text-[12px] text-white/70">
              -{formatTime(remainingSec)}
            </span>
          </div>

          {/* Primary Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            {/* Left: Volume (0–200% Boost) */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={snapshot.muted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-white/85 hover:bg-white/14 hover:text-white"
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
                aria-label="Volume (up to 200% boost)"
                className="lumina-slider hidden w-28 sm:block"
                style={{
                  background: `linear-gradient(to right, ${
                    isBoosted ? '#F59E0B' : '#ffffff'
                  } ${(effectiveVolume / 2) * 100}%, rgba(255,255,255,0.24) 0%)`,
                  borderRadius: '9999px',
                }}
              />
              <span
                className={`hidden w-10 font-mono-tabular text-[11.5px] sm:inline ${
                  isBoosted ? 'font-semibold text-amber-400' : 'text-white/75'
                }`}
              >
                {volumePct}%
              </span>
            </div>

            {/* Center: Transport + Frame Step */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const frameSec = 1 / (item.mediaDetails?.fps || 24);
                  onSkip(-frameSec);
                }}
                aria-label="Step back one frame"
                title="Previous frame (-1F)"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/75 hover:bg-white/14 hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onSkip(-seekStepSec)}
                aria-label={`Skip backward ${seekStepSec} seconds`}
                title={`Back ${seekStepSec}s`}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-white/85 hover:bg-white/14 hover:text-white"
              >
                <RotateCcw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onTogglePlayPause}
                aria-label={snapshot.status === 'playing' ? 'Pause video' : 'Play video'}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#111114] shadow-lg transition-transform hover:scale-[1.05] active:scale-[0.97]"
              >
                {snapshot.status === 'playing' ? (
                  <Pause className="h-5 w-5 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-5 w-5 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => onSkip(seekStepSec)}
                aria-label={`Skip forward ${seekStepSec} seconds`}
                title={`Forward ${seekStepSec}s`}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-white/85 hover:bg-white/14 hover:text-white"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const frameSec = 1 / (item.mediaDetails?.fps || 24);
                  onSkip(frameSec);
                }}
                aria-label="Step forward one frame"
                title="Next frame (+1F)"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/75 hover:bg-white/14 hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {hasNextInQueue && (
                <button
                  type="button"
                  onClick={onPlayNext}
                  aria-label="Play next in queue"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-white/85 hover:bg-white/14 hover:text-white"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Right: Fill Screen Toggle, Speed, & Fullscreen Button */}
            <div className="relative flex items-center gap-2">
              {!isExternalVlc && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateEffects({
                      aspectMode: isFillScreen ? 'contain' : 'cover',
                    })
                  }
                  aria-pressed={isFillScreen}
                  aria-label={
                    isFillScreen
                      ? 'Switch to original fit aspect ratio'
                      : 'Fill screen without black bars'
                  }
                  title={isFillScreen ? 'Fit original frame' : 'Fill screen (remove black bars)'}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                    isFillScreen
                      ? 'bg-[#0071E3] text-white'
                      : 'bg-white/12 text-white hover:bg-white/22'
                  }`}
                >
                  <Expand className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden md:inline">
                    {isFillScreen ? 'Fill On' : 'Fill'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setActivePopover(activePopover === 'speed' ? 'none' : 'speed')
                }
                aria-label={`Playback speed ${snapshot.playbackRate}x`}
                aria-expanded={activePopover === 'speed'}
                className="inline-flex h-9 items-center rounded-xl bg-white/12 px-3 font-mono-tabular text-[12px] font-medium text-white hover:bg-white/22"
              >
                {snapshot.playbackRate}×
              </button>

              {activePopover === 'speed' && (
                <div
                  role="menu"
                  aria-label="Playback speed options"
                  className="absolute bottom-11 right-10 z-40 w-28 rounded-xl border border-white/14 bg-[#18181F]/96 p-1.5 shadow-2xl"
                >
                  {SPEED_OPTIONS.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onPlaybackRateChange(rate);
                        setActivePopover('none');
                      }}
                      className={`block w-full rounded-lg px-2.5 py-1.5 text-left font-mono-tabular text-[12px] ${
                        snapshot.playbackRate === rate
                          ? 'bg-[#0071E3] text-white'
                          : 'text-white/85 hover:bg-white/10'
                      }`}
                    >
                      {rate}×
                    </button>
                  ))}
                </div>
              )}

              {/* Visible Fullscreen Button — hidden/replaced with clear notice only for external VLC */}
              {isExternalVlc ? (
                <span
                  data-testid="external-vlc-fullscreen-note"
                  className="inline-flex h-9 items-center rounded-xl bg-white/10 px-3 text-[11.5px] text-white/70 whitespace-nowrap"
                >
                  Fullscreen managed by external VLC
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="video-fullscreen-btn"
                  onClick={() => void triggerFullscreen()}
                  aria-label={
                    isFullscreen
                      ? `Exit ${getActiveFullscreenLabel(activeFullscreen)}`
                      : `Enter fullscreen (${getFullscreenModeLabel(fullscreenMode)})`
                  }
                  title={
                    isFullscreen
                      ? `Exit ${getActiveFullscreenLabel(activeFullscreen)} (F or Esc)`
                      : `${getFullscreenModeLabel(fullscreenMode)} (F)`
                  }
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                    isFullscreen
                      ? 'bg-[#0071E3] text-white'
                      : 'bg-white/12 text-white hover:bg-white/22'
                  }`}
                >
                  {isFullscreen ? (
                    <Minimize className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Maximize className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span className="hidden lg:inline">
                    {isFullscreen
                      ? 'Exit Fullscreen'
                      : fullscreenMode === 'ask'
                      ? 'Fullscreen'
                      : fullscreenMode === 'window'
                      ? 'Window FS'
                      : 'Player FS'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </footer>
      )}
    </div>
  );
});
