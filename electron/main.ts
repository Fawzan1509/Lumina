import { app, BrowserWindow, dialog, ipcMain, nativeTheme, net, screen, session, shell } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { NativeLibVlcController, discoverNativeVlcRuntime } from './libvlcNative';
import { getNativeCoreStatus, scanMediaDirectoryNative } from './nativeCore';
import { OfflineAiSubtitleManager } from './aiSubtitles';
import {
  discoverLocalSidecarSubtitles,
  extractEmbeddedSubtitleTrack,
  inspectFileSubtitlesAndChapters,
  readEmbeddedSubtitleContent,
} from './embeddedSubtitles';
import { WindowsBatterySaverMonitor } from './powerMonitorWin';
import {
  LocalLanServer,
  type LanCatalogEntry,
  type LanRemoteState,
} from './lanServer';
import {
  LocalCastController,
  discoverLocalCastDevices,
  type CastTvDevice,
} from './lanCast';
import type { EmbeddedSubtitleTrackInfo, SubtitleCue, WhisperModelId, WhisperPreferences } from '../src/types/media';
import {
  PACKAGED_CSP_HEADER,
  assertValidIpcSender,
  isAllowedExternalUrl,
  isTrustedAppSenderUrl,
  validateFiniteRange,
  validateSafeIpcFilePath,
} from './security';

const IS_DEV = !app.isPackaged;
const RECOMMENDED_MIN_VLC_VERSION = '3.0.24';
const VLC_RELEASES_INDEX_URL = 'https://download.videolan.org/pub/videolan/vlc/';
const VLC_SECURITY_BULLETIN_URL = 'https://images.videolan.org/security/sb-vlc3024.html';
const VLC_DOWNLOAD_URL = 'https://www.videolan.org/vlc/download-windows.html';
const MAX_DISK_BACKUPS = 5;
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);
const PRIORITY_COVERS = ['cover', 'folder', 'poster', 'front', 'album', 'artwork', 'fanart'];

let mainWindow: BrowserWindow | null = null;
let lastWindowedBounds: Electron.Rectangle | null = null;
let savedNormalBounds: Electron.Rectangle | null = null;
let lastDisplayId: number | null = null;

const libvlcController = new NativeLibVlcController();
const aiSubtitleManager = new OfflineAiSubtitleManager();
const powerMonitorWin = new WindowsBatterySaverMonitor();
const lanServer = new LocalLanServer();
const lanCastController = new LocalCastController();

interface DesktopDisplaySnapshot {
  displayId: number;
  label: string;
  bounds: { x: number; y: number; width: number; height: number };
  scaleFactor: number;
  isPrimary: boolean;
  displayCount: number;
}

function getWindowDisplayInfo(win: BrowserWindow | null): DesktopDisplaySnapshot | null {
  if (!win || win.isDestroyed()) return null;
  try {
    const allDisplays = screen.getAllDisplays();
    const primary = screen.getPrimaryDisplay();
    const bounds = win.getBounds();
    const matched = screen.getDisplayMatching(bounds);
    const index = Math.max(
      0,
      allDisplays.findIndex((d) => d.id === matched.id)
    );
    const label =
      matched.label?.trim() ||
      `Display ${index + 1}${matched.id === primary.id ? ' (Primary)' : ''}`;

    return {
      displayId: matched.id,
      label,
      bounds: {
        x: matched.bounds.x,
        y: matched.bounds.y,
        width: matched.bounds.width,
        height: matched.bounds.height,
      },
      scaleFactor: matched.scaleFactor,
      isPrimary: matched.id === primary.id,
      displayCount: allDisplays.length,
    };
  } catch {
    return null;
  }
}

function updateWindowTitleBarColors(win: BrowserWindow): void {
  if (process.platform !== 'win32') return;
  const isDark = nativeTheme.shouldUseDarkColors;
  const isFs = win.isFullScreen();
  try {
    win.setTitleBarOverlay({
      color: isFs ? '#000000' : isDark ? '#16161A' : '#F5F5F7',
      symbolColor: isFs ? '#000000' : isDark ? '#F5F5F7' : '#1D1D1F',
      height: isFs ? 1 : 36,
    });
  } catch {
    // Older Windows builds may ignore dynamic titleBarOverlay updates
  }
}

function emitDisplayIfChanged(win: BrowserWindow): void {
  const info = getWindowDisplayInfo(win);
  if (!info || info.displayId === lastDisplayId) return;
  lastDisplayId = info.displayId;
  if (!win.isDestroyed()) {
    win.webContents.send('lumina:display-changed', info);
  }
}

function getBackupsDir(): string {
  return path.join(app.getPath('userData'), 'backups');
}

