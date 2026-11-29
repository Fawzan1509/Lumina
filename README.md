# Lumina Media Player (Windows Desktop App)

Lumina is a calm, local-first Windows desktop media player built with **Electron + React + TypeScript** and powered by **embedded native `libVLC`** (loaded dynamically in-process via `koffi`).

- **Format support**: Plays the formats supported by the bundled or installed VLC runtime — including common containers and codecs such as **MKV, MP4, AVI, MOV, WebM, FLAC, MP3, WAV, AAC, M4A, OGG, and Opus** — directly inside Lumina's own player window without opening a separate VLC window.
- **Optional fallback**: Includes an optional **Embedded Browser Fallback (Limited Formats)** for MP4, WebM, MP3, FLAC, and WAV when no VLC runtime is installed yet.
- **Local-only**: Media files are never uploaded, copied, moved, or deleted when organizing folders, playlists, or removing items from the library.

---

## Key Features

### 1. Primary Embedded Native `libVLC` Playback
- Dynamically loads `libvlc.dll` + `plugins/` in-process inside Electron (`electron/libvlcNative.ts`) via `koffi` — zero separate VLC window during normal playback.
- Video streams render inside Lumina's player viewport so **Video Transparency**, **Ambient-Light surround glow**, **Fill Screen / Aspect Ratio / Crop / Zoom**, **Picture Adjustments**, **SRT/VTT Subtitles + delay**, **5-Band Audio EQ**, **Volume Boost (up to 200%)**, **Resume Position**, and **Up Next Queue** all work cohesively.
- **Embedded Artwork & Header Inspection**: Automatically extracts embedded cover art and tags from local **MP3 (ID3v2 APIC)** and **FLAC (METADATA_BLOCK_PICTURE)** files, and inspects binary container headers (`MKV`, `AVI`, `MP4`, `MOV`, `WebM`, `FLAC`, `MP3`, `WAV`, `OGG`, `Opus`) for the **Media Compatibility** screen.

### 2. Battery-Saving Mode & Follow Windows Battery Saver
- Accessible directly from the **Now Playing bar**, **Video Player top bar**, and **Preferences → Playback & Power**.
- Supports **Manual (`Off` / `On`)** and **Follow Windows battery saver** (`electron/powerMonitorWin.ts` reads Win32 `GetSystemPowerStatus` `SystemStatusFlag` + Electron `powerMonitor` events):
  - When Windows Battery Saver / Energy Saver turns **ON**, Lumina activates battery-saving playback automatically.
  - When Windows Battery Saver turns **OFF**, Lumina restores your previous baseline preference (unless you chose Manual).
- **Clear status indicators**: `Off`, `On`, or `Following Windows battery saver`.
- **Concrete power-saving tradeoffs when active** (without breaking playback, subtitles, resume position, playlists, queue, or audio artwork):
  - **Hardware-accelerated decoding preferred** (`D3D11VA` / `DXVA2` in `libVLC`, GPU decode in Chromium) to minimize CPU wakeups.
  - **Ambient-light sampling suspended**: eliminates ~7 FPS `16×9` canvas pixel readbacks and backdrop blending.
  - **Live audio visualizer stopped**: eliminates the 120ms Web Audio `AnalyserNode` polling timer while keeping audio playback and EQ active.
  - **UI animations reduced**: applies `html[data-battery-saving="true"]` to disable nonessential CSS transitions/transforms.
  - **Playback status sync throttled**: slows status updates from `250ms` to `1000ms` while playing, and halts all timers completely when paused or idle (and suspends idle Web Audio `AudioContext`).
  - **Background metadata worker deferred**: postpones automatic library metadata re-scans until battery saving turns off (manual scans still run on demand).

### 3. Proper Fullscreen Modes & Multi-Monitor Support
Configure under **Preferences → Video → Fullscreen Mode** (persisted locally):
- **Player fullscreen**: Expands the video stage inside Lumina (`requestFullscreen()`).
- **Window fullscreen**: Uses Electron `BrowserWindow.setFullScreen(true)` to remove the Windows titlebar/frame and fill Lumina's current display.
- **Ask every time**: Opens a lightweight chooser dialog inside the video player so you can pick **Player Fullscreen** or **Window Fullscreen** (with an optional "Remember my choice" toggle).
- **Multi-monitor support**: Electron Window Fullscreen applies strictly to the display currently hosting Lumina (`screen.getDisplayMatching(mainWindow.getBounds())`), and a `ResizeObserver` keeps the embedded video surface resized cleanly on entry/exit.
- **Auto-hide controls in fullscreen**: Optional setting (`Hide playback controls in fullscreen` + 2s / 3s / 5s delay) hides the top bar, seek timeline, and cursor while playing, revealing them instantly on mouse movement.

