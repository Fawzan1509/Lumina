# Lumina Media Player — Automated Release Checklist & Gates

A Lumina Windows release **MUST FAIL** unless every gate below passes against the exact compiled artifacts (`release/Lumina Media Player-Setup-1.0.0-x64.exe` and `release/win-unpacked/`).

## Pre-Build Automated Gates (Enforced in `scripts/build-win-installer.mjs`)
1. **TypeScript Static Check:** `npm run lint` (`tsc --noEmit`) — zero errors.
2. **Electron Backend Compilation:** `npm run desktop:compile` — zero errors.
3. **Unit Tests:** `npm run test:unit` — subtitle parsing/timing, library sorting, smart playlists, settings & session persistence, fullscreen trigger/escape logic, battery-saving policy, file-path validation, metadata/artwork parsing, update checker, offline QR handoff, Whisper VAD/policy.
4. **Integration Tests:** `npm run test:integration` — Electron/Node libVLC discovery, missing file error, corrupted subtitle handling, missing runtime error, inaccessible output directory error, embedded MKV subtitle detection & extraction, PGS bitmap OCR explanation, AI subtitle job isolation/cancellation.

## Build Artifact Gates
5. **Installer Presence & Size:** `release/Lumina Media Player-Setup-1.0.0-x64.exe` exists and is `>= 100 MB`.
6. **App Binary & Bundle:** `release/win-unpacked/Lumina Media Player.exe` (`>= 50 MB`) and `resources/app.asar` (`>= 1 MB`).
7. **Bundled VLC Runtime:** `resources/vlc/libvlc.dll`, `resources/vlc/libvlccore.dll`, and `>= 50` VLC `plugins/*.dll` (`3.0.24` security baseline).
8. **Licenses:** `THIRD_PARTY_LICENSES.md` bundled in both repo root and `resources/`.

## Real Media, Security, Stress & End-to-End Windows Gates
9. **Real Multi-Format Test Library (`npm run test:media`):** Legal local suite testing `MP4`, `MKV`, `AVI`, `MOV`, `WebM`, `MP3`, `FLAC`, `WAV`, `M4A`, `OGG`, `Opus`, embedded `SRT`/`ASS`/`PGS`, short/long/low-res/`4K` metadata, damaged/truncated files, duplicates, and unusual Unicode/quoted/long filenames.
10. **Security & Safety (`npm run test:security`):** SHA-256 immutability verification ensuring Lumina never deletes, moves, or modifies user media; untrusted URL/UNC/control-byte path blocking; sender frame validation.
11. **Clean Windows E2E + Upgrade + Uninstall (`npm run test:release`):**
    - Clean silent install (`/S`) without external VLC dependency (`source: 'bundled'`).
    - Essential `MP4`, `MKV`, `AVI`, `MP3`, `FLAC` playback inside Lumina.
    - Pause, Seek, Volume (`150%`), Speed (`1.5x`), Subtitles, Playlists, Resume Position persistence.
    - Player Fullscreen + Electron Window Fullscreen + Battery-Saving Mode + Settings persistence.
    - Diagnostics page displays app version, libVLC version, runtime path, HW decode, error log, and **Export Diagnostic Report**.
    - In-place upgrade preserves saved library, preferences, playlists, and watch progress.
    - Clean silent uninstaller completes cleanly.
12. **Stress & Resource Teardown (`npm run test:stress`):** Repeated open/play/pause/seek/stop switches, large library import benchmark, power/display events, memory RSS checks, zero orphaned proxy servers or `%TEMP%` whisper dirs. *(Supports `--duration-min=30` for full 30-minute burn-in.)*
