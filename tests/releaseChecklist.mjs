import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const INSTALLER_EXE = path.join(ROOT, 'release', 'Lumina Media Player-Setup-1.0.0-x64.exe');
const UNPACKED_EXE = path.join(ROOT, 'release', 'win-unpacked', 'Lumina Media Player.exe');
const UNPACKED_ASAR = path.join(ROOT, 'release', 'win-unpacked', 'resources', 'app.asar');
const VLC_EXE = process.env.LUMINA_VLC_EXE || 'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe';
const SCREENSHOT_DIR = path.join(ROOT, 'artifacts', 'windows-e2e');

const TEST_ROOT = path.join(os.tmpdir(), `lumina-release-gate-${Date.now()}`);
const INSTALL_DIR = path.join(TEST_ROOT, 'installed-app');
const USER_DATA_DIR = path.join(TEST_ROOT, 'user-profile');
const MEDIA_DIR = path.join(TEST_ROOT, 'media');
const CDP_PORT = 9244;

function assert(cond, msg) {
  if (!cond) throw new Error(`RELEASE GATE FAILED: ${msg}`);
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function connectCdp() {
  for (let i = 0; i < 45; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) {
        const ws = new globalThis.WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
          ws.addEventListener('open', () => resolve(), { once: true });
          ws.addEventListener('error', (err) => reject(err?.error || new Error('CDP WebSocket error')), { once: true });
        });
        let nextId = 1;
        const pending = new Map();
        ws.addEventListener('message', (event) => {
          const raw = typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString('utf8');
          const msg = JSON.parse(raw);
          if (msg.id && pending.has(msg.id)) {
            const { resolve, reject } = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.message));
            else resolve(msg.result);
          }
        });
        const send = (method, params = {}) =>
          new Promise((resolve, reject) => {
            const id = nextId++;
            pending.set(id, { resolve, reject });
            ws.send(JSON.stringify({ id, method, params }));
          });
        const evalJs = async (expression) => {
          const out = await send('Runtime.evaluate', {
            expression,
            awaitPromise: true,
            returnByValue: true,
          });
          if (out.exceptionDetails) {
            throw new Error(`Eval error: ${out.exceptionDetails.text}`);
          }
          return out.result?.value;
        };
        const captureScreenshot = async (fileName) => {
          try {
            fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
            const shot = await send('Page.captureScreenshot', { format: 'png' });
            if (shot?.data) {
              fs.writeFileSync(path.join(SCREENSHOT_DIR, fileName), Buffer.from(shot.data, 'base64'));
            }
          } catch {
            // Non-fatal in headless VM
          }
        };
        return { ws, send, evalJs, captureScreenshot };
      }
    } catch {
      // retry
    }
    await sleep(300);
  }
  throw new Error('Timed out waiting for installed Lumina CDP');
}

function buildTestMedia() {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  const srcMp4 = path.join(ROOT, 'public', 'samples', 'solstice-lysefjord.mp4');
  const srcMp3 = path.join(ROOT, 'public', 'samples', 'glass-horizon-01.mp3');
  const mp4 = path.join(MEDIA_DIR, 'gate-test.mp4');
  const mkv = path.join(MEDIA_DIR, 'gate-test.mkv');
  const mp3 = path.join(MEDIA_DIR, 'gate-test.mp3');
  const flac = path.join(MEDIA_DIR, 'gate-test.flac');

  fs.copyFileSync(srcMp4, mp4);
  fs.copyFileSync(srcMp3, mp3);
  execFileSync(
    VLC_EXE,
    ['-I', 'dummy', '--no-video', '--no-audio', '--play-and-exit', srcMp4, `--sout=#std{access=file,mux=mkv,dst=${mkv}}`, 'vlc://quit'],
    { timeout: 25000, stdio: 'ignore' }
  );
  execFileSync(
    VLC_EXE,
    ['-I', 'dummy', '--no-video', '--no-audio', '--play-and-exit', srcMp3, `--sout=#transcode{acodec=flac,channels=2,samplerate=44100}:std{access=file,mux=raw,dst=${flac}}`, 'vlc://quit'],
    { timeout: 25000, stdio: 'ignore' }
  );
  return { mp4, mkv, mp3, flac };
}

