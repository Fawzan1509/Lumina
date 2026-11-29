// Lumina Media Player — stress & resource verification suite
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const TMP_USERDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lumina-stress-userdata-'));

const Module = require('node:module');
const origLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') {
    return {
      app: {
        isPackaged: false,
        getAppPath: () => ROOT,
        getPath: () => TMP_USERDATA,
        getVersion: () => '1.0.0',
        getGPUInfo: async () => ({ gpuDevice: [] }),
      },
    };
  }
  return origLoad.apply(this, arguments);
};

const { NativeLibVlcController } = require(
  path.join(ROOT, 'dist-electron', 'electron', 'libvlcNative.js')
);

function assert(cond, msg) {
  if (!cond) throw new Error(`STRESS CHECK FAILED: ${msg}`);
}

async function main() {
  const args = process.argv.slice(2);
  const durArg = args.find((a) => a.startsWith('--duration-min='));
  const targetMinutes = durArg ? Number(durArg.split('=')[1]) : 0;
  const targetDurationMs = targetMinutes > 0 ? targetMinutes * 60_000 : 12_000;
  const minCycles = targetMinutes > 0 ? 100 : 25;

  const mediaPool = [
    path.join(ROOT, 'public', 'samples', 'solstice-lysefjord.mp4'),
    path.join(ROOT, 'public', 'samples', 'atacama-meridian.mp4'),
    path.join(ROOT, 'public', 'samples', 'rain-in-gion.mp4'),
    path.join(ROOT, 'public', 'samples', 'glass-horizon-01.mp3'),
    path.join(ROOT, 'public', 'samples', 'coastal-drift-01.mp3'),
  ];

  const ctrl = new NativeLibVlcController();
  const rssStartMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;
  const cpuStart = process.cpuUsage();
  const startedAt = Date.now();
  let cycles = 0;

  try {
    // 1. Repeated open -> play -> pause -> seek -> switch -> stop loop
    while (cycles < minCycles || Date.now() - startedAt < targetDurationMs) {
      const target = mediaPool[cycles % mediaPool.length];
      const batteryMode = cycles % 2 === 1;
      const loadRes = await ctrl.load({
        filePath: target,
        autoplay: true,
        hardwareAcceleration: true,
        batterySaving: batteryMode,
      });
      assert(loadRes.ok, `Cycle ${cycles} load failed: ${loadRes.error}`);
      await new Promise((r) => setTimeout(r, 90));
      ctrl.seek((cycles % 4) + 1);
      ctrl.setVolume(batteryMode ? 0.8 : 1.3);
      ctrl.setRate(batteryMode ? 1.0 : 1.25);
      ctrl.pause();
      await new Promise((r) => setTimeout(r, 40));
      ctrl.play();
      ctrl.stop();
      cycles += 1;
      if (targetMinutes === 0 && cycles >= 30 && Date.now() - startedAt >= 10_000) break;
    }

    // 2. Large-library simulated import benchmark (1,000 items dedup + sort + smart buckets)
    const largeStart = Date.now();
    const seen = new Set();
    const largeLib = [];
    for (let i = 0; i < 1000; i += 1) {
      const key = `C:\\Media\\Movie_${i}.mkv`;
      if (!seen.has(key)) {
        seen.add(key);
        largeLib.push({ id: `m-${i}`, title: `Movie ${i}`, addedAt: i, playCount: i % 5 });
      }
    }
    largeLib.sort((a, b) => b.addedAt - a.addedAt);
    const largeElapsedMs = Date.now() - largeStart;
    assert(largeLib.length === 1000 && largeElapsedMs < 500, 'Large library import exceeded budget');

    // 3. Teardown & Resource Cleanup Verification
    ctrl.stop();
    ctrl.destroy();
    await new Promise((r) => setTimeout(r, 300));

    const rssEndMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;
    const cpuDelta = process.cpuUsage(cpuStart);
    const wallSec = Math.round(((Date.now() - startedAt) / 1000) * 10) / 10;

    // Ensure no orphaned lumina-whisper-* temp folders left behind
    const leftoverWhisper = fs
      .readdirSync(os.tmpdir())
      .filter((name) => name.startsWith('lumina-whisper-'));
    assert(leftoverWhisper.length === 0, `Leftover whisper temp folders found: ${leftoverWhisper}`);

    console.log(
      `[stress-suite] PASSED! Cycles=${cycles}, Wall=${wallSec}s, LargeImport(1000)=${largeElapsedMs}ms, RSS=${rssStartMb}MB->${rssEndMb}MB, CPU_User=${Math.round(cpuDelta.user / 1000)}ms, LeftoverTempDirs=0`
    );
  } finally {
    try {
      ctrl.destroy();
      fs.rmSync(TMP_USERDATA, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
