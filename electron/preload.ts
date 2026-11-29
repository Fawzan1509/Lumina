import { contextBridge, ipcRenderer, webUtils } from 'electron';

type ThemePreference = 'light' | 'dark' | 'system';

contextBridge.exposeInMainWorld('luminaDesktop', {
  getPlatformInfo: () => ipcRenderer.invoke('lumina:get-platform-info'),
  setThemeSource: (theme: ThemePreference) =>
    ipcRenderer.invoke('lumina:set-theme-source', theme),
  onNativeThemeChanged: (callback: (shouldUseDarkColors: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, isDark: boolean) => {
      callback(isDark);
    };
    ipcRenderer.on('lumina:native-theme-changed', listener);
    return () => {
      ipcRenderer.removeListener('lumina:native-theme-changed', listener);
    };
  },

  // Multi-monitor Window Fullscreen
  setFullscreen: (fullscreen: boolean) =>
    ipcRenderer.invoke('lumina:set-fullscreen', fullscreen),
  isFullscreen: () => ipcRenderer.invoke('lumina:is-fullscreen'),
  getDisplayInfo: () => ipcRenderer.invoke('lumina:get-display-info'),
  onFullscreenChanged: (
    callback: (payload: { fullscreen: boolean; display: unknown }) => void
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { fullscreen: boolean; display: unknown }
    ) => {
      callback(payload);
    };
    ipcRenderer.on('lumina:fullscreen-changed', listener);
    return () => {
      ipcRenderer.removeListener('lumina:fullscreen-changed', listener);
    };
  },
  onDisplayChanged: (callback: (display: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, display: unknown) => {
      callback(display);
    };
    ipcRenderer.on('lumina:display-changed', listener);
    return () => {
      ipcRenderer.removeListener('lumina:display-changed', listener);
    };
  },

  // Windows Battery Saver / Power status
  getPowerStatus: () => ipcRenderer.invoke('lumina:get-power-status'),
  onPowerStatusChanged: (callback: (status: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: unknown) => {
      callback(status);
    };
    ipcRenderer.on('lumina:power-status-changed', listener);
    return () => {
      ipcRenderer.removeListener('lumina:power-status-changed', listener);
    };
  },

  // Native embedded libVLC runtime & playback
  getVlcRuntimeInfo: (customDir?: string) =>
    ipcRenderer.invoke('lumina:get-vlc-runtime', customDir),
  selectVlcRuntimeFolder: () => ipcRenderer.invoke('lumina:select-vlc-runtime-folder'),
  libvlcLoad: (payload: unknown) => ipcRenderer.invoke('lumina:libvlc-load', payload),
  getDirectMediaUrl: (filePath: string) =>
    ipcRenderer.invoke('lumina:get-direct-media-url', filePath),
  libvlcPlay: () => ipcRenderer.invoke('lumina:libvlc-play'),
  libvlcPause: () => ipcRenderer.invoke('lumina:libvlc-pause'),
  libvlcStop: () => ipcRenderer.invoke('lumina:libvlc-stop'),
  libvlcSeek: (positionSec: number) => ipcRenderer.invoke('lumina:libvlc-seek', positionSec),
  libvlcSetVolume: (volume: number) => ipcRenderer.invoke('lumina:libvlc-set-volume', volume),
  libvlcSetMuted: (muted: boolean) => ipcRenderer.invoke('lumina:libvlc-set-muted', muted),
  libvlcSetRate: (rate: number) => ipcRenderer.invoke('lumina:libvlc-set-rate', rate),
  libvlcSetPitchPreservation: (enabled: boolean) =>
    ipcRenderer.invoke('lumina:libvlc-set-pitch-preservation', enabled),
  libvlcSetSubtitleDelay: (delaySec: number) =>
    ipcRenderer.invoke('lumina:libvlc-set-subtitle-delay', delaySec),
  libvlcAddSubtitle: (filePath: string) =>
    ipcRenderer.invoke('lumina:libvlc-add-subtitle', filePath),
  libvlcSetPowerProfile: (payload: unknown) =>
    ipcRenderer.invoke('lumina:libvlc-set-power-profile', payload),
  libvlcResizeSurface: (payload: { width: number; height: number }) =>
    ipcRenderer.invoke('lumina:libvlc-resize-surface', payload),
  libvlcPullFrame: (lastSeq: number) =>
    ipcRenderer.invoke('lumina:libvlc-pull-frame', lastSeq),
  nativeScanDir: (folderPath: string, maxFiles?: number) =>
    ipcRenderer.invoke('lumina:native-scan-dir', folderPath, maxFiles),
  onLibvlcFrame: (callback: (frame: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, frame: unknown) => {
      callback(frame);
    };
    ipcRenderer.on('lumina:libvlc-frame', listener);
    return () => {
      ipcRenderer.removeListener('lumina:libvlc-frame', listener);
    };
  },
  onLibvlcStatus: (callback: (status: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: unknown) => {
      callback(status);
    };
    ipcRenderer.on('lumina:libvlc-status', listener);
    return () => {
      ipcRenderer.removeListener('lumina:libvlc-status', listener);
    };
  },

  // Updates, runtime refresh & automatic disk backups
  checkForUpdates: (customDir?: string) => ipcRenderer.invoke('lumina:check-updates', customDir),
  openTrustedDoc: (url: string) => ipcRenderer.invoke('lumina:open-trusted-doc', url),
  refreshVlcRuntime: (sourceDir?: string) =>
    ipcRenderer.invoke('lumina:refresh-vlc-runtime', sourceDir),
  saveAutoBackup: (payload: unknown) => ipcRenderer.invoke('lumina:save-auto-backup', payload),
  listAutoBackups: () => ipcRenderer.invoke('lumina:list-auto-backups'),
  loadAutoBackup: (fileName: string) => ipcRenderer.invoke('lumina:load-auto-backup', fileName),

  // Mini Player & Picture-in-Picture compact floating window modes + File/Folder repair
  setMiniPlayerMode: (enabled: boolean) =>
    ipcRenderer.invoke('lumina:set-mini-player', enabled),
  setPipMode: (enabled: boolean) => ipcRenderer.invoke('lumina:set-pip-mode', enabled),
  selectDirectory: (title?: string) => ipcRenderer.invoke('lumina:select-directory', title),
  selectMediaFile: (title?: string) => ipcRenderer.invoke('lumina:select-media-file', title),
  checkFilesExist: (paths: string[]) => ipcRenderer.invoke('lumina:check-files-exist', paths),

  // Embedded subtitle detection, selection & lossless local extraction
  inspectEmbeddedSubtitles: (filePath: string) =>
    ipcRenderer.invoke('lumina:inspect-embedded-subtitles', filePath),
  selectEmbeddedSubtitle: (trackId: number) =>
    ipcRenderer.invoke('lumina:select-embedded-subtitle', trackId),
  extractEmbeddedSubtitle: (payload: { filePath: string; track: unknown; trackOrdinal: number; outputDir?: string }) =>
    ipcRenderer.invoke('lumina:extract-embedded-subtitle', payload),
  readEmbeddedSubtitleText: (payload: { filePath: string; track: unknown; trackOrdinal: number }) =>
    ipcRenderer.invoke('lumina:read-embedded-subtitle-text', payload),
  discoverCompanionSubtitles: (filePath: string) =>
    ipcRenderer.invoke('lumina:discover-companion-subtitles', filePath),
  setVlcChapter: (chapterIndex: number) =>
    ipcRenderer.invoke('lumina:set-vlc-chapter', chapterIndex),
  getAudioTracks: () => ipcRenderer.invoke('lumina:get-audio-tracks'),
  setAudioTrack: (trackId: number) => ipcRenderer.invoke('lumina:set-audio-track', trackId),
  setAudioDelay: (delaySec: number) => ipcRenderer.invoke('lumina:set-audio-delay', delaySec),

  // Offline Local AI Subtitles (whisper.cpp)
  getWhisperStatus: () => ipcRenderer.invoke('lumina:ai-sub-status'),
  downloadWhisperModel: (modelId: string) =>
    ipcRenderer.invoke('lumina:ai-sub-download-model', modelId),
  deleteWhisperModel: (modelId: string) =>
    ipcRenderer.invoke('lumina:ai-sub-delete-model', modelId),
  startAiSubtitleJob: (payload: unknown) => ipcRenderer.invoke('lumina:ai-sub-start', payload),
  pauseAiSubtitleJob: () => ipcRenderer.invoke('lumina:ai-sub-pause'),
  resumeAiSubtitleJob: () => ipcRenderer.invoke('lumina:ai-sub-resume'),
  cancelAiSubtitleJob: () => ipcRenderer.invoke('lumina:ai-sub-cancel'),
  saveAiSubtitleSrt: (payload: unknown) => ipcRenderer.invoke('lumina:ai-sub-save-srt', payload),
  onAiSubtitleProgress: (callback: (progress: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: unknown) => {
      callback(progress);
    };
    ipcRenderer.on('lumina:ai-subtitle-progress', listener);
    return () => {
      ipcRenderer.removeListener('lumina:ai-subtitle-progress', listener);
    };
  },

  // Local media helpers
  findLocalCoverArt: (folderPath: string, mediaBaseName: string) =>
    ipcRenderer.invoke('lumina:find-local-cover-art', folderPath, mediaBaseName),
  getPathForFile: (file: File) => {
    try {
      return webUtils.getPathForFile(file) || null;
    } catch {
      return null;
    }
  },

  // Local LAN Offline Party Queue, Local Remote & Cast to TV
  lanGetStatus: () => ipcRenderer.invoke('lumina:lan-get-status'),
  lanConfigure: (opts: { partyEnabled?: boolean; remoteEnabled?: boolean }) =>
    ipcRenderer.invoke('lumina:lan-configure', opts),
  lanRegeneratePin: () => ipcRenderer.invoke('lumina:lan-regenerate-pin'),
  lanUpdateCatalog: (catalog: unknown[]) =>
    ipcRenderer.invoke('lumina:lan-update-catalog', catalog),
  lanUpdateRemoteState: (state: unknown) =>
    ipcRenderer.invoke('lumina:lan-update-remote-state', state),
  lanRemoveSuggestion: (id: string) =>
    ipcRenderer.invoke('lumina:lan-remove-suggestion', id),
  lanMoveSuggestion: (id: string, delta: -1 | 1) =>
    ipcRenderer.invoke('lumina:lan-move-suggestion', { id, delta }),
  onLanStatusChanged: (callback: (status: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: unknown) => callback(status);
    ipcRenderer.on('lumina:lan-status-changed', listener);
    return () => ipcRenderer.removeListener('lumina:lan-status-changed', listener);
  },
  onLanRemoteCommand: (callback: (cmd: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, cmd: unknown) => callback(cmd);
    ipcRenderer.on('lumina:lan-remote-command', listener);
    return () => ipcRenderer.removeListener('lumina:lan-remote-command', listener);
  },
  castDiscoverDevices: () => ipcRenderer.invoke('lumina:cast-discover'),
  castStart: (payload: unknown) => ipcRenderer.invoke('lumina:cast-start', payload),
  castStop: () => ipcRenderer.invoke('lumina:cast-stop'),
});
