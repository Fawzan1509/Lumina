import type {
  EmbeddedSubtitleTrackInfo,
  LuminaAutoBackupMeta,
  LuminaAutoBackupPayload,
  MediaChapter,
  MediaTechnicalDetails,
  NativeVlcRuntimeInfo,
  PlaybackStatus,
  SubtitleCue,
  ThemePreference,
  UpdateCheckResult,
  WhisperJobProgress,
  WhisperModelId,
  WhisperPreferences,
  WhisperRuntimeStatus,
  WindowsPowerStatus,
} from './media';

export interface NativeAudioTrackInfo {
  trackId: number;
  name: string;
}

export interface PartySuggestionItem {
  suggestionId: string;
  itemId: string;
  title: string;
  artist?: string;
  kind: 'video' | 'audio';
  guestName: string;
  requestedAt: number;
}

export interface LanServerStatus {
  partyEnabled: boolean;
  remoteEnabled: boolean;
  bindIp: string;
  port: number | null;
  partyUrl: string | null;
  remoteUrl: string | null;
  pairingCode: string;
  suggestions: PartySuggestionItem[];
}

export interface LanRemoteCommand {
  action:
    | 'play-pause'
    | 'seek'
    | 'volume'
    | 'mute'
    | 'next'
    | 'prev'
    | 'select-subtitle'
    | 'select-audio';
  value?: number | string;
}

export interface CastTvDevice {
  id: string;
  name: string;
  ip: string;
  locationUrl: string;
  protocol: 'dlna-avtransport' | 'dial-cast' | 'other-upnp';
  compatible: boolean;
  controlUrl?: string;
  note: string;
}

export interface DiscoveredSidecarSubtitle {
  fileName: string;
  filePath: string;
  language: string;
  content: string;
  format: 'srt' | 'vtt' | 'ass';
}

export interface DesktopDisplayInfo {
  displayId: number;
  label: string;
  bounds: { x: number; y: number; width: number; height: number };
  scaleFactor: number;
  isPrimary: boolean;
  displayCount: number;
}

export interface NativeCoreInfo {
  available: boolean;
  version: string | null;
  libraryPath: string | null;
  features: string[];
}

export interface DesktopPlatformInfo {
  isElectron: boolean;
  appVersion?: string;
  arch?: string;
  platform: string;
  osVersion: string;
  vlcRuntime: NativeVlcRuntimeInfo;
  nativeCore?: NativeCoreInfo;
  shouldUseDarkColors: boolean;
  powerStatus: WindowsPowerStatus;
  display: DesktopDisplayInfo | null;
}

export interface DesktopCoverResult {
  fileName: string;
  fileUrl: string;
}

export interface NativeVlcFramePayload {
  width: number;
  height: number;
  rgba: Uint8Array;
}

export interface NativeI420FramePayload {
  seq: number;
  width: number;
  height: number;
  i420: Uint8Array;
  ambientRgb: number[];
}

export interface NativeVlcStatusEvent {
  status: PlaybackStatus;
  currentTimeSec: number;
  durationSec: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  errorMessage: string | null;
  mediaDetails?: MediaTechnicalDetails;
}

export interface LuminaDesktopBridge {
  getPlatformInfo(): Promise<DesktopPlatformInfo>;
  setThemeSource(theme: ThemePreference): Promise<{ shouldUseDarkColors: boolean }>;
  onNativeThemeChanged(callback: (shouldUseDarkColors: boolean) => void): () => void;

  // Multi-monitor Window Fullscreen (BrowserWindow.setFullScreen)
  setFullscreen(fullscreen: boolean): Promise<{
    fullscreen: boolean;
    display: DesktopDisplayInfo | null;
  }>;
  isFullscreen(): Promise<{
    fullscreen: boolean;
    display: DesktopDisplayInfo | null;
  }>;
  getDisplayInfo(): Promise<DesktopDisplayInfo | null>;
  onFullscreenChanged(
    callback: (payload: { fullscreen: boolean; display: DesktopDisplayInfo | null }) => void
  ): () => void;
  onDisplayChanged(callback: (display: DesktopDisplayInfo) => void): () => void;

