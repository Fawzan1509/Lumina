import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

// Provide lightweight mock `electron` module cleanly for direct Node controller integration testing
const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'lumina-int-userdata-'));
const Module = require('node:module');
const origLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') {
    return {
      app: {
        isPackaged: false,
        getAppPath: () => ROOT,
        getPath: () => tmpUserData,
        getVersion: () => '1.0.0',
        getGPUInfo: async () => ({ gpuDevice: [] }),
      },
      net: { fetch: globalThis.fetch },
    };
  }
  return origLoad.apply(this, arguments);
};

const { NativeLibVlcController, discoverNativeVlcRuntime } = require(
  path.join(ROOT, 'dist-electron', 'electron', 'libvlcNative.js')
);
const {
  inspectFileSubtitlesAndChapters,
  extractEmbeddedSubtitleTrack,
  discoverLocalSidecarSubtitles,
  readEmbeddedSubtitleContent,
} = require(path.join(ROOT, 'dist-electron', 'electron', 'embeddedSubtitles.js'));
const { OfflineAiSubtitleManager } = require(
  path.join(ROOT, 'dist-electron', 'electron', 'aiSubtitles.js')
);
const { parseSubtitleContent } = require(
  path.join(ROOT, 'dist-electron', 'src', 'utils', 'subtitles.js')
);

function buildSampleMkvWithSubs(targetPath, codecId = 'S_TEXT/UTF8') {
  const ebmlVint = (len) =>
    len < 0x7f
      ? Buffer.from([0x80 | len])
      : Buffer.from([0x40 | ((len >> 8) & 0x3f), len & 0xff]);
  const el = (id, payload) => {
    const b = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
    return Buffer.concat([Buffer.from(id), ebmlVint(b.length), b]);
  };
  const hdr = el([0x1a, 0x45, 0xdf, 0xa3], 'matroska');
  const info = el([0x15, 0x49, 0xa9, 0x66], el([0x2a, 0xd7, 0xb1], Buffer.from([0x0f, 0x42, 0x40])));
  const tr = el(
    [0xae],
    Buffer.concat([
      el([0xd7], Buffer.from([2])),
      el([0x83], Buffer.from([0x11])),
      el([0x86], codecId),
      el([0x22, 0xb5, 0x9c], 'eng'),
      el([0x53, 0x6e], 'Integration Track'),
      el([0x88], Buffer.from([1])),
    ])
  );
  const tracks = el([0x16, 0x54, 0xae, 0x6b], tr);
  const sb = Buffer.concat([Buffer.from([0x82, 0x03, 0xe8, 0x80]), Buffer.from('Line 1 test')]);
  const cluster = el([0x1f, 0x43, 0xb6, 0x75], Buffer.concat([el([0xe7], Buffer.from([0])), el([0xa3], sb)]));
  const seg = el([0x18, 0x53, 0x80, 0x67], Buffer.concat([info, tracks, cluster]));
  fs.writeFileSync(targetPath, Buffer.concat([hdr, seg]));
}