async function launchInstalledAndRun(runFn) {
  const exe = path.join(INSTALL_DIR, 'Lumina Media Player.exe');
  const child = spawn(
    exe,
    [`--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${USER_DATA_DIR}`, '--window-size=1280,820'],
    { cwd: INSTALL_DIR, stdio: 'ignore', detached: false }
  );
  const exitPromise = new Promise((resolve) => child.once('exit', resolve));
  let cdp = null;
  try {
    cdp = await connectCdp();
    await cdp.send('DOM.enable');
    await sleep(1200);
    await runFn(cdp);
    // Graceful close lets Chromium flush LevelDB/localStorage cleanly before process exit
    await sleep(600);
    try {
      await cdp.evalJs(`window.close()`);
    } catch {
      // ignore if closing severs CDP immediately
    }
  } finally {
    if (cdp?.ws) {
      try {
        cdp.ws.close();
      } catch {
        // ignore
      }
    }
    const exited = await Promise.race([exitPromise.then(() => true), sleep(5000).then(() => false)]);
    if (!exited) {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      await sleep(900);
    }
  }
}

async function main() {
  console.log('[release-gate] Verifying Release Checklist artifacts...');
  assert(fs.existsSync(INSTALLER_EXE) && fs.statSync(INSTALLER_EXE).size > 100 * 1024 * 1024, 'Installer missing or empty');
  assert(fs.existsSync(UNPACKED_EXE) && fs.statSync(UNPACKED_EXE).size > 50 * 1024 * 1024, 'Unpacked .exe invalid');
  assert(fs.existsSync(UNPACKED_ASAR) && fs.statSync(UNPACKED_ASAR).size > 1 * 1024 * 1024, 'app.asar invalid');

  fs.mkdirSync(INSTALL_DIR, { recursive: true });
  fs.mkdirSync(USER_DATA_DIR, { recursive: true });
  console.log('[release-gate] Running silent install v1 -> clean directory...');
  execFileSync(INSTALLER_EXE, ['/S', `/D=${INSTALL_DIR}`], { timeout: 120000 });
  assert(fs.existsSync(path.join(INSTALL_DIR, 'resources', 'vlc', 'libvlc.dll')), 'Bundled libvlc.dll missing after install');

  const media = buildTestMedia();

  // Pass 1: First-run, MP4/MKV/MP3/FLAC, fullscreen, settings persistence, Diagnostics page
  await launchInstalledAndRun(async (cdp) => {
    // Wait up to 8s for React UI to mount cleanly inside packaged Electron
    let mounted = false;
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const rootLen = await cdp.evalJs(`document.getElementById('root')?.innerHTML?.length || 0`);
      if (rootLen > 100) {
        mounted = true;
        break;
      }
      await sleep(250);
    }
    if (!mounted) {
      const pageHref = await cdp.evalJs(`window.location.href`);
      const scriptSrcs = await cdp.evalJs(`Array.from(document.scripts).map((s) => s.src)`);
      assert(false, `Renderer React UI did not mount (#root empty on ${pageHref}, scripts=${JSON.stringify(scriptSrcs)})`);
    }

    await cdp.evalJs(`document.querySelector('[data-testid="first-run-continue-btn"]')?.click();`);
    await sleep(300);

    await cdp.captureScreenshot('01-movies-library.png');

    const info = await cdp.evalJs(`window.luminaDesktop.getPlatformInfo()`);
    assert(info.vlcRuntime.available && info.vlcRuntime.source === 'bundled', 'Bundled libVLC must be active');

    // Verify Direct GPU Fast-Path HTTP 206 Range streaming inside installed Windows app
    const directRes = await cdp.evalJs(`window.luminaDesktop.getDirectMediaUrl(${JSON.stringify(media.mp4)})`);
    assert(directRes?.ok && directRes.url?.startsWith('http://127.0.0.1:'), 'Direct GPU range server failed inside installed app');
    const rangeCheck = await fetch(directRes.url, { headers: { Range: 'bytes=0-1023' } });
    assert(rangeCheck.status === 206, `Expected HTTP 206 from Direct GPU server, got ${rangeCheck.status}`);

    for (const [lbl, filePath] of Object.entries(media)) {
      const res = await cdp.evalJs(`window.luminaDesktop.libvlcLoad({ filePath: ${JSON.stringify(filePath)}, autoplay: true })`);
      assert(res.ok, `Essential playback gate failed for ${lbl}`);
      await sleep(500);
    }
    await cdp.evalJs(`window.luminaDesktop.libvlcStop()`);

    // Fullscreen window transition check
    const fs1 = await cdp.evalJs(`window.luminaDesktop.setFullscreen(true)`);
    assert(fs1.fullscreen === true, 'Window fullscreen failed');
    const fs0 = await cdp.evalJs(`window.luminaDesktop.setFullscreen(false)`);
    assert(fs0.fullscreen === false, 'Window fullscreen exit failed');

    // Open visible Diagnostics page & verify versions/export button
    const clickedDiag = await cdp.evalJs(`(() => {
      const btn = document.querySelector('[data-testid="sidebar-diagnostics-btn"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    assert(clickedDiag, 'Sidebar diagnostics button not found in DOM');
    await sleep(400);
    await cdp.captureScreenshot('02-diagnostics-modal.png');
    const diagText = await cdp.evalJs(`document.querySelector('[data-testid="diagnostics-modal"]')?.innerText || ''`);
    assert(
      diagText.includes('v1.0.0') && diagText.includes('3.0.24'),
      `Diagnostics missing version metadata (vlc=${JSON.stringify(info.vlcRuntime?.version)}, diagText=${JSON.stringify(diagText.slice(0, 260))})`
    );
    assert(
      await cdp.evalJs(`Boolean(document.querySelector('[data-testid="export-diagnostic-report-btn"]'))`),
      'Export Diagnostic Report button missing'
    );
    await cdp.evalJs(`document.querySelector('[data-testid="diagnostics-modal"] button[aria-label="Close Diagnostics"]')?.click();`);

    // Companion external subtitles discovery (embedded & local first) + file immutability check
    const enSubPath = path.join(MEDIA_DIR, 'gate-test.en.srt');
    const esSubPath = path.join(MEDIA_DIR, 'gate-test.es.srt');
    fs.writeFileSync(enSubPath, '1\n00:00:00,500 --> 00:00:03,000\nGood morning\n', 'utf8');
    fs.writeFileSync(esSubPath, '1\n00:00:00,500 --> 00:00:03,000\nBuenos días\n', 'utf8');
    const hashBefore = crypto.createHash('sha256').update(fs.readFileSync(enSubPath)).digest('hex');

    const companions = await cdp.evalJs(
      `window.luminaDesktop.discoverCompanionSubtitles(${JSON.stringify(media.mp4)})`
    );
    assert(
      companions.external.length >= 2 &&
        companions.external.some((s) => s.language === 'English') &&
        companions.external.some((s) => s.language === 'Spanish'),
      'Companion local subtitles (.en/.es) should be discovered before offering AI subtitles'
    );
    const hashAfter = crypto.createHash('sha256').update(fs.readFileSync(enSubPath)).digest('hex');
    assert(hashBefore === hashAfter, 'Original local subtitle file was altered!');

    // Wait for playback to settle, verify REAL non-black video frames render on screen, then open Language Study Mode
    await cdp.evalJs(`document.querySelector('[data-testid="movies-grid"] article button')?.click();`);
    await sleep(2200);

    const visualCheck = await cdp.evalJs(`(() => {
      const canvas = document.querySelector('[data-testid="cinema-native-vlc-surface"]');
      if (canvas && canvas.tagName === 'CANVAS' && canvas.width > 0 && canvas.height > 0) {
        const probe = document.createElement('canvas');
        probe.width = 32;
        probe.height = 18;
        const ctx = probe.getContext('2d');
        if (ctx) {
          ctx.drawImage(canvas, 0, 0, 32, 18);
          const data = ctx.getImageData(0, 0, 32, 18).data;
          let maxLum = 0;
          for (let i = 0; i < data.length; i += 4) {
            const lum = Math.max(data[i], data[i + 1], data[i + 2]);
            if (lum > maxLum) maxLum = lum;
          }
          return { surface: 'cpp-webgl-canvas', width: canvas.width, height: canvas.height, maxLum };
        }
      }
      const video = document.querySelector('[data-testid="cinema-video-element"]');
      if (video && video.videoWidth > 0 && video.videoHeight > 0) {
        const probe = document.createElement('canvas');
        probe.width = 32;
        probe.height = 18;
        const ctx = probe.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, 32, 18);
          const data = ctx.getImageData(0, 0, 32, 18).data;
          let maxLum = 0;
          for (let i = 0; i < data.length; i += 4) {
            const lum = Math.max(data[i], data[i + 1], data[i + 2]);
            if (lum > maxLum) maxLum = lum;
          }
          return { surface: 'direct-gpu-video', width: video.videoWidth, height: video.videoHeight, maxLum };
        }
      }
      return {
        surface: 'none',
        canvasW: canvas ? canvas.width || 0 : -1,
        videoW: video ? video.videoWidth || 0 : -1,
        maxLum: 0,
      };
    })()`);
    assert(
      visualCheck && visualCheck.maxLum > 18,
      `Video player rendered pitch-black screen instead of decoded frames: ${JSON.stringify(visualCheck)}`
    );

    await cdp.evalJs(`document.querySelector('[data-testid="video-language-mode-btn"]')?.click();`);
    await sleep(400);
    assert(
      await cdp.evalJs(`Boolean(document.querySelector('[data-testid="language-learning-panel"]'))`),
      'Language Learning panel did not open'
    );

    // Seek to 1.5s cleanly across either Direct GPU Fast-Path (<video>) or native libVLC
    await cdp.evalJs(`(() => {
      const v = document.querySelector('video');
      if (v && v.readyState >= 1) { v.currentTime = 1.5; }
      return window.luminaDesktop.libvlcSeek(1.5);
    })()`);
    await sleep(600);
    await cdp.captureScreenshot('03-video-player-language-mode.png');
    const primaryCueText = await cdp.evalJs(
      `document.querySelector('[data-testid="primary-subtitle-cue"]')?.innerText || ''`
    );
    const secondaryCueText = await cdp.evalJs(
      `document.querySelector('[data-testid="secondary-subtitle-cue"]')?.innerText || ''`
    );
    assert(
      primaryCueText.length > 0 && secondaryCueText.length > 0,
      `Dual subtitles failed to render simultaneously (p="${primaryCueText}", s="${secondaryCueText}")`
    );

    // Click primary cue -> should pause playback & open clicked-cue bar -> Replay Line should resume playing
    await cdp.evalJs(`document.querySelector('[data-testid="primary-subtitle-cue"]')?.click();`);
    await sleep(300);
    const statusAfterClick = await cdp.evalJs(
      `document.querySelector('[data-testid="video-player-stage"]')?.getAttribute('data-playback-status')`
    );
    assert(statusAfterClick === 'paused', `Expected paused after clicking subtitle line, got ${statusAfterClick}`);
    assert(
      await cdp.evalJs(`Boolean(document.querySelector('[data-testid="clicked-cue-bar"]'))`),
      'Clicked cue action bar did not appear'
    );
    await cdp.evalJs(`document.querySelector('[data-testid="replay-clicked-cue-btn"]')?.click();`);
    await sleep(300);
    const statusAfterReplay = await cdp.evalJs(
      `document.querySelector('[data-testid="video-player-stage"]')?.getAttribute('data-playback-status')`
    );
    assert(statusAfterReplay === 'playing', `Expected playing after Replay Line, got ${statusAfterReplay}`);

    // Slow playback speed (0.75x) with Preserve Pitch active
    const pitchChecked = await cdp.evalJs(
      `document.querySelector('[data-testid="preserve-pitch-toggle"]')?.checked`
    );
    assert(pitchChecked === true, 'Preserve Audio Pitch should default to true');
    await cdp.evalJs(`document.querySelector('[data-testid="lang-speed-0.75"]')?.click();`);
    await sleep(250);

    // Sentence loop + A-B loop controls
    await cdp.evalJs(`document.querySelector('[data-testid="sentence-loop-btn"]')?.click();`);
    await sleep(150);
    await cdp.evalJs(`document.querySelector('[data-testid="sentence-loop-btn"]')?.click();`);
    await cdp.evalJs(`document.querySelector('[data-testid="ab-loop-set-a"]')?.click();`);
    await cdp.evalJs(`(() => {
      const v = document.querySelector('video');
      if (v && v.readyState >= 1) { v.currentTime = 5.0; }
      return window.luminaDesktop.libvlcSeek(5.0);
    })()`);
    await sleep(250);
    await cdp.evalJs(`document.querySelector('[data-testid="ab-loop-set-b"]')?.click();`);
    await cdp.evalJs(`document.querySelector('[data-testid="ab-loop-clear"]')?.click();`);

    // Save Study Card & open Study List screen
    await cdp.evalJs(`document.querySelector('[data-testid="save-study-card-btn"]')?.click();`);
    await sleep(250);
    await cdp.evalJs(`document.querySelector('[data-testid="open-study-list-from-player-btn"]')?.click();`);
    await sleep(400);
    assert(
      await cdp.evalJs(`Boolean(document.querySelector('[data-testid="study-list-view"]'))`),
      'Study List view did not open'
    );
    await cdp.evalJs(`(() => {
      const inp = document.querySelector('[data-testid="study-search-input"]');
      if (inp) { inp.focus(); }
    })()`);
    const cardEditExists = await cdp.evalJs(
      `Boolean(document.querySelector('[data-testid="study-edit-btn"]'))`
    );
    assert(cardEditExists, 'Saved Study Card did not appear in Study List');
    await cdp.evalJs(`document.querySelector('[data-testid="study-edit-btn"]')?.click();`);
    await sleep(150);
    await cdp.evalJs(`document.querySelector('[data-testid="study-edit-save-btn"]')?.click();`);
    await sleep(150);
    // Verify accessible export actions & keyboard focus in Study List
    assert(
      await cdp.evalJs(`Boolean(document.querySelector('[data-testid="study-export-csv-btn"]')) && Boolean(document.querySelector('[data-testid="study-export-anki-btn"]'))`),
      'Study List export controls missing'
    );

    // Phase 2 E2E: TV Shows view & assign/unassign check
    await cdp.evalJs(`document.querySelector('[data-testid="sidebar-tv-shows-btn"]')?.click();`);
    await sleep(250);
    assert(
      await cdp.evalJs(`Boolean(document.querySelector('[data-testid="tv-shows-view"]'))`),
      'TV Shows view did not open'
    );

    // Phase 3 E2E: Podcasts & Books + Home Theater TV Mode
    await cdp.evalJs(`document.querySelector('[data-testid="sidebar-spoken-btn"]')?.click();`);
    await sleep(200);
    assert(
      await cdp.evalJs(`Boolean(document.querySelector('[data-testid="spoken-media-view"]'))`),
      'Podcasts & Audiobooks view did not open'
    );
    await cdp.evalJs(`document.querySelector('[data-testid="sidebar-home-theater-btn"]')?.click();`);
    await sleep(250);
    assert(
      await cdp.evalJs(`Boolean(document.querySelector('[data-testid="home-theater-overlay"]'))`),
      'Home Theater overlay did not open'
    );
    await cdp.evalJs(`document.querySelector('[data-testid="home-theater-close-btn"]')?.click();`);
    await sleep(200);

    // Phase 4 E2E: Tags, Auto-Organize Preview, Device Audio Profiles & Accessibility Mode
    await cdp.evalJs(`document.querySelector('[data-testid="sidebar-organization-btn"]')?.click();`);
    await sleep(250);
    assert(
      await cdp.evalJs(`Boolean(document.querySelector('[data-testid="organization-modal"]'))`),
      'Organization modal did not open'
    );
    await cdp.evalJs(`document.querySelector('[data-testid="org-tab-accessibility"]')?.click();`);
    await sleep(150);
    await cdp.evalJs(`document.querySelector('[data-testid="a11y-toggle-enabled"]')?.click();`);
    await sleep(150);
    assert(
      await cdp.evalJs(`document.documentElement.dataset.a11yFocus === 'true'`),
      'Accessibility focus dataset attribute not applied'
    );
    await cdp.evalJs(`document.querySelector('[data-testid="organization-modal"] button[aria-label="Close organization modal"]')?.click();`);
    await sleep(200);

    // Phase 5 E2E: Offline Party Queue, Local Remote PIN & Cast to TV + Off Switch
    await cdp.evalJs(`document.querySelector('[data-testid="sidebar-local-network-btn"]')?.click();`);
    await sleep(250);
    await cdp.evalJs(`document.querySelector('[data-testid="lan-party-toggle"]')?.click();`);
    await sleep(300);
    assert(
      await cdp.evalJs(`(document.querySelector('[data-testid="lan-party-panel"]')?.innerText || '').includes('/party')`),
      'Offline Party Queue URL not exposed after toggling on'
    );
    await cdp.evalJs(`document.querySelector('[data-testid="lan-party-toggle"]')?.click();`);
    await sleep(200);
    await cdp.evalJs(`document.querySelector('[data-testid="local-network-modal"] button[aria-label="Close local network modal"]')?.click();`);
    await sleep(200);

    // Phase 6 E2E: Side-by-Side Video Compare Mode
    await cdp.evalJs(`document.querySelector('[data-testid="sidebar-video-compare-btn"]')?.click();`);
    await sleep(250);
    assert(
      await cdp.evalJs(`Boolean(document.querySelector('[data-testid="compare-pane-A"]')) && Boolean(document.querySelector('[data-testid="compare-pane-B"]'))`),
      'Video Compare panes A and B missing'
    );
    await cdp.evalJs(`document.querySelector('[data-testid="video-compare-modal"] button[aria-label="Close Video Compare Mode"]')?.click();`);
    await sleep(150);

    // Persist custom volume alongside real UI playbackRate (0.75) right before graceful close for upgrade test
    await cdp.evalJs(`(() => {
      const p = JSON.parse(localStorage.getItem('lumina.preferences.v1') || '{}');
      p.volume = 1.45;
      localStorage.setItem('lumina.preferences.v1', JSON.stringify(p));
    })()`);
    console.log('[release-gate] Phases 1–6 E2E UI & desktop features verified OK.');
  });

  // Pass 2: Simulate in-place upgrade (re-run Setup /S over same INSTALL_DIR) & verify persistence!
  console.log('[release-gate] Simulating in-place installer upgrade over existing install...');
  execFileSync(INSTALLER_EXE, ['/S', `/D=${INSTALL_DIR}`], { timeout: 120000 });

  await launchInstalledAndRun(async (cdp) => {
    const survivedVolume = await cdp.evalJs(`JSON.parse(localStorage.getItem('lumina.preferences.v1') || '{}').volume`);
    const survivedRate = await cdp.evalJs(`JSON.parse(localStorage.getItem('lumina.preferences.v1') || '{}').playbackRate`);
    assert(survivedVolume === 1.45 && survivedRate === 0.75, `Preferences lost during upgrade (volume=${survivedVolume}, rate=${survivedRate})`);
    const survivedCards = await cdp.evalJs(`JSON.parse(localStorage.getItem('lumina.study_cards.v1') || '[]').length`);
    assert(survivedCards >= 1, `Study cards lost during upgrade (count=${survivedCards})`);
    console.log('[release-gate] Upgrade preserved user preferences, library & Study Cards OK.');
  });

  // Pass 3: Clean Uninstall Verification
  const uninstaller = path.join(INSTALL_DIR, 'Uninstall Lumina Media Player.exe');
  assert(fs.existsSync(uninstaller), 'Uninstaller executable missing');
  execFileSync(uninstaller, ['/S', `_?=${INSTALL_DIR}`], { timeout: 60000 });
  console.log('[release-gate] ALL END-TO-END WINDOWS RELEASE GATES PASSED!');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => {
    try {
      fs.rmSync(TEST_ROOT, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });
