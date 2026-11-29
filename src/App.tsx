import { Menu, PanelLeftOpen } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiSubtitlesModal } from './components/AiSubtitlesModal';
import { DiagnosticsModal } from './components/DiagnosticsModal';
import { FirstRunModal } from './components/FirstRunModal';
import { HomeTheaterOverlay } from './components/HomeTheaterOverlay';
import { LibraryToolsModal, type LibraryToolsTab } from './components/LibraryToolsModal';
import { LocalNetworkModal } from './components/LocalNetworkModal';
import { MediaCompatibilityModal } from './components/MediaCompatibilityModal';
import { MetadataInspectorModal } from './components/MetadataInspectorModal';
import { MiniPlayerBar } from './components/MiniPlayerBar';
import { MiniPlayerWidget } from './components/MiniPlayerWidget';
import { MoviesView } from './components/MoviesView';
import { MusicView } from './components/MusicView';
import { OrganizationModal } from './components/OrganizationModal';
import { PlaylistsView } from './components/PlaylistsView';
import { PodcastsAudiobooksView } from './components/PodcastsAudiobooksView';
import { QueueDrawer } from './components/QueueDrawer';
import { ScanningBanner } from './components/ScanningBanner';
import {
  SettingsModal,
  type SettingsCategoryId,
} from './components/SettingsModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { Sidebar } from './components/Sidebar';
import { StudyListView } from './components/StudyListView';
import { TvShowsView } from './components/TvShowsView';
import { VideoCompareModal } from './components/VideoCompareModal';
import { VideoPlayerOverlay } from './components/VideoPlayerOverlay';
import {
  SAMPLE_FOLDERS,
  SAMPLE_MEDIA_ITEMS,
  SAMPLE_PLAYLISTS,
} from './data/sampleLibrary';
import { Html5PlaybackEngine } from './engine/Html5PlaybackEngine';
import { NativeLibVlcEngine } from './engine/NativeLibVlcEngine';
import type { PlaybackEngine } from './engine/PlaybackEngine';
import {
  clearDiagnosticErrors,
  getFileHandle,
  appendDiagnosticError,
  isFirstRunCompleted,
  isLibraryInitialized,
  loadDiagnosticErrors,
  loadPlaybackSessionRecovery,
  loadPreferences,
  loadStoredFolders,
  loadStoredLibrary,
  loadStoredPlaylists,
  loadStoredProfiles,
  loadStoredScreenshots,
  loadStudyCards,
  markFirstRunCompleted,
  markLibraryInitialized,
  removeFileHandle,
  savePlaybackSessionRecovery,
  savePreferences,
  saveStoredFolders,
  saveStoredLibrary,
  saveStoredPlaylists,
  saveStoredScreenshots,
  saveStudyCards,
} from './services/localStore';
import {
  collectFilesFromDirectoryHandle,
  registerLocalObjectUrl,
  revokeLocalObjectUrl,
  scanMediaCandidates,
  type ScannedFileCandidate,
} from './services/mediaScanner';
import { MetadataWorkerClient } from './services/metadataWorkerClient';
import type { DesktopDisplayInfo, LanRemoteCommand, LanServerStatus, NativeAudioTrackInfo } from './types/desktop';
import type {
  ActiveSection,
  AudioEqualizerState,
  CinemaScreenshotEntry,
  DeviceAudioProfileKind,
  DiagnosticErrorEntry,
  EmbeddedSubtitleTrackInfo,
  FullscreenModePreference,
  LanguageLearningPreferences,
  LibraryProfile,
  LibrarySortField,
  LocalCoverCandidate,
  LuminaAutoBackupMeta,
  MediaFolder,
  MediaItem,
  MediaKind,
  MetadataAuditSummary,
  NativeVlcRuntimeInfo,
  PerMovieCinemaProfile,
  PlaybackSnapshot,
  Playlist,
  PlaylistKind,
  RepeatMode,
  ScanProgress,
  SortDirection,
  StudyCard,
  SubtitleCue,
  SubtitleTrack,
  ThemePreference,
  TimeRangeMarker,
  UpdateCheckResult,
  UserPreferences,
  VideoEffectsState,
  WhisperJobProgress,
  WhisperModelId,
  WhisperPreferences,
  WhisperRuntimeStatus,
  WindowsPowerStatus,
} from './types/media';
import {
  DEFAULT_WINDOWS_POWER_STATUS,
  resolveBatterySaverPolicy,
  toggleBatterySaverQuick,
} from './utils/batterySaver';
import {
  appendLocalBackupEntry,
  computeBackupStateSignature,
  createAutoBackupSnapshot,
  isValidAutoBackupPayload,
  loadLocalBackupHistory,
} from './utils/backupManager';
import { resolveShortcutAction } from './utils/keyboardShortcuts';
import {
  computeStoredResumePosition,
  deduplicateMediaCandidates,
  filterAndSortMedia,
} from './utils/libraryUtils';
import {
  buildCompatibilityReport,
  formatPlaybackProblemReport,
} from './utils/mediaCompatibility';
import {
  inferLanguageFromLabelOrFile,
  selectDualSubtitleTracks,
  type DualSubtitleCandidate,
} from './utils/languageLearning';
import {
  classifyAudioOutputDeviceLabel,
  resolveSubtitleStyleForProfile,
} from './utils/organization';
import { remapMissingFilePath } from './utils/smartPlaylists';
import { isSpokenMediaItem, splitMusicAndSpokenLibrary } from './utils/spokenMedia';
import { findNextEpisode, groupTvShows } from './utils/tvShows';
import { evaluateUpdateStatus } from './utils/updateChecker';
import {
  BUILT_IN_SAMPLE_SUBTITLES,
  BUILT_IN_SAMPLE_SUBTITLES_SECONDARY,
  parseSubtitleContent,
} from './utils/subtitles';
import { resolveTheme } from './utils/themeUtils';
import { clampVolume } from './utils/vlcEffects';

const SPEED_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const DEFAULT_RUNTIME_INFO: NativeVlcRuntimeInfo = {
  available: false,
  source: 'none',
  runtimeDir: null,
  libvlcPath: null,
  pluginsDir: null,
  version: null,
  hwAccelActiveLabel: 'Browser fallback (GPU decode preferred)',
};