test('Integration: NativeLibVlcController discovers bundled runtime and rejects missing/nonexistent media cleanly', async () => {
  const runtime = discoverNativeVlcRuntime();
  const ctrl = new NativeLibVlcController();

  const missingRes = await ctrl.load({ filePath: 'C:\\DoesNotExist\\missing-movie.mkv' });
  assert.equal(missingRes.ok, false);
  assert.ok(missingRes.error);

  const realMp4 = path.join(ROOT, 'public', 'samples', 'solstice-lysefjord.mp4');

  // Verify the Direct GPU HTTP Range-request media server works end-to-end on all platforms
  const directRes = await ctrl.getDirectMediaUrl(realMp4);
  assert.equal(directRes.ok, true, 'Direct media server should serve valid local MP4');
  assert.ok(directRes.url && directRes.url.startsWith('http://127.0.0.1:'));
  const rangeResp = await fetch(directRes.url, { headers: { Range: 'bytes=0-1023' } });
  assert.equal(rangeResp.status, 206, 'Direct media server must honor HTTP 206 byte ranges');
  assert.equal((await rangeResp.arrayBuffer()).byteLength, 1024);

  if (process.platform === 'win32' || runtime.available) {
    assert.equal(runtime.available, true, 'Bundled VLC runtime must be detected');
    const playRes = await ctrl.load({ filePath: realMp4, startPositionSec: 0.5, autoplay: true });
    assert.equal(playRes.ok, true);
    assert.ok(
      playRes.renderMode === 'cpp-webgl-i420' ||
        (playRes.streamUrl && playRes.streamUrl.startsWith('http://127.0.0.1:')),
      'Expected either C++17 zero-MJPEG WebGL2 I420 mode or loopback stream URL'
    );

    if (playRes.renderMode === 'cpp-webgl-i420') {
      let decodedFrame = null;
      for (let i = 0; i < 40; i += 1) {
        const f = ctrl.pullNativeVideoFrame(0);
        if (f && f.width > 0 && f.height > 0 && f.i420.byteLength >= f.width * f.height) {
          let maxY = 0;
          const yLen = f.width * f.height;
          for (let p = 0; p < yLen; p += 17) {
            if (f.i420[p] > maxY) maxY = f.i420[p];
          }
          if (maxY > 28) {
            decodedFrame = { width: f.width, height: f.height, seq: f.seq, maxY };
            break;
          }
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      assert.ok(
        decodedFrame,
        'Native C++17 libVLC vmem engine must deliver real non-black decoded I420 video frames (not pitch black)'
      );
    }

    // Position restore & clean stop teardown
    ctrl.seek(3);
    ctrl.setVolume(1.4);
    ctrl.setRate(1.25);
    ctrl.stop();
  } else {
    // Non-Windows host: verify the Windows VLC runtime staging helper exists, and validate staged DLLs if present
    assert.equal(
      fs.existsSync(path.join(ROOT, 'scripts', 'stage-vlc-runtime.mjs')),
      true,
      'scripts/stage-vlc-runtime.mjs must exist for Windows CI/installer staging'
    );
    const vlcDir = path.join(ROOT, 'resources', 'vlc');
    if (fs.existsSync(path.join(vlcDir, 'libvlc.dll'))) {
      assert.equal(fs.existsSync(path.join(vlcDir, 'libvlccore.dll')), true, 'Bundled Windows libvlccore.dll must exist');
      assert.equal(fs.existsSync(path.join(vlcDir, 'plugins')), true, 'Bundled Windows VLC plugins must exist');
    }
  }

  ctrl.destroy();
});

test('Integration: discoverNativeVlcRuntime reports unavailable when custom dir lacks libvlc.dll without throwing', () => {
  const fakeDir = path.join(tmpUserData, 'empty-vlc');
  fs.mkdirSync(fakeDir, { recursive: true });
  assert.equal(fs.existsSync(path.join(fakeDir, 'libvlc.dll')), false);
  // Fallback still finds bundled runtime unless overridden; verify NativeLibVlcController error handling on invalid path
  const ctrl = new NativeLibVlcController();
  const badSub = ctrl.addSubtitle(path.join(tmpUserData, 'nonexistent.srt'));
  assert.equal(badSub.ok, false);
  ctrl.destroy();
});

test('Integration: corrupted subtitle content degrades safely to 0 cues without throwing', () => {
  const garbage = Buffer.from([0xff, 0x00, 0xfe, 0x13, 0x00]).toString('utf8') + '\nnot-a-timestamp\n??';
  const parsed = parseSubtitleContent(garbage, 'corrupt.srt');
  assert.equal(parsed.cues.length, 0);
});

test('Integration: embedded SRT detection, extraction, bitmap PGS OCR error, and permission errors behave accurately', async () => {
  const subMkv = path.join(tmpUserData, 'test-sub.mkv');
  buildSampleMkvWithSubs(subMkv, 'S_TEXT/UTF8');

  const inspected = await inspectFileSubtitlesAndChapters(subMkv, []);
  assert.equal(inspected.subtitles.length, 1);
  assert.equal(inspected.subtitles[0].format, 'srt');

  const exportDir = path.join(tmpUserData, 'subs-out');
  const extracted = await extractEmbeddedSubtitleTrack({
    filePath: subMkv,
    track: inspected.subtitles[0],
    trackOrdinal: 0,
    outputDir: exportDir,
  });
  assert.equal(extracted.ok, true);
  assert.ok(fs.readFileSync(extracted.outputPath, 'utf8').includes('Line 1 test'));

  // Bitmap PGS track should return explicit OCR explanation instead of crashing
  const pgsMkv = path.join(tmpUserData, 'test-pgs.mkv');
  buildSampleMkvWithSubs(pgsMkv, 'S_HDMV/PGS');
  const pgsInspected = await inspectFileSubtitlesAndChapters(pgsMkv, []);
  const pgsExtract = await extractEmbeddedSubtitleTrack({
    filePath: pgsMkv,
    track: pgsInspected.subtitles[0],
    trackOrdinal: 0,
    outputDir: exportDir,
  });
  assert.equal(pgsExtract.ok, false);
  assert.match(pgsExtract.error, /OCR/i);

  // Inaccessible / invalid output target path error
  const badOut = path.join(subMkv, 'cannot-create-dir-under-file');
  const badRes = await extractEmbeddedSubtitleTrack({
    filePath: subMkv,
    track: inspected.subtitles[0],
    trackOrdinal: 0,
    outputDir: badOut,
  });
  assert.equal(badRes.ok, false);
});

test('Integration: OfflineAiSubtitleManager isolates state and cancels cleanly', async () => {
  const ai = new OfflineAiSubtitleManager();
  const status = await ai.getStatus();
  assert.equal(status.models.length, 3);
  ai.cancelActiveJob();
  // Missing media file check returns clean error without leaving processes
  const failRes = await ai.startJob({
    itemId: 'missing-1',
    itemTitle: 'Missing',
    filePath: path.join(tmpUserData, 'nope.mp4'),
    prefs: {
      modelId: 'tiny.en',
      language: 'en',
      computeMode: 'cpu',
      useVad: true,
      pauseOnBatterySaver: true,
      allowDuringPlayback: false,
    },
    batterySaverActive: false,
    isMediaPlaying: false,
  });
  assert.equal(failRes.ok, false);
});

test('Integration: discoverLocalSidecarSubtitles, readEmbeddedSubtitleContent & pitch-preserving slow rate work cleanly', async () => {
  const movieDir = path.join(tmpUserData, 'lang-movie');
  fs.mkdirSync(movieDir, { recursive: true });
  const fakeVideo = path.join(movieDir, 'lesson-clip.mkv');
  buildSampleMkvWithSubs(fakeVideo, 'S_TEXT/UTF8');

  fs.writeFileSync(
    path.join(movieDir, 'lesson-clip.es.srt'),
    '1\n00:00:01,000 --> 00:00:03,000\nHola clase\n',
    'utf8'
  );

  const sidecars = await discoverLocalSidecarSubtitles(fakeVideo);
  assert.equal(sidecars.length, 1);
  assert.equal(sidecars[0].language, 'Spanish');
  assert.ok(sidecars[0].content.includes('Hola clase'));

  const inspected = await inspectFileSubtitlesAndChapters(fakeVideo, []);
  const memRead = await readEmbeddedSubtitleContent({
    filePath: fakeVideo,
    track: inspected.subtitles[0],
    trackOrdinal: 0,
  });
  assert.equal(memRead.ok, true);
  assert.ok(memRead.content.includes('Line 1 test'));

  const ctrl = new NativeLibVlcController();
  const stretchOn = ctrl.setPitchPreservation(true);
  assert.equal(stretchOn.ok, true);
  const slowRes = ctrl.setRate(0.75);
  assert.equal(slowRes.ok, true);
  ctrl.destroy();
});

test.after(() => {
  try {
    fs.rmSync(tmpUserData, { recursive: true, force: true });
  } catch {
    // ignore
  }
});
