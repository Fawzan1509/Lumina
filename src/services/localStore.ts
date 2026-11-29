import type {
  CinemaScreenshotEntry,
  DiagnosticErrorEntry,
  EngineMode,
  LibraryProfile,
  MediaFolder,
  MediaItem,
  PlaybackSessionRecoveryState,
  Playlist,
  StudyCard,
  UserPreferences,
} from '../types/media';
import { DEFAULT_BATTERY_SAVER_PREFS } from '../utils/batterySaver';
import { DEFAULT_LANGUAGE_LEARNING_PREFS } from '../utils/languageLearning';
import {
  PRESET_USER_TAGS,
  DEFAULT_SMART_COLLECTIONS,
  DEFAULT_ACCESSIBILITY_PREFS,
  createDefaultDeviceAudioProfiles,
} from '../utils/organization';
import { DEFAULT_WHISPER_PREFERENCES } from '../utils/whisperManager';
import {
  DEFAULT_AUDIO_PROCESSING,
  DEFAULT_EQUALIZER,
  DEFAULT_SUBTITLE_STYLE,
  DEFAULT_VIDEO_EFFECTS,
} from '../utils/vlcEffects';

const PREFS_STORAGE_KEY = 'lumina.preferences.v1';
const LIBRARY_STORAGE_KEY = 'lumina.library.v1';
const PLAYLISTS_STORAGE_KEY = 'lumina.playlists.v1';
const FOLDERS_STORAGE_KEY = 'lumina.folders.v1';
const LIBRARY_INITIALIZED_KEY = 'lumina.initialized.v1';
const FIRST_RUN_COMPLETED_KEY = 'lumina.first_run_completed.v1';
const SCREENSHOTS_STORAGE_KEY = 'lumina.screenshots.v1';
const PROFILES_STORAGE_KEY = 'lumina.profiles.v1';
const DIAGNOSTIC_ERRORS_KEY = 'lumina.diagnostic_errors.v1';
const SESSION_RECOVERY_KEY = 'lumina.session_recovery.v1';
const STUDY_CARDS_STORAGE_KEY = 'lumina.study_cards.v1';

const IDB_NAME = 'lumina-local-handles';
const IDB_VERSION = 1;
const HANDLES_STORE = 'fileHandles';

export const DEFAULT_PREFERENCES: UserPreferences = {
  // General
  language: 'en-US',
  startupSection: 'movies',
  lastVisitedSection: 'movies',
  recentFilesLimit: 10,
  theme: 'system',
  notificationsEnabled: true,

  // Playback & Power
  autoplayNext: true,
  resumeBehavior: 'always',
  seekStepSec: 10,
  playbackRate: 1,
  repeatMode: 'off',
  shuffle: false,
  hardwareAcceleration: true,
  engineMode: 'native-libvlc',
  batterySaver: DEFAULT_BATTERY_SAVER_PREFS,

  // Audio
  volume: 1.0,
  muted: false,
  audioDelaySec: 0,
  equalizer: DEFAULT_EQUALIZER,
  audioProcessing: DEFAULT_AUDIO_PROCESSING,

  // Video & Fullscreen
  effects: DEFAULT_VIDEO_EFFECTS,
  fullscreenMode: 'window',
  hideControlsInFullscreen: true,
  autoHideControlsSec: 3,
  autoFullscreenOnVideo: false,
  screenshotFormat: 'png',

  // Subtitles & Language Learning
  defaultSubtitleLanguage: 'English',
  subtitleEncoding: 'utf-8',
  autoLoadSubtitles: true,
  subtitleDelaySec: 0,
  subtitlesEnabled: true,
  subtitleStyle: DEFAULT_SUBTITLE_STYLE,
  languageLearning: DEFAULT_LANGUAGE_LEARNING_PREFS,

  // Library
  watchedThresholdPct: 90,
  showWatchedBadges: true,
  autoMatchLocalArtwork: true,
  fileScanLimit: 500,
  preventPlaylistDuplicates: true,

  // VLC Runtime
  customVlcRuntimeDir: '',
  vlcConfig: {
    host: '127.0.0.1',
    port: 8080,
    password: '',
  },

  // Advanced & Offline AI Subtitles
  artworkCacheLimitKb: 160,
  whisper: DEFAULT_WHISPER_PREFERENCES,
  focusMode: false,
  activeProfileId: 'default',
  customTags: [...PRESET_USER_TAGS],
  smartCollections: DEFAULT_SMART_COLLECTIONS,
  activeAudioDeviceKind: 'speakers',
  autoSwitchAudioProfile: true,
  deviceAudioProfiles: createDefaultDeviceAudioProfiles(),
  accessibility: DEFAULT_ACCESSIBILITY_PREFS,
};