  // Windows Battery Saver / Energy Saver power state
  getPowerStatus(): Promise<WindowsPowerStatus>;
  onPowerStatusChanged(callback: (status: WindowsPowerStatus) => void): () => void;

  // Native embedded libVLC runtime & playback
  getVlcRuntimeInfo(customDir?: string): Promise<NativeVlcRuntimeInfo>;
  selectVlcRuntimeFolder(): Promise<{
    canceled: boolean;
    folderPath?: string;
    runtimeInfo?: NativeVlcRuntimeInfo;
  }>;
  libvlcLoad(payload: {
    filePath: string;
    startPositionSec?: number;
    autoplay?: boolean;
    hardwareAcceleration?: boolean;
    batterySaving?: boolean;
    maxFps?: number;
  }): Promise<{
    ok: boolean;
    error?: string;
    mediaDetails?: MediaTechnicalDetails;
    streamUrl?: string | null;
    renderMode?: 'cpp-webgl-i420' | 'mjpeg-stream' | 'audio-only';
  }>;
  getDirectMediaUrl(filePath: string): Promise<{
    ok: boolean;
    url?: string;
    container?: string;
    mimeType?: string;
    error?: string;
  }>;
  libvlcPlay(): Promise<{ ok: boolean; error?: string }>;
  libvlcPause(): Promise<{ ok: boolean }>;
  libvlcStop(): Promise<{ ok: boolean }>;
  libvlcSeek(positionSec: number): Promise<{ ok: boolean }>;
  libvlcSetVolume(volume: number): Promise<{ ok: boolean }>;
  libvlcSetMuted(muted: boolean): Promise<{ ok: boolean }>;
  libvlcSetRate(rate: number): Promise<{ ok: boolean }>;
  libvlcSetPitchPreservation(enabled: boolean): Promise<{ ok: boolean }>;
  libvlcSetSubtitleDelay(delaySec: number): Promise<{ ok: boolean }>;
  libvlcAddSubtitle(filePath: string): Promise<{ ok: boolean; error?: string }>;
  libvlcSetPowerProfile(payload: {
    batterySaving: boolean;
    hardwareAcceleration: boolean;
    statusIntervalMs: number;
    maxFps: number;
  }): Promise<{ ok: boolean }>;
  libvlcResizeSurface(payload: { width: number; height: number }): Promise<{ ok: boolean }>;
  libvlcPullFrame(lastSeq: number): Promise<NativeI420FramePayload | null>;
  nativeScanDir(
    folderPath: string,
    maxFiles?: number
  ): Promise<Array<{ path: string; name: string; ext: string; size: number; mtimeMs: number }> | null>;
  onLibvlcFrame(callback: (frame: NativeVlcFramePayload) => void): () => void;
  onLibvlcStatus(callback: (status: NativeVlcStatusEvent) => void): () => void;

  // Updates, runtime refresh & automatic backups
  checkForUpdates(customDir?: string): Promise<UpdateCheckResult>;
  openTrustedDoc(url: string): Promise<{ ok: boolean; error?: string }>;
  refreshVlcRuntime(sourceDir?: string): Promise<{
    ok: boolean;
    canceled?: boolean;
    runtimeInfo?: NativeVlcRuntimeInfo;
    message?: string;
    error?: string;
  }>;
  saveAutoBackup(payload: LuminaAutoBackupPayload): Promise<{ ok: boolean; fileName?: string; error?: string }>;
  listAutoBackups(): Promise<LuminaAutoBackupMeta[]>;
  loadAutoBackup(fileName: string): Promise<LuminaAutoBackupPayload | null>;

  // Compact Mini Player & Picture-in-Picture window modes + File/Folder repair
  setMiniPlayerMode(enabled: boolean): Promise<{ ok: boolean; miniMode: boolean }>;
  setPipMode(enabled: boolean): Promise<{ ok: boolean; pipMode: boolean }>;
  selectDirectory(title?: string): Promise<{ canceled: boolean; dirPath?: string }>;
  selectMediaFile(title?: string): Promise<{ canceled: boolean; filePath?: string }>;
  checkFilesExist(paths: string[]): Promise<Record<string, boolean>>;

