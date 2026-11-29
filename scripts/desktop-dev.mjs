import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DEV_URL = 'http://127.0.0.1:3000';
const NPM_CMD = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const NPX_CMD = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function checkServerReady() {
  return new Promise((resolve) => {
    const req = http.get(DEV_URL, (res) => {
      res.resume();
      resolve(res.statusCode !== undefined && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(800, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkServerReady()) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function main() {
  // 1. Compile Electron main + preload scripts
  const compile = spawnSync(NPM_CMD, ['run', 'desktop:compile'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (compile.status !== 0) {
    process.exit(compile.status ?? 1);
  }

  // 2. Start local Vite + Express dev server if port 3000 is not already listening
  let serverProc = null;
  const alreadyRunning = await checkServerReady();
  if (!alreadyRunning) {
    serverProc = spawn(NPX_CMD, ['tsx', 'server.ts'], {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, PORT: '3000' },
    });
    const ready = await waitForServer();
    if (!ready) {
      console.error('Timed out waiting for local dev server on http://127.0.0.1:3000');
      serverProc.kill();
      process.exit(1);
    }
  }

  // 3. Launch Electron pointing at the compiled desktop shell
  const electronProc = spawn(NPX_CMD, ['electron', '.'], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  const cleanup = () => {
    if (serverProc && !serverProc.killed) {
      serverProc.kill();
    }
  };

  process.on('SIGINT', () => {
    cleanup();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    cleanup();
    process.exit(0);
  });

  electronProc.on('exit', (code) => {
    cleanup();
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
