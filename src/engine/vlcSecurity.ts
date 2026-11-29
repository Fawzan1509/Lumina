export const ALLOWED_VLC_HOSTS = new Set(['127.0.0.1', 'localhost']);

export const ALLOWED_VLC_COMMANDS = new Set([
  'in_play',
  'in_enqueue',
  'pl_play',
  'pl_pause',
  'pl_stop',
  'seek',
  'volume',
  'rate',
  'pl_empty',
]);

export const SUPPORTED_VLC_MEDIA_EXTENSIONS = new Set([
  'mp4',
  'm4v',
  'mkv',
  'webm',
  'mov',
  'avi',
  'ogv',
  'wmv',
  'flv',
  'ts',
  'm2ts',
  'mpg',
  'mpeg',
  'mp3',
  'flac',
  'm4a',
  'aac',
  'wav',
  'ogg',
  'opus',
  'wma',
  'aiff',
  'alac',
]);

export interface ValidatedVlcEndpoint {
  host: '127.0.0.1' | 'localhost';
  port: number;
  baseUrl: string;
}

export function validateVlcEndpoint(
  hostInput: unknown,
  portInput: unknown
): { ok: true; value: ValidatedVlcEndpoint } | { ok: false; error: string } {
  const host = typeof hostInput === 'string' ? hostInput.trim().toLowerCase() : '';
  if (!ALLOWED_VLC_HOSTS.has(host)) {
    return {
      ok: false,
      error: 'VLC bridge only connects to local loopback addresses (127.0.0.1 or localhost).',
    };
  }

  const port = typeof portInput === 'number' ? portInput : Number(portInput);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    return {
      ok: false,
      error: 'VLC HTTP port must be a valid local port between 1024 and 65535.',
    };
  }

  const safeHost = host === 'localhost' ? 'localhost' : '127.0.0.1';
  return {
    ok: true,
    value: {
      host: safeHost,
      port,
      baseUrl: `http://${safeHost}:${port}`,
    },
  };
}

export function hasSupportedVlcExtension(pathOrName: string): boolean {
  const cleaned = pathOrName.split('?')[0].split('#')[0];
  const lastDot = cleaned.lastIndexOf('.');
  if (lastDot < 0) return false;
  const ext = cleaned.slice(lastDot + 1).toLowerCase();
  return SUPPORTED_VLC_MEDIA_EXTENSIONS.has(ext);
}

export type VlcInputKind = 'sample-path' | 'local-token' | 'file-uri' | 'local-path';

export interface ValidatedVlcInputTarget {
  kind: VlcInputKind;
  raw: string;
}

/**
 * Validates the media input target passed to VLC's `in_play` or `in_enqueue` command.
 * Strictly blocks remote network URLs (http/https/rtsp/smb/ftp) and control characters
 * so VLC only opens verified local media files.
 */
