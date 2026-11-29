import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Captions,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  Folder,
  FolderOpen,
  HardDrive,
  History,
  Library,
  Monitor,
  Moon,
  Play,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_PREFERENCES,
  estimateLocalStorageUsageKb,
  exportPreferencesJson,
  parseImportedPreferencesJson,
} from '../services/localStore';
import type { DesktopDisplayInfo } from '../types/desktop';
import type {
  AudioEqualizerState,
  BatterySaverControlMode,
  EngineCapabilities,
  EngineMode,
  EqualizerPresetId,
  FullscreenModePreference,
  LuminaAutoBackupMeta,
  MediaFolder,
  NativeVlcRuntimeInfo,
  StartupSectionPreference,
  ThemePreference,
  UpdateCheckResult,
  UserPreferences,
  VideoAspectMode,
  VideoCropMode,
  VisualizerThemeId,
  WhisperModelId,
  WhisperRuntimeStatus,
  WindowsPowerStatus,
} from '../types/media';
import { WHISPER_MODEL_CATALOG } from '../utils/whisperManager';
import {
  type BatterySaverPolicy,
  DEFAULT_BATTERY_SAVER_PREFS,
  setBatterySaverControlMode,
} from '../utils/batterySaver';
import {
  applyEqualizerPreset,
  DEFAULT_AUDIO_PROCESSING,
  DEFAULT_EQUALIZER,
  DEFAULT_SUBTITLE_STYLE,
  DEFAULT_VIDEO_EFFECTS,
  EQUALIZER_BAND_LABELS,
  EQUALIZER_PRESETS,
} from '../utils/vlcEffects';

export type SettingsCategoryId =
  | 'general'
  | 'playback'
  | 'audio'
  | 'video'
  | 'subtitles'
  | 'ai-subtitles'
  | 'library'
  | 'vlc'
  | 'advanced';

type ScopeLabel = 'Embedded libVLC' | 'All engines' | 'Desktop app';

interface SettingsModalProps {
  open: boolean;
  initialCategory?: SettingsCategoryId;
  preferences: UserPreferences;
  resolvedTheme: 'light' | 'dark';
  isElectronDesktop: boolean;
  capabilities: EngineCapabilities;
  runtimeInfo: NativeVlcRuntimeInfo;
  batteryPolicy: BatterySaverPolicy;
  windowsPower: WindowsPowerStatus;
  currentDisplay: DesktopDisplayInfo | null;
  libraryCounts: { movies: number; music: number; playlists: number };
  folders: MediaFolder[];
  hostPlatform: string;
  updateResult: UpdateCheckResult | null;
  checkingUpdates: boolean;
  autoBackups: LuminaAutoBackupMeta[];
  whisperStatus?: WhisperRuntimeStatus | null;
  onDownloadWhisperModel?: (modelId: WhisperModelId) => Promise<void>;
  onDeleteWhisperModel?: (modelId: WhisperModelId) => Promise<void>;
  onRefreshWhisperStatus?: () => Promise<void>;
  onClose: () => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onReplaceAllPreferences: (next: UserPreferences) => void;
  onSelectVlcFolder: () => Promise<void>;
  onRescanVlcRuntime: () => Promise<void>;
  onCheckUpdates: () => Promise<void>;
  onRefreshBundledVlc: () => Promise<void>;
  onOpenTrustedUrl: (url: string) => void;
  onCreateAutoBackupNow: () => Promise<void>;
  onRestoreAutoBackup: (backup: LuminaAutoBackupMeta) => Promise<void>;
  onOpenWelcomeSetup: () => void;
  onClearCustomVlcDir: () => void;
  onOpenCompatibility: () => void;
  onRunMetadataRefresh: () => void;
  onClearLibrary: () => void;
  onRestoreSamples: () => void;
  onNotify: (msg: string) => void;
}

const CATEGORIES: {
  id: SettingsCategoryId;
  label: string;
  description: string;
  icon: typeof Settings;
  keywords: string;
}[] = [
  {
    id: 'general',
    label: 'General',
    description: 'Language, startup view, recent files, theme, notifications, and defaults.',
    icon: Settings,
    keywords: 'language startup recent folders theme light dark windows notifications reset',
  },
  {
    id: 'playback',
    label: 'Playback & Power',
    description: 'Primary native libVLC engine, Battery-Saving Mode, Follow Windows battery saver, autoplay, and resume.',
    icon: Play,
    keywords: 'battery saving power windows saver autoplay resume skip interval speed rate repeat shuffle hardware acceleration engine libvlc fallback',
  },
  {
    id: 'audio',
    label: 'Audio',
    description: 'Output device, 200% volume boost, 5-band equalizer, balance, mono, normalization, and visualizer.',
    icon: Volume2,
    keywords: 'output device speaker sink volume boost equalizer eq preset balance mono normalization compressor visualizer',
  },
  {
    id: 'video',
    label: 'Video',
    description: 'Fullscreen mode (Player / Window / Ask every time), auto-hide controls, aspect ratio, crop, transparency, and ambient light.',
    icon: Sliders,
    keywords: 'fullscreen window player ask every time multi monitor hide controls aspect ratio fill screen crop screenshot snapshot opacity transparency ambient light brightness contrast saturation gamma',
  },
  {
    id: 'subtitles',
    label: 'Subtitles',
    description: 'Default language, typography, color, background, position, text encoding, and delay.',
    icon: Captions,
    keywords: 'subtitles language font size color background position encoding utf-8 auto load delay srt vtt',
  },
  {
    id: 'ai-subtitles',
    label: 'AI Subtitles',
    description: 'Offline local whisper.cpp models, GPU/CPU choice, VAD, battery rules, and storage usage.',
    icon: Sparkles,
    keywords: 'ai subtitles whisper offline tiny base small gpu cpu vad battery download delete storage',
  },
  {
    id: 'library',
    label: 'Library',
    description: 'Watched threshold, metadata refresh, local artwork matching, scan limits, and playlists.',
    icon: Library,
    keywords: 'watched threshold metadata worker refresh artwork cover art scan limit folders playlists duplicate',
  },
  {
    id: 'vlc',
    label: 'VLC Runtime',
    description: 'Bundled or installed native libVLC runtime path, hardware decode, and open-source license notices.',
    icon: Cpu,
    keywords: 'vlc libvlc runtime bundled installed folder path dll plugins hardware acceleration lgpl gpl license',
  },
  {
    id: 'advanced',
    label: 'Advanced',
    description: 'Media compatibility diagnostics, artwork cache limits, export or import settings, and safe database reset.',
    icon: HardDrive,
    keywords: 'diagnostics compatibility cache limit export import json backup reset database storage',
  },
];

function ScopeTag({ scope }: { scope: ScopeLabel }) {
  const tone =
    scope === 'All engines'
      ? 'text-[#0066CC] dark:text-[#66B2FF]'
      : scope === 'Desktop app'
      ? 'text-emerald-700 dark:text-emerald-400'
      : 'text-neutral-500 dark:text-neutral-400';

  return (
    <span className={`text-[11px] font-medium ${tone} whitespace-nowrap`}>
      {scope}
    </span>
  );
}