function normalizeEngineMode(raw: unknown): EngineMode {
  if (raw === 'html5') return 'html5';
  return 'native-libvlc';
}

export function mergePreferences(parsed: Partial<UserPreferences>): UserPreferences {
  const fullscreenMode =
    parsed.fullscreenMode === 'player' ||
    parsed.fullscreenMode === 'window' ||
    parsed.fullscreenMode === 'ask'
      ? parsed.fullscreenMode
      : DEFAULT_PREFERENCES.fullscreenMode;

  return {
    ...DEFAULT_PREFERENCES,
    ...parsed,
    engineMode: normalizeEngineMode(parsed.engineMode),
    fullscreenMode,
    batterySaver: {
      ...DEFAULT_PREFERENCES.batterySaver,
      ...(parsed.batterySaver ?? {}),
    },
    effects: {
      ...DEFAULT_PREFERENCES.effects,
      ...(parsed.effects ?? {}),
    },
    equalizer: {
      ...DEFAULT_PREFERENCES.equalizer,
      ...(parsed.equalizer ?? {}),
      bands:
        Array.isArray(parsed.equalizer?.bands) && parsed.equalizer.bands.length === 5
          ? (parsed.equalizer.bands as [number, number, number, number, number])
          : DEFAULT_PREFERENCES.equalizer.bands,
    },
    audioProcessing: {
      ...DEFAULT_PREFERENCES.audioProcessing,
      ...(parsed.audioProcessing ?? {}),
    },
    subtitleStyle: {
      ...DEFAULT_PREFERENCES.subtitleStyle,
      ...(parsed.subtitleStyle ?? {}),
    },
    languageLearning: {
      ...DEFAULT_PREFERENCES.languageLearning,
      ...(parsed.languageLearning ?? {}),
    },
    vlcConfig: {
      ...DEFAULT_PREFERENCES.vlcConfig,
      ...(parsed.vlcConfig ?? {}),
      password: '',
    },
    whisper: {
      ...DEFAULT_PREFERENCES.whisper,
      ...(parsed.whisper ?? {}),
    },
    customTags: Array.isArray(parsed.customTags) && parsed.customTags.length > 0
      ? parsed.customTags
      : [...PRESET_USER_TAGS],
    smartCollections: Array.isArray(parsed.smartCollections) && parsed.smartCollections.length > 0
      ? parsed.smartCollections
      : DEFAULT_SMART_COLLECTIONS,
    activeAudioDeviceKind:
      parsed.activeAudioDeviceKind === 'headphones' ||
      parsed.activeAudioDeviceKind === 'bluetooth' ||
      parsed.activeAudioDeviceKind === 'hdmi'
        ? parsed.activeAudioDeviceKind
        : 'speakers',
    autoSwitchAudioProfile: parsed.autoSwitchAudioProfile ?? true,
    deviceAudioProfiles: {
      ...createDefaultDeviceAudioProfiles(),
      ...(parsed.deviceAudioProfiles ?? {}),
    },
    accessibility: {
      ...DEFAULT_ACCESSIBILITY_PREFS,
      ...(parsed.accessibility ?? {}),
    },
  };
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return mergePreferences(parsed);
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    const toStore: UserPreferences = {
      ...prefs,
      vlcConfig: {
        ...prefs.vlcConfig,
        password: '',
      },
    };
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(toStore));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function exportPreferencesJson(prefs: UserPreferences): string {
  const safeCopy: UserPreferences = {
    ...prefs,
    vlcConfig: {
      ...prefs.vlcConfig,
      password: '',
    },
  };
  return JSON.stringify(
    {
      schema: 'lumina-settings-v2',
      exportedAt: new Date().toISOString(),
      preferences: safeCopy,
    },
    null,
    2
  );
}

