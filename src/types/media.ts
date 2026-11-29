export type MediaKind = 'video' | 'audio';

export type PlaybackStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'ended'
  | 'error';

export type RepeatMode = 'off' | 'all' | 'one';

/**
 * Primary engine is Embedded Native libVLC (`native-libvlc`).
 * Optional fallback is Embedded Browser Fallback (`html5`), clearly labeled as limited-format playback.
 */
export type EngineMode = 'native-libvlc' | 'html5';

export type ActiveSection =
  | 'movies'
  | 'tv-shows'
  | 'music'
  | 'spoken'
  | 'playlists'
  | 'study-list';

export type LibrarySortField = 'title' | 'addedAt' | 'duration' | 'year' | 'artist';
export type SortDirection = 'asc' | 'desc';

export type FullscreenModePreference = 'player' | 'window' | 'ask';
export type ActiveFullscreenKind = 'none' | 'player' | 'window';

export type BatterySaverControlMode = 'manual' | 'follow-windows';
export type BatterySaverEffectiveState =
  | 'off'
  | 'on'
  | 'following-windows-active'
  | 'following-windows-standby';

export interface BatterySaverPreferences {
  controlMode: BatterySaverControlMode;
  manualEnabled: boolean;
  /** Remembered baseline manual state restored when Windows battery saver turns off */
  previousManualEnabled: boolean;
  preferHardwareDecode: boolean;
  disableAmbientLight: boolean;
  disableVisualizer: boolean;
  reduceAnimations: boolean;
  pauseBackgroundAudit: boolean;
}

export interface WindowsPowerStatus {
  supported: boolean;
  onBattery: boolean;
  batterySaverActive: boolean;
  batteryPercent: number | null;
  source: 'win32-power-status' | 'electron-power-monitor' | 'simulated' | 'unavailable';
  lastUpdatedAt: number;
}

export interface NativeVlcRuntimeInfo {
  available: boolean;
  source: 'bundled' | 'installed' | 'custom' | 'none';
  runtimeDir: string | null;
  libvlcPath: string | null;
  pluginsDir: string | null;
  version: string | null;
  hwAccelActiveLabel: string;
  error?: string;
}

export interface MediaTechnicalDetails {
  container?: string;
  videoCodec?: string;
  audioCodec?: string;
  width?: number;
  height?: number;
  fps?: number;
  bitrateKbps?: number;
  sampleRateHz?: number;
  channels?: number;
  hwAccelLabel?: string;
  hdrFormat?: 'SDR' | 'HDR10' | 'HLG' | 'Dolby Vision';
  embeddedSubtitles?: EmbeddedSubtitleTrackInfo[];
}

export interface EmbeddedSubtitleTrackInfo {
  /** VLC SPU / track identifier when known */
  trackId: number;
  /** Container track number (e.g. MKV TrackNumber or MP4 track_ID) */
  streamIndex?: number;
  language: string;
  title: string;
  codec: string;
  format: 'srt' | 'ass' | 'ssa' | 'vtt' | 'pgs' | 'dvd' | 'tx3g' | 'unknown';
  isDefault: boolean;
  isForced: boolean;
  isImageBased: boolean;
  extractableToText: boolean;
}

export interface MediaChapter {
  id: string;
  title: string;
  startSec: number;
  endSec?: number;
}

export interface MediaBookmark {
  id: string;
  label: string;
  timeSec: number;
  createdAt: number;
}

export interface TimeRangeMarker {
  startSec: number;
  endSec: number;
}

export interface PerMovieCinemaProfile {
  subtitleTrackId?: number | null;
  aspectMode?: VideoAspectMode;
  brightness?: number;
  audioTrackId?: number;
  playbackRate?: number;
}

export interface CinemaScreenshotEntry {
  id: string;
  itemId: string;
  movieTitle: string;
  timeSec: number;
  createdAt: number;
  format: 'png' | 'jpeg';
  dataUrl: string;
}

