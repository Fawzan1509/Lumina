#!/usr/bin/env node
/**
 * Builds and validates the complete Windows x64 Lumina Media Player package and NSIS Setup .exe:
 *   1. Ensures @koromix/koffi-win32-x64 native addon is present for Windows x64 FFI.
 *   2. Verifies bundled 64-bit VLC runtime (resources/vlc/libvlc.dll, libvlccore.dll, plugins/).
 *   3. Compiles Vite renderer (`dist/`) + Electron main/preload (`dist-electron/`).
 *   4. Packages `release/win-unpacked/` with electron-builder (--win --dir).
 *   5. Compiles a full Windows NSIS Setup installer (`release/Lumina Media Player-Setup-1.0.0-x64.exe`)
 *      using native makensis (works cleanly on both Windows and Linux without requiring Wine).
 *   6. Validates every required artifact and byte size; fails loudly if anything is missing or empty.
 */

import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const RELEASE_DIR = path.join(ROOT, 'release');
const UNPACKED_DIR = path.join(RELEASE_DIR, 'win-unpacked');
const VLC_DIR = path.join(ROOT, 'resources', 'vlc');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const APP_VERSION = pkg.version || '1.0.0';
const PRODUCT_NAME = 'Lumina Media Player';
const INSTALLER_NAME = `${PRODUCT_NAME}-Setup-${APP_VERSION}-x64.exe`;
const INSTALLER_PATH = path.join(RELEASE_DIR, INSTALLER_NAME);

function log(msg) {
  console.log(`[lumina-win-build] ${msg}`);
}

function fail(msg) {
  console.error(`[lumina-win-build] ERROR: ${msg}`);
  process.exit(1);
}

function countDllsRecursive(dir) {
  if (!fs.existsSync(dir)) return 0;
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countDllsRecursive(full);
    else if (entry.name.toLowerCase().endsWith('.dll')) count += 1;
  }
  return count;
}