function parseVersionTuple(raw?: string | null): [number, number, number] | null {
  if (!raw) return null;
  const m = raw.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return null;
  return [Number(m[1]) || 0, Number(m[2]) || 0, Number(m[3] ?? 0) || 0];
}

function compareVersionTuples(
  a: [number, number, number] | null,
  b: [number, number, number] | null
): number | null {
  if (!a || !b) return null;
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

function extractLatestVlcVersionFromHtml(html: string): string | null {
  const matches = html.matchAll(/href=["'](\d+\.\d+\.\d+)\/?["']/gi);
  let best: [number, number, number] | null = null;
  for (const m of matches) {
    const tuple = parseVersionTuple(m[1]);
    if (!tuple || tuple[0] >= 4) continue;
    if (!best || compareVersionTuples(tuple, best) === 1) {
      best = tuple;
    }
  }
  return best ? `${best[0]}.${best[1]}.${best[2]}` : null;
}

function handleSecure<Args extends unknown[], Result>(
  channel: string,
  handler: (event: Electron.IpcMainInvokeEvent, ...args: Args) => Promise<Result> | Result
): void {
  ipcMain.handle(channel, (event, ...args) => {
    assertValidIpcSender(event.senderFrame, IS_DEV);
    return handler(event, ...(args as Args));
  });
}

function createWindow(): void {
  const isDark = nativeTheme.shouldUseDarkColors;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 820,
    minHeight: 580,
    backgroundColor: isDark ? '#111114' : '#FFFFFF',
    title: 'Lumina Media Player',
    autoHideMenuBar: true,
    ...(process.platform === 'win32'
      ? {
          titleBarStyle: 'hidden' as const,
          titleBarOverlay: {
            color: isDark ? '#16161A' : '#F5F5F7',
            symbolColor: isDark ? '#F5F5F7' : '#1D1D1F',
            height: 36,
          },
        }
      : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isTrustedAppSenderUrl(targetUrl, IS_DEV)) {
      event.preventDefault();
    }
  });

  if (IS_DEV) {
    void mainWindow.loadURL('http://127.0.0.1:3000');
  } else {
    const indexHtml = path.join(app.getAppPath(), 'dist', 'index.html');
    void mainWindow.loadFile(indexHtml);
  }

  // Track Window Fullscreen state and update Windows frame/titlebar cleanly
  mainWindow.on('enter-full-screen', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.setMenuBarVisibility(false);
    updateWindowTitleBarColors(mainWindow);
    mainWindow.webContents.send('lumina:fullscreen-changed', {
      fullscreen: true,
      display: getWindowDisplayInfo(mainWindow),
    });
  });

  mainWindow.on('leave-full-screen', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    updateWindowTitleBarColors(mainWindow);
    if (lastWindowedBounds) {
      try {
        mainWindow.setBounds(lastWindowedBounds);
      } catch {
        // Ignore if monitor layout changed while fullscreen
      }
      lastWindowedBounds = null;
    }
    mainWindow.webContents.send('lumina:fullscreen-changed', {
      fullscreen: false,
      display: getWindowDisplayInfo(mainWindow),
    });
  });

  // Track multi-monitor movement so fullscreen always applies to Lumina's current display
  mainWindow.on('moved', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      emitDisplayIfChanged(mainWindow);
    }
  });

  mainWindow.on('move', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      emitDisplayIfChanged(mainWindow);
    }
  });

  nativeTheme.on('updated', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    updateWindowTitleBarColors(mainWindow);
    mainWindow.webContents.send('lumina:native-theme-changed', nativeTheme.shouldUseDarkColors);
  });

  // Wire libVLC status & Windows battery saver updates cleanly to renderer
  libvlcController.setStatusEmitter((status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('lumina:libvlc-status', status);
    }
  });

  powerMonitorWin.start((powerStatus) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('lumina:power-status-changed', powerStatus);
    }
  });

  aiSubtitleManager.setProgressEmitter((progress) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('lumina:ai-subtitle-progress', progress);
    }
  });
}

// Platform & Runtime Info
handleSecure('lumina:get-platform-info', async () => {
  return {
    isElectron: true,
    appVersion: app.getVersion(),
    arch: process.arch,
    platform: process.platform,
    osVersion: os.release(),
    vlcRuntime: libvlcController.getRuntimeInfo(),
    nativeCore: getNativeCoreStatus(),
    shouldUseDarkColors: nativeTheme.shouldUseDarkColors,
    powerStatus: powerMonitorWin.getStatus(),
    display: getWindowDisplayInfo(mainWindow),
  };
});