export default function App() {
  // Preferences
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    loadPreferences()
  );

  // Library, Folders & Playlists
  const [library, setLibrary] = useState<MediaItem[]>(() => {
    const stored = loadStoredLibrary();
    if (stored !== null) return stored;
    if (isLibraryInitialized()) return [];
    markLibraryInitialized();
    return SAMPLE_MEDIA_ITEMS;
  });

  const [folders, setFolders] = useState<MediaFolder[]>(() => {
    const stored = loadStoredFolders();
    if (stored !== null) return stored;
    return SAMPLE_FOLDERS;
  });

  const [playlists, setPlaylists] = useState<Playlist[]>(() => {
    const stored = loadStoredPlaylists();
    if (stored !== null) return stored;
    return SAMPLE_PLAYLISTS;
  });

  // Navigation & Filters (respects startupSection preference)
  const [activeSection, setActiveSection] = useState<ActiveSection>(() => {
    if (preferences.startupSection === 'last') {
      return preferences.lastVisitedSection || 'movies';
    }
    return preferences.startupSection;
  });
  const [selectedMovieFolderId, setSelectedMovieFolderId] = useState<string | null>(null);
  const [selectedMusicFolderId, setSelectedMusicFolderId] = useState<string | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    () => playlists[0]?.id ?? null
  );
  const [movieSearch, setMovieSearch] = useState('');
  const [musicSearch, setMusicSearch] = useState('');
  const [movieSortField, setMovieSortField] = useState<LibrarySortField>('addedAt');
  const [movieSortDir, setMovieSortDir] = useState<SortDirection>('desc');
  const [musicSortField, setMusicSortField] = useState<LibrarySortField>('addedAt');
  const [musicSortDir, setMusicSortDir] = useState<SortDirection>('desc');

  // Modals & Drawers
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialCategory, setSettingsInitialCategory] = useState<
    SettingsCategoryId | undefined
  >(undefined);
  const [compatibilityOpen, setCompatibilityOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [metadataModalOpen, setMetadataModalOpen] = useState(false);
  const [metadataEditItemId, setMetadataEditItemId] = useState<string | null>(null);
  const [videoOverlayOpen, setVideoOverlayOpen] = useState(false);
  const [miniPlayerMode, setMiniPlayerMode] = useState(false);
  const [pipMode, setPipMode] = useState(false);
  const [libraryToolsOpen, setLibraryToolsOpen] = useState(false);
  const [libraryToolsTab, setLibraryToolsTab] = useState<LibraryToolsTab>('repair');
  const [aiSubtitlesOpen, setAiSubtitlesOpen] = useState(false);
  const [whisperStatus, setWhisperStatus] = useState<WhisperRuntimeStatus | null>(null);
  const [whisperJobProgress, setWhisperJobProgress] = useState<WhisperJobProgress | null>(null);
  const [screenshots, setScreenshots] = useState<CinemaScreenshotEntry[]>(() => loadStoredScreenshots());
  const [profiles] = useState<LibraryProfile[]>(() => loadStoredProfiles());
  const [missingItemIds, setMissingItemIds] = useState<string[]>([]);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [homeTheaterOpen, setHomeTheaterOpen] = useState(false);
  const [organizationOpen, setOrganizationOpen] = useState(false);
  const [localNetworkOpen, setLocalNetworkOpen] = useState(false);
  const [lanStatus, setLanStatus] = useState<LanServerStatus | null>(null);
  const [videoCompareOpen, setVideoCompareOpen] = useState(false);

  // Background Artwork & Metadata Worker state
  const [coverCandidates, setCoverCandidates] = useState<LocalCoverCandidate[]>([]);
  const [auditSummary, setAuditSummary] = useState<MetadataAuditSummary>({
    status: 'idle',
    scannedCount: 0,
    totalCount: 0,
    autoMatchedArtworkCount: 0,
    issues: [],
    lastRunAt: null,
  });

  // OS / Windows Theme, Power & Display tracking
  const isElectronDesktop = useMemo(
    () => typeof window !== 'undefined' && Boolean(window.luminaDesktop),
    []
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const resolvedTheme = resolveTheme(preferences.theme, systemPrefersDark);

  const [hostPlatform, setHostPlatform] = useState<string>('Browser Preview');
  const [appVersion, setAppVersion] = useState<string>('1.0.0');
  const [hostArch, setHostArch] = useState<string>('x64');
  const [runtimeInfo, setRuntimeInfo] = useState<NativeVlcRuntimeInfo>(DEFAULT_RUNTIME_INFO);
  const [windowsPower, setWindowsPower] = useState<WindowsPowerStatus>(
    DEFAULT_WINDOWS_POWER_STATUS
  );
  const [currentDisplay, setCurrentDisplay] = useState<DesktopDisplayInfo | null>(null);
  const [firstRunOpen, setFirstRunOpen] = useState<boolean>(() => !isFirstRunCompleted());
  const [lastFirstRunNote, setLastFirstRunNote] = useState<string | null>(null);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [autoBackups, setAutoBackups] = useState<LuminaAutoBackupMeta[]>(() =>
    loadLocalBackupHistory().map((entry) => entry.meta)
  );

  // Resolve active Battery-Saving policy (Manual vs Follow Windows battery saver)
  const batteryPolicy = useMemo(
    () => resolveBatterySaverPolicy(preferences.batterySaver, windowsPower),
    [preferences.batterySaver, windowsPower]
  );

  // Playback Queue & Current Item (restored from crash/restart session recovery)
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [recentErrors, setRecentErrors] = useState<DiagnosticErrorEntry[]>(() =>
    loadDiagnosticErrors()
  );
  const initialRecovery = useMemo(() => loadPlaybackSessionRecovery(), []);
  const [currentItemId, setCurrentItemId] = useState<string | null>(() => {
    if (
      initialRecovery?.currentItemId &&
      library.some((m) => m.id === initialRecovery.currentItemId)
    ) {
      return initialRecovery.currentItemId;
    }
    return null;
  });
  const [queueIds, setQueueIds] = useState<string[]>(() => {
    if (initialRecovery?.queueIds?.length) {
      const validIds = new Set(library.map((m) => m.id));
      return initialRecovery.queueIds.filter((id) => validIds.has(id));
    }
    return [];
  });
  const [historyIds, setHistoryIds] = useState<string[]>([]);

  // Subtitles & Language Learning Mode state for active video
  const [subtitleTrack, setSubtitleTrack] = useState<SubtitleTrack | null>(null);
  const [secondarySubtitleTrack, setSecondarySubtitleTrack] = useState<SubtitleTrack | null>(null);
  const [dualSubtitleCandidates, setDualSubtitleCandidates] = useState<DualSubtitleCandidate[]>([]);
  const [studyCards, setStudyCards] = useState<StudyCard[]>(() => loadStudyCards());
  const [aiSubtitlesTargetSlot, setAiSubtitlesTargetSlot] = useState<'primary' | 'secondary'>('primary');
  const [activeAudioTracks, setActiveAudioTracks] = useState<NativeAudioTrackInfo[]>([]);
  const [selectedAudioTrackId, setSelectedAudioTrackId] = useState<number | null>(null);

  // Scanning state & Toast
  const [scanProgress, setScanProgress] = useState<ScanProgress>({
    active: false,
    scannedCount: 0,
    totalCount: 0,
    duplicatesSkipped: 0,
    currentFileName: '',
    targetKind: 'video',
  });
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  // Engine instances: Primary Embedded Native libVLC + Optional Browser Fallback
  const html5EngineRef = useRef<Html5PlaybackEngine | null>(null);
  const nativeVlcEngineRef = useRef<NativeLibVlcEngine | null>(null);
  if (!html5EngineRef.current) {
    html5EngineRef.current = new Html5PlaybackEngine();
  }
  if (!nativeVlcEngineRef.current) {
    nativeVlcEngineRef.current = new NativeLibVlcEngine(html5EngineRef.current);
  }

  const activeEngine: PlaybackEngine = useMemo(() => {
    if (preferences.engineMode === 'html5') {
      return html5EngineRef.current!;
    }
    return nativeVlcEngineRef.current!;
  }, [preferences.engineMode]);

  const isUsingFallbackEngine =
    preferences.engineMode === 'html5' || !runtimeInfo.available;

  const [snapshot, setSnapshot] = useState<PlaybackSnapshot>(() =>
    activeEngine.getSnapshot()
  );

  // Hidden audio element for Music playback + dynamic video element ref
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  // VideoPlayerOverlay fullscreen/escape bridge refs
  const videoFullscreenTriggerRef = useRef<(() => void) | null>(null);
  const videoEscapeHandlerRef = useRef<(() => boolean) | null>(null);

  // Hidden fallback file inputs & search refs
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const relocateInputRef = useRef<HTMLInputElement | null>(null);
  const movieSearchInputRef = useRef<HTMLInputElement | null>(null);
  const musicSearchInputRef = useRef<HTMLInputElement | null>(null);
  const workerClientRef = useRef<MetadataWorkerClient | null>(null);
  const pendingImportKindRef = useRef<MediaKind>('video');
  const pendingRelocateItemRef = useRef<MediaItem | null>(null);

  const notificationsEnabledRef = useRef(preferences.notificationsEnabled);
  notificationsEnabledRef.current = preferences.notificationsEnabled;

  const showNotice = useCallback((msg: string) => {
    if (!notificationsEnabledRef.current) return;
    setNotice(msg);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 3200);
  }, []);

  const recordDiagnosticError = useCallback(
    (source: DiagnosticErrorEntry['source'], message: string, detail?: string) => {
      const updated = appendDiagnosticError({ source, message, detail });
      setRecentErrors(updated);
    },
    []
  );

  // Remember last visited section for startupSection === 'last'
  useEffect(() => {
    setPreferences((prev) =>
      prev.lastVisitedSection === activeSection
        ? prev
        : { ...prev, lastVisitedSection: activeSection }
    );
  }, [activeSection]);

  // Sync Battery-Saving & Accessibility Mode attributes on <html>
  useEffect(() => {
    const ds = document.documentElement.dataset;
    ds.batterySaving = batteryPolicy.reduceUiAnimations ? 'true' : 'false';
    const a11y = preferences.accessibility;
    ds.a11yLarge = a11y.enabled && a11y.largeControls ? 'true' : 'false';
    ds.a11yContrast = a11y.enabled && a11y.highContrast ? 'true' : 'false';
    ds.a11yReducedMotion = a11y.enabled && a11y.reducedMotion ? 'true' : 'false';
    ds.a11yFocus = a11y.enabled && a11y.enhancedFocusRings ? 'true' : 'false';
  }, [batteryPolicy.reduceUiAnimations, preferences.accessibility]);

  // Detect & switch audio output device profile automatically when enabled
  const applyDeviceAudioProfile = useCallback((kind: DeviceAudioProfileKind, quiet = false) => {
    setPreferences((prev) => {
      const target = prev.deviceAudioProfiles[kind];
      if (!target) return prev;
      return {
        ...prev,
        activeAudioDeviceKind: kind,
        volume: target.volume,
        equalizer: target.equalizer,
        audioProcessing: target.audioProcessing,
      };
    });
    if (!quiet) {
      showNotice(`Switched Audio Profile -> ${kind}`);
    }
  }, [showNotice]);

  useEffect(() => {
    if (!preferences.autoSwitchAudioProfile || typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    const syncDeviceKind = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter((d) => d.kind === 'audiooutput' && d.label);
        if (outputs.length === 0) return;
        const activeOut =
          outputs.find((d) => d.deviceId === 'default' || d.deviceId === preferences.audioProcessing.outputDeviceId) ??
          outputs[0];
        const detectedKind = classifyAudioOutputDeviceLabel(activeOut.label);
        if (detectedKind !== preferences.activeAudioDeviceKind) {
          applyDeviceAudioProfile(detectedKind);
        }
      } catch {
        // Ignore browser permission restrictions cleanly
      }
    };
    const handleChange = () => {
      void syncDeviceKind();
    };
    navigator.mediaDevices.addEventListener?.('devicechange', handleChange);
    return () => navigator.mediaDevices.removeEventListener?.('devicechange', handleChange);
  }, [
    preferences.autoSwitchAudioProfile,
    preferences.audioProcessing.outputDeviceId,
    preferences.activeAudioDeviceKind,
    applyDeviceAudioProfile,
  ]);

  // Push Battery-Saving & Hardware-Acceleration power profile to active playback engine
  useEffect(() => {
    const profile = {
      batterySaving: batteryPolicy.isActive,
      hardwareAcceleration:
        preferences.hardwareAcceleration || batteryPolicy.preferHardwareAcceleration,
      statusIntervalMs: batteryPolicy.playbackStatusIntervalMs,
      maxCanvasFps: batteryPolicy.maxCanvasFps,
    };
    nativeVlcEngineRef.current?.setPowerProfile(profile);
    html5EngineRef.current?.setPowerProfile(profile);
  }, [
    batteryPolicy.isActive,
    batteryPolicy.preferHardwareAcceleration,
    batteryPolicy.playbackStatusIntervalMs,
    batteryPolicy.maxCanvasFps,
    preferences.hardwareAcceleration,
  ]);

  // Keep native libVLC engine updated with detected runtime info
  useEffect(() => {
    nativeVlcEngineRef.current?.updateRuntimeInfo(runtimeInfo);
  }, [runtimeInfo]);

  // Track Windows / OS Theme, Native libVLC runtime, Windows Power / Battery Saver, and Multi-Monitor Display
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    const handleMediaChange = (e: MediaQueryListEvent) => {
      setSystemPrefersDark(e.matches);
    };
    if (mq) {
      setSystemPrefersDark(mq.matches);
      mq.addEventListener('change', handleMediaChange);
    }

    // Event hook for deterministic testing of Windows Battery Saver transitions
    const onSimulatedPower = (ev: Event) => {
      const detail = (ev as CustomEvent<Partial<WindowsPowerStatus>>).detail;
      if (!detail) return;
      setWindowsPower((prev) => ({
        ...prev,
        ...detail,
        supported: detail.supported ?? true,
        lastUpdatedAt: Date.now(),
      }));
    };
    window.addEventListener('lumina:windows-power-status', onSimulatedPower);

    let unsubTheme: (() => void) | undefined;
    let unsubPower: (() => void) | undefined;
    let unsubDisplay: (() => void) | undefined;

    if (window.luminaDesktop) {
      void window.luminaDesktop
        .getPlatformInfo()
        .then((res) => {
          setSystemPrefersDark(res.shouldUseDarkColors);
          if (res.appVersion) setAppVersion(res.appVersion);
          if (res.arch) setHostArch(res.arch);
          setHostPlatform(
            res.platform === 'win32'
              ? `Windows (${res.osVersion})`
              : `${res.platform} (${res.osVersion})`
          );
          if (res.vlcRuntime) {
            setRuntimeInfo(res.vlcRuntime);
          }
          if (res.powerStatus) {
            setWindowsPower(res.powerStatus);
          }
          if (res.display) {
            setCurrentDisplay(res.display);
          }
        })
        .catch(() => {});

      if (window.luminaDesktop.listAutoBackups) {
        void window.luminaDesktop
          .listAutoBackups()
          .then((diskBackups) => {
            if (Array.isArray(diskBackups) && diskBackups.length > 0) {
              setAutoBackups(diskBackups);
            }
          })
          .catch(() => {});
      }

      if (window.luminaDesktop.getWhisperStatus) {
        void window.luminaDesktop
          .getWhisperStatus()
          .then((ws) => setWhisperStatus(ws))
          .catch(() => {});
      }

      if (window.luminaDesktop.lanGetStatus) {
        void window.luminaDesktop
          .lanGetStatus()
          .then((st) => setLanStatus(st))
          .catch(() => {});
      }

      // Apply saved custom VLC directory if configured
      if (preferences.customVlcRuntimeDir && window.luminaDesktop.getVlcRuntimeInfo) {
        void window.luminaDesktop
          .getVlcRuntimeInfo(preferences.customVlcRuntimeDir)
          .then((info) => setRuntimeInfo(info))
          .catch(() => {});
      }

      unsubTheme = window.luminaDesktop.onNativeThemeChanged((shouldUseDark) => {
        setSystemPrefersDark(shouldUseDark);
      });

      if (window.luminaDesktop.onPowerStatusChanged) {
        unsubPower = window.luminaDesktop.onPowerStatusChanged((status) => {
          setWindowsPower(status);
        });
      }

      if (window.luminaDesktop.onDisplayChanged) {
        unsubDisplay = window.luminaDesktop.onDisplayChanged((display) => {
          setCurrentDisplay(display);
        });
      }
    }

    return () => {
      mq?.removeEventListener('change', handleMediaChange);
      window.removeEventListener('lumina:windows-power-status', onSimulatedPower);
      unsubTheme?.();
      unsubPower?.();
      unsubDisplay?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Separate subscription effect for AI subtitle live progress events
  useEffect(() => {
    if (typeof window === 'undefined' || !window.luminaDesktop?.onAiSubtitleProgress) return;
    return window.luminaDesktop.onAiSubtitleProgress((prog) => {
      setWhisperJobProgress(prog);
    });
  }, []);

  // Track total watch time without mutating library every 2 seconds (flushes every 30s or on pause/stop/switch)
  const watchTimeBufferRef = useRef<{ itemId: string | null; pendingSec: number }>({
    itemId: null,
    pendingSec: 0,
  });

  const flushWatchTimeBuffer = useCallback(() => {
    const { itemId, pendingSec } = watchTimeBufferRef.current;
    if (!itemId || pendingSec <= 0) return;
    watchTimeBufferRef.current = { itemId: null, pendingSec: 0 };
    setLibrary((prev) =>
      prev.map((m) =>
        m.id === itemId ? { ...m, totalWatchSec: (m.totalWatchSec ?? 0) + pendingSec } : m
      )
    );
  }, []);

  useEffect(() => {
    if (snapshot.status !== 'playing' || !currentItemId) {
      flushWatchTimeBuffer();
      return;
    }
    if (watchTimeBufferRef.current.itemId && watchTimeBufferRef.current.itemId !== currentItemId) {
      flushWatchTimeBuffer();
    }
    watchTimeBufferRef.current.itemId = currentItemId;

    const timer = window.setInterval(() => {
      watchTimeBufferRef.current.pendingSec += 2;
      if (watchTimeBufferRef.current.pendingSec >= 30) {
        flushWatchTimeBuffer();
        watchTimeBufferRef.current.itemId = currentItemId;
      }
    }, 2000);
    return () => {
      window.clearInterval(timer);
      flushWatchTimeBuffer();
    };
  }, [snapshot.status, currentItemId, flushWatchTimeBuffer]);

  // Crash/restart queue recovery snapshot — throttled so 250ms playback ticks never thrash localStorage
  const lastRecoverySaveAtRef = useRef<number>(0);
  const lastRecoveryKeyRef = useRef<string>('');
  useEffect(() => {
    const now = Date.now();
    const key = `${currentItemId ?? ''}|${queueIds.join(',')}`;
    const isTerminalOrPaused =
      snapshot.status === 'paused' || snapshot.status === 'ended' || snapshot.status === 'idle';
    if (key === lastRecoveryKeyRef.current && !isTerminalOrPaused && now - lastRecoverySaveAtRef.current < 4000) {
      return;
    }
    lastRecoveryKeyRef.current = key;
    lastRecoverySaveAtRef.current = now;
    savePlaybackSessionRecovery({
      currentItemId,
      queueIds,
      positionSec: Math.round((snapshot.currentTimeSec || 0) * 10) / 10,
      updatedAt: now,
    });
  }, [currentItemId, queueIds, snapshot.currentTimeSec, snapshot.status]);

  const lastLoggedErrRef = useRef<string | null>(null);
  useEffect(() => {
    if (snapshot.errorMessage && snapshot.errorMessage !== lastLoggedErrRef.current) {
      lastLoggedErrRef.current = snapshot.errorMessage;
      const itemFile = library.find((m) => m.id === currentItemId)?.fileName;
      recordDiagnosticError('playback', snapshot.errorMessage, itemFile);
    }
  }, [snapshot.errorMessage, library, currentItemId, recordDiagnosticError]);

  // Sync resolved theme class on <html> and push preference to Electron Windows titlebar overlay
  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (window.luminaDesktop) {
      void window.luminaDesktop.setThemeSource(preferences.theme).catch(() => {});
    }
  }, [resolvedTheme, preferences.theme]);

  // Background Metadata & Artwork Worker lifecycle
  useEffect(() => {
    const client = new MetadataWorkerClient();
    workerClientRef.current = client;
    return () => {
      client.destroy();
      workerClientRef.current = null;
    };
  }, []);

  const autoMatchArtworkRef = useRef(preferences.autoMatchLocalArtwork);
  autoMatchArtworkRef.current = preferences.autoMatchLocalArtwork;

  const runMetadataAudit = useCallback(
    (itemsToScan: MediaItem[], coversToUse: LocalCoverCandidate[]) => {
      const client = workerClientRef.current;
      if (!client) return;

      setAuditSummary((prev) => ({
        ...prev,
        status: 'scanning',
        scannedCount: 0,
        totalCount: itemsToScan.length,
      }));

      client.scanLibrary(itemsToScan, coversToUse, {
        onProgress: (scannedCount, totalCount) => {
          setAuditSummary((prev) => ({
            ...prev,
            status: 'scanning',
            scannedCount,
            totalCount,
          }));
        },
        onComplete: (result) => {
          const matchedEntries = Object.entries(result.autoMatchedArtwork);
          if (matchedEntries.length > 0 && autoMatchArtworkRef.current) {
            setLibrary((prev) => {
              let changed = false;
              const next = prev.map((item) => {
                const match = result.autoMatchedArtwork[item.id];
                if (match && !item.artworkUrl) {
                  changed = true;
                  return { ...item, artworkUrl: match.url };
                }
                return item;
              });
              return changed ? next : prev;
            });
          }

          setAuditSummary({
            status: 'complete',
            scannedCount: result.scannedCount,
            totalCount: result.totalCount,
            autoMatchedArtworkCount: matchedEntries.length,
            issues: result.issues,
            lastRunAt: Date.now(),
          });
        },
      });
    },
    []
  );

  // Trigger background worker automatically when metadata changes — deferred while Battery-Saving Mode pauses background audits
  const metadataAuditSignature = useMemo(
    () =>
      library
        .map(
          (i) =>
            `${i.id}|${i.artworkUrl ?? ''}|${i.title}|${i.artist ?? ''}|${i.album ?? ''}|${i.director ?? ''}|${i.year ?? ''}|${i.genre ?? ''}`
        )
        .join(';;') + `::covers=${coverCandidates.length}`,
    [library, coverCandidates.length]
  );

  const libraryRef = useRef(library);
  libraryRef.current = library;
  const coversRef = useRef(coverCandidates);
  coversRef.current = coverCandidates;

  useEffect(() => {
    if (batteryPolicy.pauseBackgroundMetadataScan) {
      return;
    }
    runMetadataAudit(libraryRef.current, coversRef.current);
  }, [metadataAuditSignature, batteryPolicy.pauseBackgroundMetadataScan, runMetadataAudit]);

  const handleSaveItemMetadata = useCallback(
    (
      itemId: string,
      patch: Partial<
        Pick<
          MediaItem,
          'title' | 'artist' | 'album' | 'director' | 'year' | 'genre' | 'artworkUrl'
        >
      >
    ) => {
      setLibrary((prev) =>
        prev.map((item) => (item.id === itemId ? { ...item, ...patch } : item))
      );
      showNotice('Saved artwork and metadata locally.');
    },
    [showNotice]
  );

  const handleOpenMetadataForItem = useCallback((item: MediaItem) => {
    setMetadataEditItemId(item.id);
    setMetadataModalOpen(true);
  }, []);

  // Persist preferences, library, folders, and playlists locally
  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveStoredLibrary(library, preferences.artworkCacheLimitKb);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [library, preferences.artworkCacheLimitKb]);

  useEffect(() => {
    saveStoredFolders(folders);
  }, [folders]);

  useEffect(() => {
    saveStoredPlaylists(playlists);
  }, [playlists]);

  useEffect(() => {
    saveStudyCards(studyCards, preferences.artworkCacheLimitKb);
  }, [studyCards, preferences.artworkCacheLimitKb]);

  // Keep Web Audio equalizer, audio processing, volume, playback speed, and pitch preservation synced
  useEffect(() => {
    html5EngineRef.current?.setEqualizer(preferences.equalizer);
  }, [preferences.equalizer]);

  useEffect(() => {
    html5EngineRef.current?.setAudioProcessing(preferences.audioProcessing);
  }, [preferences.audioProcessing]);

  useEffect(() => {
    activeEngine.setVolume(preferences.volume);
    activeEngine.setMuted(preferences.muted);
    activeEngine.setPlaybackRate(preferences.playbackRate);
    activeEngine.setPitchPreservation?.(preferences.languageLearning.preservePitch);
  }, [
    activeEngine,
    preferences.volume,
    preferences.muted,
    preferences.playbackRate,
    preferences.languageLearning.preservePitch,
  ]);

  // Subscribe to active engine snapshot updates
  useEffect(() => {
    const unsub = activeEngine.subscribe((nextSnap) => {
      setSnapshot(nextSnap);
    });
    return unsub;
  }, [activeEngine]);

  const currentItem = useMemo(
    () => library.find((i) => i.id === currentItemId) ?? null,
    [library, currentItemId]
  );

  // Persist resume position whenever time updates (throttled to >= 1.5s deltas) or on pause/end
  const lastSavedPosRef = useRef<{ id: string | null; pos: number; duration: number }>({
    id: null,
    pos: -1,
    duration: 0,
  });

  useEffect(() => {
    if (!currentItemId) return;
    const activeItem = library.find((i) => i.id === currentItemId);
    if (!activeItem) return;

    const duration = snapshot.durationSec || activeItem.durationSec;
    if (duration <= 0) return;

    const computed = computeStoredResumePosition(snapshot.currentTimeSec, duration);
    const sameItem = lastSavedPosRef.current.id === currentItemId;
    const posDelta = Math.abs(computed - lastSavedPosRef.current.pos);
    const durationChanged = Math.abs(duration - lastSavedPosRef.current.duration) >= 0.5;
    const isTerminalOrPaused = snapshot.status === 'paused' || snapshot.status === 'ended';

    const positionActuallyChanged = computed !== activeItem.resumePositionSec;
    const shouldSave =
      !sameItem ||
      durationChanged ||
      (positionActuallyChanged && (isTerminalOrPaused || posDelta >= 1.5));

    if (!shouldSave || (!positionActuallyChanged && !durationChanged)) return;

    lastSavedPosRef.current = { id: currentItemId, pos: computed, duration };
    setLibrary((prev) =>
      prev.map((item) =>
        item.id === currentItemId
          ? {
              ...item,
              durationSec: duration,
              resumePositionSec: computed,
              lastPlayedAt: Date.now(),
            }
          : item
      )
    );
  }, [currentItemId, library, snapshot.currentTimeSec, snapshot.durationSec, snapshot.status]);

  // Resolve a MediaItem's local file handle if it was persisted via File System Access API
  const ensureItemPlayableUrl = useCallback(
    async (item: MediaItem): Promise<MediaItem> => {
      if (item.sourceUrl) return item;
      const handle = await getFileHandle(item.id);
      if (!handle) return item;
      try {
        const permHandle = handle as unknown as {
          queryPermission?: (opts: { mode: string }) => Promise<string>;
          requestPermission?: (opts: { mode: string }) => Promise<string>;
        };
        let state = (await permHandle.queryPermission?.({ mode: 'read' })) ?? 'granted';
        if (state !== 'granted' && permHandle.requestPermission) {
          state = await permHandle.requestPermission({ mode: 'read' });
        }
        if (state === 'granted') {
          const file = await handle.getFile();
          const sourceUrl = registerLocalObjectUrl(item.id, file);
          const updated: MediaItem = { ...item, sourceUrl, needsRelocate: false };
          setLibrary((prev) =>
            prev.map((entry) => (entry.id === item.id ? updated : entry))
          );
          return updated;
        }
      } catch {
        // Permission denied or file moved
      }
      return item;
    },
    []
  );

  // Core play handler — cleanly detaches <audio> before attaching <video> so movie sound always plays!
  const playItem = useCallback(
    async (
      item: MediaItem,
      options?: {
        openVideoStage?: boolean;
        newQueueIds?: string[];
        fromBeginning?: boolean;
      }
    ) => {
      if (currentItemId && currentItemId !== item.id) {
        const limit = Math.max(5, preferences.recentFilesLimit);
        setHistoryIds((prev) => [...prev.slice(-(limit - 1)), currentItemId]);
      }

      const resolved = await ensureItemPlayableUrl(item);
      setCurrentItemId(resolved.id);

      if (options?.newQueueIds) {
        setQueueIds(options.newQueueIds);
      }

      if (resolved.kind === 'video') {
        if (audioElRef.current) {
          audioElRef.current.pause();
        }
        if (activeEngine.getMediaElement() !== videoElRef.current) {
          activeEngine.attachMediaElement(videoElRef.current ?? null);
        }

        if (options?.openVideoStage !== false) {
          setVideoOverlayOpen(true);
        }

        const sampleCandidates: DualSubtitleCandidate[] = [];
        if (
          resolved.builtInSubtitleId &&
          BUILT_IN_SAMPLE_SUBTITLES[resolved.builtInSubtitleId]
        ) {
          const rawPrimary = BUILT_IN_SAMPLE_SUBTITLES[resolved.builtInSubtitleId];
          const parsedPrimary: SubtitleTrack = {
            ...parseSubtitleContent(rawPrimary.content, rawPrimary.fileName),
            language: 'English',
            origin: 'builtin',
          };
          sampleCandidates.push({
            id: parsedPrimary.id,
            label: parsedPrimary.label,
            language: 'English',
            origin: 'builtin',
            track: parsedPrimary,
          });
          if (BUILT_IN_SAMPLE_SUBTITLES_SECONDARY[resolved.builtInSubtitleId]) {
            const rawSec = BUILT_IN_SAMPLE_SUBTITLES_SECONDARY[resolved.builtInSubtitleId];
            const parsedSec: SubtitleTrack = {
              ...parseSubtitleContent(rawSec.content, rawSec.fileName),
              language: 'Spanish',
              origin: 'builtin',
            };
            sampleCandidates.push({
              id: parsedSec.id,
              label: parsedSec.label,
              language: 'Spanish',
              origin: 'builtin',
              track: parsedSec,
            });
          }
        }
        setDualSubtitleCandidates(sampleCandidates);
        if (preferences.autoLoadSubtitles && sampleCandidates.length > 0) {
          const matched = selectDualSubtitleTracks(
            sampleCandidates,
            preferences.languageLearning.primaryLanguage,
            preferences.languageLearning.secondaryLanguage
          );
          setSubtitleTrack(matched.primary?.track ?? sampleCandidates[0]?.track ?? null);
          setSecondarySubtitleTrack(
            preferences.languageLearning.enabled ? matched.secondary?.track ?? null : null
          );
        } else {
          setSubtitleTrack(null);
          setSecondarySubtitleTrack(null);
        }
      } else {
        setVideoOverlayOpen(false);
        setSubtitleTrack(null);
        setSecondarySubtitleTrack(null);
        setDualSubtitleCandidates([]);
        if (videoElRef.current) {
          videoElRef.current.pause();
        }
        if (audioElRef.current) {
          activeEngine.attachMediaElement(audioElRef.current);
        }
      }

      const shouldResume =
        !options?.fromBeginning && preferences.resumeBehavior === 'always';
      const startPos = shouldResume ? resolved.resumePositionSec || 0 : 0;

      // Apply per-movie Cinema Profile if saved
      if (resolved.kind === 'video' && resolved.cinemaProfile) {
        setPreferences((prev) => ({
          ...prev,
          playbackRate: resolved.cinemaProfile?.playbackRate ?? prev.playbackRate,
          effects: {
            ...prev.effects,
            aspectMode: resolved.cinemaProfile?.aspectMode ?? prev.effects.aspectMode,
            brightness: resolved.cinemaProfile?.brightness ?? prev.effects.brightness,
          },
        }));
      }

      // Increment playCount & lastPlayedAt cleanly
      setLibrary((prev) =>
        prev.map((m) =>
          m.id === resolved.id
            ? { ...m, playCount: (m.playCount ?? 0) + 1, lastPlayedAt: Date.now() }
            : m
        )
      );

      await activeEngine.load(resolved, startPos, true);

      // Load native audio tracks & restore saved per-episode / per-movie audio track choice cleanly
      if (resolved.kind === 'video' && window.luminaDesktop?.getAudioTracks) {
        setSelectedAudioTrackId(resolved.cinemaProfile?.audioTrackId ?? null);
        window.setTimeout(() => {
          void window.luminaDesktop?.getAudioTracks().then((tracks) => {
            setActiveAudioTracks(tracks);
            if (resolved.cinemaProfile?.audioTrackId !== undefined && window.luminaDesktop?.setAudioTrack) {
              void window.luminaDesktop.setAudioTrack(resolved.cinemaProfile.audioTrackId);
            }
          }).catch(() => {});
        }, 450);
      } else {
        setActiveAudioTracks([]);
        setSelectedAudioTrackId(null);
      }

      // Inspect embedded container subtitles, local sidecar tracks & MKV chapters (Embedded & local first!)
      if (resolved.kind === 'video' && resolved.localFilePath && window.luminaDesktop) {
        if (window.luminaDesktop.inspectEmbeddedSubtitles) {
          void window.luminaDesktop
            .inspectEmbeddedSubtitles(resolved.localFilePath)
            .then((inspected) => {
              if (inspected.subtitles.length > 0 || inspected.chapters.length > 0) {
                setLibrary((prev) =>
                  prev.map((m) =>
                    m.id === resolved.id
                      ? {
                          ...m,
                          embeddedSubtitles:
                            inspected.subtitles.length > 0
                              ? inspected.subtitles
                              : m.embeddedSubtitles,
                          chapters:
                            inspected.chapters.length > 0 ? inspected.chapters : m.chapters,
                        }
                      : m
                  )
                );
                if (resolved.cinemaProfile?.subtitleTrackId && window.luminaDesktop?.selectEmbeddedSubtitle) {
                  void window.luminaDesktop.selectEmbeddedSubtitle(resolved.cinemaProfile.subtitleTrackId);
                }
              }
            })
            .catch(() => {});
        }

        if (window.luminaDesktop.discoverCompanionSubtitles) {
          void window.luminaDesktop
            .discoverCompanionSubtitles(resolved.localFilePath)
            .then(async (found) => {
              const builtCandidates: DualSubtitleCandidate[] = [];

              for (const extSub of found.external) {
                const parsed = parseSubtitleContent(extSub.content, extSub.fileName);
                if (parsed.cues.length > 0) {
                  parsed.origin = 'external';
                  parsed.filePath = extSub.filePath;
                  parsed.language =
                    extSub.language && extSub.language !== 'Unknown'
                      ? extSub.language
                      : inferLanguageFromLabelOrFile(extSub.fileName);
                  builtCandidates.push({
                    id: `ext-${extSub.fileName}`,
                    label: parsed.label,
                    language: parsed.language || 'Unknown',
                    origin: 'external',
                    track: parsed,
                  });
                }
              }

              found.embedded.forEach((emb, ord) => {
                if (!emb.extractableToText) return;
                const lang = inferLanguageFromLabelOrFile(emb.title || '', emb.language);
                builtCandidates.push({
                  id: `emb-${emb.trackId}-${ord}`,
                  label: emb.title || `Embedded Track ${ord + 1}`,
                  language: lang,
                  origin: 'embedded',
                  embeddedInfo: emb,
                  embeddedOrdinal: ord,
                });
              });

              if (builtCandidates.length === 0) return;
              setDualSubtitleCandidates(builtCandidates);

              if (!preferences.autoLoadSubtitles && !preferences.languageLearning.autoMatchDualSubtitles) {
                return;
              }

              const selection = selectDualSubtitleTracks(
                builtCandidates,
                resolved.preferredSubtitleLanguage || preferences.languageLearning.primaryLanguage,
                preferences.languageLearning.secondaryLanguage
              );

              const materialize = async (
                cand: DualSubtitleCandidate | null
              ): Promise<SubtitleTrack | null> => {
                if (!cand) return null;
                if (cand.track) return cand.track;
                if (
                  cand.embeddedInfo &&
                  resolved.localFilePath &&
                  window.luminaDesktop?.readEmbeddedSubtitleText
                ) {
                  const res = await window.luminaDesktop.readEmbeddedSubtitleText({
                    filePath: resolved.localFilePath,
                    track: cand.embeddedInfo,
                    trackOrdinal: cand.embeddedOrdinal ?? 0,
                  });
                  if (res.ok && res.content) {
                    const parsed = parseSubtitleContent(
                      res.content,
                      res.fileName || `${resolved.title}.srt`
                    );
                    parsed.origin = 'embedded';
                    parsed.language = res.language || cand.language;
                    cand.track = parsed;
                    return parsed;
                  }
                }
                return null;
              };

              const primaryResolved = await materialize(selection.primary);
              if (primaryResolved) {
                setSubtitleTrack(primaryResolved);
              }
              if (preferences.languageLearning.enabled && selection.secondary) {
                const secResolved = await materialize(selection.secondary);
                if (secResolved) {
                  setSecondarySubtitleTrack(secResolved);
                }
              }
            })
            .catch(() => {});
        }
      }
    },
    [
      activeEngine,
      currentItemId,
      ensureItemPlayableUrl,
      preferences.autoLoadSubtitles,
      preferences.languageLearning.autoMatchDualSubtitles,
      preferences.languageLearning.enabled,
      preferences.languageLearning.primaryLanguage,
      preferences.languageLearning.secondaryLanguage,
      preferences.recentFilesLimit,
      preferences.resumeBehavior,
    ]
  );

  // Attach video element when VideoPlayerOverlay mounts
  const handleAttachVideoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      videoElRef.current = el;
      if (el && currentItem?.kind === 'video') {
        activeEngine.attachMediaElement(el);
      }
    },
    [activeEngine, currentItem?.kind]
  );

  // Next / Previous queue controls
  const playNext = useCallback(() => {
    if (queueIds.length === 0) {
      if (preferences.repeatMode === 'one' && currentItem) {
        void playItem(currentItem, { fromBeginning: true });
      }
      return;
    }

    let nextIdx = 0;
    if (preferences.shuffle && queueIds.length > 1) {
      nextIdx = Math.floor(Math.random() * queueIds.length);
    }

    const nextId = queueIds[nextIdx];
    const remaining = queueIds.filter((_, idx) => idx !== nextIdx);
    const nextQueue =
      preferences.repeatMode === 'all' && currentItemId
        ? [...remaining, currentItemId]
        : remaining;

    const target = library.find((i) => i.id === nextId);
    if (target) {
      void playItem(target, { newQueueIds: nextQueue, fromBeginning: true });
    } else {
      setQueueIds(nextQueue);
    }
  }, [
    queueIds,
    preferences.repeatMode,
    preferences.shuffle,
    currentItem,
    currentItemId,
    library,
    playItem,
  ]);

  const playPrev = useCallback(() => {
    if (snapshot.currentTimeSec > 3) {
      activeEngine.seek(0);
      return;
    }
    const prevId = historyIds[historyIds.length - 1];
    if (!prevId) {
      activeEngine.seek(0);
      return;
    }
    setHistoryIds((prev) => prev.slice(0, -1));
    const target = library.find((i) => i.id === prevId);
    if (target) {
      const nextQueue = currentItemId ? [currentItemId, ...queueIds] : queueIds;
      void playItem(target, { newQueueIds: nextQueue, fromBeginning: true });
    }
  }, [
    snapshot.currentTimeSec,
    activeEngine,
    historyIds,
    library,
    currentItemId,
    queueIds,
    playItem,
  ]);

  // Handle automatic advance when media ends
  const endedHandledRef = useRef(false);
  useEffect(() => {
    if (snapshot.status !== 'ended') {
      endedHandledRef.current = false;
      return;
    }
    if (endedHandledRef.current || !currentItem) return;
    endedHandledRef.current = true;

    if (preferences.repeatMode === 'one') {
      void playItem(currentItem, { fromBeginning: true });
      return;
    }

    if (preferences.autoplayNext && queueIds.length > 0) {
      if (currentItem.kind === 'audio') {
        playNext();
      }
    }
  }, [
    snapshot.status,
    currentItem,
    preferences.repeatMode,
    preferences.autoplayNext,
    queueIds.length,
    playItem,
    playNext,
  ]);

  // Transport helpers
  const togglePlayPause = useCallback(() => {
    if (snapshot.status === 'playing') {
      activeEngine.pause();
    } else if (snapshot.status === 'ended') {
      if (currentItem) {
        void playItem(currentItem, { fromBeginning: true });
      }
    } else {
      void activeEngine.play();
    }
  }, [snapshot.status, activeEngine, currentItem, playItem]);

  const handleSeek = useCallback(
    (timeSec: number) => {
      activeEngine.seek(timeSec);
    },
    [activeEngine]
  );

  const handleSkip = useCallback(
    (deltaSec: number) => {
      activeEngine.seek(snapshot.currentTimeSec + deltaSec);
    },
    [activeEngine, snapshot.currentTimeSec]
  );

  const handleVolumeChange = useCallback(
    (vol: number) => {
      const clamped = clampVolume(vol);
      activeEngine.setVolume(clamped);
      setPreferences((prev) => ({
        ...prev,
        volume: clamped,
        muted: clamped === 0,
      }));
    },
    [activeEngine]
  );

  const handleToggleMute = useCallback(() => {
    const nextMuted = !snapshot.muted;
    activeEngine.setMuted(nextMuted);
    setPreferences((prev) => ({ ...prev, muted: nextMuted }));
  }, [activeEngine, snapshot.muted]);

  const handleRateChange = useCallback(
    (rate: number) => {
      activeEngine.setPlaybackRate(rate);
      setPreferences((prev) => ({ ...prev, playbackRate: rate }));
    },
    [activeEngine]
  );

  const handleToggleBatterySaverQuick = useCallback(() => {
    setPreferences((prev) => {
      const nextBattery = toggleBatterySaverQuick(prev.batterySaver, windowsPower);
      showNotice(
        nextBattery.manualEnabled
          ? 'Battery-Saving Mode enabled (ambient light, visualizer, and animations reduced).'
          : 'Battery-Saving Mode turned off.'
      );
      return {
        ...prev,
        batterySaver: nextBattery,
      };
    });
  }, [windowsPower, showNotice]);

  const handleCheckUpdates = useCallback(async () => {
    setCheckingUpdates(true);
    try {
      if (window.luminaDesktop?.checkForUpdates) {
        const res = await window.luminaDesktop.checkForUpdates(
          preferences.customVlcRuntimeDir || undefined
        );
        setUpdateResult(res);
        showNotice(res.summary);
        return;
      }
      const fallback = evaluateUpdateStatus({
        appVersion,
        runtimeInfo,
        online: typeof navigator !== 'undefined' ? navigator.onLine : false,
      });
      setUpdateResult(fallback);
      showNotice(fallback.summary);
    } finally {
      setCheckingUpdates(false);
    }
  }, [appVersion, preferences.customVlcRuntimeDir, runtimeInfo, showNotice]);

  const handleRefreshBundledVlc = useCallback(async () => {
    if (!window.luminaDesktop?.refreshVlcRuntime) {
      showNotice('Refreshing the bundled VLC runtime runs inside the Lumina Windows desktop app.');
      return;
    }
    const res = await window.luminaDesktop.refreshVlcRuntime();
    if (res.canceled) return;
    if (res.runtimeInfo) {
      setRuntimeInfo(res.runtimeInfo);
    }
    showNotice(res.message || res.error || 'VLC runtime check completed.');
  }, [showNotice]);

  const handleOpenTrustedUrl = useCallback(
    (url: string) => {
      if (window.luminaDesktop?.openTrustedDoc) {
        void window.luminaDesktop.openTrustedDoc(url).then((res) => {
          if (!res.ok) showNotice(res.error || 'Blocked external link.');
        });
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    },
    [showNotice]
  );

  // Build technical report text (delegated cleanly before component wires copy button)
  const copyReportFnRef = useRef<() => void>(() => {});
  const handleSelectVlcFolder = useCallback(async () => {
    if (!window.luminaDesktop?.selectVlcRuntimeFolder) {
      showNotice('VLC runtime folder selection is available in the Windows desktop app.');
      return;
    }
    const res = await window.luminaDesktop.selectVlcRuntimeFolder();
    if (res.canceled || !res.folderPath) return;
    setPreferences((prev) => ({ ...prev, customVlcRuntimeDir: res.folderPath ?? '' }));
    if (res.runtimeInfo) {
      setRuntimeInfo(res.runtimeInfo);
      showNotice(
        res.runtimeInfo.available
          ? `Native libVLC runtime loaded (${res.runtimeInfo.version ?? 'ready'}).`
          : 'No libvlc.dll found in the selected folder.'
      );
    }
  }, [showNotice]);

  const handleRescanVlcRuntime = useCallback(async () => {
    if (!window.luminaDesktop?.getVlcRuntimeInfo) {
      showNotice('Native libVLC detection runs in the installed Windows desktop app.');
      return;
    }
    const info = await window.luminaDesktop.getVlcRuntimeInfo(
      preferences.customVlcRuntimeDir || undefined
    );
    setRuntimeInfo(info);
    showNotice(
      info.available
        ? `Detected ${info.source} VLC runtime (${info.version ?? 'ready'}).`
        : 'VLC runtime not found. Use Select VLC Folder or install VLC 64-bit.'
    );
  }, [preferences.customVlcRuntimeDir, showNotice]);

  // Automatic rolling backups whenever settings, playlists, folders, or watch progress change
  const lastBackupSigRef = useRef<string>('');
  const createBackupSnapshotNow = useCallback(
    async (reason: string, notifyUser = false) => {
      const entry = createAutoBackupSnapshot({
        appVersion,
        reason,
        preferences,
        library,
        playlists,
        folders,
        source: isElectronDesktop ? 'desktop' : 'browser',
      });
      const updatedLocal = appendLocalBackupEntry(entry);
      setAutoBackups(updatedLocal.map((item) => item.meta));

      if (window.luminaDesktop?.saveAutoBackup) {
        try {
          await window.luminaDesktop.saveAutoBackup(entry.payload);
          if (window.luminaDesktop.listAutoBackups) {
            const diskList = await window.luminaDesktop.listAutoBackups();
            if (Array.isArray(diskList) && diskList.length > 0) {
              setAutoBackups(diskList);
            }
          }
        } catch {
          // Local storage backup already preserved
        }
      }
      if (notifyUser) {
        showNotice(`Backup saved (${library.length} items, ${playlists.length} playlists).`);
      }
    },
    [appVersion, folders, isElectronDesktop, library, playlists, preferences, showNotice]
  );

  useEffect(() => {
    const sig = computeBackupStateSignature({
      preferences,
      library,
      playlists,
      folders,
    });
    if (!lastBackupSigRef.current) {
      lastBackupSigRef.current = sig;
      return;
    }
    if (sig === lastBackupSigRef.current) return;
    const timer = window.setTimeout(() => {
      lastBackupSigRef.current = sig;
      void createBackupSnapshotNow('Automatic setup & watch progress snapshot', false);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [createBackupSnapshotNow, folders, library, playlists, preferences]);

  const handleRestoreAutoBackup = useCallback(
    async (meta: LuminaAutoBackupMeta) => {
      let payload = null;
      if (meta.fileName && window.luminaDesktop?.loadAutoBackup) {
        payload = await window.luminaDesktop.loadAutoBackup(meta.fileName).catch(() => null);
      }
      if (!payload) {
        const localMatch = loadLocalBackupHistory().find((e) => e.meta.id === meta.id);
        payload = localMatch?.payload ?? null;
      }
      if (!payload || !isValidAutoBackupPayload(payload)) {
        showNotice('Selected backup snapshot could not be loaded.');
        return;
      }
      setPreferences(payload.preferences);
      setLibrary(payload.library);
      setPlaylists(payload.playlists);
      setFolders(payload.folders);
      showNotice(
        `Restored backup (${payload.library.length} items, ${payload.playlists.length} playlists, & resume progress).`
      );
    },
    [showNotice]
  );

  // Import local files/folders safely with duplicate-file detection
  const runImportCandidates = useCallback(
    async (candidates: ScannedFileCandidate[], targetKind: MediaKind) => {
      if (candidates.length === 0) return;

      const withMeta = candidates.map((cand) => {
        const desktopPath =
          typeof window !== 'undefined' && window.luminaDesktop?.getPathForFile
            ? window.luminaDesktop.getPathForFile(cand.file) || undefined
            : undefined;
        return {
          cand,
          localFilePath: desktopPath,
          fileName: cand.file.name,
          fileSizeBytes: cand.file.size,
          kind: targetKind,
        };
      });

      const { unique, duplicateCount } = deduplicateMediaCandidates(withMeta, library);
      if (unique.length === 0) {
        const msg =
          duplicateCount > 0
            ? `Skipped ${duplicateCount} duplicate file${duplicateCount === 1 ? '' : 's'} already in your library.`
            : `No supported ${targetKind === 'video' ? 'video' : 'audio'} files found in the selection.`;
        setLastFirstRunNote(msg);
        showNotice(msg);
        return;
      }

      const uniqueCandidates = unique.map((u) => u.cand);
      const limited =
        preferences.fileScanLimit > 0 && uniqueCandidates.length > preferences.fileScanLimit
          ? uniqueCandidates.slice(0, preferences.fileScanLimit)
          : uniqueCandidates;

      setScanProgress({
        active: true,
        scannedCount: 0,
        totalCount: limited.length,
        duplicatesSkipped: duplicateCount,
        currentFileName: limited[0].file.name,
        targetKind,
      });

      const { items: imported, coverCandidates: foundCovers } =
        await scanMediaCandidates(
          limited,
          targetKind,
          (scanned, total, fileName) => {
            setScanProgress({
              active: true,
              scannedCount: scanned,
              totalCount: total,
              duplicatesSkipped: duplicateCount,
              currentFileName: fileName,
              targetKind,
            });
          }
        );

      setScanProgress((prev) => ({ ...prev, active: false }));

      if (foundCovers.length > 0) {
        setCoverCandidates((prev) => {
          const seen = new Set(prev.map((c) => `${c.folderPath}/${c.fileName}`));
          const additions = foundCovers.filter(
            (c) => !seen.has(`${c.folderPath}/${c.fileName}`)
          );
          return additions.length > 0 ? [...additions, ...prev] : prev;
        });
      }

      if (imported.length === 0) {
        const msg =
          duplicateCount > 0
            ? `Skipped ${duplicateCount} duplicate${duplicateCount === 1 ? '' : 's'}; no new ${targetKind === 'video' ? 'video' : 'audio'} files found.`
            : `No supported ${targetKind === 'video' ? 'video' : 'audio'} files found in the selection.`;
        setLastFirstRunNote(msg);
        showNotice(msg);
        return;
      }

      const targetFolderId =
        targetKind === 'video' ? selectedMovieFolderId : selectedMusicFolderId;
      const finalItems = targetFolderId
        ? imported.map((item) => ({ ...item, collectionFolderId: targetFolderId }))
        : imported;

      setLibrary((prev) => [...finalItems, ...prev]);
      const limitNote =
        limited.length < uniqueCandidates.length
          ? ` (capped at scan limit of ${preferences.fileScanLimit})`
          : '';
      const dupNote =
        duplicateCount > 0
          ? ` (${duplicateCount} duplicate${duplicateCount === 1 ? '' : 's'} skipped)`
          : '';
      const summaryMsg = `Added ${finalItems.length} ${
        finalItems.length === 1 ? 'item' : 'items'
      } to ${targetKind === 'video' ? 'Movies' : 'Music'} locally${dupNote}${limitNote}.`;
      setLastFirstRunNote(summaryMsg);
      showNotice(summaryMsg);
    },
    [
      library,
      preferences.fileScanLimit,
      selectedMovieFolderId,
      selectedMusicFolderId,
      showNotice,
    ]
  );

  const triggerAddFiles = useCallback(
    async (kind: MediaKind) => {
      pendingImportKindRef.current = kind;
      const isElectronDesktop =
        typeof window !== 'undefined' && Boolean(window.luminaDesktop);
      const win = window as unknown as {
        showOpenFilePicker?: (opts: unknown) => Promise<FileSystemFileHandle[]>;
      };

      // In Electron desktop, use <input type="file"> directly so webUtils.getPathForFile() preserves real disk paths for native libVLC
      if (!isElectronDesktop && typeof win.showOpenFilePicker === 'function') {
        try {
          const handles = await win.showOpenFilePicker({
            multiple: true,
            types: [
              kind === 'video'
                ? {
                    description: 'Video Files',
                    accept: {
                      'video/*': ['.mp4', '.m4v', '.mkv', '.webm', '.mov', '.avi', '.ogv'],
                    },
                  }
                : {
                    description: 'Audio Files',
                    accept: {
                      'audio/*': ['.mp3', '.flac', '.m4a', '.aac', '.wav', '.ogg', '.opus'],
                    },
                  },
            ],
          });

          const candidates: ScannedFileCandidate[] = [];
          for (const handle of handles) {
            const file = await handle.getFile();
            candidates.push({ file, handle });
          }
          await runImportCandidates(candidates, kind);
          return;
        } catch (err: unknown) {
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }

      if (fileInputRef.current) {
        fileInputRef.current.accept =
          kind === 'video'
            ? 'video/*,.mkv,.avi,.mp4,.m4v,.mov,.webm'
            : 'audio/*,.mp3,.flac,.m4a,.wav,.ogg,.opus,.aac';
        fileInputRef.current.click();
      }
    },
    [runImportCandidates]
  );

  const triggerAddFolder = useCallback(
    async (kind: MediaKind) => {
      pendingImportKindRef.current = kind;
      const isElectronDesktop =
        typeof window !== 'undefined' && Boolean(window.luminaDesktop);
      const win = window as unknown as {
        showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
      };

      // In Electron desktop, use webkitdirectory input directly so webUtils.getPathForFile() preserves real disk paths for native libVLC
      if (!isElectronDesktop && typeof win.showDirectoryPicker === 'function') {
        try {
          const dirHandle = await win.showDirectoryPicker();
          setScanProgress({
            active: true,
            scannedCount: 0,
            totalCount: 0,
            duplicatesSkipped: 0,
            currentFileName: dirHandle.name,
            targetKind: kind,
          });
          const candidates = await collectFilesFromDirectoryHandle(dirHandle);
          await runImportCandidates(candidates, kind);
          return;
        } catch (err: unknown) {
          setScanProgress((prev) => ({ ...prev, active: false }));
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }

      folderInputRef.current?.click();
    },
    [runImportCandidates]
  );

  const handleFallbackFileInput = async (files: FileList | null) => {
    if (!files?.length) return;
    const candidates: ScannedFileCandidate[] = Array.from(files).map((file) => {
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      const folderPath = rel ? rel.split('/').slice(0, -1).join('/') : undefined;
      return { file, folderPath };
    });
    await runImportCandidates(candidates, pendingImportKindRef.current);
  };

  const handleDropFiles = async (files: FileList, kind: MediaKind) => {
    const candidates: ScannedFileCandidate[] = Array.from(files).map((file) => ({
      file,
    }));
    await runImportCandidates(candidates, kind);
  };

  const handleRelocateFile = (item: MediaItem) => {
    pendingRelocateItemRef.current = item;
    relocateInputRef.current?.click();
  };

  const handleRelocateSelected = (files: FileList | null) => {
    const file = files?.[0];
    const target = pendingRelocateItemRef.current;
    if (!file || !target) return;
    const sourceUrl = registerLocalObjectUrl(target.id, file);
    const localFilePath =
      typeof window !== 'undefined' && window.luminaDesktop?.getPathForFile
        ? window.luminaDesktop.getPathForFile(file) || undefined
        : undefined;
    const updated: MediaItem = {
      ...target,
      sourceUrl,
      localFilePath,
      fileName: file.name,
      fileSizeBytes: file.size,
      needsRelocate: false,
    };
    setLibrary((prev) => prev.map((i) => (i.id === target.id ? updated : i)));
    void playItem(updated);
    showNotice(`Re-linked "${file.name}" locally.`);
  };

  // Folder organization operations
  const handleCreateFolder = useCallback(
    (name: string, kind: MediaKind) => {
      const id = `folder-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const created: MediaFolder = { id, name, kind, createdAt: Date.now() };
      setFolders((prev) => [...prev, created]);
      if (kind === 'video') {
        setSelectedMovieFolderId(id);
      } else {
        setSelectedMusicFolderId(id);
      }
      showNotice(`Created ${kind === 'video' ? 'movie' : 'music'} folder "${name}".`);
    },
    [showNotice]
  );

  const handleDeleteFolder = useCallback(
    (folderId: string) => {
      const target = folders.find((f) => f.id === folderId);
      setFolders((prev) => prev.filter((f) => f.id !== folderId));
      setLibrary((prev) =>
        prev.map((item) =>
          item.collectionFolderId === folderId
            ? { ...item, collectionFolderId: undefined }
            : item
        )
      );
      if (selectedMovieFolderId === folderId) setSelectedMovieFolderId(null);
      if (selectedMusicFolderId === folderId) setSelectedMusicFolderId(null);
      if (target) {
        showNotice(`Removed folder "${target.name}". Media files stay in your library.`);
      }
    },
    [folders, selectedMovieFolderId, selectedMusicFolderId, showNotice]
  );

  const handleAssignItemFolder = useCallback(
    (itemId: string, folderId: string | undefined) => {
      setLibrary((prev) =>
        prev.map((item) =>
          item.id === itemId ? { ...item, collectionFolderId: folderId } : item
        )
      );
      const folderName = folders.find((f) => f.id === folderId)?.name;
      showNotice(
        folderName ? `Moved item to "${folderName}".` : 'Removed item from folder.'
      );
    },
    [folders, showNotice]
  );

  const handleRemoveFromLibrary = useCallback(
    (item: MediaItem) => {
      revokeLocalObjectUrl(item.id);
      void removeFileHandle(item.id);

      setLibrary((prev) => prev.filter((i) => i.id !== item.id));
      setQueueIds((prev) => prev.filter((id) => id !== item.id));
      setPlaylists((prev) =>
        prev.map((pl) => ({
          ...pl,
          itemIds: pl.itemIds.filter((id) => id !== item.id),
        }))
      );

      if (currentItemId === item.id) {
        activeEngine.stop();
        setCurrentItemId(null);
        setVideoOverlayOpen(false);
      }
      showNotice(`Removed "${item.title}" from library. Original file was not modified.`);
    },
    [activeEngine, currentItemId, showNotice]
  );

  const handleEnqueue = useCallback(
    (item: MediaItem, playNextFlag = false) => {
      setQueueIds((prev) =>
        playNextFlag ? [item.id, ...prev] : [...prev, item.id]
      );
      showNotice(
        playNextFlag
          ? `"${item.title}" will play next.`
          : `Added "${item.title}" to Up Next.`
      );
    },
    [showNotice]
  );

  const handleCreatePlaylist = useCallback(
    (name: string, kind: PlaylistKind = 'music') => {
      const id = `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const created: Playlist = {
        id,
        name,
        kind,
        itemIds: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setPlaylists((prev) => [created, ...prev]);
      setSelectedPlaylistId(id);
      setActiveSection('playlists');
      showNotice(`Created playlist "${name}".`);
    },
    [showNotice]
  );

  const handleAddToPlaylist = useCallback(
    (playlistId: string, itemId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (preferences.preventPlaylistDuplicates && pl.itemIds.includes(itemId)) {
            return pl;
          }
          return {
            ...pl,
            itemIds: [...pl.itemIds, itemId],
            updatedAt: Date.now(),
          };
        })
      );
      const plName = playlists.find((p) => p.id === playlistId)?.name ?? 'playlist';
      showNotice(`Added to "${plName}".`);
    },
    [playlists, preferences.preventPlaylistDuplicates, showNotice]
  );

  const handleLoadSubtitleFile = useCallback(
    async (file: File, slot: 'primary' | 'secondary' = 'primary') => {
      try {
        const buffer = await file.arrayBuffer();
        const decoder = new TextDecoder(preferences.subtitleEncoding || 'utf-8');
        const text = decoder.decode(buffer);
        const parsed = parseSubtitleContent(text, file.name);
        if (parsed.cues.length === 0) {
          showNotice(`No readable subtitle cues found in "${file.name}".`);
          return;
        }
        parsed.origin = 'external';
        const candidate: DualSubtitleCandidate = {
          id: `file-${parsed.id}`,
          label: parsed.label,
          language: parsed.language || 'Unknown',
          origin: 'external',
          track: parsed,
        };
        setDualSubtitleCandidates((prev) => [candidate, ...prev]);
        if (slot === 'secondary') {
          setSecondarySubtitleTrack(parsed);
        } else {
          setSubtitleTrack(parsed);
        }
        setPreferences((prev) => ({ ...prev, subtitlesEnabled: true }));
        showNotice(`Loaded ${slot} subtitles: ${parsed.label} (${parsed.cues.length} cues).`);
      } catch {
        showNotice(`Could not read subtitle file "${file.name}".`);
      }
    },
    [preferences.subtitleEncoding, showNotice]
  );

  const handleSelectDualCandidate = useCallback(
    async (slot: 'primary' | 'secondary', candidateId: string) => {
      const cand = dualSubtitleCandidates.find((c) => c.id === candidateId);
      if (!cand) return;
      let resolvedTrack = cand.track ?? null;
      if (
        !resolvedTrack &&
        cand.embeddedInfo &&
        currentItem?.localFilePath &&
        window.luminaDesktop?.readEmbeddedSubtitleText
      ) {
        const res = await window.luminaDesktop.readEmbeddedSubtitleText({
          filePath: currentItem.localFilePath,
          track: cand.embeddedInfo,
          trackOrdinal: cand.embeddedOrdinal ?? 0,
        });
        if (res.ok && res.content) {
          resolvedTrack = parseSubtitleContent(
            res.content,
            res.fileName || `${currentItem.title}.srt`
          );
          resolvedTrack.origin = 'embedded';
          resolvedTrack.language = res.language || cand.language;
          setDualSubtitleCandidates((prev) =>
            prev.map((c) => (c.id === candidateId ? { ...c, track: resolvedTrack! } : c))
          );
        } else {
          showNotice(res.error || 'Unable to read embedded subtitle track.');
          return;
        }
      }
      if (!resolvedTrack) return;
      if (slot === 'secondary') {
        setSecondarySubtitleTrack(resolvedTrack);
      } else {
        setSubtitleTrack(resolvedTrack);
        if (currentItem?.id && resolvedTrack.language && resolvedTrack.language !== 'Unknown') {
          setLibrary((prev) =>
            prev.map((m) =>
              m.id === currentItem.id
                ? { ...m, preferredSubtitleLanguage: resolvedTrack!.language }
                : m
            )
          );
        }
      }
      setPreferences((prev) => ({ ...prev, subtitlesEnabled: true }));
    },
    [dualSubtitleCandidates, currentItem, showNotice]
  );

  const handleSaveStudyCard = useCallback(
    (entry: Omit<StudyCard, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = Date.now();
      const card: StudyCard = {
        ...entry,
        id: `card-${now}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: now,
        updatedAt: now,
      };
      setStudyCards((prev) => [card, ...prev]);
      showNotice(`Saved study card from "${card.mediaTitle}".`);
    },
    [showNotice]
  );

  const handleUpdateStudyCard = useCallback(
    (
      cardId: string,
      patch: Partial<Pick<StudyCard, 'primaryLine' | 'secondaryLine' | 'note'>>
    ) => {
      setStudyCards((prev) =>
        prev.map((c) => (c.id === cardId ? { ...c, ...patch, updatedAt: Date.now() } : c))
      );
    },
    []
  );

  const handleDeleteStudyCard = useCallback(
    (cardId: string) => {
      setStudyCards((prev) => prev.filter((c) => c.id !== cardId));
      showNotice('Removed study card from Study List.');
    },
    [showNotice]
  );

  const handleJumpFromStudyCard = useCallback(
    (mediaItemId: string, timestampSec: number) => {
      const item = library.find((m) => m.id === mediaItemId);
      if (!item) {
        showNotice('Referenced media item is no longer in the library.');
        return;
      }
      void playItem({ ...item, resumePositionSec: timestampSec }, { openVideoStage: item.kind === 'video' });
    },
    [library, playItem, showNotice]
  );

  const tvShows = useMemo(
    () => groupTvShows(library, preferences.watchedThresholdPct),
    [library, preferences.watchedThresholdPct]
  );

  const nextEpisodeItem = useMemo(
    () => findNextEpisode(library, currentItem),
    [library, currentItem]
  );

  const handleUpdateEpisodeMeta = useCallback(
    (
      itemId: string,
      patch: Partial<
        Pick<
          MediaItem,
          'isTvEpisode' | 'showTitle' | 'seasonNumber' | 'episodeNumber' | 'episodeTitle' | 'manualWatched'
        >
      >
    ) => {
      setLibrary((prev) =>
        prev.map((m) => (m.id === itemId ? { ...m, ...patch } : m))
      );
      showNotice('Updated episode info locally.');
    },
    [showNotice]
  );

  const handleMarkSeasonWatched = useCallback(
    (episodeIds: string[], watched: boolean) => {
      const idSet = new Set(episodeIds);
      setLibrary((prev) =>
        prev.map((m) => (idSet.has(m.id) ? { ...m, manualWatched: watched } : m))
      );
      showNotice(
        watched ? `Marked season (${episodeIds.length} episodes) watched.` : 'Marked season unwatched.'
      );
    },
    [showNotice]
  );

  const handleSelectAudioTrack = useCallback(
    async (trackId: number) => {
      setSelectedAudioTrackId(trackId);
      if (window.luminaDesktop?.setAudioTrack) {
        await window.luminaDesktop.setAudioTrack(trackId);
      }
      if (currentItemId) {
        setLibrary((prev) =>
          prev.map((m) =>
            m.id === currentItemId
              ? { ...m, cinemaProfile: { ...m.cinemaProfile, audioTrackId: trackId } }
              : m
          )
        );
      }
      const trName = activeAudioTracks.find((t) => t.trackId === trackId)?.name ?? `Track #${trackId}`;
      showNotice(`Audio track: ${trName}`);
    },
    [currentItemId, activeAudioTracks, showNotice]
  );

  const dualTrackSelection = useMemo(
    () =>
      selectDualSubtitleTracks(
        dualSubtitleCandidates,
        preferences.languageLearning.primaryLanguage,
        preferences.languageLearning.secondaryLanguage
      ),
    [
      dualSubtitleCandidates,
      preferences.languageLearning.primaryLanguage,
      preferences.languageLearning.secondaryLanguage,
    ]
  );

  // Global Desktop Keyboard Shortcuts (with Esc exiting fullscreen cleanly before closing player!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );

      const action = resolveShortcutAction(e, {
        isInputFocused,
        hasActiveMedia: Boolean(currentItem),
        videoOverlayOpen,
      });

      if (!action) return;

      if (action === 'escape') {
        if (compatibilityOpen) {
          setCompatibilityOpen(false);
        } else if (metadataModalOpen) {
          setMetadataModalOpen(false);
        } else if (shortcutsOpen) {
          setShortcutsOpen(false);
        } else if (settingsOpen) {
          setSettingsOpen(false);
        } else if (queueOpen) {
          setQueueOpen(false);
        } else if (videoOverlayOpen) {
          // Let VideoPlayerOverlay handle chooser, popovers, or exiting Player/Window fullscreen first!
          if (videoEscapeHandlerRef.current?.()) {
            return;
          }
          activeEngine.pause();
          setVideoOverlayOpen(false);
        }
        return;
      }

      e.preventDefault();

      switch (action) {
        case 'toggle-help':
          setShortcutsOpen((v) => !v);
          break;
        case 'toggle-queue':
          setQueueOpen((v) => !v);
          break;
        case 'open-metadata':
          setMetadataEditItemId(null);
          setMetadataModalOpen((v) => !v);
          break;
        case 'switch-movies':
          setActiveSection('movies');
          if (videoOverlayOpen) setVideoOverlayOpen(false);
          break;
        case 'switch-music':
          setActiveSection('music');
          if (videoOverlayOpen) setVideoOverlayOpen(false);
          break;
        case 'switch-playlists':
          setActiveSection('playlists');
          if (videoOverlayOpen) setVideoOverlayOpen(false);
          break;
        case 'focus-search':
          if (activeSection === 'music') {
            musicSearchInputRef.current?.focus();
          } else if (activeSection === 'movies') {
            movieSearchInputRef.current?.focus();
          } else {
            setActiveSection('movies');
            window.setTimeout(() => movieSearchInputRef.current?.focus(), 0);
          }
          break;
        case 'play-pause':
          togglePlayPause();
          break;
        case 'seek-back-5':
          handleSkip(-preferences.seekStepSec);
          break;
        case 'seek-forward-5':
          handleSkip(preferences.seekStepSec);
          break;
        case 'seek-back-10':
          handleSkip(-10);
          break;
        case 'seek-forward-10':
          handleSkip(10);
          break;
        case 'seek-back-30':
          handleSkip(-30);
          break;
        case 'seek-forward-30':
          handleSkip(30);
          break;
        case 'volume-up':
          handleVolumeChange(snapshot.volume + 0.05);
          break;
        case 'volume-down':
          handleVolumeChange(snapshot.volume - 0.05);
          break;
        case 'toggle-mute':
          handleToggleMute();
          break;
        case 'speed-down': {
          const idx = SPEED_STEPS.indexOf(snapshot.playbackRate);
          const prevRate = SPEED_STEPS[Math.max(0, (idx === -1 ? 2 : idx) - 1)];
          handleRateChange(prevRate);
          break;
        }
        case 'speed-up': {
          const idx = SPEED_STEPS.indexOf(snapshot.playbackRate);
          const nextRate =
            SPEED_STEPS[Math.min(SPEED_STEPS.length - 1, (idx === -1 ? 2 : idx) + 1)];
          handleRateChange(nextRate);
          break;
        }
        case 'subtitle-delay-minus':
          setPreferences((prev) => ({
            ...prev,
            subtitleDelaySec: Math.max(
              -5,
              Math.round((prev.subtitleDelaySec - 0.1) * 10) / 10
            ),
          }));
          break;
        case 'subtitle-delay-plus':
          setPreferences((prev) => ({
            ...prev,
            subtitleDelaySec: Math.min(
              5,
              Math.round((prev.subtitleDelaySec + 0.1) * 10) / 10
            ),
          }));
          break;
        case 'toggle-ambient':
          setPreferences((prev) => ({
            ...prev,
            effects: {
              ...prev.effects,
              ambientLightEnabled: !prev.effects.ambientLightEnabled,
            },
          }));
          break;
        case 'toggle-fullscreen':
          videoFullscreenTriggerRef.current?.();
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    compatibilityOpen,
    metadataModalOpen,
    shortcutsOpen,
    settingsOpen,
    queueOpen,
    videoOverlayOpen,
    activeSection,
    activeEngine,
    currentItem,
    togglePlayPause,
    handleSkip,
    handleVolumeChange,
    handleToggleMute,
    handleRateChange,
    preferences.seekStepSec,
    snapshot.volume,
    snapshot.playbackRate,
  ]);

  // Derived filtered libraries (isolating podcasts & audiobooks from ordinary Music history)
  const { ordinaryMusic: allMusic, podcasts, audiobooks } = useMemo(
    () => splitMusicAndSpokenLibrary(library),
    [library]
  );
  const spokenCount = podcasts.length + audiobooks.length;

  const allMovies = useMemo(
    () => library.filter((i) => i.kind === 'video'),
    [library]
  );
  const movieFolders = useMemo(
    () => folders.filter((f) => f.kind === 'video'),
    [folders]
  );
  const musicFolders = useMemo(
    () => folders.filter((f) => f.kind === 'audio'),
    [folders]
  );

  const visibleMovies = useMemo(() => {
    const base = filterAndSortMedia(
      library,
      'video',
      movieSearch,
      movieSortField,
      movieSortDir
    );
    if (!selectedMovieFolderId) return base;
    return base.filter((m) => m.collectionFolderId === selectedMovieFolderId);
  }, [library, movieSearch, movieSortField, movieSortDir, selectedMovieFolderId]);

  const visibleMusic = useMemo(() => {
    const base = filterAndSortMedia(
      library,
      'audio',
      musicSearch,
      musicSortField,
      musicSortDir
    ).filter((t) => !isSpokenMediaItem(t));
    if (!selectedMusicFolderId) return base;
    return base.filter((t) => t.collectionFolderId === selectedMusicFolderId);
  }, [library, musicSearch, musicSortField, musicSortDir, selectedMusicFolderId]);

  const queueItems = useMemo(
    () =>
      queueIds
        .map((id) => library.find((i) => i.id === id))
        .filter((i): i is MediaItem => Boolean(i)),
    [queueIds, library]
  );

  const engineCapabilities = useMemo(() => {
    const base = activeEngine.getCapabilities();
    return {
      ...base,
      hostPlatform,
      nativeLibvlcAvailable: runtimeInfo.available,
    };
  }, [activeEngine, hostPlatform, runtimeInfo.available]);

  const compatibilityReport = useMemo(
    () =>
      buildCompatibilityReport({
        item: currentItem,
        engineId: activeEngine.id,
        runtimeInfo,
        hardwareAccelerationEnabled: preferences.hardwareAcceleration,
        batterySaverLabel: batteryPolicy.statusLabel,
        batterySaverActive: batteryPolicy.isActive,
        playbackError: snapshot.errorMessage,
      }),
    [
      currentItem,
      activeEngine.id,
      runtimeInfo,
      preferences.hardwareAcceleration,
      batteryPolicy.statusLabel,
      batteryPolicy.isActive,
      snapshot.errorMessage,
    ]
  );

  copyReportFnRef.current = () => {
    const text = formatPlaybackProblemReport({
      report: compatibilityReport,
      appVersion,
      osPlatform: hostPlatform,
      arch: hostArch,
      playbackStatus: snapshot.status,
    });
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(text)
        .then(() => {
          showNotice('Copied playback technical report to clipboard.');
        })
        .catch(() => {
          showNotice('Could not access clipboard; open Media Compatibility to inspect details.');
        });
    } else {
      showNotice('Clipboard unavailable; inspect details in Media Compatibility.');
    }
  };

  // Sleep Timer countdown (ticks ONLY while sleep timer is active, stops on 0)
  useEffect(() => {
    if (sleepRemainingSec === null || sleepRemainingSec <= 0) return;
    const t = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          activeEngine.pause();
          showNotice('Sleep timer finished — playback paused.');
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [sleepRemainingSec, activeEngine, showNotice]);

  // Persist screenshots whenever updated
  useEffect(() => {
    saveStoredScreenshots(screenshots);
  }, [screenshots]);

  const handleToggleFavorite = useCallback((itemId: string) => {
    setLibrary((prev) =>
      prev.map((m) => (m.id === itemId ? { ...m, isFavorite: !m.isFavorite } : m))
    );
  }, []);

  const handleToggleWatched = useCallback(
    (itemId: string) => {
      setLibrary((prev) =>
        prev.map((m) => {
          if (m.id !== itemId) return m;
          const nextWatched = !m.manualWatched;
          return {
            ...m,
            manualWatched: nextWatched,
            resumePositionSec: nextWatched ? 0 : m.resumePositionSec,
          };
        })
      );
      showNotice('Updated watch status.');
    },
    [showNotice]
  );

  const handleAddBookmark = useCallback(
    (itemId: string, label: string, timeSec: number) => {
      setLibrary((prev) =>
        prev.map((m) =>
          m.id === itemId
            ? {
                ...m,
                bookmarks: [
                  ...(m.bookmarks ?? []),
                  { id: `bm-${Date.now()}`, label, timeSec, createdAt: Date.now() },
                ],
              }
            : m
        )
      );
      showNotice(`Saved bookmark "${label}".`);
    },
    [showNotice]
  );

  const handleDeleteBookmark = useCallback((itemId: string, bookmarkId: string) => {
    setLibrary((prev) =>
      prev.map((m) =>
        m.id === itemId
          ? { ...m, bookmarks: (m.bookmarks ?? []).filter((b) => b.id !== bookmarkId) }
          : m
      )
    );
  }, []);

  const handleSetIntroRange = useCallback(
    (itemId: string, range: TimeRangeMarker | undefined) => {
      setLibrary((prev) => prev.map((m) => (m.id === itemId ? { ...m, introRange: range } : m)));
      showNotice('Saved Intro skip range.');
    },
    [showNotice]
  );

  const handleSetCreditsRange = useCallback(
    (itemId: string, range: TimeRangeMarker | undefined) => {
      setLibrary((prev) => prev.map((m) => (m.id === itemId ? { ...m, creditsRange: range } : m)));
      showNotice('Saved Credits skip range.');
    },
    [showNotice]
  );

  const handleSaveCinemaProfile = useCallback(
    (itemId: string, profile: PerMovieCinemaProfile) => {
      setLibrary((prev) =>
        prev.map((m) => (m.id === itemId ? { ...m, cinemaProfile: profile } : m))
      );
      showNotice('Saved per-movie Cinema Profile.');
    },
    [showNotice]
  );

  const handleSelectEmbeddedSubtitle = useCallback(
    async (trackId: number) => {
      if (window.luminaDesktop?.selectEmbeddedSubtitle) {
        await window.luminaDesktop.selectEmbeddedSubtitle(trackId);
        showNotice(`Selected embedded subtitle track #${trackId}.`);
      }
    },
    [showNotice]
  );

  const handleExtractEmbeddedSubtitle = useCallback(
    async (track: EmbeddedSubtitleTrackInfo, ordinal: number) => {
      if (!currentItem?.localFilePath || !window.luminaDesktop?.extractEmbeddedSubtitle) {
        showNotice('Subtitle extraction runs inside the Windows desktop app on local video files.');
        return;
      }
      const res = await window.luminaDesktop.extractEmbeddedSubtitle({
        filePath: currentItem.localFilePath,
        track,
        trackOrdinal: ordinal,
      });
      if (res.ok && res.outputPath) {
        showNotice(`Extracted subtitle to ${res.outputPath.split(/[\\/]/).pop()}.`);
      } else {
        const msg = res.error || 'Subtitle extraction failed.';
        recordDiagnosticError('subtitles', msg, currentItem.fileName);
        showNotice(msg);
      }
    },
    [currentItem, recordDiagnosticError, showNotice]
  );

  const handleCheckMissingFiles = useCallback(async () => {
    if (!window.luminaDesktop?.checkFilesExist) return;
    const paths = library.map((i) => i.localFilePath).filter((p): p is string => Boolean(p));
    if (paths.length === 0) {
      setMissingItemIds([]);
      showNotice('No desktop file paths to verify.');
      return;
    }
    const statusMap = await window.luminaDesktop.checkFilesExist(paths);
    const missing = library
      .filter((i) => i.localFilePath && statusMap[i.localFilePath] === false)
      .map((i) => i.id);
    setMissingItemIds(missing);
    showNotice(
      missing.length === 0
        ? 'All indexed local media files exist on disk.'
        : `Found ${missing.length} missing file reference${missing.length === 1 ? '' : 's'} ready for repair.`
    );
  }, [library, showNotice]);

  const handleBatchRelinkPrefix = useCallback(
    (oldPrefix: string, newPrefix: string) => {
      let count = 0;
      setLibrary((prev) =>
        prev.map((m) => {
          const nextPath = remapMissingFilePath(m.localFilePath, oldPrefix, newPrefix);
          if (nextPath && nextPath !== m.localFilePath) {
            count += 1;
            return { ...m, localFilePath: nextPath, needsRelocate: false };
          }
          return m;
        })
      );
      setMissingItemIds([]);
      showNotice(
        count > 0
          ? `Remapped ${count} path${count === 1 ? '' : 's'} without losing progress.`
          : 'No paths matched that old folder prefix.'
      );
    },
    [showNotice]
  );

  const handleToggleMiniPlayer = useCallback(async () => {
    const next = !miniPlayerMode;
    setMiniPlayerMode(next);
    if (window.luminaDesktop?.setMiniPlayerMode) {
      await window.luminaDesktop.setMiniPlayerMode(next);
    }
  }, [miniPlayerMode]);

  const handleTogglePip = useCallback(async () => {
    const next = !pipMode;
    setPipMode(next);
    if (window.luminaDesktop?.setPipMode) {
      await window.luminaDesktop.setPipMode(next);
    }
  }, [pipMode]);

  const handleRestoreSamples = () => {
    setLibrary((prev) => {
      const existingIds = new Set(prev.map((i) => i.id));
      const missing = SAMPLE_MEDIA_ITEMS.filter((s) => !existingIds.has(s.id));
      return [...prev, ...missing];
    });
    setFolders((prev) => {
      const existingIds = new Set(prev.map((f) => f.id));
      const missing = SAMPLE_FOLDERS.filter((f) => !existingIds.has(f.id));
      return [...prev, ...missing];
    });
    if (playlists.length === 0) {
      setPlaylists(SAMPLE_PLAYLISTS);
      setSelectedPlaylistId(SAMPLE_PLAYLISTS[0].id);
    }
    showNotice('Sample movies, music, and folders restored locally.');
  };

  const handleClearLibrary = () => {
    for (const item of library) {
      revokeLocalObjectUrl(item.id);
      void removeFileHandle(item.id);
    }
    activeEngine.stop();
    setCurrentItemId(null);
    setVideoOverlayOpen(false);
    setQueueIds([]);
    setLibrary([]);
    markLibraryInitialized();
    showNotice('Cleared library references. No original files were deleted.');
  };

  const handleCycleRepeat = () => {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    const next = order[(order.indexOf(preferences.repeatMode) + 1) % order.length];
    setPreferences((prev) => ({ ...prev, repeatMode: next }));
  };

  // Sync live LAN state & handle Local Phone Remote commands while LAN Remote is enabled
  useEffect(() => {
    if (!window.luminaDesktop?.onLanStatusChanged || !window.luminaDesktop?.onLanRemoteCommand) {
      return;
    }
    const unsubSt = window.luminaDesktop.onLanStatusChanged((st) => setLanStatus(st));
    const unsubCmd = window.luminaDesktop.onLanRemoteCommand((cmd: LanRemoteCommand) => {
      switch (cmd.action) {
        case 'play-pause':
          togglePlayPause();
          break;
        case 'seek':
          if (typeof cmd.value === 'number') handleSkip(cmd.value);
          break;
        case 'volume':
          if (typeof cmd.value === 'number') handleVolumeChange(cmd.value);
          break;
        case 'mute':
          handleToggleMute();
          break;
        case 'next':
          playNext();
          break;
        case 'prev':
          playPrev();
          break;
        case 'select-subtitle':
          if (typeof cmd.value === 'string' && cmd.value) {
            void handleSelectDualCandidate('primary', cmd.value);
          }
          break;
        case 'select-audio':
          if (typeof cmd.value === 'number') {
            void handleSelectAudioTrack(cmd.value);
          }
          break;
      }
    });
    return () => {
      unsubSt();
      unsubCmd();
    };
  }, [
    togglePlayPause,
    handleSkip,
    handleVolumeChange,
    handleToggleMute,
    playNext,
    playPrev,
    handleSelectDualCandidate,
    handleSelectAudioTrack,
  ]);

  useEffect(() => {
    if (!lanStatus?.remoteEnabled || !window.luminaDesktop?.lanUpdateRemoteState) return;
    void window.luminaDesktop.lanUpdateRemoteState({
      currentTitle: currentItem?.title || 'Nothing Playing',
      status: snapshot.status,
      currentTimeSec: snapshot.currentTimeSec,
      durationSec: snapshot.durationSec,
      volume: snapshot.volume,
      muted: snapshot.muted,
      subtitleTracks: dualSubtitleCandidates.map((c) => ({ id: c.id, label: c.label })),
      audioTracks: activeAudioTracks,
      queueTitles: queueItems.slice(0, 10).map((q) => q.title),
    });
  }, [
    lanStatus?.remoteEnabled,
    currentItem?.title,
    snapshot.status,
    snapshot.currentTimeSec,
    snapshot.durationSec,
    snapshot.volume,
    snapshot.muted,
    dualSubtitleCandidates,
    activeAudioTracks,
    queueItems,
  ]);

  const quickSampleItem = useMemo(() => {
    if (activeSection === 'music' && allMusic.length > 0) return allMusic[0];
    if (allMovies.length > 0) return allMovies[0];
    return allMusic[0] ?? null;
  }, [activeSection, allMovies, allMusic]);

  const showElectronVlcSetupHint =
    isElectronDesktop && !runtimeInfo.available && preferences.engineMode === 'native-libvlc';

  if (miniPlayerMode) {
    return (
      <>
        <audio ref={audioElRef} preload="metadata" crossOrigin="anonymous" className="hidden" />
        <MiniPlayerWidget
          item={currentItem}
          snapshot={snapshot}
          queueItems={queueItems}
          sleepRemainingSec={sleepRemainingSec}
          onTogglePlayPause={togglePlayPause}
          onNext={playNext}
          onPrev={playPrev}
          onSeek={handleSeek}
          onSelectQueueItem={(qi) => void playItem(qi, { fromBeginning: true })}
          onLoadLyricsFile={(itemId, lyricsText) => {
            setLibrary((prev) => prev.map((m) => (m.id === itemId ? { ...m, lyricsText } : m)));
            showNotice('Loaded track lyrics locally.');
          }}
          onSetSleepTimer={(mins) => {
            setSleepRemainingSec(mins ? mins * 60 : null);
            showNotice(mins ? `Sleep timer set for ${mins} minutes.` : 'Sleep timer cleared.');
          }}
          onExpandFull={() => void handleToggleMiniPlayer()}
        />
      </>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white text-[#1D1D1F] dark:bg-[#111114] dark:text-[#F5F5F7]">
      {/* Hidden local audio element for Music playback */}
      <audio
        ref={audioElRef}
        preload="metadata"
        crossOrigin="anonymous"
        className="hidden"
      />

      {/* Hidden fallback file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFallbackFileInput(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          void handleFallbackFileInput(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={relocateInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          handleRelocateSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Sleek Persistent Desktop Sidebar (hides cleanly in Focus Mode) + Mobile Drawer */}
      <Sidebar
        activeSection={activeSection}
        selectedPlaylistId={selectedPlaylistId}
        playlists={playlists}
        movieCount={allMovies.length}
        tvShowCount={tvShows.length}
        musicCount={allMusic.length}
        spokenCount={spokenCount}
        studyCardCount={studyCards.length}
        queueCount={queueItems.length}
        metadataIssueCount={auditSummary.issues.length}
        isAuditingMetadata={auditSummary.status === 'scanning'}
        themePreference={preferences.theme}
        batteryPolicy={batteryPolicy}
        isUsingFallbackEngine={isUsingFallbackEngine}
        mobileOpen={mobileMenuOpen}
        desktopHidden={preferences.focusMode}
        profiles={profiles}
        activeProfileId={preferences.activeProfileId}
        onSelectProfile={(id) => {
          setPreferences((prev) => ({ ...prev, activeProfileId: id }));
          const pName = profiles.find((p) => p.id === id)?.name ?? 'Profile';
          showNotice(`Switched profile to "${pName}".`);
        }}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onToggleDesktopCollapse={() =>
          setPreferences((prev) => ({ ...prev, focusMode: !prev.focusMode }))
        }
        onSelectSection={(sec) => setActiveSection(sec)}
        onSelectPlaylist={(id) => {
          setSelectedPlaylistId(id);
          setActiveSection('playlists');
        }}
        onCreatePlaylist={() => {
          setActiveSection('playlists');
          handleCreatePlaylist(
            `Playlist ${playlists.length + 1}`,
            activeSection === 'movies' ? 'movies' : 'music'
          );
        }}
        onOpenQueue={() => setQueueOpen(true)}
        onOpenMetadataInspector={() => {
          setMetadataEditItemId(null);
          setMetadataModalOpen(true);
        }}
        onOpenLibraryTools={() => {
          setLibraryToolsTab('repair');
          setLibraryToolsOpen(true);
        }}
        onOpenOrganization={() => setOrganizationOpen(true)}
        onOpenLocalNetwork={() => setLocalNetworkOpen(true)}
        onOpenVideoCompare={() => setVideoCompareOpen(true)}
        onOpenDiagnostics={() => setDiagnosticsOpen(true)}
        onOpenHomeTheater={() => setHomeTheaterOpen(true)}
        onOpenCompatibility={() => setCompatibilityOpen(true)}
        onOpenSettings={() => {
          setSettingsInitialCategory(undefined);
          setSettingsOpen(true);
        }}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onChangeTheme={(theme: ThemePreference) =>
          setPreferences((prev) => ({ ...prev, theme }))
        }
      />

      {/* Main Workspace Area */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-white dark:bg-[#111114]">
        {/* Mobile / Compact Top Bar (hidden on desktop where persistent sidebar is visible) */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-black/[0.07] bg-[#F5F5F7] px-4 dark:border-white/[0.08] dark:bg-[#151519] lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#1D1D1F] hover:bg-black/5 dark:text-[#F5F5F7] dark:hover:bg-white/10"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-display text-[15px] font-semibold tracking-tight">
            Lumina
          </span>
          <button
            type="button"
            onClick={() => setQueueOpen(true)}
            aria-label="Open Up Next queue"
            className="font-mono-tabular text-[12px] font-medium text-[#0071E3] px-2 py-1"
          >
            Queue ({queueItems.length})
          </button>
        </header>

        {/* Subtle Restore Sidebar Trigger when Focus Mode hides the desktop sidebar */}
        {preferences.focusMode && (
          <button
            type="button"
            onClick={() => setPreferences((prev) => ({ ...prev, focusMode: false }))}
            aria-label="Show sidebar"
            title="Show sidebar"
            className="hidden lg:inline-flex items-center gap-1.5 absolute left-4 top-3 z-20 h-8 rounded-lg border border-black/[0.08] bg-white/95 px-2.5 text-[12px] font-medium text-[#1D1D1F] shadow-xs hover:bg-neutral-50 dark:border-white/[0.1] dark:bg-[#1C1C22]/95 dark:text-[#F5F5F7] dark:hover:bg-[#25252E]"
          >
            <PanelLeftOpen className="h-3.5 w-3.5" />
            <span>Sidebar</span>
          </button>
        )}

        {/* Non-blocking Local Scanning Banner */}
        <ScanningBanner progress={scanProgress} />

        {/* Main Scrollable Content */}
        <main className="flex-1 overflow-y-auto">
          {activeSection === 'movies' && (
            <MoviesView
              movies={visibleMovies}
              totalMovieCount={allMovies.length}
              allMovies={allMovies}
              folders={movieFolders}
              selectedFolderId={selectedMovieFolderId}
              activeItemId={currentItemId}
              searchQuery={movieSearch}
              sortField={movieSortField}
              sortDirection={movieSortDir}
              playlists={playlists}
              watchedThresholdPct={preferences.watchedThresholdPct}
              showWatchedBadges={preferences.showWatchedBadges}
              showVlcSetupHint={showElectronVlcSetupHint}
              searchInputRef={movieSearchInputRef}
              onSelectFolder={setSelectedMovieFolderId}
              onCreateFolder={(name) => handleCreateFolder(name, 'video')}
              onDeleteFolder={handleDeleteFolder}
              onAssignFolder={handleAssignItemFolder}
              onSearchChange={setMovieSearch}
              onSortFieldChange={setMovieSortField}
              onToggleSortDirection={() =>
                setMovieSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
              }
              onPlayMovie={(movie) => {
                const restIds = visibleMovies
                  .filter((m) => m.id !== movie.id)
                  .map((m) => m.id);
                void playItem(movie, {
                  openVideoStage: true,
                  newQueueIds: restIds,
                });
              }}
              onAddFiles={() => void triggerAddFiles('video')}
              onAddFolder={() => void triggerAddFolder('video')}
              onRemoveItem={handleRemoveFromLibrary}
              onToggleFavorite={handleToggleFavorite}
              onToggleWatched={handleToggleWatched}
              onEnqueueItem={handleEnqueue}
              onAddToPlaylist={handleAddToPlaylist}
              onEditMetadata={handleOpenMetadataForItem}
              onRestoreSamples={handleRestoreSamples}
              onDropFiles={(files) => void handleDropFiles(files, 'video')}
              onOpenVlcSetup={() => {
                setSettingsInitialCategory('vlc');
                setSettingsOpen(true);
              }}
            />
          )}

          {activeSection === 'music' && (
            <MusicView
              tracks={visibleMusic}
              totalTrackCount={allMusic.length}
              allTracks={allMusic}
              folders={musicFolders}
              selectedFolderId={selectedMusicFolderId}
              activeItemId={currentItemId}
              playbackStatus={snapshot.status}
              searchQuery={musicSearch}
              sortField={musicSortField}
              sortDirection={musicSortDir}
              playlists={playlists}
              showVlcSetupHint={showElectronVlcSetupHint}
              searchInputRef={musicSearchInputRef}
              onSelectFolder={setSelectedMusicFolderId}
              onCreateFolder={(name) => handleCreateFolder(name, 'audio')}
              onDeleteFolder={handleDeleteFolder}
              onAssignFolder={handleAssignItemFolder}
              onSearchChange={setMusicSearch}
              onSortFieldChange={setMusicSortField}
              onToggleSortDirection={() =>
                setMusicSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
              }
              onPlayTrack={(track, context) => {
                const sourceList = context ?? visibleMusic;
                const idx = sourceList.findIndex((t) => t.id === track.id);
                const nextIds =
                  idx >= 0 ? sourceList.slice(idx + 1).map((t) => t.id) : [];
                void playItem(track, { newQueueIds: nextIds });
              }}
              onTogglePlayPause={togglePlayPause}
              onAddFiles={() => void triggerAddFiles('audio')}
              onAddFolder={() => void triggerAddFolder('audio')}
              onRemoveItem={handleRemoveFromLibrary}
              onToggleFavorite={handleToggleFavorite}
              onEnqueueItem={handleEnqueue}
              onAddToPlaylist={handleAddToPlaylist}
              onEditMetadata={handleOpenMetadataForItem}
              onRestoreSamples={handleRestoreSamples}
              onDropFiles={(files) => void handleDropFiles(files, 'audio')}
              onOpenVlcSetup={() => {
                setSettingsInitialCategory('vlc');
                setSettingsOpen(true);
              }}
            />
          )}

          {activeSection === 'playlists' && (
            <PlaylistsView
              playlists={playlists}
              selectedPlaylistId={selectedPlaylistId}
              allItems={library}
              onSelectPlaylist={setSelectedPlaylistId}
              onCreatePlaylist={handleCreatePlaylist}
              onRenamePlaylist={(id, name) =>
                setPlaylists((prev) =>
                  prev.map((pl) =>
                    pl.id === id ? { ...pl, name, updatedAt: Date.now() } : pl
                  )
                )
              }
              onDeletePlaylist={(id) => {
                setPlaylists((prev) => prev.filter((pl) => pl.id !== id));
                if (selectedPlaylistId === id) {
                  setSelectedPlaylistId(null);
                }
              }}
              onRemoveItemFromPlaylist={(playlistId, itemId) =>
                setPlaylists((prev) =>
                  prev.map((pl) =>
                    pl.id === playlistId
                      ? {
                          ...pl,
                          itemIds: pl.itemIds.filter((x) => x !== itemId),
                          updatedAt: Date.now(),
                        }
                      : pl
                  )
                )
              }
              onPlayPlaylist={(playlist, startIndex = 0) => {
                const resolved = playlist.itemIds
                  .map((id) => library.find((i) => i.id === id))
                  .filter((i): i is MediaItem => Boolean(i));
                const first = resolved[startIndex];
                if (!first) return;
                const restIds = resolved.slice(startIndex + 1).map((i) => i.id);
                void playItem(first, {
                  openVideoStage: first.kind === 'video',
                  newQueueIds: restIds,
                });
              }}
            />
          )}

          {activeSection === 'tv-shows' && (
            <TvShowsView
              library={library}
              watchedThresholdPct={preferences.watchedThresholdPct}
              activeItemId={currentItemId}
              onPlayEpisode={(ep, seasonQueueIds) =>
                void playItem(ep, { openVideoStage: true, newQueueIds: seasonQueueIds })
              }
              onUpdateEpisodeMeta={handleUpdateEpisodeMeta}
              onMarkSeasonWatched={handleMarkSeasonWatched}
              onAddFiles={() => void triggerAddFiles('video')}
              onAddFolder={() => void triggerAddFolder('video')}
            />
          )}

          {activeSection === 'spoken' && (
            <PodcastsAudiobooksView
              library={library}
              currentItem={currentItem}
              snapshot={snapshot}
              sleepRemainingSec={sleepRemainingSec}
              onPlayItem={(item, nextIds) =>
                void playItem(item, { openVideoStage: false, newQueueIds: nextIds })
              }
              onTogglePlayPause={togglePlayPause}
              onSeek={handleSeek}
              onSkip={handleSkip}
              onPlaybackRateChange={handleRateChange}
              onSetSleepTimer={(mins) => {
                setSleepRemainingSec(mins ? mins * 60 : null);
                showNotice(mins ? `Sleep timer set for ${mins} minutes.` : 'Sleep timer cleared.');
              }}
              onSetSpokenKind={(itemId, spokenKind) => {
                setLibrary((prev) =>
                  prev.map((m) => (m.id === itemId ? { ...m, spokenKind } : m))
                );
                showNotice(
                  spokenKind === 'music'
                    ? 'Moved item back to ordinary Music library.'
                    : `Labeled item as ${spokenKind}.`
                );
              }}
              onAddBookmark={handleAddBookmark}
              onDeleteBookmark={handleDeleteBookmark}
            />
          )}

          {activeSection === 'study-list' && (
            <div className="mx-auto max-w-6xl px-6 py-7">
              <StudyListView
                cards={studyCards}
                library={library}
                onUpdateCard={handleUpdateStudyCard}
                onDeleteCard={handleDeleteStudyCard}
                onJumpToMedia={handleJumpFromStudyCard}
                onCreateManualCard={handleSaveStudyCard}
                onNotify={showNotice}
              />
            </div>
          )}
        </main>

        {/* Compact Always-Visible Now Playing Dock */}
        {!videoOverlayOpen && (
          <MiniPlayerBar
            item={currentItem}
            snapshot={snapshot}
            shuffle={preferences.shuffle}
            repeatMode={preferences.repeatMode}
            queueCount={queueItems.length}
            batteryPolicy={batteryPolicy}
            visualizerEnabled={preferences.audioProcessing.visualizerEnabled}
            visualizerTheme={preferences.audioProcessing.visualizerTheme}
            sleepRemainingSec={sleepRemainingSec}
            focusMode={preferences.focusMode}
            getVisualizerLevels={(bars) =>
              html5EngineRef.current?.getVisualizerLevels(bars) ?? []
            }
            onTogglePlayPause={togglePlayPause}
            onSeek={handleSeek}
            onPrev={playPrev}
            onNext={playNext}
            onVolumeChange={handleVolumeChange}
            onToggleMute={handleToggleMute}
            onPlaybackRateChange={handleRateChange}
            onToggleShuffle={() =>
              setPreferences((prev) => ({ ...prev, shuffle: !prev.shuffle }))
            }
            onCycleRepeat={handleCycleRepeat}
            onToggleBatterySaver={handleToggleBatterySaverQuick}
            onOpenQueue={() => setQueueOpen(true)}
            onOpenCompatibility={() => setCompatibilityOpen(true)}
            onCopyPlaybackReport={() => copyReportFnRef.current()}
            onEnterMiniPlayer={() => void handleToggleMiniPlayer()}
            onToggleFocusMode={() =>
              setPreferences((prev) => ({ ...prev, focusMode: !prev.focusMode }))
            }
            onExpandVideo={
              currentItem?.kind === 'video'
                ? () => setVideoOverlayOpen(true)
                : undefined
            }
            onPlayQuickSample={
              quickSampleItem
                ? () =>
                    void playItem(quickSampleItem, {
                      openVideoStage: quickSampleItem.kind === 'video',
                    })
                : undefined
            }
          />
        )}
      </div>

      {/* Embedded Video Player Overlay (supports Player Fullscreen, Window Fullscreen, and Ask Every Time) */}
      {videoOverlayOpen && currentItem && currentItem.kind === 'video' && (
        <VideoPlayerOverlay
          item={currentItem}
          snapshot={snapshot}
          capabilities={engineCapabilities}
          effects={preferences.effects}
          equalizer={preferences.equalizer}
          subtitleTrack={subtitleTrack}
          secondarySubtitleTrack={secondarySubtitleTrack}
          subtitlesEnabled={preferences.subtitlesEnabled}
          subtitleDelaySec={preferences.subtitleDelaySec}
          subtitleStyle={resolveSubtitleStyleForProfile(
            preferences.subtitleStyle,
            preferences.accessibility.subtitleProfile
          )}
          languagePrefs={preferences.languageLearning}
          dualSubtitleCandidates={dualSubtitleCandidates}
          dualTrackSelection={dualTrackSelection}
          seekStepSec={preferences.seekStepSec}
          fullscreenMode={preferences.fullscreenMode}
          hideControlsInFullscreen={preferences.hideControlsInFullscreen}
          autoHideControlsSec={preferences.autoHideControlsSec}
          autoFullscreenOnVideo={preferences.autoFullscreenOnVideo}
          screenshotFormat={preferences.screenshotFormat}
          batteryPolicy={batteryPolicy}
          currentDisplay={currentDisplay}
          hasNextInQueue={queueItems.length > 0}
          fullscreenTriggerRef={videoFullscreenTriggerRef}
          escapeHandlerRef={videoEscapeHandlerRef}
          onAttachVideoRef={handleAttachVideoRef}
          onClose={() => {
            activeEngine.pause();
            setVideoOverlayOpen(false);
          }}
          onTogglePlayPause={togglePlayPause}
          onPausePlayback={() => activeEngine.pause()}
          onPlayPlayback={() => void activeEngine.play()}
          onSeek={handleSeek}
          onSkip={handleSkip}
          onVolumeChange={handleVolumeChange}
          onToggleMute={handleToggleMute}
          onPlaybackRateChange={handleRateChange}
          onPlayNext={playNext}
          onReplay={() => void playItem(currentItem, { fromBeginning: true })}
          onUpdateEffects={(patch: Partial<VideoEffectsState>) =>
            setPreferences((prev) => ({
              ...prev,
              effects: { ...prev.effects, ...patch },
            }))
          }
          onUpdateEqualizer={(equalizer: AudioEqualizerState) =>
            setPreferences((prev) => ({ ...prev, equalizer }))
          }
          onChangeFullscreenMode={(mode: FullscreenModePreference) =>
            setPreferences((prev) => ({ ...prev, fullscreenMode: mode }))
          }
          onToggleBatterySaver={handleToggleBatterySaverQuick}
          onOpenCompatibility={() => setCompatibilityOpen(true)}
          onCopyPlaybackReport={() => copyReportFnRef.current()}
          onLoadSubtitleFile={(file) => void handleLoadSubtitleFile(file, 'primary')}
          onLoadSubtitleSlotFile={(slot, file) => void handleLoadSubtitleFile(file, slot)}
          onToggleSubtitles={() =>
            setPreferences((prev) => ({
              ...prev,
              subtitlesEnabled: !prev.subtitlesEnabled,
            }))
          }
          onSubtitleDelayChange={(delaySec) =>
            setPreferences((prev) => ({ ...prev, subtitleDelaySec: delaySec }))
          }
          onClearSubtitles={() => setSubtitleTrack(null)}
          onClearSubtitleSlot={(slot) => {
            if (slot === 'secondary') setSecondarySubtitleTrack(null);
            else setSubtitleTrack(null);
          }}
          onUpdateLanguagePrefs={(patch: Partial<LanguageLearningPreferences>) => {
            const nextLang = { ...preferences.languageLearning, ...patch };
            setPreferences((prev) => ({
              ...prev,
              subtitlesEnabled: patch.enabled ? true : prev.subtitlesEnabled,
              languageLearning: { ...prev.languageLearning, ...patch },
            }));
            if (nextLang.enabled && dualSubtitleCandidates.length > 0) {
              const sel = selectDualSubtitleTracks(
                dualSubtitleCandidates,
                nextLang.primaryLanguage,
                nextLang.secondaryLanguage
              );
              if (
                (patch.primaryLanguage || !subtitleTrack) &&
                sel.primary &&
                sel.primary.track?.id !== subtitleTrack?.id
              ) {
                void handleSelectDualCandidate('primary', sel.primary.id);
              }
              if (
                (patch.secondaryLanguage || patch.enabled || !secondarySubtitleTrack) &&
                sel.secondary &&
                sel.secondary.track?.id !== secondarySubtitleTrack?.id
              ) {
                void handleSelectDualCandidate('secondary', sel.secondary.id);
              }
            }
          }}
          onSelectDualCandidate={(slot, cid) => void handleSelectDualCandidate(slot, cid)}
          onOpenAiSubtitlesForSlot={(slot, langHint) => {
            setAiSubtitlesTargetSlot(slot);
            if (langHint && langHint !== 'Unknown') {
              const shortCode = langHint.toLowerCase().slice(0, 2);
              setPreferences((prev) => ({
                ...prev,
                whisper: {
                  ...prev.whisper,
                  language: shortCode === 'en' ? 'en' : shortCode === 'es' ? 'es' : 'auto',
                },
              }));
            }
            setAiSubtitlesOpen(true);
          }}
          onSaveStudyCard={handleSaveStudyCard}
          onOpenStudyList={() => {
            activeEngine.pause();
            setVideoOverlayOpen(false);
            setActiveSection('study-list');
          }}
          onOpenQueue={() => setQueueOpen(true)}
          onRelocateFile={handleRelocateFile}
          onSwitchToFallbackEngine={() => {
            setPreferences((prev) => ({ ...prev, engineMode: 'html5' }));
            showNotice('Switched to Embedded Browser Fallback (Limited Formats).');
          }}
          onNotify={showNotice}
          pipMode={pipMode}
          onTogglePip={() => void handleTogglePip()}
          onCaptureScreenshotToGallery={(entry) =>
            setScreenshots((prev) => [
              { ...entry, id: `shot-${Date.now()}`, createdAt: Date.now() },
              ...prev,
            ])
          }
          onAddBookmark={handleAddBookmark}
          onDeleteBookmark={handleDeleteBookmark}
          onSetIntroRange={handleSetIntroRange}
          onSetCreditsRange={handleSetCreditsRange}
          onSaveCinemaProfile={handleSaveCinemaProfile}
          onSelectEmbeddedSubtitle={(id) => void handleSelectEmbeddedSubtitle(id)}
          onExtractEmbeddedSubtitle={(tr, ord) => void handleExtractEmbeddedSubtitle(tr, ord)}
          onOpenAiSubtitles={() => setAiSubtitlesOpen(true)}
          onJumpChapter={(chIdx, startSec) => {
            if (window.luminaDesktop?.setVlcChapter && activeEngine.id === 'native-libvlc') {
              void window.luminaDesktop.setVlcChapter(chIdx);
            } else {
              handleSeek(startSec);
            }
          }}
          nextEpisodeItem={nextEpisodeItem}
          onPlayNextEpisode={
            nextEpisodeItem
              ? () => void playItem(nextEpisodeItem, { openVideoStage: true })
              : undefined
          }
          audioTracks={activeAudioTracks}
          selectedAudioTrackId={selectedAudioTrackId}
          onSelectAudioTrack={(id) => void handleSelectAudioTrack(id)}
        />
      )}

      {/* Home Theater TV Mode Overlay */}
      {homeTheaterOpen && (
      <HomeTheaterOverlay
        open={homeTheaterOpen}
        library={library}
        currentItem={currentItem}
        snapshot={snapshot}
        audioDelaySec={preferences.audioDelaySec ?? 0}
        subtitleDelaySec={preferences.subtitleDelaySec}
        sleepRemainingSec={sleepRemainingSec}
        batteryPolicy={batteryPolicy}
        highContrast={preferences.accessibility.enabled && preferences.accessibility.highContrast}
        onClose={() => setHomeTheaterOpen(false)}
        onPlayItem={(item) => {
          setHomeTheaterOpen(false);
          void playItem(item, { openVideoStage: item.kind === 'video' });
        }}
        onTogglePlayPause={togglePlayPause}
        onSkip={handleSkip}
        onVolumeChange={handleVolumeChange}
        onChangeAudioDelay={(delaySec) => {
          const clamped = Math.max(-10, Math.min(10, delaySec));
          setPreferences((prev) => ({ ...prev, audioDelaySec: clamped }));
          if (window.luminaDesktop?.setAudioDelay) {
            void window.luminaDesktop.setAudioDelay(clamped);
          }
        }}
        onChangeSubtitleDelay={(delaySec) =>
          setPreferences((prev) => ({ ...prev, subtitleDelaySec: Math.max(-5, Math.min(5, delaySec)) }))
        }
        onSetSleepTimer={(mins) => {
          setSleepRemainingSec(mins ? mins * 60 : null);
          showNotice(mins ? `Sleep timer set for ${mins} minutes.` : 'Sleep timer cleared.');
        }}
      />
      )}

      {/* Organization, Smart Collections, Auto-Organize Preview, Device Audio Profiles & Accessibility */}
      {organizationOpen && (
      <OrganizationModal
        open={organizationOpen}
        library={library}
        coverCandidates={coverCandidates}
        customTags={preferences.customTags}
        smartCollections={preferences.smartCollections}
        watchedThresholdPct={preferences.watchedThresholdPct}
        activeAudioDeviceKind={preferences.activeAudioDeviceKind}
        autoSwitchAudioProfile={preferences.autoSwitchAudioProfile}
        deviceAudioProfiles={preferences.deviceAudioProfiles}
        accessibility={preferences.accessibility}
        onClose={() => setOrganizationOpen(false)}
        onToggleItemTag={(itemId, tag) =>
          setLibrary((prev) =>
            prev.map((m) => {
              if (m.id !== itemId) return m;
              const existing = m.tags ?? [];
              const has = existing.some((t) => t.toLowerCase() === tag.toLowerCase());
              return {
                ...m,
                tags: has
                  ? existing.filter((t) => t.toLowerCase() !== tag.toLowerCase())
                  : [...existing, tag],
              };
            })
          )
        }
        onCreateCustomTag={(tag) =>
          setPreferences((prev) => ({
            ...prev,
            customTags: prev.customTags.some((t) => t.toLowerCase() === tag.toLowerCase())
              ? prev.customTags
              : [...prev.customTags, tag],
          }))
        }
        onCreateSmartCollection={(rule) =>
          setPreferences((prev) => ({
            ...prev,
            smartCollections: [
              ...prev.smartCollections,
              { ...rule, id: `custom-sc-${Date.now()}` },
            ],
          }))
        }
        onDeleteSmartCollection={(id) =>
          setPreferences((prev) => ({
            ...prev,
            smartCollections: prev.smartCollections.filter((c) => c.id !== id),
          }))
        }
        onPlayCollection={(items) => {
          const first = items[0];
          if (!first) return;
          void playItem(first, {
            openVideoStage: first.kind === 'video',
            newQueueIds: items.slice(1).map((i) => i.id),
          });
        }}
        onApplyAutoOrganize={(approved) => {
          const byId = new Map(approved.map((a) => [a.itemId, a.proposedPatch]));
          setLibrary((prev) =>
            prev.map((m) => (byId.has(m.id) ? { ...m, ...byId.get(m.id) } : m))
          );
          showNotice(
            `Applied ${approved.length} approved local metadata update${approved.length === 1 ? '' : 's'}. Original disk files untouched.`
          );
        }}
        onSelectAudioDeviceKind={(kind) => applyDeviceAudioProfile(kind)}
        onToggleAutoSwitchAudio={(enabled) =>
          setPreferences((prev) => ({ ...prev, autoSwitchAudioProfile: enabled }))
        }
        onSaveCurrentToDeviceProfile={(kind) => {
          setPreferences((prev) => ({
            ...prev,
            activeAudioDeviceKind: kind,
            deviceAudioProfiles: {
              ...prev.deviceAudioProfiles,
              [kind]: {
                ...prev.deviceAudioProfiles[kind],
                volume: prev.volume,
                equalizer: prev.equalizer,
                audioProcessing: prev.audioProcessing,
              },
            },
          }));
          showNotice(`Saved current EQ & audio settings to ${kind} profile.`);
        }}
        onUpdateAccessibility={(patch) =>
          setPreferences((prev) => ({
            ...prev,
            accessibility: { ...prev.accessibility, ...patch },
          }))
        }
      />
      )}

      {/* Offline Party Queue, Local Remote Control & Cast to TV */}
      {localNetworkOpen && (
      <LocalNetworkModal
        open={localNetworkOpen}
        isElectronDesktop={isElectronDesktop}
        lanStatus={lanStatus}
        currentItem={currentItem}
        onClose={() => setLocalNetworkOpen(false)}
        onConfigureLan={async (opts) => {
          if (!window.luminaDesktop?.lanConfigure) return;
          const next = await window.luminaDesktop.lanConfigure(opts);
          setLanStatus(next);
          if (next.partyEnabled || next.remoteEnabled) {
            void window.luminaDesktop.lanUpdateCatalog(
              library.map((i) => ({
                id: i.id,
                title: i.title,
                artist: i.artist || i.director,
                kind: i.kind,
                durationSec: i.durationSec,
              }))
            );
          }
        }}
        onRegeneratePin={async () => {
          if (!window.luminaDesktop?.lanRegeneratePin) return;
          setLanStatus(await window.luminaDesktop.lanRegeneratePin());
        }}
        onApproveSuggestion={async (sugId, itemId) => {
          const item = library.find((m) => m.id === itemId);
          if (item) handleEnqueue(item);
          if (window.luminaDesktop?.lanRemoveSuggestion) {
            setLanStatus(await window.luminaDesktop.lanRemoveSuggestion(sugId));
          }
        }}
        onMoveSuggestion={async (sugId, delta) => {
          if (window.luminaDesktop?.lanMoveSuggestion) {
            setLanStatus(await window.luminaDesktop.lanMoveSuggestion(sugId, delta));
          }
        }}
        onRemoveSuggestion={async (sugId) => {
          if (window.luminaDesktop?.lanRemoveSuggestion) {
            setLanStatus(await window.luminaDesktop.lanRemoveSuggestion(sugId));
          }
        }}
        onNotify={showNotice}
      />
      )}

      {/* Side-by-Side Synchronized Video Compare Mode */}
      {videoCompareOpen && (
      <VideoCompareModal
        open={videoCompareOpen}
        videos={allMovies}
        batterySaverActive={batteryPolicy.isActive}
        onToggleBatterySaver={handleToggleBatterySaverQuick}
        onClose={() => setVideoCompareOpen(false)}
      />
      )}

      {/* Up Next Queue Drawer */}
      {queueOpen && (
      <QueueDrawer
        open={queueOpen}
        currentItem={currentItem}
        queueItems={queueItems}
        shuffle={preferences.shuffle}
        repeatMode={preferences.repeatMode}
        onClose={() => setQueueOpen(false)}
        onPlayQueueIndex={(idx) => {
          const target = queueItems[idx];
          if (!target) return;
          const nextQueue = queueIds.filter((_, i) => i !== idx);
          void playItem(target, {
            openVideoStage: target.kind === 'video',
            newQueueIds: nextQueue,
            fromBeginning: true,
          });
        }}
        onRemoveQueueIndex={(idx) =>
          setQueueIds((prev) => prev.filter((_, i) => i !== idx))
        }
        onMoveQueueItem={(from, to) => {
          setQueueIds((prev) => {
            if (to < 0 || to >= prev.length) return prev;
            const copy = [...prev];
            const [moved] = copy.splice(from, 1);
            copy.splice(to, 0, moved);
            return copy;
          });
        }}
        onClearQueue={() => setQueueIds([])}
        onToggleShuffle={() =>
          setPreferences((prev) => ({ ...prev, shuffle: !prev.shuffle }))
        }
        onCycleRepeat={handleCycleRepeat}
      />
      )}

      {/* Preferences Modal */}
      {settingsOpen && (
      <SettingsModal
        open={settingsOpen}
        initialCategory={settingsInitialCategory}
        preferences={preferences}
        resolvedTheme={resolvedTheme}
        isElectronDesktop={isElectronDesktop}
        capabilities={engineCapabilities}
        runtimeInfo={runtimeInfo}
        batteryPolicy={batteryPolicy}
        windowsPower={windowsPower}
        currentDisplay={currentDisplay}
        libraryCounts={{
          movies: allMovies.length,
          music: allMusic.length,
          playlists: playlists.length,
        }}
        folders={folders}
        hostPlatform={hostPlatform}
        updateResult={updateResult}
        checkingUpdates={checkingUpdates}
        autoBackups={autoBackups}
        whisperStatus={whisperStatus}
        onDownloadWhisperModel={async (modelId: WhisperModelId) => {
          if (!window.luminaDesktop?.downloadWhisperModel) return;
          showNotice(`Downloading offline Whisper model (${modelId})...`);
          const res = await window.luminaDesktop.downloadWhisperModel(modelId);
          if (res.status) setWhisperStatus(res.status);
          showNotice(res.ok ? `Downloaded ${modelId} offline model.` : res.error || 'Download failed.');
        }}
        onDeleteWhisperModel={async (modelId: WhisperModelId) => {
          if (!window.luminaDesktop?.deleteWhisperModel) return;
          const res = await window.luminaDesktop.deleteWhisperModel(modelId);
          setWhisperStatus(res.status);
          showNotice(`Deleted ${modelId} offline model.`);
        }}
        onRefreshWhisperStatus={async () => {
          if (!window.luminaDesktop?.getWhisperStatus) return;
          const ws = await window.luminaDesktop.getWhisperStatus();
          setWhisperStatus(ws);
        }}
        onClose={() => setSettingsOpen(false)}
        onUpdatePreferences={(patch) =>
          setPreferences((prev) => ({ ...prev, ...patch }))
        }
        onReplaceAllPreferences={(next) => setPreferences(next)}
        onSelectVlcFolder={handleSelectVlcFolder}
        onRescanVlcRuntime={handleRescanVlcRuntime}
        onCheckUpdates={handleCheckUpdates}
        onRefreshBundledVlc={handleRefreshBundledVlc}
        onOpenTrustedUrl={handleOpenTrustedUrl}
        onCreateAutoBackupNow={async () => {
          await createBackupSnapshotNow('Manual user backup snapshot', true);
        }}
        onRestoreAutoBackup={handleRestoreAutoBackup}
        onOpenWelcomeSetup={() => setFirstRunOpen(true)}
        onClearCustomVlcDir={() => {
          setPreferences((prev) => ({ ...prev, customVlcRuntimeDir: '' }));
          void handleRescanVlcRuntime();
        }}
        onOpenCompatibility={() => setCompatibilityOpen(true)}
        onRunMetadataRefresh={() => runMetadataAudit(library, coverCandidates)}
        onClearLibrary={handleClearLibrary}
        onRestoreSamples={handleRestoreSamples}
        onNotify={showNotice}
      />
      )}

      {/* Media Compatibility & Diagnostics Modal */}
      {compatibilityOpen && (
      <MediaCompatibilityModal
        open={compatibilityOpen}
        item={currentItem}
        report={compatibilityReport}
        runtimeInfo={runtimeInfo}
        batteryPolicy={batteryPolicy}
        windowsPower={windowsPower}
        isElectronDesktop={isElectronDesktop}
        onClose={() => setCompatibilityOpen(false)}
        onSelectVlcFolder={() => void handleSelectVlcFolder()}
        onRescanVlcRuntime={() => void handleRescanVlcRuntime()}
        onSwitchEngine={(mode) => {
          setPreferences((prev) => ({ ...prev, engineMode: mode }));
          showNotice(
            mode === 'native-libvlc'
              ? 'Switched to Embedded Native libVLC.'
              : 'Switched to Embedded Browser Fallback (Limited Formats).'
          );
        }}
        onOpenSettings={() => {
          setCompatibilityOpen(false);
          setSettingsInitialCategory('vlc');
          setSettingsOpen(true);
        }}
        onCopyProblemReport={() => copyReportFnRef.current()}
        onExtractEmbeddedSubtitle={(tr, ord) => void handleExtractEmbeddedSubtitle(tr, ord)}
        onSelectEmbeddedSubtitle={(id) => void handleSelectEmbeddedSubtitle(id)}
        onOpenAiSubtitles={() => setAiSubtitlesOpen(true)}
      />
      )}

      {/* Offline AI Subtitles Generator Modal (whisper.cpp) */}
      {aiSubtitlesOpen && (
      <AiSubtitlesModal
        open={aiSubtitlesOpen}
        item={currentItem}
        targetSlotLabel={
          aiSubtitlesTargetSlot === 'secondary'
            ? `Secondary (${preferences.languageLearning.secondaryLanguage})`
            : `Primary (${preferences.languageLearning.primaryLanguage})`
        }
        whisperPrefs={preferences.whisper}
        whisperStatus={whisperStatus}
        jobProgress={whisperJobProgress}
        batterySaverActive={batteryPolicy.isActive}
        isMediaPlaying={snapshot.status === 'playing'}
        onClose={() => setAiSubtitlesOpen(false)}
        onUpdateWhisperPrefs={(patch: Partial<WhisperPreferences>) =>
          setPreferences((prev) => ({
            ...prev,
            whisper: { ...prev.whisper, ...patch },
          }))
        }
        onStartJob={async () => {
          if (!currentItem?.localFilePath || !window.luminaDesktop?.startAiSubtitleJob) {
            showNotice('Offline whisper.cpp transcription requires a local video file in Windows desktop.');
            return;
          }
          const res = await window.luminaDesktop.startAiSubtitleJob({
            itemId: currentItem.id,
            itemTitle: currentItem.title,
            filePath: currentItem.localFilePath,
            prefs: preferences.whisper,
            batterySaverActive: batteryPolicy.isActive,
            isMediaPlaying: snapshot.status === 'playing',
          });
          if (!res.ok) showNotice(res.error || 'Could not start AI subtitle job.');
        }}
        onPauseJob={async () => {
          await window.luminaDesktop?.pauseAiSubtitleJob();
        }}
        onResumeJob={async () => {
          await window.luminaDesktop?.resumeAiSubtitleJob();
        }}
        onCancelJob={async () => {
          await window.luminaDesktop?.cancelAiSubtitleJob();
        }}
        onAttachReviewedCues={(track, savedToDisk) => {
          const candidate: DualSubtitleCandidate = {
            id: `ai-${track.id}`,
            label: track.label,
            language: track.language || 'Unknown',
            origin: 'ai-generated',
            track,
          };
          setDualSubtitleCandidates((prev) => [...prev, candidate]);
          if (aiSubtitlesTargetSlot === 'secondary') {
            setSecondarySubtitleTrack(track);
          } else {
            setSubtitleTrack(track);
          }
          setPreferences((prev) => ({ ...prev, subtitlesEnabled: true }));
          showNotice(
            savedToDisk
              ? `Saved .srt next to video and attached to ${aiSubtitlesTargetSlot} track.`
              : `Attached reviewed AI subtitles to ${aiSubtitlesTargetSlot} track.`
          );
        }}
        onSaveSrtToDisk={async (cues: SubtitleCue[]) => {
          if (!currentItem?.localFilePath || !window.luminaDesktop?.saveAiSubtitleSrt) {
            return { ok: false, error: 'Unavailable outside desktop.' };
          }
          return window.luminaDesktop.saveAiSubtitleSrt({
            mediaFilePath: currentItem.localFilePath,
            cues,
            languageLabel: preferences.whisper.language,
          });
        }}
        onOpenAiSettings={() => {
          setSettingsInitialCategory('ai-subtitles');
          setSettingsOpen(true);
        }}
      />
      )}

      {/* Library Tools Modal (Repair, Duplicates, Screenshot Gallery, Handoff QR, Privacy) */}
      {libraryToolsOpen && (
      <LibraryToolsModal
        open={libraryToolsOpen}
        initialTab={libraryToolsTab}
        library={library}
        missingItemIds={missingItemIds}
        screenshots={screenshots}
        currentItem={currentItem}
        currentTimeSec={snapshot.currentTimeSec}
        isElectronDesktop={isElectronDesktop}
        onClose={() => setLibraryToolsOpen(false)}
        onScanMissingFiles={handleCheckMissingFiles}
        onRelinkSingleFile={handleRelocateFile}
        onBatchRelinkPrefix={handleBatchRelinkPrefix}
        onRemoveDuplicateItems={(idsToRemove) => {
          const drop = new Set(idsToRemove);
          setLibrary((prev) => prev.filter((i) => !drop.has(i.id)));
          showNotice(
            `Removed ${idsToRemove.length} duplicate library entr${idsToRemove.length === 1 ? 'y' : 'ies'}. Original files untouched.`
          );
        }}
        onDeleteScreenshot={(id) =>
          setScreenshots((prev) => prev.filter((s) => s.id !== id))
        }
        onNotify={showNotice}
      />
      )}

      {/* Visible System & Playback Diagnostics Page */}
      {diagnosticsOpen && (
      <DiagnosticsModal
        open={diagnosticsOpen}
        appVersion={appVersion}
        hostPlatform={hostPlatform}
        hostArch={hostArch}
        isElectronDesktop={isElectronDesktop}
        runtimeInfo={runtimeInfo}
        snapshot={snapshot}
        batteryPolicy={batteryPolicy}
        windowsPower={windowsPower}
        recentErrors={recentErrors}
        libraryCount={library.length}
        queueCount={queueIds.length}
        onClose={() => setDiagnosticsOpen(false)}
        onRescanVlcRuntime={handleRescanVlcRuntime}
        onClearErrors={() => {
          clearDiagnosticErrors();
          setRecentErrors([]);
        }}
        onCopyReport={() => copyReportFnRef.current()}
        onExportReport={() => {
          const payload = {
            generatedAt: new Date().toISOString(),
            appVersion,
            platform: hostPlatform,
            arch: hostArch,
            isElectronDesktop,
            vlcRuntime: runtimeInfo,
            playbackEngine: snapshot.engineLabel,
            hardwareAcceleration: runtimeInfo.hwAccelActiveLabel,
            batterySaving: batteryPolicy.statusLabel,
            libraryCount: library.length,
            queueCount: queueIds.length,
            recentErrors,
            compatibility: compatibilityReport,
          };
          const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `lumina-diagnostic-report-${Date.now()}.json`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          showNotice('Exported local Diagnostic Report JSON.');
        }}
      />
      )}

      {/* First-Run Onboarding Screen */}
      {firstRunOpen && (
      <FirstRunModal
        open={firstRunOpen}
        runtimeInfo={runtimeInfo}
        scanProgress={scanProgress}
        moviesCount={allMovies.length}
        musicCount={allMusic.length}
        lastImportNote={lastFirstRunNote}
        onAddMoviesFolder={() => void triggerAddFolder('video')}
        onAddMusicFolder={() => void triggerAddFolder('audio')}
        onFinish={() => {
          markFirstRunCompleted();
          setFirstRunOpen(false);
        }}
      />
      )}

      {/* Background Artwork & Metadata Inspector Modal */}
      {metadataModalOpen && (
      <MetadataInspectorModal
        open={metadataModalOpen}
        initialItemId={metadataEditItemId}
        library={library}
        auditSummary={auditSummary}
        coverCandidates={coverCandidates}
        onClose={() => setMetadataModalOpen(false)}
        onRunAudit={() => runMetadataAudit(library, coverCandidates)}
        onSaveItemMetadata={handleSaveItemMetadata}
      />
      )}

      {/* Help & Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
      )}

      {/* Subtle Ephemeral Action Toast */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-20 right-5 z-50 max-w-sm rounded-xl border border-black/[0.08] bg-[#1D1D1F]/95 px-4 py-2.5 text-[13px] font-medium text-white shadow-lg backdrop-blur-md dark:border-white/[0.12] dark:bg-[#2A2A34]/95"
        >
          {notice}
        </div>
      )}
    </div>
  );
}