### 4. Movies, Music, Folders, Playlists & Themes
- Separate **Movies** (large poster cards, resume progress, hover play) and **Music** (Tracks & Albums views, tabular durations, clear active-track highlight) libraries.
- Custom library folders & scoped playlists without moving original files on disk.
- **Light**, **Dark**, and **Follow Windows** theme toggle synced with Windows `nativeTheme`.
- Dedicated **Media Compatibility** screen showing container, video codec, audio codec, resolution, embedded artwork, hardware decode, battery-saving status, and VLC runtime diagnostics.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Space` / `K` | Play or pause current media |
| `Left` / `Right` | Seek backward / forward (configured skip interval, default 5s) |
| `J` / `L` | Seek backward / forward 10 seconds |
| `Shift + Left / Right` | Seek backward / forward 30 seconds |
| `Up` / `Down` | Volume up / down (+5% / -5%, up to 200%) |
| `M` | Mute / unmute audio |
| `[` / `]` | Decrease / increase playback speed |
| `1` / `2` / `3` | Switch to Movies, Music, or Playlists |
| `/` | Focus library search bar |
| `F` | Toggle fullscreen (using selected Player / Window / Ask Every Time mode) |
| `Double-click video` | Toggle fullscreen (using selected mode) |
| `Esc` | Exit Player or Window fullscreen first (without closing video), close open dialogs, or return to library |
| `A` | Toggle Ambient-Light surround glow |
| `G` / `H` | Adjust subtitle delay (-0.1s / +0.1s) |
| `Q` | Toggle Up Next playback queue |
| `B` | Open Artwork & Metadata Inspector |
| `?` / `F1` | Open Help & Keyboard Shortcuts |

---

## VLC Runtime Setup & Licensing

Lumina discovers `libVLC` in this order:
1. User-selected folder in **Preferences → VLC Runtime**
2. Bundled `resources/vlc/` directory packaged with the app
3. Standard Windows installation (`C:\Program Files\VideoLAN\VLC`)

To bundle a 64-bit Windows VLC runtime into your Windows installer before running `npm run desktop:build:win`:

```bash
node scripts/stage-vlc-runtime.mjs "C:\Program Files\VideoLAN\VLC"
```

See **`THIRD_PARTY_LICENSES.md`** for full **GNU LGPLv2.1+** (libVLC dynamic loading & user library replaceability), **GNU GPLv2+** (full VLC plugin packs), and **MIT** license details.

---

## Building & Installing on Windows

From a clean clone:

```bash
npm install
npm run lint
npm run desktop:compile
npm run build
npm run desktop:build:win
```

`npm run desktop:build:win` runs `scripts/build-win-installer.mjs`, which:
1. Ensures the Windows x64 `koffi` native binary (`@koromix/koffi-win32-x64/win32_x64/koffi.node`) is staged and unpacked.
2. Verifies the bundled 64-bit VLC runtime in `resources/vlc/` (`libvlc.dll`, `libvlccore.dll`, and `plugins/`).
3. Packages `release/win-unpacked/` via `electron-builder` and compiles a complete Windows NSIS Setup installer (`release/Lumina Media Player-Setup-1.0.0-x64.exe`).
4. Verifies non-empty sizes for `Lumina Media Player.exe`, `resources/app.asar`, unpacked `koffi.node`, `resources/vlc/libvlc.dll`, `resources/vlc/libvlccore.dll`, `resources/vlc/plugins/`, `resources/THIRD_PARTY_LICENSES.md`, and the final `.exe` installer.

### Installing the Windows App
1. Open the generated `release/` directory and run **`Lumina Media Player-Setup-1.0.0-x64.exe`**.
2. Follow the NSIS installer wizard (review `THIRD_PARTY_LICENSES.md`, choose your install folder, and complete installation).
3. Launch **Lumina Media Player** from the Windows Start Menu or Desktop shortcut (bundled `libVLC` works even on a clean Windows machine with VLC not already installed).
4. For desktop development without building an installer, run `npm run desktop:dev`.