// Theme Source
handleSecure(
  'lumina:set-theme-source',
  (_event, theme: 'light' | 'dark' | 'system') => {
    if (theme === 'light' || theme === 'dark' || theme === 'system') {
      nativeTheme.themeSource = theme;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      updateWindowTitleBarColors(mainWindow);
    }
    return { shouldUseDarkColors: nativeTheme.shouldUseDarkColors };
  }
);

// Multi-Monitor Window Fullscreen (Electron BrowserWindow.setFullScreen)
handleSecure('lumina:set-fullscreen', (_event, flag: boolean) => {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return { fullscreen: false, display: null };
  }
  const wantFullscreen = Boolean(flag);
  const currentDisplay = getWindowDisplayInfo(mainWindow);

  if (wantFullscreen && !mainWindow.isFullScreen()) {
    lastWindowedBounds = mainWindow.getBounds();
    // Keep window anchored on its current display before entering fullscreen
    if (currentDisplay) {
      const b = mainWindow.getBounds();
      const clampedX = Math.max(
        currentDisplay.bounds.x,
        Math.min(b.x, currentDisplay.bounds.x + currentDisplay.bounds.width - 200)
      );
      const clampedY = Math.max(
        currentDisplay.bounds.y,
        Math.min(b.y, currentDisplay.bounds.y + currentDisplay.bounds.height - 200)
      );
      if (clampedX !== b.x || clampedY !== b.y) {
        mainWindow.setPosition(clampedX, clampedY);
      }
    }
    mainWindow.setFullScreen(true);
  } else if (!wantFullscreen && mainWindow.isFullScreen()) {
    mainWindow.setFullScreen(false);
  }

  return {
    fullscreen: mainWindow.isFullScreen(),
    display: getWindowDisplayInfo(mainWindow),
  };
});

handleSecure('lumina:is-fullscreen', () => {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return { fullscreen: false, display: null };
  }
  return {
    fullscreen: mainWindow.isFullScreen(),
    display: getWindowDisplayInfo(mainWindow),
  };
});

handleSecure('lumina:get-display-info', () => {
  return getWindowDisplayInfo(mainWindow);
});

// Windows Battery Saver / Power Status
handleSecure('lumina:get-power-status', () => {
  return powerMonitorWin.getStatus();
});

// Native libVLC Runtime Discovery & First-Run Setup Folder Picker
handleSecure('lumina:get-vlc-runtime', (_event, customDir?: string) => {
  return libvlcController.getRuntimeInfo(customDir);
});

handleSecure('lumina:select-vlc-runtime-folder', async () => {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return { canceled: true };
  }
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select VLC Runtime Folder (containing libvlc.dll and plugins)',
    properties: ['openDirectory'],
  });
  if (result.canceled || !result.filePaths[0]) {
    return { canceled: true };
  }
  const folderPath = result.filePaths[0];
  const runtimeInfo = libvlcController.getRuntimeInfo(folderPath);
  return { canceled: false, folderPath, runtimeInfo };
});

// Native libVLC Playback Controls
handleSecure(
  'lumina:libvlc-load',
  async (
    _event,
    payload: {
      filePath: string;
      startPositionSec?: number;
      autoplay?: boolean;
      hardwareAcceleration?: boolean;
      batterySaving?: boolean;
    }
  ) => libvlcController.load(payload)
);

