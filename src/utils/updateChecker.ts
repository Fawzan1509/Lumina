// Lumina Media Player — app & libVLC runtime update checker utilities
import type { NativeVlcRuntimeInfo, UpdateCheckResult } from '../types/media';

export const RECOMMENDED_MIN_VLC_VERSION = '3.0.24';
export const VLC_SECURITY_BULLETIN_URL = 'https://images.videolan.org/security/sb-vlc3024.html';
export const VLC_DOWNLOAD_URL = 'https://www.videolan.org/vlc/download-windows.html';
export const VLC_RELEASES_INDEX_URL = 'https://download.videolan.org/pub/videolan/vlc/';

export interface SemverTuple {
  major: number;
  minor: number;
  patch: number;
}

/**
 * Extracts a clean 3-part version tuple from version strings such as
 * `"3.0.24 Vetinari"`, `"3.0.21-0-g..."`, or `"v1.0.0"`.
 */
export function parseSemver(raw?: string | null): SemverTuple | null {
  if (!raw) return null;
  const match = raw.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]) || 0,
    minor: Number(match[2]) || 0,
    patch: Number(match[3] ?? 0) || 0,
  };
}

export function formatSemver(tuple: SemverTuple | null): string | null {
  if (!tuple) return null;
  return `${tuple.major}.${tuple.minor}.${tuple.patch}`;
}

/**
 * Compares two version strings semantically.
 * Returns -1 if a < b, 0 if equal, 1 if a > b, or null if either cannot be parsed.
 */
export function compareSemver(aRaw?: string | null, bRaw?: string | null): -1 | 0 | 1 | null {
  const a = parseSemver(aRaw);
  const b = parseSemver(bRaw);
  if (!a || !b) return null;
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1;
  return 0;
}

/**
 * Extracts the newest stable VLC version directory from VideoLAN's release mirror HTML.
 */
export function extractLatestVlcVersionFromHtml(html: string): string | null {
  if (!html) return null;
  const matches = html.matchAll(/href=["'](\d+\.\d+\.\d+)\/?["']/gi);
  let best: SemverTuple | null = null;
  for (const match of matches) {
    const candidate = parseSemver(match[1]);
    if (!candidate) continue;
    // Ignore experimental 4.x nightly trees if any appear; prefer stable 3.x or higher full versions only when needed
    if (candidate.major >= 4) continue;
    if (!best || compareSemver(formatSemver(candidate), formatSemver(best)) === 1) {
      best = candidate;
    }
  }
  return formatSemver(best);
}

/**
 * Combines local app/runtime metadata with optional online version discovery into a clear status report.
 */
export function evaluateUpdateStatus(params: {
  appVersion: string;
  latestAppVersion?: string | null;
  runtimeInfo: Pick<NativeVlcRuntimeInfo, 'available' | 'source' | 'version'>;
  latestVlcVersion?: string | null;
  online: boolean;
  checkedAt?: number;
  error?: string;
}): UpdateCheckResult {
  const {
    appVersion,
    latestAppVersion = null,
    runtimeInfo,
    latestVlcVersion = null,
    online,
    checkedAt = Date.now(),
    error,
  } = params;

  const normalizedVlcCurrent = formatSemver(parseSemver(runtimeInfo.version));
  const vlcTargetVersion =
    latestVlcVersion ?? RECOMMENDED_MIN_VLC_VERSION;

  const vlcCmpRecommended = normalizedVlcCurrent
    ? compareSemver(normalizedVlcCurrent, RECOMMENDED_MIN_VLC_VERSION)
    : null;
  const vlcCmpTarget = normalizedVlcCurrent
    ? compareSemver(normalizedVlcCurrent, vlcTargetVersion)
    : null;

  const vlcSecurityAdvisory = Boolean(
    runtimeInfo.available && vlcCmpRecommended !== null && vlcCmpRecommended < 0
  );
  const vlcUpdateAvailable = Boolean(
    runtimeInfo.available &&
      ((vlcCmpTarget !== null && vlcCmpTarget < 0) || vlcSecurityAdvisory)
  );

  const appCmp = latestAppVersion
    ? compareSemver(appVersion, latestAppVersion)
    : null;
  const appUpdateAvailable = Boolean(appCmp !== null && appCmp < 0);

  let summary = '';
  if (!runtimeInfo.available) {
    summary =
      `Lumina v${appVersion}. No native VLC runtime is currently active; install or select VLC ${RECOMMENDED_MIN_VLC_VERSION}+ for security-patched native playback.`;
  } else if (vlcSecurityAdvisory) {
    summary =
      `Security update recommended: active VLC ${normalizedVlcCurrent} is older than ${RECOMMENDED_MIN_VLC_VERSION} (see VideoLAN bulletin sb-vlc3024). Refresh the bundled VLC runtime.`;
  } else if (vlcUpdateAvailable && latestVlcVersion) {
    summary =
      `VLC ${latestVlcVersion} is available (currently using ${normalizedVlcCurrent}). Lumina is v${appVersion}.`;
  } else if (appUpdateAvailable && latestAppVersion) {
    summary =
      `Lumina v${latestAppVersion} is available (installed: v${appVersion}). Active VLC ${normalizedVlcCurrent ?? 'runtime'} meets security baseline ${RECOMMENDED_MIN_VLC_VERSION}.`;
  } else if (!online) {
    summary =
      `Offline check: Lumina v${appVersion} and VLC ${normalizedVlcCurrent ?? 'runtime'} match baseline ${RECOMMENDED_MIN_VLC_VERSION}. Connect online to query VideoLAN for newer builds.`;
  } else {
    summary =
      `Up to date: Lumina v${appVersion} and VLC ${normalizedVlcCurrent ?? 'runtime'} (${latestVlcVersion ? `latest VideoLAN ${latestVlcVersion}` : `>= ${RECOMMENDED_MIN_VLC_VERSION}`}).`;
  }

  return {
    checkedAt,
    appVersion,
    latestAppVersion,
    appUpdateAvailable,
    vlcCurrentVersion: normalizedVlcCurrent ?? runtimeInfo.version,
    vlcRuntimeSource: runtimeInfo.source,
    vlcRecommendedMinVersion: RECOMMENDED_MIN_VLC_VERSION,
    vlcLatestVersion: latestVlcVersion ?? (online ? RECOMMENDED_MIN_VLC_VERSION : null),
    vlcUpdateAvailable,
    vlcSecurityAdvisory,
    vlcSecurityBulletinUrl: VLC_SECURITY_BULLETIN_URL,
    vlcDownloadUrl: VLC_DOWNLOAD_URL,
    online,
    summary,
    error,
  };
}