export interface LibraryProfile {
  id: string;
  name: string;
  createdAt: number;
}

export type VisualizerThemeId = 'bars' | 'pulse' | 'wave' | 'minimal';

export type WhisperModelId = 'tiny.en' | 'base' | 'small';

export interface WhisperPreferences {
  modelId: WhisperModelId;
  language: string;
  computeMode: 'auto' | 'cpu' | 'gpu';
  useVad: boolean;
  pauseOnBatterySaver: boolean;
  allowDuringPlayback: boolean;
}

export interface WhisperModelStatus {
  id: WhisperModelId;
  label: string;
  badge: string;
  description: string;
  sizeMb: number;
  downloaded: boolean;
  fileName: string;
  filePath?: string;
  highResourceWarning?: string;
}

export interface WhisperRuntimeStatus {
  cliAvailable: boolean;
  cliPath: string | null;
  gpuAvailable: boolean;
  gpuName: string | null;
  modelsDir: string;
  totalStorageMb: number;
  models: WhisperModelStatus[];
}

export interface WhisperJobProgress {
  jobId: string;
  itemId: string;
  itemTitle: string;
  stage: 'queued' | 'extracting-audio' | 'vad' | 'transcribing' | 'paused' | 'completed' | 'error' | 'cancelled';
  progressPct: number;
  etaSec: number | null;
  modelId: WhisperModelId;
  deviceUsed: 'GPU' | 'CPU';
  vadSkippedPct: number;
  message: string;
  cues?: SubtitleCue[];
  error?: string;
}

export interface LrcLyricLine {
  timeSec: number;
  text: string;
}

export interface MediaCompatibilityReport {
  fileName: string;
  container: string;
  videoCodec: string;
  audioCodec: string;
  resolution?: string;
  sampleRateHz?: number;
  channels?: number;
  hasEmbeddedArtwork: boolean;
  engineLabel: string;
  runtimeStatus: string;
  hardwareAccelerationStatus: string;
  batterySavingStatus: string;
  errorMessage: string | null;
  guidance: string | null;
}

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface SubtitleTrack {
  id: string;
  label: string;
  format: 'srt' | 'vtt' | 'ass';
  sourceName: string;
  language?: string;
  origin?: 'external' | 'embedded' | 'ai-generated' | 'builtin';
  filePath?: string;
  cues: SubtitleCue[];
}

