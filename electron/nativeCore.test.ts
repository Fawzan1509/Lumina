import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import {
  createNativeVlcFrameEngine,
  getNativeCoreStatus,
  probeMediaContainerNative,
  scanMediaDirectoryNative,
} from './nativeCore';

const ROOT = path.resolve(import.meta.dirname, '..');

test('C++17 native core loads cleanly and exposes all native performance features', () => {
  const status = getNativeCoreStatus();
  assert.equal(status.available, true, 'Compiled C++17 native shared library must load');
  assert.ok(status.version?.startsWith('lumina-cpp17-'));
  assert.ok(status.features.includes('cpp-i420-frame-engine'));
  assert.ok(status.features.includes('cpp-ambient-sampler'));
  assert.ok(status.features.includes('cpp-media-scanner'));
});

test('C++17 triple-buffered I420 frame engine pumps frames and computes BT.709 ambient light accurately', () => {
  const engine = createNativeVlcFrameEngine(1280, 720);
  assert.ok(engine, 'NativeCppVlcFrameEngine should initialize');

  try {
    // Initially empty
    assert.equal(engine.pullFrame(0), null);

    // Inject bright white I420 frame (Y=235, U=128, V=128)
    assert.equal(engine.injectTestI420(64, 36, 235, 128, 128), true);
    const frame1 = engine.pullFrame(0);
    assert.ok(frame1, 'First I420 frame should be returned');
    assert.equal(frame1.seq, 1);
    assert.equal(frame1.width, 64);
    assert.equal(frame1.height, 36);
    assert.equal(frame1.i420.byteLength, 64 * 36 + (32 * 18) * 2);
    // White luminance -> high RGB values across all 4 ambient quadrants
    assert.ok(frame1.ambientRgb[0] >= 245 && frame1.ambientRgb[1] >= 245 && frame1.ambientRgb[2] >= 245);

    // Polling with same seq should return null immediately (zero redundant copies)
    assert.equal(engine.pullFrame(frame1.seq), null);

    // Inject dark frame after 6 frames to trigger ambient refresh
    for (let i = 0; i < 5; i += 1) {
      assert.equal(engine.injectTestI420(64, 36, 16, 128, 128), true);
    }
    const frame6 = engine.pullFrame(frame1.seq);
    assert.ok(frame6);
    assert.equal(frame6.seq, 6);
    assert.ok(frame6.ambientRgb[0] <= 10 && frame6.ambientRgb[1] <= 10 && frame6.ambientRgb[2] <= 10);
  } finally {
    engine.destroy();
  }
});

test('C++17 std::filesystem scanner finds sample media files rapidly and header prober identifies MP4/MP3', () => {
  const samplesDir = path.join(ROOT, 'public', 'samples');
  const scanned = scanMediaDirectoryNative(samplesDir, 1000);
  assert.ok(Array.isArray(scanned), 'Native scanner should return array');
  assert.ok(scanned.length >= 5, `Expected >= 5 sample files, got ${scanned.length}`);
  assert.ok(scanned.some((f) => f.ext === '.mp4' && f.size > 1000));
  assert.ok(scanned.some((f) => f.ext === '.mp3' && f.size > 1000));

  const mp4Label = probeMediaContainerNative(path.join(samplesDir, 'solstice-lysefjord.mp4'));
  assert.equal(mp4Label, 'MPEG-4 (MP4)');

  const mp3Label = probeMediaContainerNative(path.join(samplesDir, 'glass-horizon-01.mp3'));
  assert.equal(mp3Label, 'MP3 (MPEG Audio)');
});