handleSecure('lumina:libvlc-play', () => libvlcController.play());
handleSecure('lumina:libvlc-pause', () => libvlcController.pause());
handleSecure('lumina:libvlc-stop', () => libvlcController.stop());
handleSecure('lumina:libvlc-seek', (_event, pos: number) =>
  libvlcController.seek(validateFiniteRange(pos, 0, 86400 * 7, 'seek'))
);
handleSecure('lumina:libvlc-set-volume', (_event, vol: number) =>
  libvlcController.setVolume(validateFiniteRange(vol, 0, 2, 'volume'))
);
handleSecure('lumina:libvlc-set-muted', (_event, muted: boolean) =>
  libvlcController.setMuted(Boolean(muted))
);
handleSecure('lumina:libvlc-set-rate', (_event, rate: number) =>
  libvlcController.setRate(validateFiniteRange(rate, 0.25, 4, 'rate'))
);
handleSecure('lumina:libvlc-set-pitch-preservation', (_event, enabled: boolean) =>
  libvlcController.setPitchPreservation(Boolean(enabled))
);
handleSecure('lumina:libvlc-set-subtitle-delay', (_event, delaySec: number) =>
  libvlcController.setSubtitleDelay(validateFiniteRange(delaySec, -60, 60, 'subtitleDelay'))
);
handleSecure('lumina:libvlc-add-subtitle', (_event, filePath: string) => {
  const checked = validateSafeIpcFilePath(filePath);
  if (!checked.ok) return { ok: false, error: checked.error };
  return libvlcController.addSubtitle(checked.value);
});
handleSecure(
  'lumina:libvlc-set-power-profile',
  (
    _event,
    payload: {
      batterySaving: boolean;
      hardwareAcceleration: boolean;
      statusIntervalMs: number;
      maxFps: number;
    }
  ) => libvlcController.setPowerProfile(payload)
);
handleSecure(
  'lumina:get-direct-media-url',
  async (_event, filePath: string) => {
    const checked = validateSafeIpcFilePath(filePath);
    if (!checked.ok) return { ok: false, error: checked.error };
    return libvlcController.getDirectMediaUrl(checked.value);
  }
);
handleSecure(
  'lumina:libvlc-resize-surface',
  (_event, payload: { width?: number; height?: number }) =>
    libvlcController.setSurfaceSize(Number(payload?.width) || 1600, Number(payload?.height) || 900)
);
handleSecure('lumina:libvlc-pull-frame', (_event, lastSeq: number) =>
  libvlcController.pullNativeVideoFrame(Number(lastSeq) || 0)
);
handleSecure('lumina:native-scan-dir', (_event, folderPath: string, maxFiles?: number) => {
  if (typeof folderPath !== 'string' || !folderPath.trim()) return null;
  const resolved = path.resolve(folderPath.trim());
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) return null;
  return scanMediaDirectoryNative(resolved, Number(maxFiles) || 25000);
});

// Safe local cover art lookup confined to resolved directory
handleSecure(
  'lumina:find-local-cover-art',
  async (_event, folderPath: string, mediaBaseName: string) => {
    if (typeof folderPath !== 'string' || !folderPath.trim()) return null;
    const resolvedDir = path.resolve(folderPath);
    if (!fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory()) {
      return null;
    }

    const entries = await fs.promises.readdir(resolvedDir, { withFileTypes: true });
    const images = entries
      .filter((e) => e.isFile() && IMAGE_EXTS.has(path.extname(e.name).toLowerCase()))
      .map((e) => e.name);

    if (images.length === 0) return null;

    const cleanMedia = (mediaBaseName || '').toLowerCase();
    const match =
      images.find((n) => path.parse(n).name.toLowerCase() === cleanMedia) ||
      images.find((n) => PRIORITY_COVERS.includes(path.parse(n).name.toLowerCase())) ||
      images[0];

    const fullPath = path.resolve(resolvedDir, match);
    if (!fullPath.startsWith(resolvedDir + path.sep)) return null;

    return {
      fileName: match,
      fileUrl: pathToFileURL(fullPath).href,
    };
  }
);