export interface StudyCard {
  id: string;
  mediaItemId: string;
  mediaTitle: string;
  timestampSec: number;
  primaryLine: string;
  secondaryLine?: string;
  primaryLanguage?: string;
  secondaryLanguage?: string;
  note?: string;
  screenshotDataUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export interface LanguageLearningPreferences {
  enabled: boolean;
  primaryLanguage: string;
  secondaryLanguage: string;
  pauseOnLineClick: boolean;
  preservePitch: boolean;
  autoMatchDualSubtitles: boolean;
}

export interface MediaItem {
  id: string;
  kind: MediaKind;
  title: string;
  artist?: string;
  album?: string;
  director?: string;
  genre?: string;
  year?: number;
  durationSec: number;
  artworkUrl?: string;
  /** True when artwork was extracted directly from embedded audio tags (ID3 APIC / FLAC picture) */
  hasEmbeddedArtwork?: boolean;
  /** Local object URL or same-origin sample asset URL (never uploaded remotely) */
  sourceUrl?: string;
  /** Original filename for metadata display & safe local reference */
  fileName: string;
  /** Real local filesystem path when imported in Electron desktop runtime */
  localFilePath?: string;
  /** Optional relative folder path when scanned from a local directory */
  folderPath?: string;
  /** Optional user-created folder/collection ID inside Movies or Music */
  collectionFolderId?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  resolution?: string;
  codecLabel?: string;
  mediaDetails?: MediaTechnicalDetails;
  addedAt: number;
  resumePositionSec: number;
  lastPlayedAt?: number;
  playCount?: number;
  totalWatchSec?: number;
  manualWatched?: boolean;
  isFavorite?: boolean;
  moods?: string[];
  chapters?: MediaChapter[];
  bookmarks?: MediaBookmark[];
  introRange?: TimeRangeMarker;
  creditsRange?: TimeRangeMarker;
  cinemaProfile?: PerMovieCinemaProfile;
  embeddedSubtitles?: EmbeddedSubtitleTrackInfo[];
  lyricsText?: string;
  isSample?: boolean;
  /** True when loaded from a previous session without a persisted FileHandle */
  needsRelocate?: boolean;
  builtInSubtitleId?: string;
  // TV Show & Episode metadata
  isTvEpisode?: boolean;
  showTitle?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  episodeTitle?: string;
  preferredSubtitleLanguage?: string;
  // Podcast & Audiobook classification
  spokenKind?: 'podcast' | 'audiobook' | 'music';
  // User custom local tags
  tags?: string[];
}

export interface MediaFolder {
  id: string;
  name: string;
  kind: MediaKind;
  createdAt: number;
}

export type PlaylistKind = 'movies' | 'music' | 'mixed';

export interface Playlist {
  id: string;
  name: string;
  kind?: PlaylistKind;
  itemIds: string[];
  createdAt: number;
  updatedAt: number;
}

export type VideoAspectMode = 'contain' | 'cover' | '16:9' | '4:3' | '21:9';
export type VideoCropMode = 'none' | '16:9' | '21:9' | '4:3';

export type EqualizerPresetId =
  | 'flat'
  | 'cinema'
  | 'music'
  | 'voice'
  | 'bass'
  | 'night'
  | 'custom';

export interface AudioEqualizerState {
  enabled: boolean;
  preset: EqualizerPresetId;
  /** Preamp in dB (-12 to +12) */
  preampDb: number;
  /** 5-band gains in dB (-12 to +12) at 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz */
  bands: [number, number, number, number, number];
}

export interface AudioProcessingState {
  /** Output audio sink deviceId ('default' or MediaDeviceInfo.deviceId) */
  outputDeviceId: string;
  /** Stereo balance from -1 (Left) to +1 (Right), 0 = center */
  balance: number;
  /** Downmix stereo to mono */
  mono: boolean;
  /** Dynamic range compression / volume normalization */
  normalization: boolean;
  /** Show compact live spectrum bars in Now Playing bar */
  visualizerEnabled: boolean;
  visualizerTheme?: VisualizerThemeId;
  gaplessPlayback?: boolean;
  crossfadeSec?: number;
}

export type SubtitleStyleProfileId = 'default' | 'bright-scene' | 'high-contrast-box';

export interface AccessibilityPreferences {
  enabled: boolean;
  largeControls: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  enhancedFocusRings: boolean;
  subtitleProfile: SubtitleStyleProfileId;
}

export type DeviceAudioProfileKind = 'speakers' | 'headphones' | 'bluetooth' | 'hdmi';

export interface DeviceAudioProfile {
  label: string;
  volume: number;
  equalizer: AudioEqualizerState;
  audioProcessing: AudioProcessingState;
}

export interface SmartCollectionRule {
  id: string;
  name: string;
  tag?: string;
  watchedStatus?: 'any' | 'watched' | 'unwatched' | 'in-progress';
  recentDays?: number;
  minPlayCount?: number;
  genre?: string;
  minDurationMin?: number;
  maxDurationMin?: number;
  yearMin?: number;
  yearMax?: number;
}

export interface SubtitleStyleState {
  fontFamily: 'sans' | 'serif' | 'mono';
  fontSize: 'sm' | 'md' | 'lg' | 'xl';
  textColor: 'white' | 'yellow' | 'cyan';
  /** Background opacity 0 to 1 */
  backgroundOpacity: number;
  position: 'bottom' | 'raised' | 'top';
}

export interface VideoEffectsState {
  /** Video image opacity: 0.15 to 1.0 (controls & UI remain 1.0) */
  videoOpacity: number;
  ambientLightEnabled: boolean;
  /** 0.0 to 1.0 */
  ambientIntensity: number;
  /** Video framing mode: Fit (contain), Fill Screen (cover), or forced aspect ratio */
  aspectMode: VideoAspectMode;
  /** Crop mask preset */
  cropMode: VideoCropMode;
  /** Zoom multiplier: 1.0 to 2.0 */
  zoom: number;
  /** Brightness multiplier: 0.5 to 1.5 (1 = normal) */
  brightness: number;
  /** Contrast multiplier: 0.5 to 1.5 (1 = normal) */
  contrast: number;
  /** Saturation multiplier: 0.0 to 2.0 (1 = normal) */
  saturation: number;
  /** Gamma adjustment: 0.6 to 1.6 (1 = normal) */
  gamma: number;
  /** Hue rotation in degrees: -180 to 180 (0 = normal) */
  hueDeg: number;
}

export interface VlcBridgeConfig {
  host: '127.0.0.1' | 'localhost';
  port: number;
  password: string;
}

export type ThemePreference = 'light' | 'dark' | 'system';

export type StartupSectionPreference = 'movies' | 'music' | 'playlists' | 'last';

export interface UserPreferences {
  // General
  language: 'en-US' | 'en-GB';
  startupSection: StartupSectionPreference;
  lastVisitedSection: ActiveSection;
  recentFilesLimit: number;
  theme: ThemePreference;
  notificationsEnabled: boolean;

