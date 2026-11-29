#!/usr/bin/env node
/**
 * Compiles native/lumina_native.cpp into a native shared library:
 *  - Windows: resources/native/lumina_native.dll (MSVC cl.exe or MinGW g++)
 *  - Linux:   resources/native/liblumina_native.so (g++ / clang++)
 *  - macOS:   resources/native/liblumina_native.dylib (clang++)
 */

import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'native', 'lumina_native.cpp');
const OUT_DIR = path.join(ROOT, 'resources', 'native');

function log(msg) {
  console.log(`[lumina-native-cpp] ${msg}`);
}

function commandExists(cmd) {
  try {
    execFileSync(process.platform === 'win32' ? 'where' : 'which', [cmd], {
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

function findVsDevCmd() {
  const vswhere = path.join(
    process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
    'Microsoft Visual Studio',
    'Installer',
    'vswhere.exe'
  );
  if (!fs.existsSync(vswhere)) return null;
  try {
    const installPath = execFileSync(
      vswhere,
      ['-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'],
      { encoding: 'utf8' }
    ).trim();
    if (!installPath) return null;
    const vcvars = path.join(installPath, 'VC', 'Auxiliary', 'Build', 'vcvars64.bat');
    return fs.existsSync(vcvars) ? vcvars : null;
  } catch {
    return null;
  }
}

function main() {
  if (!fs.existsSync(SRC)) {
    console.error(`[lumina-native-cpp] Missing C++ source: ${SRC}`);
    process.exit(1);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  if (process.platform === 'win32') {
    const outDll = path.join(OUT_DIR, 'lumina_native.dll');
    const objFile = path.join(OUT_DIR, 'lumina_native.obj');
    const vcvars = findVsDevCmd();

    if (commandExists('cl')) {
      log('Compiling C++17 native core with MSVC cl.exe (/O2 /LD /std:c++17)...');
      execFileSync(
        'cl',
        ['/nologo', '/O2', '/LD', '/std:c++17', '/EHsc', '/MD', SRC, `/Fo:${objFile}`, `/Fe:${outDll}`],
        { cwd: OUT_DIR, stdio: 'inherit' }
      );
    } else if (vcvars) {
      log(`Compiling C++17 native core via Visual Studio toolchain (${vcvars})...`);
      const cmd = `call "${vcvars}" && cl /nologo /O2 /LD /std:c++17 /EHsc /MD "${SRC}" /Fo:"${objFile}" /Fe:"${outDll}"`;
      execSync(cmd, { cwd: OUT_DIR, stdio: 'inherit', shell: 'cmd.exe' });
    } else if (commandExists('g++')) {
      log('Compiling C++17 native core with MinGW g++ (-O3 -shared -std=c++17)...');
      execFileSync(
        'g++',
        ['-O3', '-shared', '-std=c++17', '-static-libgcc', '-static-libstdc++', SRC, '-o', outDll],
        { cwd: OUT_DIR, stdio: 'inherit' }
      );
    } else {
      console.error('[lumina-native-cpp] No Windows C++ compiler (MSVC cl.exe or g++) found.');
      process.exit(1);
    }

    // Clean intermediate MSVC files
    for (const ext of ['.obj', '.exp', '.lib']) {
      const artifact = path.join(OUT_DIR, `lumina_native${ext}`);
      if (fs.existsSync(artifact)) fs.rmSync(artifact, { force: true });
    }
    log(`Built Windows C++17 library: ${outDll} (${(fs.statSync(outDll).size / 1024).toFixed(1)} KB)`);
    return;
  }

  if (process.platform === 'darwin') {
    const outDylib = path.join(OUT_DIR, 'liblumina_native.dylib');
    log('Compiling C++17 native core with clang++ (-O3 -dynamiclib -std=c++17)...');
    execFileSync(
      'clang++',
      ['-O3', '-dynamiclib', '-fPIC', '-std=c++17', SRC, '-o', outDylib],
      { stdio: 'inherit' }
    );
    log(`Built macOS C++17 library: ${outDylib} (${(fs.statSync(outDylib).size / 1024).toFixed(1)} KB)`);
    return;
  }

  // Linux
  const outSo = path.join(OUT_DIR, 'liblumina_native.so');
  const cxx = commandExists('g++') ? 'g++' : 'clang++';
  log(`Compiling C++17 native core with ${cxx} (-O3 -shared -fPIC -std=c++17)...`);
  execFileSync(
    cxx,
    ['-O3', '-shared', '-fPIC', '-std=c++17', '-pthread', SRC, '-o', outSo, '-ldl'],
    { stdio: 'inherit' }
  );
  log(`Built Linux C++17 library: ${outSo} (${(fs.statSync(outSo).size / 1024).toFixed(1)} KB)`);
}

main();