// Update checker (Lumina + VideoLAN VLC mirror over HTTPS)
handleSecure('lumina:check-updates', async (_event, customDir?: string) => {
  const runtimeInfo = libvlcController.getRuntimeInfo(customDir);
  const currentTuple = parseVersionTuple(runtimeInfo.version);
  const currentNorm = currentTuple
    ? `${currentTuple[0]}.${currentTuple[1]}.${currentTuple[2]}`
    : runtimeInfo.version;

  let online = false;
  let latestVlcVersion: string | null = null;
  let fetchError: string | undefined;

  try {
    const response = await net.fetch(VLC_RELEASES_INDEX_URL, {
      method: 'GET',
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) {
      const html = await response.text();
      latestVlcVersion = extractLatestVlcVersionFromHtml(html);
      online = true;
    } else {
      fetchError = `VideoLAN update server returned HTTP ${response.status}.`;
    }
  } catch (err) {
    fetchError = err instanceof Error ? err.message : 'Unable to reach VideoLAN update mirror.';
  }

  const minTuple = parseVersionTuple(RECOMMENDED_MIN_VLC_VERSION);
  const latestTuple = parseVersionTuple(latestVlcVersion ?? RECOMMENDED_MIN_VLC_VERSION);
  const cmpMin = compareVersionTuples(currentTuple, minTuple);
  const cmpLatest = compareVersionTuples(currentTuple, latestTuple);

  const vlcSecurityAdvisory = Boolean(runtimeInfo.available && cmpMin !== null && cmpMin < 0);
  const vlcUpdateAvailable = Boolean(
    runtimeInfo.available && ((cmpLatest !== null && cmpLatest < 0) || vlcSecurityAdvisory)
  );

  let summary = '';
  if (!runtimeInfo.available) {
    summary = `Lumina v${app.getVersion()}. No active VLC runtime found; install VLC ${RECOMMENDED_MIN_VLC_VERSION}+ or select a runtime folder.`;
  } else if (vlcSecurityAdvisory) {
    summary = `Security advisory: Active VLC ${currentNorm} is older than ${RECOMMENDED_MIN_VLC_VERSION} (see sb-vlc3024). Refresh runtime.`;
  } else if (vlcUpdateAvailable && latestVlcVersion) {
    summary = `VLC ${latestVlcVersion} is available (currently using ${currentNorm}). Lumina is v${app.getVersion()}.`;
  } else if (!online) {
    summary = `Offline mode: Lumina v${app.getVersion()} and VLC ${currentNorm ?? 'ready'} satisfy security baseline ${RECOMMENDED_MIN_VLC_VERSION}.`;
  } else {
    summary = `Up to date: Lumina v${app.getVersion()} and VLC ${currentNorm ?? 'ready'} (VideoLAN latest ${latestVlcVersion ?? RECOMMENDED_MIN_VLC_VERSION}).`;
  }

  return {
    checkedAt: Date.now(),
    appVersion: app.getVersion(),
    latestAppVersion: app.getVersion(),
    appUpdateAvailable: false,
    vlcCurrentVersion: currentNorm,
    vlcRuntimeSource: runtimeInfo.source,
    vlcRecommendedMinVersion: RECOMMENDED_MIN_VLC_VERSION,
    vlcLatestVersion: latestVlcVersion ?? (online ? RECOMMENDED_MIN_VLC_VERSION : null),
    vlcUpdateAvailable,
    vlcSecurityAdvisory,
    vlcSecurityBulletinUrl: VLC_SECURITY_BULLETIN_URL,
    vlcDownloadUrl: VLC_DOWNLOAD_URL,
    online,
    summary,
    error: fetchError,
  };
});

// Safe trusted external documentation opener
handleSecure('lumina:open-trusted-doc', async (_event, url: string) => {
  if (!isAllowedExternalUrl(url)) {
    return { ok: false, error: 'Blocked untrusted external URL.' };
  }
  await shell.openExternal(url);
  return { ok: true };
});

// Refresh Lumina's bundled VLC runtime copy inside UAC-free userData from an installed or chosen VLC directory
handleSecure('lumina:refresh-vlc-runtime', async (_event, sourceDir?: string) => {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return { ok: false, canceled: true };
  }

  let candidateDir = typeof sourceDir === 'string' && sourceDir.trim() ? sourceDir.trim() : '';
  if (!candidateDir) {
    const installedDir = path.join(process.env['ProgramFiles'] || 'C:\\Program Files', 'VideoLAN', 'VLC');
    if (fs.existsSync(path.join(installedDir, 'libvlc.dll'))) {
      candidateDir = installedDir;
    } else {
      const picked = await dialog.showOpenDialog(mainWindow, {
        title: 'Choose Updated VLC 64-bit Folder (containing libvlc.dll and plugins)',
        properties: ['openDirectory'],
      });
      if (picked.canceled || !picked.filePaths[0]) {
        return { ok: false, canceled: true };
      }
      candidateDir = picked.filePaths[0];
    }
  }

  const probe = discoverNativeVlcRuntime(candidateDir);
  if (!probe.available || !probe.runtimeDir || !probe.libvlcPath || !probe.pluginsDir) {
    return {
      ok: false,
      error: 'Selected folder does not contain libvlc.dll, libvlccore.dll, and a plugins folder.',
    };
  }

  const targetDir = path.join(app.getPath('userData'), 'vlc-runtime');
  await fs.promises.rm(targetDir, { recursive: true, force: true });
  await fs.promises.mkdir(targetDir, { recursive: true });

  for (const dll of ['libvlc.dll', 'libvlccore.dll', 'COPYING.txt', 'AUTHORS.txt', 'THANKS.txt']) {
    const srcFile = path.join(probe.runtimeDir, dll);
    if (fs.existsSync(srcFile)) {
      await fs.promises.copyFile(srcFile, path.join(targetDir, dll));
    }
  }
  await fs.promises.cp(probe.pluginsDir, path.join(targetDir, 'plugins'), {
    recursive: true,
    force: true,
  });

  const refreshedInfo = libvlcController.getRuntimeInfo();
  return {
    ok: refreshedInfo.available,
    runtimeInfo: refreshedInfo,
    message: refreshedInfo.available
      ? `Refreshed Lumina VLC runtime (${refreshedInfo.version ?? 'updated'}) in user profile.`
      : 'Copied VLC runtime, restart playback to load new binaries.',
  };
});