  // Playback & Power
  autoplayNext: boolean;
  resumeBehavior: 'always' | 'beginning';
  seekStepSec: number;
  playbackRate: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  hardwareAcceleration: boolean;
  engineMode: EngineMode;
  batterySaver: BatterySaverPreferences;

  // Audio
  /** Volume level 0.0 to 2.0 (1.0 = 100%, up to 200% VLC-style boost) */
  volume: number;
  muted: boolean;
  audioDelaySec?: number;
  equalizer: AudioEqualizerState;
  audioProcessing: AudioProcessingState;

  // Video & Fullscreen
  effects: VideoEffectsState;
  /** Player fullscreen vs Electron Window fullscreen vs Ask every time */
  fullscreenMode: FullscreenModePreference;
  /** Hide playback controls after a short delay while fullscreen */
  hideControlsInFullscreen: boolean;
  /** Seconds of inactivity before cinema controls auto-hide (0 = never hide) */
  autoHideControlsSec: number;
  autoFullscreenOnVideo: boolean;
  screenshotFormat: 'png' | 'jpeg';

  // Subtitles & Language Learning
  defaultSubtitleLanguage: string;
  subtitleEncoding: 'utf-8' | 'windows-1252' | 'iso-8859-1';
  autoLoadSubtitles: boolean;
  subtitleDelaySec: number;
  subtitlesEnabled: boolean;
  subtitleStyle: SubtitleStyleState;
  languageLearning: LanguageLearningPreferences;

  // Library
  watchedThresholdPct: number;
  showWatchedBadges: boolean;
  autoMatchLocalArtwork: boolean;
  fileScanLimit: number;
  preventPlaylistDuplicates: boolean;

  // VLC Runtime
  customVlcRuntimeDir: string;
  /** Retained only for legacy compatibility; not used by primary embedded libVLC playback */
  vlcConfig: VlcBridgeConfig;