export function validateVlcInputTarget(
  inputRaw: unknown
): { ok: true; value: ValidatedVlcInputTarget } | { ok: false; error: string } {
  if (typeof inputRaw !== 'string') {
    return { ok: false, error: 'VLC playback requires a local media path or file token.' };
  }
  const trimmed = inputRaw.trim();
  if (!trimmed || trimmed.length > 4096) {
    return { ok: false, error: 'Invalid media path length for VLC.' };
  }
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    return { ok: false, error: 'Media path contains illegal control characters.' };
  }

  // 1. Staged local token from loopback-only browser file bridge
  if (trimmed.startsWith('local-token:')) {
    if (!/^local-token:[a-zA-Z0-9_-]{8,64}$/.test(trimmed)) {
      return { ok: false, error: 'Malformed local media token.' };
    }
    return { ok: true, value: { kind: 'local-token', raw: trimmed } };
  }

  // 2. Built-in local sample media under /samples/
  if (trimmed.startsWith('/samples/')) {
    const filePart = trimmed.slice('/samples/'.length);
    if (
      !filePart ||
      filePart.includes('/') ||
      filePart.includes('\\') ||
      filePart.includes('..') ||
      !hasSupportedVlcExtension(filePart)
    ) {
      return { ok: false, error: 'Invalid sample media path.' };
    }
    return { ok: true, value: { kind: 'sample-path', raw: trimmed } };
  }

  // 3. Explicit file:// URI (localhost or empty authority only)
  if (/^file:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'file:') {
        return { ok: false, error: 'Only local file:// URIs are permitted.' };
      }
      if (parsed.hostname && parsed.hostname.toLowerCase() !== 'localhost') {
        return { ok: false, error: 'Remote file:// hosts are not permitted.' };
      }
      if (!hasSupportedVlcExtension(decodeURIComponent(parsed.pathname))) {
        return { ok: false, error: 'Unsupported media file extension for VLC.' };
      }
      return { ok: true, value: { kind: 'file-uri', raw: parsed.href } };
    } catch {
      return { ok: false, error: 'Malformed file:// URI.' };
    }
  }

  // Reject any other URL scheme (http:, https:, rtsp:, smb:, ftp:, javascript:, etc.)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^[a-zA-Z]:[\\/]/.test(trimmed)) {
    return {
      ok: false,
      error: 'Only local media files may be opened in VLC; remote URLs are blocked.',
    };
  }

  // 4. Absolute OS file path (Windows C:\... or POSIX /...)
  const isWindowsAbs = /^[a-zA-Z]:[\\/]/.test(trimmed);
  const isPosixAbs = trimmed.startsWith('/');
  if (!isWindowsAbs && !isPosixAbs) {
    return { ok: false, error: 'Local media path must be an absolute file path.' };
  }
  if (!hasSupportedVlcExtension(trimmed)) {
    return { ok: false, error: 'Unsupported media file extension for VLC.' };
  }

  return { ok: true, value: { kind: 'local-path', raw: trimmed } };
}

export interface ValidatedVlcCommand {
  command: string;
  val?: string;
  input?: ValidatedVlcInputTarget;
}

export function validateVlcCommand(
  commandInput: unknown,
  valInput?: unknown,
  inputParam?: unknown
): { ok: true; value: ValidatedVlcCommand } | { ok: false; error: string } {
  const command = typeof commandInput === 'string' ? commandInput.trim() : '';
  if (!ALLOWED_VLC_COMMANDS.has(command)) {
    return {
      ok: false,
      error: `Unsupported VLC command "${command || 'empty'}".`,
    };
  }

  if (command === 'in_play' || command === 'in_enqueue') {
    const validatedInput = validateVlcInputTarget(inputParam ?? valInput);
    if (!validatedInput.ok) {
      return validatedInput;
    }
    return {
      ok: true,
      value: { command, input: validatedInput.value },
    };
  }

  if (valInput === undefined || valInput === null || valInput === '') {
    return { ok: true, value: { command } };
  }

  const rawVal = String(valInput).trim();
  if (command === 'seek') {
    if (!/^[+-]?\d+(\.\d+)?%?$/.test(rawVal)) {
      return { ok: false, error: 'Seek value must be a numeric second or percentage.' };
    }
    return { ok: true, value: { command, val: rawVal } };
  }

  if (command === 'volume') {
    const num = Number(rawVal);
    if (!Number.isFinite(num) || num < 0 || num > 512) {
      return { ok: false, error: 'Volume must be between 0 and 512 (VLC scale).' };
    }
    return { ok: true, value: { command, val: String(Math.round(num)) } };
  }

  if (command === 'rate') {
    const num = Number(rawVal);
    if (!Number.isFinite(num) || num < 0.25 || num > 4) {
      return { ok: false, error: 'Playback rate must be between 0.25 and 4.0.' };
    }
    return { ok: true, value: { command, val: num.toFixed(2) } };
  }

  return { ok: true, value: { command } };
}