// Automatic rotating desktop backups inside %APPDATA%/Lumina Media Player/backups
handleSecure('lumina:save-auto-backup', async (_event, payload: Record<string, unknown>) => {
  if (!payload || typeof payload !== 'object' || payload['schemaVersion'] !== 2) {
    return { ok: false, error: 'Invalid backup payload.' };
  }
  const dir = getBackupsDir();
  await fs.promises.mkdir(dir, { recursive: true });
  const createdAt = typeof payload['createdAt'] === 'number' ? payload['createdAt'] : Date.now();
  const fileName = `lumina-backup-${createdAt}.json`;
  const targetFile = path.join(dir, fileName);
  await fs.promises.writeFile(targetFile, JSON.stringify(payload, null, 2), 'utf8');

  const files = (await fs.promises.readdir(dir))
    .filter((f) => f.startsWith('lumina-backup-') && f.endsWith('.json'))
    .sort()
    .reverse();

  for (const stale of files.slice(MAX_DISK_BACKUPS)) {
    await fs.promises.rm(path.join(dir, stale), { force: true });
  }

  return { ok: true, fileName };
});

handleSecure('lumina:list-auto-backups', async () => {
  const dir = getBackupsDir();
  if (!fs.existsSync(dir)) return [];
  const files = (await fs.promises.readdir(dir))
    .filter((f) => f.startsWith('lumina-backup-') && f.endsWith('.json'))
    .sort()
    .reverse()
    .slice(0, MAX_DISK_BACKUPS);

  const metas = [];
  for (const fileName of files) {
    try {
      const raw = await fs.promises.readFile(path.join(dir, fileName), 'utf8');
      const parsed = JSON.parse(raw) as {
        createdAt?: number;
        reason?: string;
        library?: Array<{ resumePositionSec?: number; lastPlayedAt?: number }>;
        playlists?: unknown[];
        folders?: unknown[];
      };
      const lib = Array.isArray(parsed.library) ? parsed.library : [];
      metas.push({
        id: fileName.replace('.json', ''),
        createdAt: parsed.createdAt ?? 0,
        reason: parsed.reason ?? 'Automatic backup',
        itemCount: lib.length,
        playlistCount: Array.isArray(parsed.playlists) ? parsed.playlists.length : 0,
        folderCount: Array.isArray(parsed.folders) ? parsed.folders.length : 0,
        resumeTrackedCount: lib.filter(
          (i) => (i.resumePositionSec ?? 0) > 0 || Boolean(i.lastPlayedAt)
        ).length,
        source: 'desktop' as const,
        fileName,
      });
    } catch {
      // Skip malformed backup file
    }
  }
  return metas;
});

handleSecure('lumina:load-auto-backup', async (_event, fileName: string) => {
  if (
    typeof fileName !== 'string' ||
    !/^lumina-backup-\d+\.json$/.test(fileName)
  ) {
    return null;
  }
  const target = path.resolve(getBackupsDir(), fileName);
  if (!target.startsWith(getBackupsDir() + path.sep) || !fs.existsSync(target)) {
    return null;
  }
  const raw = await fs.promises.readFile(target, 'utf8');
  return JSON.parse(raw) as unknown;
});

// Compact always-on-top Mini Player & Picture-in-Picture floating modes
function applyCompactFloatingMode(enabled: boolean, width: number, height: number): boolean {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (enabled) {
    if (!savedNormalBounds && !mainWindow.isFullScreen()) {
      savedNormalBounds = mainWindow.getBounds();
    }
    if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    mainWindow.setResizable(true);
    mainWindow.setMinimumSize(320, 180);
    mainWindow.setAlwaysOnTop(true, 'floating');
    const disp = screen.getDisplayMatching(mainWindow.getBounds());
    const x = disp.workArea.x + disp.workArea.width - width - 24;
    const y = disp.workArea.y + disp.workArea.height - height - 24;
    mainWindow.setBounds({ x: Math.max(disp.workArea.x, x), y: Math.max(disp.workArea.y, y), width, height });
    return true;
  }
  mainWindow.setAlwaysOnTop(false);
  mainWindow.setMinimumSize(820, 580);
  if (savedNormalBounds) {
    try {
      mainWindow.setBounds(savedNormalBounds);
    } catch {
      mainWindow.setSize(1280, 820);
    }
    savedNormalBounds = null;
  } else {
    mainWindow.setSize(1280, 820);
  }
  return false;
}

handleSecure('lumina:set-mini-player', (_event, enabled: boolean) => {
  const active = applyCompactFloatingMode(Boolean(enabled), 400, 290);
  return { ok: true, miniMode: active };
});

handleSecure('lumina:set-pip-mode', (_event, enabled: boolean) => {
  const active = applyCompactFloatingMode(Boolean(enabled), 480, 276);
  return { ok: true, pipMode: active };
});