  // Advanced & Offline AI Subtitles
  artworkCacheLimitKb: number;
  whisper: WhisperPreferences;
  focusMode: boolean;
  activeProfileId: string;
  // Organization, Device Audio Profiles & Accessibility
  customTags: string[];
  smartCollections: SmartCollectionRule[];
  activeAudioDeviceKind: DeviceAudioProfileKind;
  autoSwitchAudioProfile: boolean;
  deviceAudioProfiles: Record<DeviceAudioProfileKind, DeviceAudioProfile>;
  accessibility: AccessibilityPreferences;
}

export interface LocalCoverCandidate {
  fileName: string;
  folderPath: string;
  url: string;
}

export type MissingFieldKind =
  | 'artwork'
  | 'artist'
  | 'album'
  | 'director'
  | 'year'
  | 'genre';

export interface MetadataAuditIssue {
  itemId: string;
  missingFields: MissingFieldKind[];
  suggestedCoverUrl?: string;
  suggestedCoverFileName?: string;
}

export interface MetadataAuditSummary {
  status: 'idle' | 'scanning' | 'complete';
  scannedCount: number;
  totalCount: number;
  autoMatchedArtworkCount: number;
  issues: MetadataAuditIssue[];
  lastRunAt: number | null;
}

export interface PlaybackSnapshot {
  status: PlaybackStatus;
  currentTimeSec: number;
  durationSec: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  bufferedFraction: number;
  errorMessage: string | null;
  engineLabel: string;
  /** In-process decoded native libVLC MJPEG loopback stream URL (fallback when C++ DLL absent) */
  nativeVideoStreamUrl?: string | null;
  /** Active native libVLC video surface renderer ('cpp-webgl-i420' uses zero-MJPEG C++17 + WebGL2) */
  nativeVideoRenderMode?: 'cpp-webgl-i420' | 'mjpeg-stream' | 'audio-only' | null;
  /** Technical codec/container info reported by active libVLC or media element */
  mediaDetails?: MediaTechnicalDetails;
}

export interface EngineCapabilities {
  engineId: 'native-libvlc' | 'html5';
  engineLabel: string;
  supportsVideoOpacity: boolean;
  videoOpacityNote: string;
  supportsAmbientSampling: boolean;
  supportsExternalSubtitles: boolean;
  supportsFullscreen: boolean;
  supportsWindowFullscreen: boolean;
  isExternalVlc: boolean;
  vlcRuntimeAvailable: boolean;
  vlcRuntimeVersion: string | null;
  hostPlatform?: string;
}

export interface AmbientRgb {
  r: number;
  g: number;
  b: number;
}

export interface AmbientEdgeColors {
  top: AmbientRgb;
  right: AmbientRgb;
  bottom: AmbientRgb;
  left: AmbientRgb;
}

export interface ScanProgress {
  active: boolean;
  scannedCount: number;
  totalCount: number;
  duplicatesSkipped: number;
  currentFileName: string;
  targetKind: MediaKind;
}

export interface UpdateCheckResult {
  checkedAt: number;
  appVersion: string;
  latestAppVersion: string | null;
  appUpdateAvailable: boolean;
  vlcCurrentVersion: string | null;
  vlcRuntimeSource: 'bundled' | 'installed' | 'custom' | 'none';
  vlcRecommendedMinVersion: string;
  vlcLatestVersion: string | null;
  vlcUpdateAvailable: boolean;
  vlcSecurityAdvisory: boolean;
  vlcSecurityBulletinUrl: string;
  vlcDownloadUrl: string;
  online: boolean;
  summary: string;
  error?: string;
}

export interface LuminaAutoBackupPayload {
  schemaVersion: 2;
  appVersion: string;
  createdAt: number;
  reason: string;
  preferences: UserPreferences;
  library: MediaItem[];
  playlists: Playlist[];
  folders: MediaFolder[];
}

export interface LuminaAutoBackupMeta {
  id: string;
  createdAt: number;
  reason: string;
  itemCount: number;
  playlistCount: number;
  folderCount: number;
  resumeTrackedCount: number;
  source: 'browser' | 'desktop';
  fileName?: string;
}

export interface DiagnosticErrorEntry {
  id: string;
  timestamp: number;
  source: 'playback' | 'vlc-runtime' | 'subtitles' | 'ai-subtitles' | 'import' | 'ipc';
  message: string;
  detail?: string;
}

export interface PlaybackSessionRecoveryState {
  currentItemId: string | null;
  queueIds: string[];
  positionSec: number;
  updatedAt: number;
}
