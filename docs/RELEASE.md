# Lumina Media Player for Windows (`v1.0.0`)

Lumina is a lightweight Windows desktop media player built around an embedded native **libVLC 3.0.24** runtime (`koffi` FFI in Electron) so local movies and music play directly inside Lumina’s clean interface without opening a separate VLC window.

---

## Screenshots

| Welcome Onboarding ("Lumina is ready") | Continue Watching & Library |
| --- | --- |
| ![Welcome Onboarding](./screenshots/01-welcome-onboarding.png) | ![Continue Watching and Library](./screenshots/02-movies-continue-watching.png) |

| Embedded Video Player & Fullscreen | Compatibility, Update Checker & Auto-Backups |
| --- | --- |
| ![Embedded Video Player](./screenshots/03-video-player-effects.png) | ![Compatibility and Updates](./screenshots/04-compatibility-updates-backups.png) |

---

## Install Instructions (Windows 10 / 11 64-bit)

1. Download **`Lumina Media Player-Setup-1.0.0-x64.exe`** (from `release/` inside the package or release download).
2. Double-click the installer — no separate VLC installation is required because Lumina bundles VLC **3.0.24** (`libvlc.dll`, `libvlccore.dll`, and `plugins/`).
3. Launch **Lumina Media Player** from the Start Menu or Desktop shortcut.
4. On the **Lumina is ready** welcome screen, choose your **Movies** and/or **Music** folders to scan them into your local library cleanly without duplicating existing entries or touching your files on disk.

---

## Tested Formats

Lumina **plays the formats supported by the bundled or installed VLC runtime** directly inside Lumina’s player window (with an optional Chromium fallback labeled *Limited Formats*).

### Verified Live on Clean Windows 11 Desktop Build (`VLC 3.0.24`)

- **Video**: `MP4` (H.264/AAC), `MKV` (Matroska), `AVI` (RIFF)
- **Audio**: `MP3`, `FLAC` (including embedded artwork extraction & lossless playback)

### Supported by Bundled VLC Runtime (`3.0.24`)

- Video containers: `.mp4`, `.mkv`, `.avi`, `.mov`, `.webm`, `.m4v`, `.ogv`, `.wmv`, `.ts`, `.mpg`
- Audio formats: `.flac`, `.mp3`, `.wav`, `.aac`, `.m4a`, `.ogg`, `.opus`, `.wma`, `.alac`
- Subtitles: `.srt`, `.vtt`, `.ass`, `.ssa`, embedded MKV subtitle tracks

---

## Privacy Statement

- **100% Local Library & Playback:** Your video files, audio tracks, folder lists, playlists, and watch progress stay strictly on your Windows PC. Lumina never uploads files, filenames, or watch history anywhere.
- **Zero Telemetry:** Lumina includes no analytics trackers, crash auto-uploaders, or ad SDKs.
- **On-Demand Update Checks Only:** When you click **Check for Updates**, Lumina makes a direct read-only HTTPS check against VideoLAN’s official release mirror (`download.videolan.org`) to verify whether your bundled VLC runtime includes security fixes (such as `sb-vlc3024`).
- **Diagnostics Under Your Control:** The **Report Playback Problem** button copies a text summary (app version, VLC version, codec, container, filename basename, and error message) only to your clipboard so you choose whether to share it.

---

## Security & Resilience Highlights

- **Hardened Electron Architecture:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, strict IPC sender verification, navigation & external-URL allowlisting (`videolan.org`, `images.videolan.org`, `electronjs.org`), and packaged Content-Security-Policy (`script-src 'self'`).
- **Automatic Backups:** Lumina automatically snapshots preferences, library folders, playlists, and watch resume positions (`%APPDATA%\Lumina Media Player\backups\`) with one-click restore.
- **Non-Destructive Library Management:** Clicking **Remove from library** removes entries only from Lumina’s catalog and never deletes or moves files on disk.
- **Licensing:** Bundled `libVLC` (`LGPLv2.1+`) and VLC `plugins` (`GPLv2+` / `LGPLv2.1+`) remain dynamically loaded and replaceable; see [`THIRD_PARTY_LICENSES.md`](../THIRD_PARTY_LICENSES.md).