export function parseImportedPreferencesJson(
  rawJson: string
): { ok: true; preferences: UserPreferences } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as {
      schema?: string;
      preferences?: Partial<UserPreferences>;
    };
    const payload =
      parsed && typeof parsed === 'object' && parsed.preferences
        ? parsed.preferences
        : (parsed as Partial<UserPreferences>);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, error: 'File does not contain valid Lumina settings JSON.' };
    }
    return { ok: true, preferences: mergePreferences(payload) };
  } catch {
    return { ok: false, error: 'Could not parse JSON settings file.' };
  }
}

export function isLibraryInitialized(): boolean {
  try {
    return window.localStorage.getItem(LIBRARY_INITIALIZED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markLibraryInitialized(): void {
  try {
    window.localStorage.setItem(LIBRARY_INITIALIZED_KEY, 'true');
  } catch {
    // Ignore
  }
}

export function loadStoredLibrary(): MediaItem[] | null {
  try {
    const raw = window.localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MediaItem[];
    if (!Array.isArray(parsed)) return null;
    return parsed.map((item) => {
      const normalizedArtwork = item.artworkUrl?.startsWith('/src/assets/')
        ? `.${item.artworkUrl}`
        : item.artworkUrl;
      const normalizedSource = item.sourceUrl?.startsWith('/samples/')
        ? `.${item.sourceUrl}`
        : item.sourceUrl;
      if (normalizedSource?.startsWith('blob:')) {
        return {
          ...item,
          artworkUrl: normalizedArtwork,
          sourceUrl: undefined,
          needsRelocate: !item.isSample,
        };
      }
      return {
        ...item,
        artworkUrl: normalizedArtwork,
        sourceUrl: normalizedSource,
      };
    });
  } catch {
    return null;
  }
}

export function saveStoredLibrary(items: MediaItem[], artworkCacheLimitKb = 160): void {
  try {
    const maxChars = Math.max(10_000, artworkCacheLimitKb * 1000);
    const serializable = items.map((item) => ({
      ...item,
      sourceUrl: item.sourceUrl?.startsWith('blob:') ? undefined : item.sourceUrl,
      artworkUrl:
        item.artworkUrl && item.artworkUrl.length > maxChars ? undefined : item.artworkUrl,
    }));
    window.localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore quota errors
  }
}

export function loadStoredPlaylists(): Playlist[] | null {
  try {
    const raw = window.localStorage.getItem(PLAYLISTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Playlist[];
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredPlaylists(playlists: Playlist[]): void {
  try {
    window.localStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(playlists));
  } catch {
    // Ignore
  }
}

export function loadStoredFolders(): MediaFolder[] | null {
  try {
    const raw = window.localStorage.getItem(FOLDERS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MediaFolder[];
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredFolders(folders: MediaFolder[]): void {
  try {
    window.localStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(folders));
  } catch {
    // Ignore
  }
}

export function isFirstRunCompleted(): boolean {
  try {
    return window.localStorage.getItem(FIRST_RUN_COMPLETED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markFirstRunCompleted(): void {
  try {
    window.localStorage.setItem(FIRST_RUN_COMPLETED_KEY, 'true');
  } catch {
    // Ignore
  }
}

export function resetFirstRunCompleted(): void {
  try {
    window.localStorage.removeItem(FIRST_RUN_COMPLETED_KEY);
  } catch {
    // Ignore
  }
}

export function loadStoredScreenshots(): CinemaScreenshotEntry[] {
  try {
    const raw = window.localStorage.getItem(SCREENSHOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CinemaScreenshotEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredScreenshots(entries: CinemaScreenshotEntry[]): void {
  try {
    window.localStorage.setItem(SCREENSHOTS_STORAGE_KEY, JSON.stringify(entries.slice(0, 30)));
  } catch {
    // Ignore quota limit cleanly
  }
}

export const DEFAULT_PROFILES: LibraryProfile[] = [
  { id: 'default', name: 'My Library', createdAt: 1 },
  { id: 'family-movies', name: 'Family Movies', createdAt: 2 },
  { id: 'music-archive', name: 'Music Archive', createdAt: 3 },
];

export function loadStoredProfiles(): LibraryProfile[] {
  try {
    const raw = window.localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILES;
    const parsed = JSON.parse(raw) as LibraryProfile[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_PROFILES;
  } catch {
    return DEFAULT_PROFILES;
  }
}

export function saveStoredProfiles(profiles: LibraryProfile[]): void {
  try {
    window.localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore
  }
}

export function loadDiagnosticErrors(): DiagnosticErrorEntry[] {
  try {
    const raw = window.localStorage.getItem(DIAGNOSTIC_ERRORS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DiagnosticErrorEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendDiagnosticError(
  entry: Omit<DiagnosticErrorEntry, 'id' | 'timestamp'>,
  maxEntries = 30
): DiagnosticErrorEntry[] {
  const existing = loadDiagnosticErrors();
  const next: DiagnosticErrorEntry[] = [
    {
      ...entry,
      id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    },
    ...existing,
  ].slice(0, maxEntries);
  try {
    window.localStorage.setItem(DIAGNOSTIC_ERRORS_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota limits
  }
  return next;
}

export function clearDiagnosticErrors(): void {
  try {
    window.localStorage.removeItem(DIAGNOSTIC_ERRORS_KEY);
  } catch {
    // Ignore
  }
}

export function loadPlaybackSessionRecovery(): PlaybackSessionRecoveryState | null {
  try {
    const raw = window.localStorage.getItem(SESSION_RECOVERY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlaybackSessionRecoveryState;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.queueIds)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function savePlaybackSessionRecovery(state: PlaybackSessionRecoveryState): void {
  try {
    window.localStorage.setItem(SESSION_RECOVERY_KEY, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export function loadStudyCards(): StudyCard[] {
  try {
    const raw = window.localStorage.getItem(STUDY_CARDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StudyCard[]) : [];
  } catch {
    return [];
  }
}

export function saveStudyCards(cards: StudyCard[], artworkLimitKb = 160): void {
  try {
    const maxDataLen = Math.max(8, artworkLimitKb) * 1024;
    const sanitized = cards.slice(0, 500).map((card) => {
      if (
        card.screenshotDataUrl &&
        card.screenshotDataUrl.startsWith('data:') &&
        card.screenshotDataUrl.length > maxDataLen
      ) {
        const rest = { ...card };
        delete rest.screenshotDataUrl;
        return rest;
      }
      return card;
    });
    window.localStorage.setItem(STUDY_CARDS_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota overflow cleanly
  }
}

export function estimateLocalStorageUsageKb(): number {
  try {
    let bytes = 0;
    for (const key of [
      PREFS_STORAGE_KEY,
      LIBRARY_STORAGE_KEY,
      PLAYLISTS_STORAGE_KEY,
      FOLDERS_STORAGE_KEY,
      STUDY_CARDS_STORAGE_KEY,
    ]) {
      const val = window.localStorage.getItem(key);
      if (val) bytes += val.length * 2;
    }
    return Math.round((bytes / 1024) * 10) / 10;
  } catch {
    return 0;
  }
}

function openHandlesDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(HANDLES_STORE)) {
          db.createObjectStore(HANDLES_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveFileHandle(
  itemId: string,
  handle: FileSystemFileHandle
): Promise<void> {
  const db = await openHandlesDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(HANDLES_STORE, 'readwrite');
      tx.objectStore(HANDLES_STORE).put(handle, itemId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getFileHandle(
  itemId: string
): Promise<FileSystemFileHandle | null> {
  const db = await openHandlesDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(HANDLES_STORE, 'readonly');
      const req = tx.objectStore(HANDLES_STORE).get(itemId);
      req.onsuccess = () => resolve((req.result as FileSystemFileHandle) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function removeFileHandle(itemId: string): Promise<void> {
  const db = await openHandlesDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(HANDLES_STORE, 'readwrite');
      tx.objectStore(HANDLES_STORE).delete(itemId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
