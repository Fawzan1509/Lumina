import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express from 'express';
import {
  hasSupportedVlcExtension,
  type ValidatedVlcInputTarget,
  validateVlcCommand,
  validateVlcEndpoint,
} from './src/engine/vlcSecurity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral loopback-only staging directory for browser-picked local files passed to external VLC
const STAGING_DIR = path.join(os.tmpdir(), `lumina-vlc-local-${process.pid}`);
const stagedFiles = new Map<string, { filePath: string; fileName: string; createdAt: number }>();

function cleanupStagedFiles(): void {
  try {
    if (fs.existsSync(STAGING_DIR)) {
      fs.rmSync(STAGING_DIR, { recursive: true, force: true });
    }
  } catch {
    // Ignore cleanup errors on exit
  }
}

process.once('exit', cleanupStagedFiles);
process.once('SIGINT', () => {
  cleanupStagedFiles();
  process.exit(0);
});
process.once('SIGTERM', () => {
  cleanupStagedFiles();
  process.exit(0);
});

function isLoopbackRemoteAddress(addr?: string): boolean {
  if (!addr) return false;
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function detectVlcBinary(): Promise<{ installed: boolean; binaryPath: string | null }> {
  return new Promise((resolve) => {
    if (process.platform === 'win32') {
      const winCandidates = [
        path.join(process.env['ProgramFiles'] || 'C:\\Program Files', 'VideoLAN', 'VLC', 'vlc.exe'),
        path.join(
          process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
          'VideoLAN',
          'VLC',
          'vlc.exe'
        ),
      ];
      for (const candidate of winCandidates) {
        if (fs.existsSync(candidate)) {
          resolve({ installed: true, binaryPath: candidate });
          return;
        }
      }
    }

    const cmd = process.platform === 'win32' ? 'where' : 'which';
    execFile(cmd, ['vlc'], { timeout: 1500 }, (err, stdout) => {
      if (!err && stdout.trim()) {
        resolve({ installed: true, binaryPath: stdout.trim().split('\n')[0].trim() });
        return;
      }
      resolve({ installed: false, binaryPath: null });
    });
  });
}

function resolveSafeFileUriForVlc(
  target: ValidatedVlcInputTarget
): { ok: true; fileUri: string; fileName: string } | { ok: false; error: string } {
  if (target.kind === 'local-token') {
    const entry = stagedFiles.get(target.raw);
    if (!entry || !fs.existsSync(entry.filePath)) {
      return {
        ok: false,
        error: 'Staged local media reference expired. Please play the item again.',
      };
    }
    return {
      ok: true,
      fileUri: pathToFileURL(entry.filePath).href,
      fileName: entry.fileName,
    };
  }

  if (target.kind === 'sample-path') {
    const fileName = target.raw.slice('/samples/'.length);
    const candidateDirs = [
      path.resolve(__dirname, 'public', 'samples'),
      path.resolve(__dirname, 'dist', 'samples'),
    ];
    for (const dir of candidateDirs) {
      const resolved = path.resolve(dir, fileName);
      if (resolved.startsWith(dir + path.sep) && fs.existsSync(resolved)) {
        const stat = fs.statSync(resolved);
        if (stat.isFile()) {
          return {
            ok: true,
            fileUri: pathToFileURL(resolved).href,
            fileName,
          };
        }
      }
    }
    return { ok: false, error: `Sample media file "${fileName}" was not found locally.` };
  }

  let absPath: string;
  if (target.kind === 'file-uri') {
    try {
      absPath = fileURLToPath(target.raw);
    } catch {
      return { ok: false, error: 'Could not resolve local file:// URI.' };
    }
  } else {
    absPath = path.resolve(target.raw);
  }

  if (!hasSupportedVlcExtension(absPath)) {
    return { ok: false, error: 'Unsupported media file extension for VLC.' };
  }

  if (!fs.existsSync(absPath)) {
    return { ok: false, error: `Local media file not found: ${path.basename(absPath)}` };
  }

  const stat = fs.statSync(absPath);
  if (!stat.isFile()) {
    return { ok: false, error: 'Selected path is not a media file.' };
  }

  return {
    ok: true,
    fileUri: pathToFileURL(absPath).href,
    fileName: path.basename(absPath),
  };
}

async function fetchVlcHttpJson(
  baseUrl: string,
  password: string,
  queryParams?: Record<string, string>
): Promise<{ ok: boolean; status: number; data?: unknown; error?: string }> {
  const url = new URL('/requests/status.json', baseUrl);
  if (queryParams) {
    for (const [k, v] of Object.entries(queryParams)) {
      url.searchParams.set(k, v);
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2200);

  try {
    const authToken = Buffer.from(`:${password}`).toString('base64');
    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Basic ${authToken}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (res.status === 401) {
      return {
        ok: false,
        status: 401,
        error: 'VLC rejected the HTTP password. Check the password passed to --http-password.',
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: `VLC HTTP interface returned status ${res.status}.`,
      };
    }

    const data = await res.json();
    return { ok: true, status: 200, data };
  } catch (err: unknown) {
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? 'Timed out connecting to local VLC HTTP interface.'
        : 'Could not reach a running VLC HTTP interface on localhost.';
    return { ok: false, status: 503, error: message };
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  const WIN_INSTALLER_FILENAME = 'Lumina Media Player-Setup-1.0.0-x64.exe';
  const WIN_INSTALLER_PATH = path.resolve(__dirname, 'release', WIN_INSTALLER_FILENAME);
  const MIN_VALID_INSTALLER_BYTES = 100 * 1024 * 1024;

  app.get('/api/desktop/installer-info', (_req, res) => {
    try {
      if (fs.existsSync(WIN_INSTALLER_PATH)) {
        const stat = fs.statSync(WIN_INSTALLER_PATH);
        if (stat.isFile() && stat.size >= MIN_VALID_INSTALLER_BYTES) {
          res.json({
            available: true,
            fileName: WIN_INSTALLER_FILENAME,
            sizeBytes: stat.size,
          });
          return;
        }
      }
    } catch {
      // Ignore fs probe errors
    }
    res.json({ available: false, fileName: WIN_INSTALLER_FILENAME, sizeBytes: 0 });
  });

  app.get('/api/desktop/download-installer', (_req, res) => {
    if (!fs.existsSync(WIN_INSTALLER_PATH)) {
      res.status(404).json({ error: 'Windows installer has not been built yet.' });
      return;
    }
    const stat = fs.statSync(WIN_INSTALLER_PATH);
    if (!stat.isFile() || stat.size < MIN_VALID_INSTALLER_BYTES) {
      res.status(404).json({ error: 'Windows installer artifact is incomplete.' });
      return;
    }
    res.download(WIN_INSTALLER_PATH, WIN_INSTALLER_FILENAME);
  });

  app.get('/api/engine/capabilities', async (req, res) => {
    const hostParam = typeof req.query.host === 'string' ? req.query.host : '127.0.0.1';
    const portParam = typeof req.query.port === 'string' ? Number(req.query.port) : 8080;
    const passwordHeader =
      typeof req.headers['x-vlc-password'] === 'string' ? req.headers['x-vlc-password'] : '';

    const binary = await detectVlcBinary();
    let vlcHttpReachable = false;

    const validated = validateVlcEndpoint(hostParam, portParam);
    if (validated.ok && passwordHeader) {
      const probe = await fetchVlcHttpJson(validated.value.baseUrl, passwordHeader);
      vlcHttpReachable = probe.ok;
    }

    res.json({
      hostPlatform: `${os.platform()} (${os.arch()})`,
      vlcBinaryAvailable: binary.installed,
      vlcHttpReachable,
      nativeLibVlcSupportedInBrowser: false,
      recommendedEngine: vlcHttpReachable ? 'vlc-bridge' : 'html5',
    });
  });

  /**
   * Loopback-only local file staging for browser-imported files so an external local VLC
   * process can open a real file:// path when the browser hides absolute disk paths.
   * Files stay strictly on this machine inside os.tmpdir() and are removed on exit.
   */
  app.post(
    '/api/vlc/stage-local-file',
    express.raw({ type: '*/*', limit: '250mb' }),
    (req, res) => {
      if (!isLoopbackRemoteAddress(req.socket.remoteAddress)) {
        res.status(403).json({
          ok: false,
          error: 'Local VLC file staging is restricted to loopback connections.',
        });
        return;
      }

      const rawNameHeader = req.headers['x-lumina-filename'];
      const rawName =
        typeof rawNameHeader === 'string' ? decodeURIComponent(rawNameHeader) : '';
      const baseName = path.basename(rawName).replace(/[^\w.\- ()]/g, '_');

      if (!baseName || !hasSupportedVlcExtension(baseName)) {
        res.status(400).json({
          ok: false,
          error: 'Unsupported media file extension for external VLC playback.',
        });
        return;
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ ok: false, error: 'Empty media payload.' });
        return;
      }

      try {
        fs.mkdirSync(STAGING_DIR, { recursive: true });
        const tokenId = crypto.randomBytes(12).toString('hex');
        const token = `local-token:${tokenId}`;
        const ext = path.extname(baseName).toLowerCase();
        const stem = path.basename(baseName, ext).slice(0, 64) || 'media';
        const stagedPath = path.resolve(STAGING_DIR, `${stem}-${tokenId}${ext}`);
        if (!stagedPath.startsWith(STAGING_DIR + path.sep)) {
          res.status(400).json({ ok: false, error: 'Invalid filename.' });
          return;
        }

        fs.writeFileSync(stagedPath, req.body);
        stagedFiles.set(token, {
          filePath: stagedPath,
          fileName: baseName,
          createdAt: Date.now(),
        });

        // Keep staging cache bounded (max 12 recent files)
        if (stagedFiles.size > 12) {
          const oldestKey = stagedFiles.keys().next().value;
          if (oldestKey) {
            const oldest = stagedFiles.get(oldestKey);
            stagedFiles.delete(oldestKey);
            if (oldest && fs.existsSync(oldest.filePath)) {
              fs.unlinkSync(oldest.filePath);
            }
          }
        }

        res.json({ ok: true, token, fileName: baseName });
      } catch {
        res.status(500).json({
          ok: false,
          error: 'Failed to prepare local file for external VLC playback.',
        });
      }
    }
  );

  app.post('/api/vlc/status', async (req, res) => {
    const { host = '127.0.0.1', port = 8080, password = '' } = req.body ?? {};
    const endpoint = validateVlcEndpoint(host, port);
    if (!endpoint.ok) {
      res.status(400).json({ ok: false, error: endpoint.error });
      return;
    }

    const result = await fetchVlcHttpJson(
      endpoint.value.baseUrl,
      typeof password === 'string' ? password : ''
    );
    res.status(result.ok ? 200 : result.status).json(result);
  });

  app.post('/api/vlc/command', async (req, res) => {
    const {
      host = '127.0.0.1',
      port = 8080,
      password = '',
      command,
      val,
      input,
    } = req.body ?? {};

    const endpoint = validateVlcEndpoint(host, port);
    if (!endpoint.ok) {
      res.status(400).json({ ok: false, error: endpoint.error });
      return;
    }

    const validatedCmd = validateVlcCommand(command, val, input);
    if (!validatedCmd.ok) {
      res.status(400).json({ ok: false, error: validatedCmd.error });
      return;
    }

    const query: Record<string, string> = { command: validatedCmd.value.command };
    if (validatedCmd.value.val !== undefined) {
      query.val = validatedCmd.value.val;
    }

    if (validatedCmd.value.input) {
      const resolved = resolveSafeFileUriForVlc(validatedCmd.value.input);
      if (!resolved.ok) {
        res.status(400).json({ ok: false, error: resolved.error });
        return;
      }
      query.input = resolved.fileUri;
    }

    const result = await fetchVlcHttpJson(
      endpoint.value.baseUrl,
      typeof password === 'string' ? password : '',
      query
    );
    res.status(result.ok ? 200 : result.status).json(result);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lumina Media Player running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