function SettingRow({
  title,
  description,
  scope,
  children,
}: {
  title: string;
  description?: string;
  scope: ScopeLabel;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 border-b border-black/[0.06] last:border-b-0 dark:border-white/[0.07] sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1 pr-2">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <p className="text-[13.5px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
            {title}
          </p>
          <ScopeTag scope={scope} />
        </div>
        {description && (
          <p className="mt-0.5 text-[12px] leading-relaxed text-neutral-500 dark:text-neutral-400">
            {description}
          </p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function ToggleSwitch({
  checked,
  label,
  disabled,
  onChange,
}: {
  checked: boolean;
  label: string;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
        checked ? 'bg-[#0071E3]' : 'bg-black/15 dark:bg-white/20'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function SettingsModal({
  open,
  initialCategory,
  preferences,
  resolvedTheme,
  isElectronDesktop,
  capabilities,
  runtimeInfo,
  batteryPolicy,
  windowsPower,
  currentDisplay,
  libraryCounts,
  folders,
  hostPlatform,
  updateResult,
  checkingUpdates,
  autoBackups,
  whisperStatus,
  onDownloadWhisperModel,
  onDeleteWhisperModel,
  onRefreshWhisperStatus,
  onClose,
  onUpdatePreferences,
  onReplaceAllPreferences,
  onSelectVlcFolder,
  onRescanVlcRuntime,
  onCheckUpdates,
  onRefreshBundledVlc,
  onOpenTrustedUrl,
  onCreateAutoBackupNow,
  onRestoreAutoBackup,
  onOpenWelcomeSetup,
  onClearCustomVlcDir,
  onOpenCompatibility,
  onRunMetadataRefresh,
  onClearLibrary,
  onRestoreSamples,
  onNotify,
}: SettingsModalProps) {
  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId>(
    initialCategory ?? 'general'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [rescanningVlc, setRescanningVlc] = useState(false);
  const [confirmClearLibrary, setConfirmClearLibrary] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [audioOutputs, setAudioOutputs] = useState<{ deviceId: string; label: string }[]>([]);
  const [supportsSinkId, setSupportsSinkId] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && initialCategory) {
      setActiveCategory(initialCategory);
    }
  }, [open, initialCategory]);

  useEffect(() => {
    if (!open) {
      setConfirmClearLibrary(false);
      setConfirmResetAll(false);
      return;
    }

    const canSetSink =
      typeof HTMLMediaElement !== 'undefined' &&
      'setSinkId' in HTMLMediaElement.prototype;
    setSupportsSinkId(canSetSink);

    if (canSetSink && navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          const outputs = devices
            .filter((d) => d.kind === 'audiooutput')
            .map((d, idx) => ({
              deviceId: d.deviceId || 'default',
              label: d.label || (idx === 0 ? 'System Default Output' : `Audio Output ${idx + 1}`),
            }));
          setAudioOutputs(outputs);
        })
        .catch(() => {
          setAudioOutputs([]);
        });
    }
  }, [open]);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const matchedCategories = useMemo(() => {
    if (!trimmedQuery) return CATEGORIES;
    return CATEGORIES.filter(
      (c) =>
        c.label.toLowerCase().includes(trimmedQuery) ||
        c.description.toLowerCase().includes(trimmedQuery) ||
        c.keywords.toLowerCase().includes(trimmedQuery)
    );
  }, [trimmedQuery]);

  useEffect(() => {
    if (
      trimmedQuery &&
      matchedCategories.length > 0 &&
      !matchedCategories.some((c) => c.id === activeCategory)
    ) {
      setActiveCategory(matchedCategories[0].id);
    }
  }, [trimmedQuery, matchedCategories, activeCategory]);

  if (!open) return null;

  const activeCategoryMeta =
    CATEGORIES.find((c) => c.id === activeCategory) ?? CATEGORIES[0];

  const handleRescan = async () => {
    setRescanningVlc(true);
    try {
      await onRescanVlcRuntime();
    } finally {
      setRescanningVlc(false);
    }
  };

  const handleResetCategory = (category: SettingsCategoryId) => {
    switch (category) {
      case 'general':
        onUpdatePreferences({
          language: DEFAULT_PREFERENCES.language,
          startupSection: DEFAULT_PREFERENCES.startupSection,
          recentFilesLimit: DEFAULT_PREFERENCES.recentFilesLimit,
          theme: DEFAULT_PREFERENCES.theme,
          notificationsEnabled: DEFAULT_PREFERENCES.notificationsEnabled,
        });
        break;
      case 'playback':
        onUpdatePreferences({
          autoplayNext: DEFAULT_PREFERENCES.autoplayNext,
          resumeBehavior: DEFAULT_PREFERENCES.resumeBehavior,
          seekStepSec: DEFAULT_PREFERENCES.seekStepSec,
          playbackRate: DEFAULT_PREFERENCES.playbackRate,
          repeatMode: DEFAULT_PREFERENCES.repeatMode,
          shuffle: DEFAULT_PREFERENCES.shuffle,
          hardwareAcceleration: DEFAULT_PREFERENCES.hardwareAcceleration,
          engineMode: DEFAULT_PREFERENCES.engineMode,
          batterySaver: DEFAULT_BATTERY_SAVER_PREFS,
        });
        break;
      case 'audio':
        onUpdatePreferences({
          volume: DEFAULT_PREFERENCES.volume,
          muted: false,
          equalizer: DEFAULT_EQUALIZER,
          audioProcessing: DEFAULT_AUDIO_PROCESSING,
        });
        break;
      case 'video':
        onUpdatePreferences({
          effects: DEFAULT_VIDEO_EFFECTS,
          fullscreenMode: DEFAULT_PREFERENCES.fullscreenMode,
          hideControlsInFullscreen: DEFAULT_PREFERENCES.hideControlsInFullscreen,
          autoHideControlsSec: DEFAULT_PREFERENCES.autoHideControlsSec,
          autoFullscreenOnVideo: DEFAULT_PREFERENCES.autoFullscreenOnVideo,
          screenshotFormat: DEFAULT_PREFERENCES.screenshotFormat,
        });
        break;
      case 'subtitles':
        onUpdatePreferences({
          defaultSubtitleLanguage: DEFAULT_PREFERENCES.defaultSubtitleLanguage,
          subtitleEncoding: DEFAULT_PREFERENCES.subtitleEncoding,
          autoLoadSubtitles: DEFAULT_PREFERENCES.autoLoadSubtitles,
          subtitleDelaySec: DEFAULT_PREFERENCES.subtitleDelaySec,
          subtitlesEnabled: DEFAULT_PREFERENCES.subtitlesEnabled,
          subtitleStyle: DEFAULT_SUBTITLE_STYLE,
        });
        break;
      case 'library':
        onUpdatePreferences({
          watchedThresholdPct: DEFAULT_PREFERENCES.watchedThresholdPct,
          showWatchedBadges: DEFAULT_PREFERENCES.showWatchedBadges,
          autoMatchLocalArtwork: DEFAULT_PREFERENCES.autoMatchLocalArtwork,
          fileScanLimit: DEFAULT_PREFERENCES.fileScanLimit,
          preventPlaylistDuplicates: DEFAULT_PREFERENCES.preventPlaylistDuplicates,
        });
        break;
      case 'vlc':
        onClearCustomVlcDir();
        break;
      case 'advanced':
        onUpdatePreferences({
          artworkCacheLimitKb: DEFAULT_PREFERENCES.artworkCacheLimitKb,
        });
        break;
    }
    onNotify(`Reset ${activeCategoryMeta.label} settings to defaults.`);
  };

  const handleExportSettings = () => {
    const json = exportPreferencesJson(preferences);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lumina-settings.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('Exported Lumina settings to lumina-settings.json (passwords excluded).');
  };

  const handleImportSettings = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseImportedPreferencesJson(text);
      if (!parsed.ok) {
        onNotify(parsed.error);
        return;
      }
      onReplaceAllPreferences(parsed.preferences);
      onNotify(`Imported settings from "${file.name}".`);
    } catch {
      onNotify('Could not read the selected settings file.');
    }
  };

  const selectClass =
    'h-9 rounded-lg border border-black/[0.1] bg-white px-2.5 text-[13px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#23232C] dark:text-[#F5F5F7] focus:border-[#0071E3] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Lumina Preferences"
      data-testid="settings-modal"
    >
      <div
        className="fixed inset-0 bg-black/48 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex h-[86vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-black/[0.1] bg-white shadow-2xl dark:border-white/[0.11] dark:bg-[#17171D]">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-4 border-b border-black/[0.07] px-5 py-3.5 dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-[17px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
              Preferences
            </h2>
            <p className="text-[12px] text-neutral-500 dark:text-neutral-400">
              Active engine: <strong className="font-medium text-[#1D1D1F] dark:text-white">{capabilities.engineLabel}</strong>
              {' · '}
              {isElectronDesktop ? 'Windows Desktop App' : 'Desktop Preview'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Two-Pane Body: Left Settings Menu + Right Category Content */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Left Settings Sidebar */}
          <nav
            aria-label="Settings categories"
            className="flex shrink-0 flex-col border-b border-black/[0.07] bg-[#F5F5F7]/85 p-3 dark:border-white/[0.08] dark:bg-[#141419] md:w-[232px] md:border-b-0 md:border-r"
          >
            {/* Search within Settings */}
            <div className="relative mb-3">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search settings..."
                aria-label="Search within settings"
                className="h-8 w-full rounded-lg border border-black/[0.09] bg-white pl-8 pr-7 text-[12.5px] text-[#1D1D1F] placeholder:text-neutral-400 focus:border-[#0071E3] focus:outline-none dark:border-white/[0.1] dark:bg-[#1E1E26] dark:text-[#F5F5F7]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear settings search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Category Buttons */}
            <div className="flex gap-1 overflow-x-auto md:flex-col md:overflow-x-visible md:overflow-y-auto">
              {matchedCategories.length === 0 ? (
                <p className="px-2.5 py-2 text-[12px] text-neutral-500">
                  No matching settings
                </p>
              ) : (
                matchedCategories.map((cat) => {
                  const Icon = cat.icon;
                  const active = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
                        active
                          ? 'bg-[#0071E3]/[0.12] text-[#0066CC] dark:bg-[#0A84FF]/[0.2] dark:text-[#66B2FF]'
                          : 'text-[#1D1D1F] hover:bg-black/[0.045] dark:text-[#E5E5EA] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="hidden md:block absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-[#0071E3] dark:bg-[#0A84FF]"
                        />
                      )}
                      <Icon className="h-4 w-4 shrink-0 opacity-80" strokeWidth={1.8} />
                      <span>{cat.label}</span>
                    </button>
                  );
                })
              )}
            </div>
          </nav>

          {/* Right Category Detail Panel */}
          <div className="min-w-0 flex-1 overflow-y-auto px-6 py-5">
            {/* Category Header + Per-Category Reset */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/[0.07] pb-4 dark:border-white/[0.08]">
              <div>
                <h3 className="font-display text-[19px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {activeCategoryMeta.label}
                </h3>
                <p className="mt-0.5 text-[12.5px] text-neutral-500 dark:text-neutral-400">
                  {activeCategoryMeta.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleResetCategory(activeCategory)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-neutral-700 hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#22222B] dark:text-neutral-200 dark:hover:bg-[#2B2B36]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset {activeCategoryMeta.label}</span>
              </button>
            </div>

            {/* CATEGORY 1: GENERAL */}
            {activeCategory === 'general' && (
              <div className="mt-1">
                <SettingRow
                  title="Theme & Follow Windows"
                  description={
                    preferences.theme === 'system'
                      ? `Following Windows appearance (currently ${resolvedTheme} mode).`
                      : `Locked to ${preferences.theme} mode.`
                  }
                  scope="All engines"
                >
                  <div className="inline-flex items-center rounded-lg bg-black/[0.05] p-0.5 dark:bg-white/[0.07]">
                    {(
                      [
                        { id: 'light', label: 'Light', icon: Sun },
                        { id: 'dark', label: 'Dark', icon: Moon },
                        { id: 'system', label: 'Follow Windows', icon: Monitor },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdatePreferences({ theme: opt.id })}
                          aria-pressed={preferences.theme === opt.id}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                            preferences.theme === opt.id
                              ? 'bg-white text-[#1D1D1F] shadow-xs dark:bg-[#2A2A34] dark:text-white'
                              : 'text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </SettingRow>

                <SettingRow
                  title="Language"
                  description="Interface locale for dates, numbers, and text formatting."
                  scope="All engines"
                >
                  <select
                    aria-label="Display language"
                    value={preferences.language}
                    onChange={(e) =>
                      onUpdatePreferences({
                        language: e.target.value as 'en-US' | 'en-GB',
                      })
                    }
                    className={selectClass}
                  >
                    <option value="en-US">English (United States)</option>
                    <option value="en-GB">English (United Kingdom)</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Startup Behavior"
                  description="Choose which library view opens when Lumina starts."
                  scope="All engines"
                >
                  <select
                    aria-label="Startup view"
                    value={preferences.startupSection}
                    onChange={(e) =>
                      onUpdatePreferences({
                        startupSection: e.target.value as StartupSectionPreference,
                      })
                    }
                    className={selectClass}
                  >
                    <option value="movies">Movies Library</option>
                    <option value="music">Music Library</option>
                    <option value="playlists">Playlists</option>
                    <option value="last">Resume Last Visited View</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Recent Files History Limit"
                  description="Number of recently played items retained in your quick history stack."
                  scope="All engines"
                >
                  <select
                    aria-label="Recent files limit"
                    value={preferences.recentFilesLimit}
                    onChange={(e) =>
                      onUpdatePreferences({
                        recentFilesLimit: Number(e.target.value),
                      })
                    }
                    className={selectClass}
                  >
                    <option value={5}>5 items</option>
                    <option value={10}>10 items</option>
                    <option value={25}>25 items</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Library Folders"
                  description={`${folders.length} organized folders across Movies and Music. Original files on disk are never moved.`}
                  scope="All engines"
                >
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-neutral-600 dark:text-neutral-300">
                    <Folder className="h-4 w-4 text-[#0071E3]" />
                    <span>{folders.length} active</span>
                  </span>
                </SettingRow>

                <SettingRow
                  title="Action Notifications"
                  description="Show subtle toast confirmations when importing media, updating folders, or capturing snapshots."
                  scope="All engines"
                >
                  <ToggleSwitch
                    checked={preferences.notificationsEnabled}
                    label="Toggle action notifications"
                    onChange={(v) => onUpdatePreferences({ notificationsEnabled: v })}
                  />
                </SettingRow>

                <SettingRow
                  title="Welcome Setup Assistant"
                  description="Re-open the quick first-run screen to scan your Movies or Music folders."
                  scope="All engines"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenWelcomeSetup();
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#22222B] dark:text-white"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Open Welcome Setup</span>
                  </button>
                </SettingRow>

                <SettingRow
                  title="Reset All Preferences"
                  description="Restore every settings category to factory defaults without touching your Movies, Music, or playlists."
                  scope="All engines"
                >
                  {confirmResetAll ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onReplaceAllPreferences(DEFAULT_PREFERENCES);
                          setConfirmResetAll(false);
                          onNotify('All preferences restored to defaults.');
                        }}
                        className="h-8 rounded-lg bg-red-600 px-3 text-[12px] font-medium text-white hover:bg-red-700"
                      >
                        Confirm Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetAll(false)}
                        className="h-8 rounded-lg px-2.5 text-[12px] text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmResetAll(true)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/70 px-3 text-[12px] font-medium text-red-700 hover:bg-red-100 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-400"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset All Preferences</span>
                    </button>
                  )}
                </SettingRow>
              </div>
            )}

            {/* CATEGORY 2: PLAYBACK & POWER */}
            {activeCategory === 'playback' && (
              <div className="mt-1">
                {/* Primary Engine Selector */}
                <div className="py-4 border-b border-black/[0.06] dark:border-white/[0.07]">
                  <div className="flex items-baseline gap-2.5">
                    <p className="text-[13.5px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                      Playback Engine
                    </p>
                    <ScopeTag scope="All engines" />
                  </div>
                  <p className="mt-0.5 text-[12px] text-neutral-500 dark:text-neutral-400">
                    Plays the formats supported by the bundled or installed VLC runtime directly inside Lumina’s player window — never opening a separate VLC window.
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(
                      [
                        {
                          id: 'native-libvlc',
                          title: 'Embedded Native libVLC (Primary)',
                          desc: 'Plays MKV, MP4, AVI, MOV, WebM, FLAC, MP3, WAV, AAC, M4A, OGG, Opus, and other VLC-supported formats inside Lumina’s window with transparency, ambient light, and subtitles.',
                        },
                        {
                          id: 'html5',
                          title: 'Embedded Browser Fallback (Limited Formats)',
                          desc: 'Optional lightweight Chromium fallback for MP4, WebM, MP3, FLAC, and WAV when a local VLC runtime is not installed.',
                        },
                      ] as { id: EngineMode; title: string; desc: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdatePreferences({ engineMode: opt.id })}
                        className={`rounded-xl border p-3.5 text-left transition-colors ${
                          preferences.engineMode === opt.id
                            ? 'border-[#0071E3] bg-[#0071E3]/[0.07] dark:bg-[#0A84FF]/[0.16]'
                            : 'border-black/[0.09] hover:bg-black/[0.02] dark:border-white/[0.1] dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <p className="text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {opt.title}
                        </p>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                          {opt.desc}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Battery-Saving Mode + Follow Windows Battery Saver */}
                <div
                  data-testid="settings-battery-saver-section"
                  className="my-4 rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 dark:border-white/[0.09] dark:bg-[#1B1B22]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <BatteryCharging
                          className={`h-4 w-4 shrink-0 ${
                            batteryPolicy.isActive
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-neutral-500 dark:text-neutral-400'
                          }`}
                          aria-hidden="true"
                        />
                        <p className="text-[14px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          Battery-Saving Mode
                        </p>
                        <span
                          data-testid="battery-saver-status-label"
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            batteryPolicy.isActive
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-black/[0.06] text-neutral-600 dark:bg-white/[0.09] dark:text-neutral-300'
                          }`}
                        >
                          {batteryPolicy.statusLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] leading-relaxed text-neutral-600 dark:text-neutral-400">
                        {batteryPolicy.detailLabel}
                      </p>
                      {windowsPower.supported && (
                        <p className="mt-1 font-mono-tabular text-[11.5px] text-neutral-500 dark:text-neutral-400">
                          Windows Power: {windowsPower.onBattery ? 'On battery' : 'Plugged in'}
                          {windowsPower.batteryPercent !== null
                            ? ` (${windowsPower.batteryPercent}%)`
                            : ''}
                          {' · '}Windows Battery Saver:{' '}
                          <strong className="text-[#1D1D1F] dark:text-white">
                            {windowsPower.batterySaverActive ? 'ON' : 'OFF'}
                          </strong>
                        </p>
                      )}
                    </div>

                    {/* Manual vs Follow Windows Mode Selector */}
                    <div className="inline-flex items-center rounded-lg bg-black/[0.06] p-0.5 dark:bg-white/[0.08]">
                      {(
                        [
                          { id: 'manual', label: 'Manual', testId: 'battery-mode-manual' },
                          {
                            id: 'follow-windows',
                            label: 'Follow Windows',
                            testId: 'battery-mode-follow',
                          },
                        ] as { id: BatterySaverControlMode; label: string; testId: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={opt.testId}
                          aria-pressed={preferences.batterySaver.controlMode === opt.id}
                          onClick={() =>
                            onUpdatePreferences({
                              batterySaver: setBatterySaverControlMode(
                                preferences.batterySaver,
                                opt.id
                              ),
                            })
                          }
                          className={`h-8 rounded-md px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                            preferences.batterySaver.controlMode === opt.id
                              ? 'bg-white text-[#1D1D1F] shadow-xs dark:bg-[#2A2A34] dark:text-white'
                              : 'text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Manual ON/OFF toggle */}
                  <div className="mt-3.5 flex items-center justify-between border-t border-black/[0.07] pt-3 dark:border-white/[0.08]">
                    <div>
                      <p className="text-[12.5px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {preferences.batterySaver.controlMode === 'manual'
                          ? 'Enable Battery-Saving Playback'
                          : 'Baseline Preference (when Windows Battery Saver is off)'}
                      </p>
                      <p className="text-[11.5px] text-neutral-500 dark:text-neutral-400">
                        Playback, subtitles, resume position, playlists, queue, and album artwork remain fully available.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={preferences.batterySaver.manualEnabled}
                      label="Enable battery-saving playback"
                      onChange={(enabled) =>
                        onUpdatePreferences({
                          batterySaver: {
                            ...preferences.batterySaver,
                            manualEnabled: enabled,
                            previousManualEnabled: enabled,
                          },
                        })
                      }
                    />
                  </div>

                  {/* Granular Battery-Saving Optimizations */}
                  <div className="mt-3 grid grid-cols-1 gap-2 border-t border-black/[0.07] pt-3 text-[12px] dark:border-white/[0.08] sm:grid-cols-2">
                    {[
                      {
                        key: 'disableAmbientLight' as const,
                        label: 'Suspend ambient-light canvas sampling',
                      },
                      {
                        key: 'disableVisualizer' as const,
                        label: 'Stop live audio visualizer timer',
                      },
                      {
                        key: 'reduceAnimations' as const,
                        label: 'Reduce UI transitions & motion',
                      },
                      {
                        key: 'pauseBackgroundAudit' as const,
                        label: 'Defer automatic metadata worker audits',
                      },
                    ].map((opt) => (
                      <label
                        key={opt.key}
                        className="inline-flex items-center gap-2 text-neutral-700 dark:text-neutral-300"
                      >
                        <input
                          type="checkbox"
                          checked={preferences.batterySaver[opt.key]}
                          onChange={(e) =>
                            onUpdatePreferences({
                              batterySaver: {
                                ...preferences.batterySaver,
                                [opt.key]: e.target.checked,
                              },
                            })
                          }
                          className="h-4 w-4 rounded accent-[#0071E3]"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>

                  {/* Concrete Tradeoffs Summary */}
                  <div className="mt-3.5 border-t border-black/[0.07] pt-3 dark:border-white/[0.08]">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-neutral-500 dark:text-neutral-400">
                      Power-Saving Behavior & Tradeoffs
                    </p>
                    <ul className="mt-1.5 space-y-1 text-[11.5px] text-neutral-600 dark:text-neutral-400">
                      {batteryPolicy.tradeoffs.map((t) => (
                        <li key={t.id} className="flex items-start gap-2">
                          <span
                            className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                              t.active
                                ? 'bg-emerald-500'
                                : 'bg-neutral-300 dark:bg-neutral-600'
                            }`}
                          />
                          <span>
                            <strong className="font-medium text-[#1D1D1F] dark:text-neutral-200">
                              {t.label}:
                            </strong>{' '}
                            {t.effect}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <SettingRow
                  title="Autoplay Next Item"
                  description="Automatically advance to the next item in Up Next when playback finishes."
                  scope="All engines"
                >
                  <ToggleSwitch
                    checked={preferences.autoplayNext}
                    label="Autoplay next item"
                    onChange={(v) => onUpdatePreferences({ autoplayNext: v })}
                  />
                </SettingRow>

                <SettingRow
                  title="Resume Playback Position"
                  description="Continue movies and songs from where you left off, or always start from 0:00."
                  scope="All engines"
                >
                  <select
                    aria-label="Resume playback behavior"
                    value={preferences.resumeBehavior}
                    onChange={(e) =>
                      onUpdatePreferences({
                        resumeBehavior: e.target.value as 'always' | 'beginning',
                      })
                    }
                    className={selectClass}
                  >
                    <option value="always">Always Resume</option>
                    <option value="beginning">Start from Beginning</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Skip Interval"
                  description="Jump duration for the skip forward/backward buttons and arrow keys."
                  scope="All engines"
                >
                  <select
                    aria-label="Skip interval seconds"
                    value={preferences.seekStepSec}
                    onChange={(e) =>
                      onUpdatePreferences({ seekStepSec: Number(e.target.value) })
                    }
                    className={selectClass}
                  >
                    <option value={5}>5 seconds</option>
                    <option value={10}>10 seconds</option>
                    <option value={15}>15 seconds</option>
                    <option value={30}>30 seconds</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Default Playback Speed"
                  description="Playback rate applied to movies and music."
                  scope="All engines"
                >
                  <select
                    aria-label="Default playback speed"
                    value={preferences.playbackRate}
                    onChange={(e) =>
                      onUpdatePreferences({ playbackRate: Number(e.target.value) })
                    }
                    className={selectClass}
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                      <option key={r} value={r}>
                        {r}×
                      </option>
                    ))}
                  </select>
                </SettingRow>

                <SettingRow
                  title="Repeat & Shuffle"
                  description="Control queue looping and randomized track order."
                  scope="All engines"
                >
                  <div className="flex items-center gap-3">
                    <select
                      aria-label="Repeat mode"
                      value={preferences.repeatMode}
                      onChange={(e) =>
                        onUpdatePreferences({
                          repeatMode: e.target.value as 'off' | 'all' | 'one',
                        })
                      }
                      className={selectClass}
                    >
                      <option value="off">Repeat Off</option>
                      <option value="all">Repeat All</option>
                      <option value="one">Repeat One</option>
                    </select>
                    <label className="inline-flex items-center gap-2 text-[12.5px] text-neutral-600 dark:text-neutral-300">
                      <input
                        type="checkbox"
                        checked={preferences.shuffle}
                        onChange={(e) =>
                          onUpdatePreferences({ shuffle: e.target.checked })
                        }
                        className="h-4 w-4 rounded accent-[#0071E3]"
                      />
                      <span>Shuffle</span>
                    </label>
                  </div>
                </SettingRow>

                <SettingRow
                  title="Hardware-Accelerated Decoding"
                  description="Prefer GPU video decoding (D3D11VA / DXVA2 in libVLC and GPU decode in Chromium) for lower CPU and battery draw."
                  scope="All engines"
                >
                  <ToggleSwitch
                    checked={preferences.hardwareAcceleration}
                    label="Hardware acceleration preference"
                    onChange={(v) => onUpdatePreferences({ hardwareAcceleration: v })}
                  />
                </SettingRow>
              </div>
            )}

            {/* CATEGORY 3: AUDIO */}
            {activeCategory === 'audio' && (
              <div className="mt-1">
                <SettingRow
                  title="Audio Output Device"
                  description={
                    supportsSinkId && audioOutputs.length > 0
                      ? 'Route embedded playback to a specific speaker or headset.'
                      : 'Output device routing is managed by Windows Sound settings in this runtime.'
                  }
                  scope="All engines"
                >
                  {supportsSinkId && audioOutputs.length > 0 ? (
                    <select
                      aria-label="Audio output device"
                      value={preferences.audioProcessing.outputDeviceId}
                      onChange={(e) =>
                        onUpdatePreferences({
                          audioProcessing: {
                            ...preferences.audioProcessing,
                            outputDeviceId: e.target.value,
                          },
                        })
                      }
                      className={`${selectClass} max-w-[230px]`}
                    >
                      <option value="default">System Default</option>
                      {audioOutputs.map((dev) => (
                        <option key={dev.deviceId} value={dev.deviceId}>
                          {dev.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-[12px] text-neutral-500">System Default</span>
                  )}
                </SettingRow>

                <SettingRow
                  title="Volume & VLC Boost (up to 200%)"
                  description="Amplify quiet movies or recordings up to 200% inside libVLC or the Web Audio pipeline."
                  scope="All engines"
                >
                  <div className="flex items-center gap-3 w-56">
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={preferences.volume}
                      aria-label="Master volume boost"
                      onChange={(e) =>
                        onUpdatePreferences({
                          volume: Number(e.target.value),
                          muted: Number(e.target.value) === 0,
                        })
                      }
                      className="lumina-slider flex-1"
                      style={{
                        background: `linear-gradient(to right, ${
                          preferences.volume > 1.005 ? '#F59E0B' : '#0071E3'
                        } ${(preferences.volume / 2) * 100}%, rgba(128,128,136,0.26) 0%)`,
                        borderRadius: '9999px',
                      }}
                    />
                    <span className="w-11 text-right font-mono-tabular text-[12px] font-medium">
                      {Math.round(preferences.volume * 100)}%
                    </span>
                  </div>
                </SettingRow>

                <SettingRow
                  title="Stereo Balance"
                  description="Shift audio left or right for room acoustics or headphones."
                  scope="All engines"
                >
                  <div className="flex items-center gap-2.5 w-56">
                    <span className="text-[11px] text-neutral-400">L</span>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.1}
                      value={preferences.audioProcessing.balance}
                      aria-label="Stereo balance"
                      onChange={(e) =>
                        onUpdatePreferences({
                          audioProcessing: {
                            ...preferences.audioProcessing,
                            balance: Number(e.target.value),
                          },
                        })
                      }
                      className="lumina-slider flex-1"
                      style={{
                        background: 'rgba(128,128,136,0.28)',
                        borderRadius: '9999px',
                      }}
                    />
                    <span className="text-[11px] text-neutral-400">R</span>
                    <span className="w-10 text-right font-mono-tabular text-[11px] text-neutral-500">
                      {preferences.audioProcessing.balance === 0
                        ? 'C'
                        : preferences.audioProcessing.balance < 0
                        ? `L${Math.round(Math.abs(preferences.audioProcessing.balance) * 100)}`
                        : `R${Math.round(preferences.audioProcessing.balance * 100)}`}
                    </span>
                  </div>
                </SettingRow>

                <SettingRow
                  title="Mono Audio"
                  description="Combine left and right channels into a single channel for single-earbud listening."
                  scope="All engines"
                >
                  <ToggleSwitch
                    checked={preferences.audioProcessing.mono}
                    label="Mono audio"
                    onChange={(v) =>
                      onUpdatePreferences({
                        audioProcessing: { ...preferences.audioProcessing, mono: v },
                      })
                    }
                  />
                </SettingRow>

                <SettingRow
                  title="Volume Normalization"
                  description="Applies real-time dynamic range compression to tame loud explosions and lift quiet dialogue."
                  scope="All engines"
                >
                  <ToggleSwitch
                    checked={preferences.audioProcessing.normalization}
                    label="Volume normalization"
                    onChange={(v) =>
                      onUpdatePreferences({
                        audioProcessing: {
                          ...preferences.audioProcessing,
                          normalization: v,
                        },
                      })
                    }
                  />
                </SettingRow>

                <SettingRow
                  title="Now Playing Audio Visualizer"
                  description="Display subtle live audio level bars in the Now Playing dock during playback (automatically paused during Battery-Saving Mode)."
                  scope="All engines"
                >
                  <ToggleSwitch
                    checked={preferences.audioProcessing.visualizerEnabled}
                    label="Audio visualizer"
                    onChange={(v) =>
                      onUpdatePreferences({
                        audioProcessing: {
                          ...preferences.audioProcessing,
                          visualizerEnabled: v,
                        },
                      })
                    }
                  />
                </SettingRow>

                <SettingRow
                  title="Plugin-Free Visualizer Theme"
                  description="Choose a built-in visualizer style (automatically disables in Battery-Saving Mode)."
                  scope="All engines"
                >
                  <select
                    aria-label="Visualizer theme"
                    value={preferences.audioProcessing.visualizerTheme ?? 'bars'}
                    onChange={(e) =>
                      onUpdatePreferences({
                        audioProcessing: {
                          ...preferences.audioProcessing,
                          visualizerTheme: e.target.value as VisualizerThemeId,
                        },
                      })
                    }
                    className={selectClass}
                  >
                    <option value="bars">Classic Spectrum Bars</option>
                    <option value="pulse">Pulse Ring</option>
                    <option value="wave">Horizon Wave</option>
                    <option value="minimal">Minimal Bar</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Gapless Playback & Crossfade"
                  description="Smooth transitions between consecutive music tracks cleanly."
                  scope="All engines"
                >
                  <div className="flex items-center gap-3">
                    <ToggleSwitch
                      checked={preferences.audioProcessing.gaplessPlayback ?? true}
                      label="Gapless playback"
                      onChange={(v) =>
                        onUpdatePreferences({
                          audioProcessing: {
                            ...preferences.audioProcessing,
                            gaplessPlayback: v,
                          },
                        })
                      }
                    />
                    <select
                      aria-label="Crossfade seconds"
                      value={preferences.audioProcessing.crossfadeSec ?? 0}
                      onChange={(e) =>
                        onUpdatePreferences({
                          audioProcessing: {
                            ...preferences.audioProcessing,
                            crossfadeSec: Number(e.target.value),
                          },
                        })
                      }
                      className={selectClass}
                    >
                      <option value={0}>0s Crossfade (Gapless)</option>
                      <option value={2}>2s Crossfade</option>
                      <option value={4}>4s Crossfade</option>
                      <option value={6}>6s Crossfade</option>
                    </select>
                  </div>
                </SettingRow>

                {/* 5-Band Equalizer Panel */}
                <div className="py-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-baseline gap-2.5">
                        <p className="text-[13.5px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                          5-Band Graphic Equalizer
                        </p>
                        <ScopeTag scope="All engines" />
                      </div>
                      <p className="mt-0.5 text-[12px] text-neutral-500 dark:text-neutral-400">
                        Applies live to Lumina’s embedded audio playback pipeline.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={preferences.equalizer.enabled}
                      label="Enable 5-band equalizer"
                      onChange={(enabled) =>
                        onUpdatePreferences({
                          equalizer: { ...preferences.equalizer, enabled },
                        })
                      }
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(
                      Object.keys(EQUALIZER_PRESETS) as Exclude<
                        EqualizerPresetId,
                        'custom'
                      >[]
                    ).map((presetKey) => (
                      <button
                        key={presetKey}
                        type="button"
                        onClick={() =>
                          onUpdatePreferences({
                            equalizer: applyEqualizerPreset(presetKey, true),
                          })
                        }
                        className={`h-7 rounded-lg px-2.5 text-[12px] font-medium transition-colors ${
                          preferences.equalizer.preset === presetKey &&
                          preferences.equalizer.enabled
                            ? 'bg-[#0071E3] text-white'
                            : 'bg-black/[0.05] text-neutral-700 hover:bg-black/[0.09] dark:bg-white/[0.08] dark:text-neutral-300'
                        }`}
                      >
                        {EQUALIZER_PRESETS[presetKey].label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {EQUALIZER_BAND_LABELS.map((label, idx) => (
                      <div key={label} className="space-y-1">
                        <div className="flex justify-between text-[12px]">
                          <span className="font-mono-tabular text-neutral-600 dark:text-neutral-300">
                            {label}
                          </span>
                          <span className="font-mono-tabular text-neutral-500">
                            {preferences.equalizer.bands[idx] >= 0
                              ? `+${preferences.equalizer.bands[idx]}`
                              : preferences.equalizer.bands[idx]}{' '}
                            dB
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={0.5}
                          disabled={!preferences.equalizer.enabled}
                          value={preferences.equalizer.bands[idx]}
                          aria-label={`Equalizer ${label}`}
                          onChange={(e) => {
                            const nextBands = [
                              ...preferences.equalizer.bands,
                            ] as AudioEqualizerState['bands'];
                            nextBands[idx] = Number(e.target.value);
                            onUpdatePreferences({
                              equalizer: {
                                ...preferences.equalizer,
                                preset: 'custom',
                                bands: nextBands,
                              },
                            });
                          }}
                          className="lumina-slider w-full disabled:opacity-40"
                          style={{
                            background: 'rgba(128,128,136,0.28)',
                            borderRadius: '9999px',
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* CATEGORY 4: VIDEO */}
            {activeCategory === 'video' && (
              <div className="mt-1">
                {/* Fullscreen Mode Setting: Player / Window / Ask every time */}
                <div
                  data-testid="settings-fullscreen-mode"
                  className="py-4 border-b border-black/[0.06] dark:border-white/[0.07]"
                >
                  <div className="flex items-baseline gap-2.5">
                    <p className="text-[13.5px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                      Fullscreen Mode
                    </p>
                    <ScopeTag scope="Desktop app" />
                  </div>
                  <p className="mt-0.5 text-[12px] text-neutral-500 dark:text-neutral-400">
                    Choose how <kbd className="rounded bg-black/[0.06] px-1 py-0.5 font-mono-tabular text-[11px] dark:bg-white/[0.1]">F</kbd>, double-clicking the video, and the Fullscreen button behave. Press <kbd className="rounded bg-black/[0.06] px-1 py-0.5 font-mono-tabular text-[11px] dark:bg-white/[0.1]">Esc</kbd> to exit either mode without closing the player.
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        {
                          id: 'player',
                          title: 'Player fullscreen',
                          desc: 'Keeps the in-app fullscreen mode for the video stage.',
                        },
                        {
                          id: 'window',
                          title: 'Window fullscreen',
                          desc: 'Removes the Windows app frame via Electron fullscreen and fills the current display.',
                        },
                        {
                          id: 'ask',
                          title: 'Ask every time',
                          desc: 'Shows a quick chooser so you can pick Player or Window fullscreen each time.',
                        },
                      ] as { id: FullscreenModePreference; title: string; desc: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`fullscreen-mode-opt-${opt.id}`}
                        aria-pressed={preferences.fullscreenMode === opt.id}
                        onClick={() => onUpdatePreferences({ fullscreenMode: opt.id })}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          preferences.fullscreenMode === opt.id
                            ? 'border-[#0071E3] bg-[#0071E3]/[0.07] dark:bg-[#0A84FF]/[0.16]'
                            : 'border-black/[0.09] hover:bg-black/[0.02] dark:border-white/[0.1] dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <p className="text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {opt.title}
                        </p>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                          {opt.desc}
                        </p>
                      </button>
                    ))}
                  </div>
                  <p className="mt-2.5 text-[11.5px] text-neutral-500 dark:text-neutral-400">
                    Multi-monitor support: Fullscreen applies strictly to the Lumina window on its current display
                    {currentDisplay
                      ? ` (${currentDisplay.label}, ${currentDisplay.bounds.width}×${currentDisplay.bounds.height}).`
                      : '.'}
                  </p>
                </div>

                <SettingRow
                  title="Hide Playback Controls in Fullscreen"
                  description="Automatically hide the top bar, timeline, and cursor after a short delay while watching in fullscreen, and reveal them on mouse movement."
                  scope="All engines"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <ToggleSwitch
                      checked={preferences.hideControlsInFullscreen}
                      label="Hide playback controls in fullscreen"
                      onChange={(v) =>
                        onUpdatePreferences({ hideControlsInFullscreen: v })
                      }
                    />
                    <select
                      aria-label="Auto-hide controls delay"
                      value={preferences.autoHideControlsSec}
                      onChange={(e) =>
                        onUpdatePreferences({
                          autoHideControlsSec: Number(e.target.value),
                        })
                      }
                      className={selectClass}
                    >
                      <option value={2}>Hide after 2s</option>
                      <option value={3}>Hide after 3s</option>
                      <option value={5}>Hide after 5s</option>
                      <option value={0}>Windowed: never hide</option>
                    </select>
                  </div>
                </SettingRow>

                <SettingRow
                  title="Auto-Enter Fullscreen on Video Open"
                  description="Automatically enter your chosen fullscreen mode (Player or Window) when opening a movie."
                  scope="Desktop app"
                >
                  <ToggleSwitch
                    checked={preferences.autoFullscreenOnVideo}
                    label="Auto-enter fullscreen on video open"
                    onChange={(v) =>
                      onUpdatePreferences({ autoFullscreenOnVideo: v })
                    }
                  />
                </SettingRow>

                <SettingRow
                  title="Aspect Ratio / Fill Screen"
                  description="Use Fill Screen to remove letterbox/pillarbox black bars edge-to-edge."
                  scope="All engines"
                >
                  <select
                    aria-label="Video aspect ratio"
                    value={preferences.effects.aspectMode}
                    onChange={(e) =>
                      onUpdatePreferences({
                        effects: {
                          ...preferences.effects,
                          aspectMode: e.target.value as VideoAspectMode,
                        },
                      })
                    }
                    className={selectClass}
                  >
                    <option value="contain">Fit (Original)</option>
                    <option value="cover">Fill Screen (No Black Bars)</option>
                    <option value="16:9">16:9 Widescreen</option>
                    <option value="4:3">4:3 Classic</option>
                    <option value="21:9">21:9 CinemaScope</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Crop"
                  description="Apply a clean frame crop mask to widescreen or classic video."
                  scope="All engines"
                >
                  <select
                    aria-label="Video crop mode"
                    value={preferences.effects.cropMode}
                    onChange={(e) =>
                      onUpdatePreferences({
                        effects: {
                          ...preferences.effects,
                          cropMode: e.target.value as VideoCropMode,
                        },
                      })
                    }
                    className={selectClass}
                  >
                    <option value="none">None</option>
                    <option value="16:9">16:9 Crop</option>
                    <option value="21:9">21:9 Cinema Crop</option>
                    <option value="4:3">4:3 Crop</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Snapshot Format"
                  description="Snapshots captured from the cinema toolbar save directly to your Windows Downloads folder."
                  scope="All engines"
                >
                  <select
                    aria-label="Screenshot format"
                    value={preferences.screenshotFormat}
                    onChange={(e) =>
                      onUpdatePreferences({
                        screenshotFormat: e.target.value as 'png' | 'jpeg',
                      })
                    }
                    className={selectClass}
                  >
                    <option value="png">PNG (Lossless)</option>
                    <option value="jpeg">JPEG (Compact)</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Video Transparency & Ambient Light"
                  description="Controls embedded video surface opacity (UI and subtitles stay 100% crisp) and soft surround glow."
                  scope="All engines"
                >
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-2 text-[12.5px]">
                      <span className="text-neutral-500">Opacity</span>
                      <input
                        type="range"
                        min={0.15}
                        max={1}
                        step={0.05}
                        value={preferences.effects.videoOpacity}
                        aria-label="Default video opacity"
                        onChange={(e) =>
                          onUpdatePreferences({
                            effects: {
                              ...preferences.effects,
                              videoOpacity: Number(e.target.value),
                            },
                          })
                        }
                        className="lumina-slider w-24"
                        style={{ background: 'rgba(128,128,136,0.28)', borderRadius: '9999px' }}
                      />
                      <span className="w-9 font-mono-tabular text-[11.5px]">
                        {Math.round(preferences.effects.videoOpacity * 100)}%
                      </span>
                    </label>
                    <ToggleSwitch
                      checked={preferences.effects.ambientLightEnabled}
                      label="Enable ambient light"
                      onChange={(v) =>
                        onUpdatePreferences({
                          effects: { ...preferences.effects, ambientLightEnabled: v },
                        })
                      }
                    />
                  </div>
                </SettingRow>

                {/* Color Adjustments: Brightness, Contrast, Saturation, Gamma */}
                <div className="py-4">
                  <div className="flex items-baseline gap-2.5 mb-3">
                    <p className="text-[13.5px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                      Picture Adjustments
                    </p>
                    <ScopeTag scope="All engines" />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {(
                      [
                        {
                          label: 'Brightness',
                          key: 'brightness' as const,
                          min: 0.5,
                          max: 1.5,
                          step: 0.05,
                          fmt: (v: number) => `${Math.round(v * 100)}%`,
                        },
                        {
                          label: 'Contrast',
                          key: 'contrast' as const,
                          min: 0.5,
                          max: 1.5,
                          step: 0.05,
                          fmt: (v: number) => `${Math.round(v * 100)}%`,
                        },
                        {
                          label: 'Saturation',
                          key: 'saturation' as const,
                          min: 0,
                          max: 2,
                          step: 0.05,
                          fmt: (v: number) => `${Math.round(v * 100)}%`,
                        },
                        {
                          label: 'Gamma',
                          key: 'gamma' as const,
                          min: 0.6,
                          max: 1.6,
                          step: 0.05,
                          fmt: (v: number) => v.toFixed(2),
                        },
                      ] as const
                    ).map((item) => (
                      <div key={item.key} className="space-y-1">
                        <div className="flex justify-between text-[12px]">
                          <span className="text-neutral-600 dark:text-neutral-300">
                            {item.label}
                          </span>
                          <span className="font-mono-tabular text-neutral-500">
                            {item.fmt(preferences.effects[item.key])}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={item.min}
                          max={item.max}
                          step={item.step}
                          value={preferences.effects[item.key]}
                          aria-label={item.label}
                          onChange={(e) =>
                            onUpdatePreferences({
                              effects: {
                                ...preferences.effects,
                                [item.key]: Number(e.target.value),
                              },
                            })
                          }
                          className="lumina-slider w-full"
                          style={{ background: 'rgba(128,128,136,0.28)', borderRadius: '9999px' }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* CATEGORY 5: SUBTITLES */}
            {activeCategory === 'subtitles' && (
              <div className="mt-1">
                <SettingRow
                  title="Automatic Subtitle Loading"
                  description="Automatically enable built-in sample subtitles when opening a video."
                  scope="All engines"
                >
                  <ToggleSwitch
                    checked={preferences.autoLoadSubtitles}
                    label="Automatic subtitle loading"
                    onChange={(v) => onUpdatePreferences({ autoLoadSubtitles: v })}
                  />
                </SettingRow>

                <SettingRow
                  title="Preferred Subtitle Language"
                  description="Default label preference when matching subtitle tracks."
                  scope="All engines"
                >
                  <select
                    aria-label="Preferred subtitle language"
                    value={preferences.defaultSubtitleLanguage}
                    onChange={(e) =>
                      onUpdatePreferences({
                        defaultSubtitleLanguage: e.target.value,
                      })
                    }
                    className={selectClass}
                  >
                    <option value="English">English</option>
                    <option value="Spanish">Spanish</option>
                    <option value="French">French</option>
                    <option value="German">German</option>
                    <option value="Japanese">Japanese</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Subtitle Font & Size"
                  description="Choose crisp typography for overlaid .SRT and .VTT captions."
                  scope="All engines"
                >
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Subtitle font family"
                      value={preferences.subtitleStyle.fontFamily}
                      onChange={(e) =>
                        onUpdatePreferences({
                          subtitleStyle: {
                            ...preferences.subtitleStyle,
                            fontFamily: e.target.value as 'sans' | 'serif' | 'mono',
                          },
                        })
                      }
                      className={selectClass}
                    >
                      <option value="sans">System Sans</option>
                      <option value="serif">Editorial Serif</option>
                      <option value="mono">Monospace</option>
                    </select>
                    <select
                      aria-label="Subtitle font size"
                      value={preferences.subtitleStyle.fontSize}
                      onChange={(e) =>
                        onUpdatePreferences({
                          subtitleStyle: {
                            ...preferences.subtitleStyle,
                            fontSize: e.target.value as 'sm' | 'md' | 'lg' | 'xl',
                          },
                        })
                      }
                      className={selectClass}
                    >
                      <option value="sm">Small</option>
                      <option value="md">Medium</option>
                      <option value="lg">Large</option>
                      <option value="xl">Extra Large</option>
                    </select>
                  </div>
                </SettingRow>

                <SettingRow
                  title="Text Color & Background"
                  description="Customize contrast so subtitles stay legible over bright scenes."
                  scope="All engines"
                >
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Subtitle text color"
                      value={preferences.subtitleStyle.textColor}
                      onChange={(e) =>
                        onUpdatePreferences({
                          subtitleStyle: {
                            ...preferences.subtitleStyle,
                            textColor: e.target.value as 'white' | 'yellow' | 'cyan',
                          },
                        })
                      }
                      className={selectClass}
                    >
                      <option value="white">White</option>
                      <option value="yellow">Warm Yellow</option>
                      <option value="cyan">Soft Cyan</option>
                    </select>
                    <select
                      aria-label="Subtitle background opacity"
                      value={preferences.subtitleStyle.backgroundOpacity}
                      onChange={(e) =>
                        onUpdatePreferences({
                          subtitleStyle: {
                            ...preferences.subtitleStyle,
                            backgroundOpacity: Number(e.target.value),
                          },
                        })
                      }
                      className={selectClass}
                    >
                      <option value={0}>No Box</option>
                      <option value={0.5}>50% Dark</option>
                      <option value={0.78}>78% Dark</option>
                      <option value={1}>Solid Black</option>
                    </select>
                  </div>
                </SettingRow>

                <SettingRow
                  title="Subtitle Position"
                  description="Place subtitles near the bottom, raised above cinema controls, or at the top."
                  scope="All engines"
                >
                  <select
                    aria-label="Subtitle vertical position"
                    value={preferences.subtitleStyle.position}
                    onChange={(e) =>
                      onUpdatePreferences({
                        subtitleStyle: {
                          ...preferences.subtitleStyle,
                          position: e.target.value as 'bottom' | 'raised' | 'top',
                        },
                      })
                    }
                    className={selectClass}
                  >
                    <option value="bottom">Bottom</option>
                    <option value="raised">Raised</option>
                    <option value="top">Top</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Subtitle Text Encoding"
                  description="Character decoding applied when loading external .SRT or .VTT files."
                  scope="All engines"
                >
                  <select
                    aria-label="Subtitle encoding"
                    value={preferences.subtitleEncoding}
                    onChange={(e) =>
                      onUpdatePreferences({
                        subtitleEncoding: e.target.value as
                          | 'utf-8'
                          | 'windows-1252'
                          | 'iso-8859-1',
                      })
                    }
                    className={selectClass}
                  >
                    <option value="utf-8">UTF-8 (Recommended)</option>
                    <option value="windows-1252">Windows-1252 (Western)</option>
                    <option value="iso-8859-1">ISO-8859-1 (Latin-1)</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Subtitle Delay"
                  description="Fine-tune subtitle timing (-5s to +5s). Shortcuts: G and H."
                  scope="All engines"
                >
                  <div className="flex items-center gap-3 w-52">
                    <input
                      type="range"
                      min={-5}
                      max={5}
                      step={0.1}
                      value={preferences.subtitleDelaySec}
                      aria-label="Default subtitle delay"
                      onChange={(e) =>
                        onUpdatePreferences({
                          subtitleDelaySec: Number(e.target.value),
                        })
                      }
                      className="lumina-slider flex-1"
                      style={{ background: 'rgba(128,128,136,0.28)', borderRadius: '9999px' }}
                    />
                    <span className="w-12 text-right font-mono-tabular text-[12px]">
                      {preferences.subtitleDelaySec >= 0 ? '+' : ''}
                      {preferences.subtitleDelaySec.toFixed(1)}s
                    </span>
                  </div>
                </SettingRow>
              </div>
            )}

            {/* CATEGORY 5B: OFFLINE AI SUBTITLES (whisper.cpp) */}
            {activeCategory === 'ai-subtitles' && (
              <div className="mt-3 space-y-5" data-testid="settings-ai-subtitles-section">
                <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 dark:border-white/[0.09] dark:bg-[#1E1E26]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        Local <code className="font-mono-tabular">whisper.cpp</code> Engine &amp; Models
                      </p>
                      <p className="mt-0.5 text-[12px] text-neutral-500 dark:text-neutral-400">
                        {whisperStatus
                          ? `Storage used: ${whisperStatus.totalStorageMb} MB · ${
                              whisperStatus.cliAvailable
                                ? 'whisper-cli ready'
                                : 'Place whisper-cli.exe in whisper app folder'
                            } · ${
                              whisperStatus.gpuAvailable
                                ? `GPU: ${whisperStatus.gpuName}`
                                : 'CPU execution'
                            }`
                          : 'Offline transcription runs strictly on your device with zero cloud uploads.'}
                      </p>
                    </div>
                    {onRefreshWhisperStatus && (
                      <button
                        type="button"
                        onClick={() => void onRefreshWhisperStatus()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/10 bg-white px-2.5 text-[12px] font-medium dark:border-white/10 dark:bg-[#24242E]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Refresh
                      </button>
                    )}
                  </div>

                  <div className="mt-3.5 space-y-2.5">
                    {WHISPER_MODEL_CATALOG.map((cat) => {
                      const st = whisperStatus?.models.find((m) => m.id === cat.id);
                      return (
                        <div
                          key={cat.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/[0.07] bg-white p-3 text-[12px] dark:border-white/[0.08] dark:bg-[#24242E]"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[#1D1D1F] dark:text-white">
                              {cat.label} ({cat.badge}) · ~{st?.sizeMb ?? cat.sizeMb} MB
                            </p>
                            <p className="text-neutral-500 dark:text-neutral-400">{cat.description}</p>
                            {cat.highResourceWarning && (
                              <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-300">
                                {cat.highResourceWarning}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {st?.downloaded ? (
                              onDeleteWhisperModel && (
                                <button
                                  type="button"
                                  onClick={() => void onDeleteWhisperModel(cat.id)}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-300 px-2.5 text-[11.5px] font-medium text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Delete Model
                                </button>
                              )
                            ) : (
                              onDownloadWhisperModel && (
                                <button
                                  type="button"
                                  onClick={() => void onDownloadWhisperModel(cat.id)}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0071E3] px-3 text-[11.5px] font-medium text-white hover:bg-[#0077ED]"
                                >
                                  <Download className="h-3.5 w-3.5" /> Download
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <SettingRow
                  title="Default Whisper Language"
                  description="Pre-selected spoken language for local transcription."
                  scope="Desktop app"
                >
                  <select
                    aria-label="Whisper default language"
                    value={preferences.whisper.language}
                    onChange={(e) =>
                      onUpdatePreferences({
                        whisper: { ...preferences.whisper, language: e.target.value },
                      })
                    }
                    className={selectClass}
                  >
                    <option value="auto">Auto-detect</option>
                    <option value="en">English</option>
                    <option value="es">Spanish</option>
                    <option value="fr">French</option>
                    <option value="de">German</option>
                    <option value="ja">Japanese</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Compute Device (CPU / GPU)"
                  description="Use GPU only when efficient and available; safely falls back to CPU."
                  scope="Desktop app"
                >
                  <select
                    aria-label="Whisper compute device"
                    value={preferences.whisper.computeMode}
                    onChange={(e) =>
                      onUpdatePreferences({
                        whisper: {
                          ...preferences.whisper,
                          computeMode: e.target.value as 'auto' | 'cpu' | 'gpu',
                        },
                      })
                    }
                    className={selectClass}
                  >
                    <option value="auto">Auto (GPU when efficient)</option>
                    <option value="cpu">CPU Only</option>
                    <option value="gpu">Prefer GPU</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Pause During Battery-Saving Mode"
                  description="Automatically pause offline transcription when Lumina Battery-Saving Mode or Windows Battery Saver activates."
                  scope="Desktop app"
                >
                  <ToggleSwitch
                    checked={preferences.whisper.pauseOnBatterySaver}
                    label="Pause AI transcription in battery saver"
                    onChange={(v) =>
                      onUpdatePreferences({
                        whisper: { ...preferences.whisper, pauseOnBatterySaver: v },
                      })
                    }
                  />
                </SettingRow>

                <SettingRow
                  title="Allow Generation During Playback"
                  description="Keep off by default so transcription stays isolated and never competes with active movies or music."
                  scope="Desktop app"
                >
                  <ToggleSwitch
                    checked={preferences.whisper.allowDuringPlayback}
                    label="Allow AI generation while media is playing"
                    onChange={(v) =>
                      onUpdatePreferences({
                        whisper: { ...preferences.whisper, allowDuringPlayback: v },
                      })
                    }
                  />
                </SettingRow>
              </div>
            )}

            {/* CATEGORY 6: LIBRARY */}
            {activeCategory === 'library' && (
              <div className="mt-1">
                <SettingRow
                  title="Watched Status Threshold"
                  description="Percentage watched before a movie is marked as completed."
                  scope="All engines"
                >
                  <div className="flex items-center gap-3">
                    <select
                      aria-label="Watched threshold percentage"
                      value={preferences.watchedThresholdPct}
                      onChange={(e) =>
                        onUpdatePreferences({
                          watchedThresholdPct: Number(e.target.value),
                        })
                      }
                      className={selectClass}
                    >
                      <option value={85}>85%</option>
                      <option value={90}>90%</option>
                      <option value={95}>95%</option>
                    </select>
                    <label className="inline-flex items-center gap-2 text-[12.5px] text-neutral-600 dark:text-neutral-300">
                      <input
                        type="checkbox"
                        checked={preferences.showWatchedBadges}
                        onChange={(e) =>
                          onUpdatePreferences({
                            showWatchedBadges: e.target.checked,
                          })
                        }
                        className="h-4 w-4 rounded accent-[#0071E3]"
                      />
                      <span>Show checkmarks</span>
                    </label>
                  </div>
                </SettingRow>

                <SettingRow
                  title="Background Artwork & Metadata Audit"
                  description="Automatically match local folder cover art (cover.jpg, poster.png, folder.jpg) and read embedded MP3/FLAC artwork."
                  scope="All engines"
                >
                  <div className="flex items-center gap-3">
                    <ToggleSwitch
                      checked={preferences.autoMatchLocalArtwork}
                      label="Auto-match local folder artwork"
                      onChange={(v) =>
                        onUpdatePreferences({ autoMatchLocalArtwork: v })
                      }
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onRunMetadataRefresh();
                        onNotify('Background artwork & metadata scan started.');
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#22222B] dark:text-white"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Refresh Now</span>
                    </button>
                  </div>
                </SettingRow>

                <SettingRow
                  title="Folder Scan File Limit"
                  description="Maximum media files scanned per folder import to keep scanning responsive."
                  scope="All engines"
                >
                  <select
                    aria-label="Folder scan limit"
                    value={preferences.fileScanLimit}
                    onChange={(e) =>
                      onUpdatePreferences({ fileScanLimit: Number(e.target.value) })
                    }
                    className={selectClass}
                  >
                    <option value={250}>250 files</option>
                    <option value={500}>500 files</option>
                    <option value={2000}>2,000 files</option>
                    <option value={0}>Unlimited</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Prevent Playlist Duplicates"
                  description="Avoid adding the same movie or track twice to the same playlist."
                  scope="All engines"
                >
                  <ToggleSwitch
                    checked={preferences.preventPlaylistDuplicates}
                    label="Prevent duplicate playlist items"
                    onChange={(v) =>
                      onUpdatePreferences({ preventPlaylistDuplicates: v })
                    }
                  />
                </SettingRow>

                <SettingRow
                  title="Sample Media Library"
                  description="Restore the built-in local sample movies, music tracks, folders, and playlists."
                  scope="All engines"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreSamples();
                      onClose();
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#22222B] dark:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restore Samples</span>
                  </button>
                </SettingRow>
              </div>
            )}

            {/* CATEGORY 7: NATIVE VLC RUNTIME */}
            {activeCategory === 'vlc' && (
              <div className="mt-4 space-y-5">
                <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 dark:border-white/[0.09] dark:bg-[#1E1E26]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        {runtimeInfo.available ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <XCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        )}
                        <p className="text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {runtimeInfo.available
                            ? `Native libVLC Runtime Ready (${runtimeInfo.source})`
                            : 'Native libVLC Runtime Not Detected'}
                        </p>
                      </div>
                      <p className="mt-1 text-[12px] leading-relaxed text-neutral-600 dark:text-neutral-400">
                        Lumina dynamically loads <code className="font-mono-tabular">libvlc.dll</code> in-process inside Electron via <code className="font-mono-tabular">koffi</code> and plays the formats supported by the bundled or installed VLC runtime directly inside Lumina’s player window.
                      </p>
                    </div>
                  </div>

                  <dl className="mt-3.5 grid grid-cols-1 gap-2 border-t border-black/[0.07] pt-3 text-[12px] dark:border-white/[0.08] sm:grid-cols-2">
                    <div>
                      <dt className="text-neutral-500">Runtime Version</dt>
                      <dd className="font-mono-tabular font-medium text-[#1D1D1F] dark:text-white">
                        {runtimeInfo.version ?? 'Not detected'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-neutral-500">Hardware Decode</dt>
                      <dd className="font-medium text-[#1D1D1F] dark:text-white">
                        {runtimeInfo.hwAccelActiveLabel}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-neutral-500">Runtime Directory</dt>
                      <dd className="truncate font-mono-tabular text-[11.5px] text-neutral-600 dark:text-neutral-300">
                        {runtimeInfo.runtimeDir ||
                          preferences.customVlcRuntimeDir ||
                          'Auto-detects bundled resources/vlc/ or C:\\Program Files\\VideoLAN\\VLC'}
                      </dd>
                    </div>
                  </dl>

                  {runtimeInfo.error && (
                    <p className="mt-2.5 text-[11.5px] text-amber-700 dark:text-amber-300">
                      {runtimeInfo.error}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    {isElectronDesktop && (
                      <button
                        type="button"
                        onClick={() => void onSelectVlcFolder()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0071E3] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#0077ED]"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        <span>Select VLC Folder...</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={rescanningVlc}
                      onClick={() => void handleRescan()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3.5 text-[12.5px] font-medium text-[#1D1D1F] hover:bg-neutral-50 disabled:opacity-50 dark:border-white/[0.12] dark:bg-[#24242E] dark:text-white"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${rescanningVlc ? 'animate-spin' : ''}`} />
                      <span>{rescanningVlc ? 'Scanning...' : 'Re-scan Runtime'}</span>
                    </button>

                    {preferences.customVlcRuntimeDir && (
                      <button
                        type="button"
                        onClick={onClearCustomVlcDir}
                        className="inline-flex h-9 items-center rounded-lg px-3 text-[12px] text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        Clear Custom Folder
                      </button>
                    )}
                  </div>
                </div>

                {/* Update Checker for Lumina & Bundled VLC Runtime */}
                <div
                  data-testid="vlc-update-checker-card"
                  className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 dark:border-white/[0.09] dark:bg-[#1E1E26]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <ShieldCheck
                          className={`h-4 w-4 shrink-0 ${
                            updateResult?.vlcSecurityAdvisory
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[#0071E3] dark:text-[#66B2FF]'
                          }`}
                        />
                        <p className="text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          Lumina &amp; VLC Security Update Checker
                        </p>
                      </div>
                      <p className="mt-1 text-[12px] leading-relaxed text-neutral-600 dark:text-neutral-400">
                        {updateResult
                          ? updateResult.summary
                          : 'Check Lumina and the bundled VLC runtime against VideoLAN releases and security advisories (sb-vlc3024).'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={checkingUpdates}
                      onClick={() => void onCheckUpdates()}
                      data-testid="check-updates-btn"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0071E3] px-3 text-[12px] font-medium text-white hover:bg-[#0077ED] disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdates ? 'animate-spin' : ''}`} />
                      <span>{checkingUpdates ? 'Checking...' : 'Check for Updates'}</span>
                    </button>

                    {isElectronDesktop && (
                      <button
                        type="button"
                        onClick={() => void onRefreshBundledVlc()}
                        data-testid="refresh-bundled-vlc-btn"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#24242E] dark:text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Refresh Bundled VLC</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        onOpenTrustedUrl('https://images.videolan.org/security/sb-vlc3024.html')
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-[#0071E3] hover:bg-[#0071E3]/10 dark:text-[#66B2FF]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>VLC Security Bulletin (sb-vlc3024)</span>
                    </button>
                  </div>
                </div>

                {/* First-Run Setup Guidance */}
                <div className="rounded-xl border border-black/[0.08] p-4 dark:border-white/[0.09]">
                  <p className="text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    First-Run VLC Runtime Setup (Windows)
                  </p>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[12px] leading-relaxed text-neutral-600 dark:text-neutral-400">
                    <li>
                      If the installer includes a bundled runtime in <code className="font-mono-tabular">resources/vlc/</code>, Lumina activates Embedded Native libVLC automatically on launch.
                    </li>
                    <li>
                      Otherwise, install 64-bit VLC media player from VideoLAN into <code className="font-mono-tabular">C:\Program Files\VideoLAN\VLC</code> or click <strong>Select VLC Folder</strong> above.
                    </li>
                    <li>
                      Until a VLC runtime is found, Lumina remains usable via the limited Embedded Browser Fallback for MP4, WebM, MP3, FLAC, and WAV.
                    </li>
                  </ol>
                </div>

                {/* Licensing & LGPL/GPL Compliance Notice */}
                <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/65 p-4 dark:border-white/[0.09] dark:bg-[#1B1B22]">
                  <div className="flex items-center gap-2">
                    <Scale className="h-4 w-4 text-neutral-500" aria-hidden="true" />
                    <p className="text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      VLC / libVLC Licensing & Replaceability Notice
                    </p>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-neutral-600 dark:text-neutral-400">
                    <code className="font-mono-tabular">libVLC</code> is licensed under the GNU LGPLv2.1+ and dynamically loaded at runtime so users can freely replace or upgrade <code className="font-mono-tabular">libvlc.dll</code>, <code className="font-mono-tabular">libvlccore.dll</code>, and the <code className="font-mono-tabular">plugins/</code> folder. Full VLC plugin builds include GPLv2+ modules; see <code className="font-mono-tabular">THIRD_PARTY_LICENSES.md</code> included with the application.
                  </p>
                </div>
              </div>
            )}

            {/* CATEGORY 8: ADVANCED */}
            {activeCategory === 'advanced' && (
              <div className="mt-1">
                {/* Diagnostics Summary */}
                <div className="my-4 rounded-xl border border-black/[0.08] bg-[#F5F5F7]/70 p-4 dark:border-white/[0.09] dark:bg-[#1E1E26]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      Runtime Diagnostics
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCompatibility();
                      }}
                      className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[#0071E3]/10 px-2.5 text-[11.5px] font-medium text-[#0071E3] hover:bg-[#0071E3]/18 dark:text-[#66B2FF]"
                    >
                      <Activity className="h-3.5 w-3.5" />
                      <span>Open Media Compatibility</span>
                    </button>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-[12px] sm:grid-cols-3">
                    <div>
                      <dt className="text-neutral-500">Runtime</dt>
                      <dd className="font-medium text-[#1D1D1F] dark:text-white">
                        {isElectronDesktop ? 'Electron Desktop' : 'Web Preview'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-neutral-500">Host Platform</dt>
                      <dd className="font-medium text-[#1D1D1F] dark:text-white">
                        {hostPlatform}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-neutral-500">Battery Saving</dt>
                      <dd className="font-medium text-[#1D1D1F] dark:text-white">
                        {batteryPolicy.statusLabel}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-neutral-500">Library Items</dt>
                      <dd className="font-mono-tabular font-medium text-[#1D1D1F] dark:text-white">
                        {libraryCounts.movies} movies · {libraryCounts.music} songs
                      </dd>
                    </div>
                    <div>
                      <dt className="text-neutral-500">Playlists & Folders</dt>
                      <dd className="font-mono-tabular font-medium text-[#1D1D1F] dark:text-white">
                        {libraryCounts.playlists} playlists · {folders.length} folders
                      </dd>
                    </div>
                    <div>
                      <dt className="text-neutral-500">Local Storage Used</dt>
                      <dd className="font-mono-tabular font-medium text-[#1D1D1F] dark:text-white">
                        {estimateLocalStorageUsageKb()} KB
                      </dd>
                    </div>
                  </dl>
                </div>

                <SettingRow
                  title="Artwork Cache Limit"
                  description="Maximum inline poster/album cover size saved to local storage per media item."
                  scope="All engines"
                >
                  <select
                    aria-label="Artwork cache limit"
                    value={preferences.artworkCacheLimitKb}
                    onChange={(e) =>
                      onUpdatePreferences({
                        artworkCacheLimitKb: Number(e.target.value),
                      })
                    }
                    className={selectClass}
                  >
                    <option value={90}>90 KB / item</option>
                    <option value={160}>160 KB / item (Default)</option>
                    <option value={250}>250 KB / item</option>
                  </select>
                </SettingRow>

                <SettingRow
                  title="Export & Import Settings"
                  description="Save or restore your Lumina preferences as a local JSON file."
                  scope="All engines"
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportSettings}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#22222B] dark:text-white"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Export JSON</span>
                    </button>
                    <input
                      ref={importInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleImportSettings(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => importInputRef.current?.click()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#22222B] dark:text-white"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Import JSON</span>
                    </button>
                  </div>
                </SettingRow>

                {/* Automatic Rolling Backups for Settings, Playlists, Folders & Watch Progress */}
                <div
                  data-testid="auto-backups-section"
                  className="my-4 rounded-xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 dark:border-white/[0.09] dark:bg-[#1E1E26]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <History className="h-4 w-4 text-[#0071E3] dark:text-[#66B2FF]" />
                      <p className="text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        Automatic Library &amp; Progress Backups
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onCreateAutoBackupNow()}
                      data-testid="create-backup-now-btn"
                      className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[#0071E3] px-2.5 text-[11.5px] font-medium text-white hover:bg-[#0077ED]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Back Up Now</span>
                    </button>
                  </div>
                  <p className="mt-1 text-[12px] text-neutral-500 dark:text-neutral-400">
                    Lumina automatically snapshots preferences, playlists, folders, and resume positions so updates or accidental resets never lose your setup.
                  </p>
                  {autoBackups.length === 0 ? (
                    <p className="mt-2.5 text-[11.5px] text-neutral-500 dark:text-neutral-400">
                      First snapshot will be recorded after your next library or setting update.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {autoBackups.slice(0, 4).map((bkp) => (
                        <div
                          key={bkp.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-black/[0.06] bg-white px-3 py-2 text-[12px] dark:border-white/[0.08] dark:bg-[#24242E]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                              {bkp.reason}
                            </p>
                            <p className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400">
                              {new Date(bkp.createdAt).toLocaleString()} · {bkp.itemCount} items ·{' '}
                              {bkp.playlistCount} playlists · {bkp.resumeTrackedCount} resume states
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void onRestoreAutoBackup(bkp)}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-black/[0.1] px-2.5 text-[11.5px] font-medium text-[#0071E3] hover:bg-[#0071E3]/10 dark:border-white/[0.12] dark:text-[#66B2FF]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Restore</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Safe Reset Library Database with clear explanation */}
                <div className="mt-4 rounded-xl border border-red-200/80 bg-red-50/55 p-4 dark:border-red-500/25 dark:bg-red-500/[0.07]">
                  <div className="flex items-start gap-3">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
                      aria-hidden="true"
                    />
                    <div className="flex-1">
                      <p className="text-[13px] font-semibold text-red-800 dark:text-red-300">
                        Reset Library Database
                      </p>
                      <p className="mt-1 text-[12px] leading-relaxed text-red-700/85 dark:text-red-300/80">
                        This clears Lumina’s saved library references, resume positions, and local file handles. Your original movie and music files on disk are <strong>never</strong> moved, modified, or deleted.
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {confirmClearLibrary ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onClearLibrary();
                                setConfirmClearLibrary(false);
                                onClose();
                              }}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-red-600 px-3 text-[12px] font-medium text-white hover:bg-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Confirm Reset Database</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmClearLibrary(false)}
                              className="h-8 rounded-lg px-3 text-[12px] font-medium text-neutral-600 hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/10"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmClearLibrary(true)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 text-[12px] font-medium text-red-700 hover:bg-red-50 dark:border-red-500/35 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Reset Library Database...</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
