# Lumina Media Player — Roadmap Feature Status

## Completed & Preserved Baseline
- **Native libVLC playback, Fullscreen, Battery Saver, AI Subtitles (`whisper.cpp`), Diagnostics, Queue Recovery, Auto Backups, Update Checker, Installer (`v1.0.0`)** — `complete`
- **Phase 1 — Language Learning Mode** — `complete` (verified in unit, integration, media, and installed Windows E2E tests)
  - Dual simultaneous subtitles, Primary/Secondary language selectors, click cue to pause & replay, sentence & A-B loops, slow pitch-preserving speed, local Study Cards + Study List (search/edit/delete/export CSV & Anki TSV), embedded/local first before AI offer.

## Active Roadmap Batches

### Batch 1 — Phase 2: TV Shows and Episodes (`complete`)
- Show/Season/Episode detection from filenames & metadata (`src/utils/tvShows.ts`): `complete`
- Dedicated TV Shows section (`TvShowsView.tsx`) preserving Movies & Music: `complete`
- Episode watched progress, Play Next Episode, Skip Intro, Skip Credits, Mark Season Watched: `complete`
- Per-episode resume, subtitle language, audio-track (`getAudioTracks`/`setAudioTrack`), bookmarks & manual editor: `complete`

### Batch 2 — Phase 3: Viewing and Listening Modes (`complete`)
- Picture in Picture resizable mini window with controls, subtitles & restore (`main.ts`, `VideoPlayerOverlay.tsx`): `complete`
- Podcast and Audiobook Mode (`spokenMedia.ts`, `PodcastsAudiobooksView.tsx`): `complete`
- Home Theater Mode (`HomeTheaterOverlay.tsx`, audio/sub delay, sleep timer, keyboard & gamepad nav): `complete`

### Batch 3 — Phase 4: Organization and Customization (`complete`)
- Custom Tags & Smart Collections (`organization.ts`, `OrganizationModal.tsx`): `complete`
- Auto-Organize Preview (`buildAutoOrganizeSuggestions` + explicit user approval): `complete`
- Audio Profiles per Device (Speakers, Headphones, Bluetooth, HDMI + auto-switch toggle): `complete`
- Accessibility Mode (large UI, contrast, reduced motion, focus states, bright-scene subtitles): `complete`

### Batch 4 — Phase 5: Local Network Features (`complete`)
- Offline Party Queue (`lanServer.ts`, LAN-only RFC-1918 bind, QR code, host approval/reorder/remove, zero file sharing): `complete`
- Local Remote Control (`lanServer.ts`, 6-digit timing-safe PIN, Off switch, transport/subs/audio/queue): `complete`
- Cast to TV (`lanCast.ts`, LAN SSDP/DLNA discovery, privacy lock toggle & diagnostics): `complete`

### Batch 5 — Phase 6: Video Compare Mode & Final Verification (`complete`)
- Side-by-side dual local video compare (`videoCompare.ts`, `VideoCompareModal.tsx` sync play/pause/seek/speed/sub timing + independent volume/subs + Battery Saver/low-resource graceful limit): `complete`
- Full test suite & final Windows `.exe` installer build + E2E check (`desktop:build:win`, `test:media`, `test:security`, `test:stress`, `test:release`): `complete`

---

### Latest Focused Test Log
- Baseline (`desktop:build:win`, `test:unit`, `test:integration`, `test:media`, `test:security`, `test:stress`, `test:release`): all passed prior to Batch 1.
- Batch 1 (`tsc --noEmit`, `desktop:compile`, `tvShows.test.ts` + `languageLearning.test.ts` + `localStore.test.ts`): 10/10 passed, 0 failures.
- Batch 2 (`tsc --noEmit`, `desktop:compile`, `spokenMedia.test.ts` + `smartPlaylists.test.ts` + `tvShows.test.ts`): 6/6 passed, 0 failures.
- Batch 3 (`tsc --noEmit`, `desktop:compile`, `organization.test.ts` + `localStore.test.ts`): 6/6 passed, 0 failures.
- Batch 4 (`tsc --noEmit`, `desktop:compile`, `lanNetwork.test.ts` + `security.test.ts` + `ipcValidation.test.ts`): 9/9 passed, 0 failures.
- Batch 5 + Final Release Build (`desktop:build:win`, `test:unit`, `test:integration`, `test:media`, `test:security`, `test:stress`, `test:release`): ALL passed, 0 failures; NSIS installer `172.11 MB`.
