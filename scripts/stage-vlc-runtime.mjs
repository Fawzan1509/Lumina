#!/usr/bin/env node
// Lumina Media Player — VLC runtime staging helper
/**
 * Stages a 64-bit Windows VLC runtime into resources/vlc/ for bundling into
 * Lumina Media Player's Windows installer while preserving LGPL/GPL license files.
 *
 * Usage:
 *   node scripts/stage-vlc-runtime.mjs "C:\Program Files\VideoLAN\VLC"
 */
import fs from 'node:fs';
import path from 'node:path';

const sourceArg =
  process.argv[2] ||
  process.env.LUMINA_VLC_SOURCE_DIR ||
  'C:\\Program Files\\VideoLAN\\VLC';

const destDir = path.resolve(process.cwd(), 'resources', 'vlc');

if (!fs.existsSync(sourceArg)) {
  console.error(`[stage-vlc-runtime] Source directory not found: ${sourceArg}`);
  console.error('Install 64-bit VLC from https://www.videolan.org/vlc/ or pass its path as an argument.');
  process.exit(1);
}

const requiredFiles = ['libvlc.dll', 'libvlccore.dll'];
for (const file of requiredFiles) {
  if (!fs.existsSync(path.join(sourceArg, file))) {
    console.error(`[stage-vlc-runtime] Missing required library: ${path.join(sourceArg, file)}`);
    process.exit(1);
  }
}

const pluginsSrc = path.join(sourceArg, 'plugins');
if (!fs.existsSync(pluginsSrc)) {
  console.error(`[stage-vlc-runtime] Missing plugins directory: ${pluginsSrc}`);
  process.exit(1);
}

fs.mkdirSync(destDir, { recursive: true });

// Copy core DLLs and license notices (skip standalone vlc.exe GUI binaries to keep bundle lean)
const copyFiles = [
  'libvlc.dll',
  'libvlccore.dll',
  'COPYING.txt',
  'COPYING.LIB.txt',
  'AUTHORS.txt',
  'NEWS.txt',
  'THANKS.txt',
];

for (const name of copyFiles) {
  const src = path.join(sourceArg, name);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(destDir, name));
  }
}

const pluginsDest = path.join(destDir, 'plugins');
fs.rmSync(pluginsDest, { recursive: true, force: true });
fs.cpSync(pluginsSrc, pluginsDest, { recursive: true });

console.log(`[stage-vlc-runtime] Staged libVLC runtime into ${destDir}`);
console.log('[stage-vlc-runtime] Remember to review THIRD_PARTY_LICENSES.md before distributing.');