handleSecure('lumina:select-directory', async (_event, title?: string) => {
  if (!mainWindow || mainWindow.isDestroyed()) return { canceled: true };
  const res = await dialog.showOpenDialog(mainWindow, {
    title: title || 'Select Folder',
    properties: ['openDirectory'],
  });
  if (res.canceled || !res.filePaths[0]) return { canceled: true };
  return { canceled: false, dirPath: res.filePaths[0] };
});

handleSecure('lumina:select-media-file', async (_event, title?: string) => {
  if (!mainWindow || mainWindow.isDestroyed()) return { canceled: true };
  const res = await dialog.showOpenDialog(mainWindow, {
    title: title || 'Locate Moved Media File',
    properties: ['openFile'],
  });
  if (res.canceled || !res.filePaths[0]) return { canceled: true };
  return { canceled: false, filePath: res.filePaths[0] };
});

handleSecure('lumina:check-files-exist', (_event, pathsList: string[]) => {
  const result: Record<string, boolean> = {};
  if (!Array.isArray(pathsList)) return result;
  for (const p of pathsList.slice(0, 500)) {
    if (typeof p === 'string' && p.trim()) {
      result[p] = fs.existsSync(p);
    }
  }
  return result;
});

// Embedded subtitle detection, live SPU switching, chapter jump & lossless extraction
handleSecure('lumina:inspect-embedded-subtitles', async (_event, filePath: string) => {
  const checked = validateSafeIpcFilePath(filePath);
  if (!checked.ok) return { subtitles: [], chapters: [], error: checked.error };
  const vlcTracks = libvlcController.getSpuTracks();
  return inspectFileSubtitlesAndChapters(checked.value, vlcTracks);
});

handleSecure('lumina:select-embedded-subtitle', (_event, trackId: number) => {
  const safeId = Math.round(validateFiniteRange(trackId, -1, 1024, 'trackId'));
  return libvlcController.setEmbeddedSubtitleTrack(safeId);
});

handleSecure('lumina:set-vlc-chapter', (_event, chapterIndex: number) => {
  const safeIdx = Math.round(validateFiniteRange(chapterIndex, 0, 10000, 'chapterIndex'));
  return libvlcController.setChapter(safeIdx);
});
handleSecure('lumina:get-audio-tracks', () => libvlcController.getAudioTracks());
handleSecure('lumina:set-audio-track', (_event, trackId: number) => {
  const safeId = Math.round(validateFiniteRange(trackId, -1, 1024, 'trackId'));
  return libvlcController.setAudioTrack(safeId);
});
handleSecure('lumina:set-audio-delay', (_event, delaySec: number) => {
  return libvlcController.setAudioDelay(validateFiniteRange(delaySec, -15, 15, 'audioDelay'));
});

handleSecure(
  'lumina:extract-embedded-subtitle',
  async (
    _event,
    payload: {
      filePath: string;
      track: EmbeddedSubtitleTrackInfo;
      trackOrdinal: number;
      outputDir?: string;
    }
  ) => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { ok: false, error: 'Window unavailable.' };
    }
    const checkedIn = validateSafeIpcFilePath(payload?.filePath);
    if (!checkedIn.ok) return { ok: false, error: checkedIn.error };
    let outDir = payload.outputDir;
    if (outDir !== undefined) {
      const checkedOut = validateSafeIpcFilePath(outDir);
      if (!checkedOut.ok) return { ok: false, error: checkedOut.error };
      outDir = checkedOut.value;
    } else {
      const picked = await dialog.showOpenDialog(mainWindow, {
        title: 'Choose Folder to Export Extracted Subtitle',
        defaultPath: path.dirname(checkedIn.value),
        properties: ['openDirectory'],
      });
      if (picked.canceled || !picked.filePaths[0]) {
        return { ok: false, error: 'Export cancelled by user.' };
      }
      outDir = picked.filePaths[0];
    }
    return extractEmbeddedSubtitleTrack({
      filePath: checkedIn.value,
      track: payload.track,
      trackOrdinal: Math.round(validateFiniteRange(payload.trackOrdinal ?? 0, 0, 256, 'trackOrdinal')),
      outputDir: outDir,
    });
  }
);

handleSecure(
  'lumina:read-embedded-subtitle-text',
  async (
    _event,
    payload: {
      filePath: string;
      track: EmbeddedSubtitleTrackInfo;
      trackOrdinal: number;
    }
  ) => {
    const checkedIn = validateSafeIpcFilePath(payload?.filePath);
    if (!checkedIn.ok) return { ok: false, error: checkedIn.error };
    return readEmbeddedSubtitleContent({
      filePath: checkedIn.value,
      track: payload.track,
      trackOrdinal: Math.round(validateFiniteRange(payload.trackOrdinal ?? 0, 0, 256, 'trackOrdinal')),
    });
  }
);