function ensureKoffiWin32X64() {
  const koffiWinDir = path.join(ROOT, 'node_modules', '@koromix', 'koffi-win32-x64');
  const nodeBinary = path.join(koffiWinDir, 'win32_x64', 'koffi.node');
  if (fs.existsSync(nodeBinary) && fs.statSync(nodeBinary).size > 100_000) {
    log(`Verified Windows native addon: @koromix/koffi-win32-x64/win32_x64/koffi.node (${(fs.statSync(nodeBinary).size / 1024).toFixed(0)} KB)`);
    return;
  }

  const koffiPkgPath = path.join(ROOT, 'node_modules', 'koffi', 'package.json');
  const koffiVersion = fs.existsSync(koffiPkgPath)
    ? JSON.parse(fs.readFileSync(koffiPkgPath, 'utf8')).version
    : '3.3.8';

  log(`Fetching @koromix/koffi-win32-x64@${koffiVersion} for Windows x64 cross-packaging...`);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumina-koffi-win-'));
  try {
    const tarballName = execFileSync(
      'npm',
      ['pack', `@koromix/koffi-win32-x64@${koffiVersion}`, '--silent'],
      { cwd: tmpDir, encoding: 'utf8' }
    )
      .trim()
      .split('\n')
      .pop()
      .trim();
    fs.mkdirSync(koffiWinDir, { recursive: true });
    execFileSync('tar', ['-xzf', path.join(tmpDir, tarballName), '--strip-components=1', '-C', koffiWinDir]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (!fs.existsSync(nodeBinary) || fs.statSync(nodeBinary).size < 100_000) {
    fail('Failed to stage @koromix/koffi-win32-x64/koffi.node');
  }
  log(`Staged @koromix/koffi-win32-x64/koffi.node (${(fs.statSync(nodeBinary).size / 1024).toFixed(0)} KB)`);
}

function verifyBundledVlcRuntime() {
  const libvlc = path.join(VLC_DIR, 'libvlc.dll');
  const libvlccore = path.join(VLC_DIR, 'libvlccore.dll');
  const pluginsDir = path.join(VLC_DIR, 'plugins');

  if (!fs.existsSync(libvlc) || fs.statSync(libvlc).size < 50_000) {
    fail(
      `Missing bundled ${libvlc}. Run "node scripts/stage-vlc-runtime.mjs <path-to-64bit-VLC>" first.`
    );
  }
  if (!fs.existsSync(libvlccore) || fs.statSync(libvlccore).size < 500_000) {
    fail(
      `Missing bundled ${libvlccore}. Run "node scripts/stage-vlc-runtime.mjs <path-to-64bit-VLC>" first.`
    );
  }
  const dllCount = countDllsRecursive(pluginsDir);
  if (dllCount < 50) {
    fail(`Bundled VLC plugins folder looks incomplete (${dllCount} DLLs found in ${pluginsDir}).`);
  }
  log(
    `Verified bundled 64-bit VLC runtime: libvlc.dll (${(fs.statSync(libvlc).size / 1024).toFixed(0)} KB), libvlccore.dll (${(fs.statSync(libvlccore).size / 1024 / 1024).toFixed(2)} MB), ${dllCount} plugin DLLs.`
  );
}

function findNsisBinary() {
  const cacheRoot = path.join(os.homedir(), '.cache', 'electron-builder');
  if (fs.existsSync(cacheRoot)) {
    for (const entry of fs.readdirSync(cacheRoot)) {
      if (!entry.startsWith('nsis-')) continue;
      const baseDir = path.join(cacheRoot, entry);
      for (const sub of fs.readdirSync(baseDir)) {
        const candidateDir = path.join(baseDir, sub);
        if (!fs.statSync(candidateDir).isDirectory()) continue;
        const binPath =
          process.platform === 'win32'
            ? path.join(candidateDir, 'Bin', 'makensis.exe')
            : process.platform === 'darwin'
            ? path.join(candidateDir, 'mac', 'makensis')
            : path.join(candidateDir, 'linux', 'makensis');
        if (fs.existsSync(binPath)) {
          return { nsisDir: candidateDir, binPath };
        }
      }
    }
  }
  // Fallback to system PATH
  return {
    nsisDir: null,
    binPath: process.platform === 'win32' ? 'makensis.exe' : 'makensis',
  };
}

function toNsisPath(p) {
  return process.platform === 'win32' ? p : p.replace(/\\/g, '/');
}

function buildNsisSetupInstaller() {
  const { nsisDir, binPath } = findNsisBinary();
  log(`Compiling Windows NSIS Setup installer using: ${binPath}`);

  const licenseFile = path.join(ROOT, 'THIRD_PARTY_LICENSES.md');
  if (!fs.existsSync(licenseFile)) {
    fail(`Missing ${licenseFile}`);
  }

  // Remove any stale installer before building
  if (fs.existsSync(INSTALLER_PATH)) {
    fs.unlinkSync(INSTALLER_PATH);
  }

  const nsiScript = `
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"

Name "${PRODUCT_NAME} ${APP_VERSION}"
OutFile "${toNsisPath(INSTALLER_PATH)}"
InstallDir "$LOCALAPPDATA\\Programs\\${PRODUCT_NAME}"
InstallDirRegKey HKCU "Software\\${PRODUCT_NAME}" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID zlib
ManifestDPIAware true

!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\\${PRODUCT_NAME}.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Launch ${PRODUCT_NAME}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "${toNsisPath(licenseFile)}"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "${PRODUCT_NAME} (required)" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  File /r "${toNsisPath(UNPACKED_DIR)}/*"

  WriteRegStr HKCU "Software\\${PRODUCT_NAME}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuminaMediaPlayer" "DisplayName" "${PRODUCT_NAME}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuminaMediaPlayer" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuminaMediaPlayer" "Publisher" "Lumina Media Player"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuminaMediaPlayer" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuminaMediaPlayer" "DisplayIcon" "$INSTDIR\\${PRODUCT_NAME}.exe"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuminaMediaPlayer" "UninstallString" '"$INSTDIR\\Uninstall ${PRODUCT_NAME}.exe"'
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuminaMediaPlayer" "NoModify" 1
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuminaMediaPlayer" "NoRepair" 1

  \${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuminaMediaPlayer" "EstimatedSize" "$0"

  WriteUninstaller "$INSTDIR\\Uninstall ${PRODUCT_NAME}.exe"

  CreateDirectory "$SMPROGRAMS\\${PRODUCT_NAME}"
  CreateShortcut "$SMPROGRAMS\\${PRODUCT_NAME}\\${PRODUCT_NAME}.lnk" "$INSTDIR\\${PRODUCT_NAME}.exe"
  CreateShortcut "$SMPROGRAMS\\${PRODUCT_NAME}\\Uninstall ${PRODUCT_NAME}.lnk" "$INSTDIR\\Uninstall ${PRODUCT_NAME}.exe"
  CreateShortcut "$DESKTOP\\${PRODUCT_NAME}.lnk" "$INSTDIR\\${PRODUCT_NAME}.exe"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\\${PRODUCT_NAME}.lnk"
  Delete "$SMPROGRAMS\\${PRODUCT_NAME}\\${PRODUCT_NAME}.lnk"
  Delete "$SMPROGRAMS\\${PRODUCT_NAME}\\Uninstall ${PRODUCT_NAME}.lnk"
  RMDir "$SMPROGRAMS\\${PRODUCT_NAME}"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuminaMediaPlayer"
  DeleteRegKey HKCU "Software\\${PRODUCT_NAME}"
SectionEnd
`;

  const nsiPath = path.join(os.tmpdir(), `lumina-installer-${Date.now()}.nsi`);
  fs.writeFileSync(nsiPath, nsiScript, 'utf8');

  const env = { ...process.env };
  if (nsisDir) {
    env.NSISDIR = nsisDir;
  }

  try {
    execFileSync(binPath, ['-V2', nsiPath], { stdio: 'inherit', env });
  } finally {
    if (fs.existsSync(nsiPath)) fs.unlinkSync(nsiPath);
  }
}

function validateReleaseOutputs() {
  const exePath = path.join(UNPACKED_DIR, `${PRODUCT_NAME}.exe`);
  const asarPath = path.join(UNPACKED_DIR, 'resources', 'app.asar');
  const koffiUnpacked = path.join(
    UNPACKED_DIR,
    'resources',
    'app.asar.unpacked',
    'node_modules',
    '@koromix',
    'koffi-win32-x64',
    'win32_x64',
    'koffi.node'
  );
  const vlcLib = path.join(UNPACKED_DIR, 'resources', 'vlc', 'libvlc.dll');
  const vlcCore = path.join(UNPACKED_DIR, 'resources', 'vlc', 'libvlccore.dll');
  const vlcPlugins = path.join(UNPACKED_DIR, 'resources', 'vlc', 'plugins');
  const licenses = path.join(UNPACKED_DIR, 'resources', 'THIRD_PARTY_LICENSES.md');

  const checks = [
    { label: 'Lumina Media Player.exe', file: exePath, minBytes: 50 * 1024 * 1024 },
    { label: 'resources/app.asar', file: asarPath, minBytes: 1 * 1024 * 1024 },
    { label: 'koffi-win32-x64/koffi.node (unpacked)', file: koffiUnpacked, minBytes: 100 * 1024 },
    { label: 'resources/vlc/libvlc.dll', file: vlcLib, minBytes: 50 * 1024 },
    { label: 'resources/vlc/libvlccore.dll', file: vlcCore, minBytes: 500 * 1024 },
    { label: 'resources/THIRD_PARTY_LICENSES.md', file: licenses, minBytes: 500 },
    { label: INSTALLER_NAME, file: INSTALLER_PATH, minBytes: 100 * 1024 * 1024 },
  ];

  log('Validating final Windows build artifacts...');
  for (const check of checks) {
    if (!fs.existsSync(check.file)) {
      fail(`Missing required artifact: ${check.label} (${check.file})`);
    }
    const size = fs.statSync(check.file).size;
    if (size < check.minBytes) {
      fail(
        `Artifact too small/corrupt: ${check.label} is ${size} bytes (expected >= ${check.minBytes} bytes)`
      );
    }
    log(`  OK  ${check.label}: ${(size / 1024 / 1024).toFixed(2)} MB`);
  }

  const pluginDlls = countDllsRecursive(vlcPlugins);
  if (pluginDlls < 50) {
    fail(`Packaged VLC plugins folder has only ${pluginDlls} DLLs (expected >= 50).`);
  }
  log(`  OK  resources/vlc/plugins: ${pluginDlls} plugin DLLs`);
}

function main() {
  ensureKoffiWin32X64();
  verifyBundledVlcRuntime();

  if (process.platform === 'win32') {
    log('Compiling C++17 native performance core (resources/native/lumina_native.dll)...');
    execSync('npm run native:build', { cwd: ROOT, stdio: 'inherit' });
  }

  log('Building renderer (Vite) and Electron main/preload...');
  execSync('npm run build && npm run desktop:compile', { cwd: ROOT, stdio: 'inherit' });

  // Clean stale partial NSIS files before packaging
  if (fs.existsSync(RELEASE_DIR)) {
    for (const f of fs.readdirSync(RELEASE_DIR)) {
      if (f.endsWith('.nsis.7z') || f.endsWith('.exe')) {
        fs.rmSync(path.join(RELEASE_DIR, f), { force: true });
      }
    }
  }

  log('Packaging Windows x64 application directory and NSIS installer...');
  if (process.platform === 'win32') {
    execSync('npx electron-builder --win nsis --publish never --config electron-builder.yml', {
      cwd: ROOT,
      stdio: 'inherit',
    });
  } else {
    execSync('npx electron-builder --win --dir --publish never --config electron-builder.yml', {
      cwd: ROOT,
      stdio: 'inherit',
    });
    buildNsisSetupInstaller();
  }
  validateReleaseOutputs();

  log(`SUCCESS! Windows Setup Installer ready at: ${INSTALLER_PATH}`);
}

main();