  // Embedded subtitle detection, selection & extraction
  inspectEmbeddedSubtitles(filePath: string): Promise<{
    subtitles: EmbeddedSubtitleTrackInfo[];
    chapters: MediaChapter[];
    isProtected?: boolean;
  }>;
  selectEmbeddedSubtitle(trackId: number): Promise<{ ok: boolean }>;
  extractEmbeddedSubtitle(payload: {
    filePath: string;
    track: EmbeddedSubtitleTrackInfo;
    trackOrdinal: number;
    outputDir?: string;
  }): Promise<{ ok: boolean; outputPath?: string; error?: string }>;
  readEmbeddedSubtitleText(payload: {
    filePath: string;
    track: EmbeddedSubtitleTrackInfo;
    trackOrdinal: number;
  }): Promise<{
    ok: boolean;
    content?: string;
    fileName?: string;
    format?: 'srt' | 'vtt' | 'ass';
    language?: string;
    error?: string;
  }>;
  discoverCompanionSubtitles(filePath: string): Promise<{
    external: DiscoveredSidecarSubtitle[];
    embedded: EmbeddedSubtitleTrackInfo[];
  }>;
  setVlcChapter(chapterIndex: number): Promise<{ ok: boolean }>;
  getAudioTracks(): Promise<NativeAudioTrackInfo[]>;
  setAudioTrack(trackId: number): Promise<{ ok: boolean }>;
  setAudioDelay(delaySec: number): Promise<{ ok: boolean }>;

  // Offline AI Subtitle Generator (whisper.cpp)
  getWhisperStatus(): Promise<WhisperRuntimeStatus>;
  downloadWhisperModel(modelId: WhisperModelId): Promise<{
    ok: boolean;
    error?: string;
    status?: WhisperRuntimeStatus;
  }>;
  deleteWhisperModel(modelId: WhisperModelId): Promise<{
    ok: boolean;
    status: WhisperRuntimeStatus;
  }>;
  startAiSubtitleJob(payload: {
    itemId: string;
    itemTitle: string;
    filePath: string;
    prefs: WhisperPreferences;
    batterySaverActive: boolean;
    isMediaPlaying: boolean;
  }): Promise<{ ok: boolean; jobId?: string; error?: string }>;
  pauseAiSubtitleJob(): Promise<{ ok: boolean }>;
  resumeAiSubtitleJob(): Promise<{ ok: boolean }>;
  cancelAiSubtitleJob(): Promise<{ ok: boolean }>;
  saveAiSubtitleSrt(payload: {
    mediaFilePath: string;
    cues: SubtitleCue[];
    languageLabel?: string;
  }): Promise<{ ok: boolean; outputPath?: string; error?: string }>;
  onAiSubtitleProgress(callback: (progress: WhisperJobProgress) => void): () => void;

  // Local media helpers
  findLocalCoverArt(folderPath: string, mediaBaseName: string): Promise<DesktopCoverResult | null>;
  getPathForFile(file: File): string | null;

  // Local LAN Offline Party Queue, Local Remote & Cast to TV
  lanGetStatus(): Promise<LanServerStatus>;
  lanConfigure(opts: { partyEnabled?: boolean; remoteEnabled?: boolean }): Promise<LanServerStatus>;
  lanRegeneratePin(): Promise<LanServerStatus>;
  lanUpdateCatalog(catalog: unknown[]): Promise<{ ok: boolean }>;
  lanUpdateRemoteState(state: unknown): Promise<{ ok: boolean }>;
  lanRemoveSuggestion(id: string): Promise<LanServerStatus>;
  lanMoveSuggestion(id: string, delta: -1 | 1): Promise<LanServerStatus>;
  onLanStatusChanged(callback: (status: LanServerStatus) => void): () => void;
  onLanRemoteCommand(callback: (cmd: LanRemoteCommand) => void): () => void;
  castDiscoverDevices(): Promise<{ devices: CastTvDevice[]; diagnosticNote: string }>;
  castStart(payload: {
    device: CastTvDevice;
    filePath: string;
    title: string;
    allowLanStream: boolean;
  }): Promise<{ ok: boolean; error?: string }>;
  castStop(): Promise<{ ok: boolean }>;
}

declare global {
  interface Window {
    luminaDesktop?: LuminaDesktopBridge;
  }
}