handleSecure('lumina:discover-companion-subtitles', async (_event, filePath: string) => {
  const checkedIn = validateSafeIpcFilePath(filePath);
  if (!checkedIn.ok) return { external: [], embedded: [] };
  const [external, inspected] = await Promise.all([
    discoverLocalSidecarSubtitles(checkedIn.value),
    inspectFileSubtitlesAndChapters(checkedIn.value, libvlcController.getSpuTracks()),
  ]);
  return {
    external,
    embedded: inspected.subtitles,
  };
});

// Offline Local AI Subtitles (whisper.cpp)
handleSecure('lumina:ai-sub-status', () => aiSubtitleManager.getStatus());
handleSecure('lumina:ai-sub-download-model', (_event, modelId: WhisperModelId) =>
  aiSubtitleManager.downloadModel(modelId)
);
handleSecure('lumina:ai-sub-delete-model', (_event, modelId: WhisperModelId) =>
  aiSubtitleManager.deleteModel(modelId)
);
handleSecure(
  'lumina:ai-sub-start',
  (
    _event,
    payload: {
      itemId: string;
      itemTitle: string;
      filePath: string;
      prefs: WhisperPreferences;
      batterySaverActive: boolean;
      isMediaPlaying: boolean;
    }
  ) => aiSubtitleManager.startJob(payload)
);
handleSecure('lumina:ai-sub-pause', () => {
  aiSubtitleManager.pauseActiveJob();
  return { ok: true };
});
handleSecure('lumina:ai-sub-resume', () => {
  aiSubtitleManager.resumeActiveJob();
  return { ok: true };
});
handleSecure('lumina:ai-sub-cancel', () => {
  aiSubtitleManager.cancelActiveJob();
  return { ok: true };
});
handleSecure(
  'lumina:ai-sub-save-srt',
  (_event, payload: { mediaFilePath: string; cues: SubtitleCue[]; languageLabel?: string }) =>
    aiSubtitleManager.saveReviewedSrtNextToMedia(payload)
);

// Local LAN Offline Party Queue, Local Remote Control & Cast to TV
handleSecure('lumina:lan-get-status', () => lanServer.getStatus());
handleSecure(
  'lumina:lan-configure',
  (_event, opts: { partyEnabled?: boolean; remoteEnabled?: boolean }) =>
    lanServer.configure(opts || {})
);
handleSecure('lumina:lan-regenerate-pin', () => lanServer.regeneratePairingCode());
handleSecure('lumina:lan-update-catalog', (_event, catalog: LanCatalogEntry[]) => {
  if (Array.isArray(catalog)) lanServer.updateCatalog(catalog);
  return { ok: true };
});
handleSecure('lumina:lan-update-remote-state', (_event, state: LanRemoteState) => {
  if (state && typeof state === 'object') lanServer.updateRemoteState(state);
  return { ok: true };
});
handleSecure('lumina:lan-remove-suggestion', (_event, id: string) =>
  lanServer.removeSuggestion(String(id || ''))
);
handleSecure('lumina:lan-move-suggestion', (_event, payload: { id: string; delta: -1 | 1 }) =>
  lanServer.moveSuggestion(String(payload?.id || ''), payload?.delta === -1 ? -1 : 1)
);
handleSecure('lumina:cast-discover', () => discoverLocalCastDevices(2000));
handleSecure(
  'lumina:cast-start',
  (_event, payload: { device: CastTvDevice; filePath: string; title: string; allowLanStream: boolean }) => {
    const checked = validateSafeIpcFilePath(payload?.filePath);
    if (!checked.ok) return { ok: false, error: checked.error };
    return lanCastController.startCasting({
      device: payload.device,
      filePath: checked.value,
      title: String(payload.title || 'Media'),
      allowLanStream: Boolean(payload.allowLanStream),
    });
  }
);
handleSecure('lumina:cast-stop', () => {
  lanCastController.stopCasting();
  return { ok: true };
});

app.whenReady().then(() => {
  lanServer.setCallbacks({
    onCommand: (cmd) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('lumina:lan-remote-command', cmd);
      }
    },
    onStatusChanged: (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('lumina:lan-status-changed', status);
      }
    },
  });
  if (!IS_DEV) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [PACKAGED_CSP_HEADER],
        },
      });
    });
  }
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  lanServer.stop();
  lanCastController.stopCasting();
  libvlcController.destroy();
  powerMonitorWin.destroy();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
