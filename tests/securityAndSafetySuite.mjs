// Lumina Media Player — security & safety verification suite
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { buildRealMediaTestLibrary } from './realMediaSuite.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const TMP_USERDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lumina-sec-userdata-'));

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
      },
    };
  }
  return origLoad.apply(this, arguments);
};

const { NativeLibVlcController } = require(
  path.join(ROOT, 'dist-electron', 'electron', 'libvlcNative.js')
);
const {
  assertValidIpcSender,
  isAllowedExternalUrl,
  validateFiniteRange,
  validateSafeIpcFilePath,
} = require(path.join(ROOT, 'dist-electron', 'electron', 'security.js'));
const { inspectFileSubtitlesAndChapters } = require(
  path.join(ROOT, 'dist-electron', 'electron', 'embeddedSubtitles.js')
);

function assert(cond, msg) {
  if (!cond) throw new Error(`SECURITY/SAFETY CHECK FAILED: ${msg}`);
}

function hashFile(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

async function main() {
  const secDir = path.join(TMP_USERDATA, 'media-corpus');
  const suite = buildRealMediaTestLibrary(secDir);

  // Record SHA-256 of EVERY source media file before any playback / metadata parsing
  const allFiles = [
    ...suite.manifest.map((m) => m.filePath),
    ...Object.values(suite.subtitleContainers),
  ];
  const beforeHashes = new Map(allFiles.map((f) => [f, hashFile(f)]));

  const ctrl = new NativeLibVlcController();
  try {
    // 1. Unsafe paths, remote URLs, UNC shares & malformed IPC args must be rejected
    const badPaths = [
      'https://attacker.example/video.mp4',
      'http://192.168.1.99/stream.mkv',
      'file:///C:/Windows/System32/cmd.exe',
      '\\\\evil-nas\\share\\payload.mp4',
      'C:\\test\x00evil.mp4',
      `${'A'.repeat(4500)}.mkv`,
      '',
    ];
    for (const bp of badPaths) {
      assert(validateSafeIpcFilePath(bp).ok === false, `Security gate allowed unsafe path: ${bp}`);
      const loadRes = await ctrl.load({ filePath: bp });
      assert(loadRes.ok === false, `libVLC accepted unsafe path: ${bp}`);
    }

    assert(isAllowedExternalUrl('https://evil.example/phish') === false, 'Allowed untrusted external URL');
    assert(isAllowedExternalUrl('http://videolan.org/') === false, 'Allowed insecure HTTP URL');

    let threwSender = false;
    try {
      assertValidIpcSender({ url: 'https://untrusted.local/exploit.html' }, false);
    } catch {
      threwSender = true;
    }
    assert(threwSender, 'Untrusted IPC sender origin was not blocked');

    let threwRange = false;
    try {
      validateFiniteRange(Number.NaN, 0, 2, 'volume');
    } catch {
      threwRange = true;
    }
    assert(threwRange, 'NaN IPC numeric parameter was not rejected');

    // 2. Process all real, damaged, unicode & extreme filenames without crashing
    for (const file of allFiles) {
      await inspectFileSubtitlesAndChapters(file, []);
      await ctrl.load({ filePath: file, autoplay: false });
      ctrl.stop();
    }

    // 3. Verify 100% file immutability (never deletes, moves, or modifies user media!)
    for (const [filePath, origHash] of beforeHashes.entries()) {
      assert(fs.existsSync(filePath), `User media file vanished: ${filePath}`);
      assert(hashFile(filePath) === origHash, `User media file hash mutated: ${filePath}`);
    }

    console.log(
      `[security-suite] PASSED! Verified ${allFiles.length} local media files remained bit-for-bit untouched and all unsafe IPC/paths/URLs blocked.`
    );
  } finally {
    ctrl.destroy();
    fs.rmSync(TMP_USERDATA, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
