import type { WebFrameMain } from 'electron';

export const ALLOWED_TRUSTED_HOSTS = new Set([
  'www.videolan.org',
  'videolan.org',
  'images.videolan.org',
  'download.videolan.org',
  'www.electronjs.org',
]);

/**
 * Verifies whether a renderer sender frame belongs exclusively to Lumina's UI
 * (packaged local HTML or Vite dev loopback origin).
 */
export function isTrustedAppSenderUrl(urlString: string, isDev: boolean): boolean {
  if (!urlString) return false;
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol === 'file:') {
      return true;
    }
    if (
      isDev &&
      parsed.protocol === 'http:' &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      (parsed.port === '3000' || parsed.port === '5173')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Only allows opening documented HTTPS documentation or security bulletin URLs externally.
 */
export function isAllowedExternalUrl(urlString: string): boolean {
  if (!urlString) return false;
  try {
    const parsed = new URL(urlString);
    return parsed.protocol === 'https:' && ALLOWED_TRUSTED_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function assertValidIpcSender(
  senderFrame: WebFrameMain | null | undefined,
  isDev: boolean
): void {
  const frameUrl = senderFrame?.url ?? '';
  if (!isTrustedAppSenderUrl(frameUrl, isDev)) {
    throw new Error(`Blocked unauthorized IPC request from origin: ${frameUrl || 'unknown'}`);
  }
}

/**
 * Validates non-empty local filesystem paths passed via IPC against control bytes,
 * URL scheme spoofing, UNC network shares, and oversized path DoS.
 */
export function validateSafeIpcFilePath(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'IPC path argument must be a string.' };
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 4096) {
    return { ok: false, error: 'IPC path must be between 1 and 4096 characters.' };
  }
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    return { ok: false, error: 'Blocked control characters in file path.' };
  }
  if (/^(https?|javascript|data|vbscript|file):/i.test(trimmed) || trimmed.startsWith('\\\\')) {
    return { ok: false, error: 'Remote URLs and UNC network paths are blocked.' };
  }
  return { ok: true, value: trimmed };
}

export function validateFiniteRange(raw: unknown, min: number, max: number, label: string): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    throw new Error(`Invalid numeric IPC argument for ${label}`);
  }
  return Math.max(min, Math.min(max, raw));
}

/**
 * Strict Content-Security-Policy for packaged Electron app windows.
 * Permits local bundled assets, blob/data artwork previews, and local 127.0.0.1
 * native libVLC MJPEG/audio loopback streams without enabling eval or remote scripts.
 */
export const PACKAGED_CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: file: http://127.0.0.1:*",
  "media-src 'self' blob: file: http://127.0.0.1:*",
  "font-src 'self' data:",
  "connect-src 'self' blob: http://127.0.0.1:*",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');
