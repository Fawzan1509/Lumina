import type {
  LocalCoverCandidate,
  MediaItem,
  MediaKind,
  MediaTechnicalDetails,
} from '../types/media';
import {
  bytesToDataUrl,
  parseFlacMetadataAndArtwork,
  parseId3v2MetadataAndArtwork,
} from '../utils/embeddedArtwork';
import {
  classifyMediaFile,
  getFileExtension,
  parseMetadataFromFileName,
} from '../utils/libraryUtils';
import { parseEpisodeFromFileNameOrPath } from '../utils/tvShows';
import { probeBinaryContainerHeader } from '../utils/mediaCompatibility';
import { isImageFileName } from '../utils/metadataAudit';
import { saveFileHandle } from './localStore';

export interface ScannedFileCandidate {
  file: File;
  folderPath?: string;
  handle?: FileSystemFileHandle;
}

export interface ScanMediaResult {
  items: MediaItem[];
  coverCandidates: LocalCoverCandidate[];
}

const activeObjectUrls = new Map<string, string>();
const activeLocalFiles = new Map<string, File>();
const activeCoverUrls: string[] = [];

export function registerLocalObjectUrl(itemId: string, file: File): string {
  const existing = activeObjectUrls.get(itemId);
  if (existing) {
    URL.revokeObjectURL(existing);
  }
  const url = URL.createObjectURL(file);
  activeObjectUrls.set(itemId, url);
  activeLocalFiles.set(itemId, file);
  return url;
}

export function getLocalFileForItem(itemId: string): File | undefined {
  return activeLocalFiles.get(itemId);
}

export function revokeLocalObjectUrl(itemId: string): void {
  const existing = activeObjectUrls.get(itemId);
  if (existing) {
    URL.revokeObjectURL(existing);
    activeObjectUrls.delete(itemId);
  }
  activeLocalFiles.delete(itemId);
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function probeMediaElementMetadata(
  url: string,
  kind: MediaKind
): Promise<{ durationSec: number; resolution?: string; thumbnailUrl?: string }> {
  return new Promise((resolve) => {
    const el = document.createElement(kind === 'video' ? 'video' : 'audio');
    el.preload = 'metadata';
    el.muted = true;
    el.src = url;

    let settled = false;
    const finish = (result: {
      durationSec: number;
      resolution?: string;
      thumbnailUrl?: string;
    }) => {
      if (settled) return;
      settled = true;
      el.removeAttribute('src');
      el.load();
      resolve(result);
    };

    const timeout = setTimeout(() => {
      finish({ durationSec: 0 });
    }, 2400);

    el.onloadedmetadata = () => {
      const durationSec = Number.isFinite(el.duration) ? el.duration : 0;
      if (kind === 'audio') {
        clearTimeout(timeout);
        finish({ durationSec });
        return;
      }

      const videoEl = el as HTMLVideoElement;
      const resolution =
        videoEl.videoWidth > 0 && videoEl.videoHeight > 0
          ? `${videoEl.videoWidth}×${videoEl.videoHeight}`
          : undefined;

      try {
        videoEl.currentTime = Math.min(1.5, durationSec * 0.15);
      } catch {
        clearTimeout(timeout);
        finish({ durationSec, resolution });
      }
    };

    if (kind === 'video') {
      const videoEl = el as HTMLVideoElement;
      videoEl.onseeked = () => {
        clearTimeout(timeout);
        let thumbnailUrl: string | undefined;
        try {
          const canvas = document.createElement('canvas');
          const targetWidth = 360;
          const aspect =
            videoEl.videoWidth > 0 && videoEl.videoHeight > 0
              ? videoEl.videoHeight / videoEl.videoWidth
              : 9 / 16;
          canvas.width = targetWidth;
          canvas.height = Math.round(targetWidth * aspect);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
            thumbnailUrl = canvas.toDataURL('image/jpeg', 0.72);
          }
        } catch {
          thumbnailUrl = undefined;
        }
        const durationSec = Number.isFinite(videoEl.duration) ? videoEl.duration : 0;
        const resolution =
          videoEl.videoWidth > 0 && videoEl.videoHeight > 0
            ? `${videoEl.videoWidth}×${videoEl.videoHeight}`
            : undefined;
        finish({ durationSec, resolution, thumbnailUrl });
      };
    }

    el.onerror = () => {
      clearTimeout(timeout);
      finish({ durationSec: 0 });
    };
  });
}

/**
 * Recursively collects files from a FileSystemDirectoryHandle without blocking the UI.
 */
export async function collectFilesFromDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  prefix = '',
  maxFiles = 500
): Promise<ScannedFileCandidate[]> {
  const results: ScannedFileCandidate[] = [];
  const entries = (
    dirHandle as unknown as {
      values: () => AsyncIterable<FileSystemHandle>;
    }
  ).values();

  for await (const entry of entries) {
    if (results.length >= maxFiles) break;
    if (entry.kind === 'file') {
      const fileHandle = entry as FileSystemFileHandle;
      try {
        const file = await fileHandle.getFile();
        results.push({
          file,
          folderPath: prefix || dirHandle.name,
          handle: fileHandle,
        });
      } catch {
        // Skip unreadable files safely
      }
    } else if (entry.kind === 'directory') {
      const subDir = entry as FileSystemDirectoryHandle;
      const nextPrefix = prefix ? `${prefix}/${subDir.name}` : subDir.name;
      const subResults = await collectFilesFromDirectoryHandle(
        subDir,
        nextPrefix,
        maxFiles - results.length
      );
      results.push(...subResults);
    }

    if (results.length % 12 === 0) {
      await yieldToMainThread();
    }
  }

  return results;
}

/**
 * Scans local file candidates asynchronously in non-blocking slices:
 * - Reads real container & codec headers (MKV, MP4, AVI, MOV, WebM, FLAC, MP3, WAV, OGG, Opus)
 * - Extracts embedded cover artwork & tags from MP3 (ID3v2 APIC) and FLAC (METADATA_BLOCK_PICTURE)
 * - Indexes local folder cover images without moving, modifying, or uploading user files
 */
export async function scanMediaCandidates(
  candidates: ScannedFileCandidate[],
  targetKind: MediaKind,
  onProgress?: (scanned: number, total: number, fileName: string) => void
): Promise<ScanMediaResult> {
  const coverCandidates: LocalCoverCandidate[] = [];
  for (const cand of candidates) {
    if (isImageFileName(cand.file.name) && cand.folderPath) {
      const url = URL.createObjectURL(cand.file);
      activeCoverUrls.push(url);
      coverCandidates.push({
        fileName: cand.file.name,
        folderPath: cand.folderPath,
        url,
      });
    }
  }

  const matching = candidates.filter((c) => {
    const detected = classifyMediaFile(c.file.name, c.file.type);
    return detected === targetKind;
  });

  const imported: MediaItem[] = [];

  for (let i = 0; i < matching.length; i++) {
    const candidate = matching[i];
    const { file, folderPath, handle } = candidate;
    onProgress?.(i + 1, matching.length, file.name);

    const id = `local-${targetKind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const sourceUrl = registerLocalObjectUrl(id, file);

    if (handle) {
      await saveFileHandle(id, handle);
    }

    const parsedName = parseMetadataFromFileName(file.name, folderPath, targetKind);
    const extLower = getFileExtension(file.name);

    // Inspect binary container & codec headers locally (first 16 KB)
    let mediaDetails: MediaTechnicalDetails | undefined;
    try {
      const headerBuf = await file.slice(0, 16384).arrayBuffer();
      const probedBin = probeBinaryContainerHeader(file.name, new Uint8Array(headerBuf));
      mediaDetails = {
        container: probedBin.container,
        videoCodec: probedBin.likelyVideoCodec,
        audioCodec: probedBin.likelyAudioCodec,
      };
    } catch {
      const fallbackBin = probeBinaryContainerHeader(file.name);
      mediaDetails = {
        container: fallbackBin.container,
        videoCodec: fallbackBin.likelyVideoCodec,
        audioCodec: fallbackBin.likelyAudioCodec,
      };
    }

    // Extract embedded tags + artwork from MP3 (ID3v2 APIC) or FLAC (METADATA_BLOCK_PICTURE)
    let embeddedTitle: string | undefined;
    let embeddedArtist: string | undefined;
    let embeddedAlbum: string | undefined;
    let embeddedGenre: string | undefined;
    let embeddedYear: number | undefined;
    let embeddedArtworkUrl: string | undefined;
    let hasEmbeddedArtwork = false;

    if (targetKind === 'audio' && (extLower === 'mp3' || extLower === 'flac')) {
      try {
        // Read up to 2 MB of header metadata to capture embedded album artwork cleanly
        const tagSlice = await file.slice(0, Math.min(file.size, 2 * 1024 * 1024)).arrayBuffer();
        const parsed =
          extLower === 'mp3'
            ? parseId3v2MetadataAndArtwork(tagSlice)
            : parseFlacMetadataAndArtwork(tagSlice);
        embeddedTitle = parsed.title;
        embeddedArtist = parsed.artist;
        embeddedAlbum = parsed.album;
        embeddedGenre = parsed.genre;
        embeddedYear = parsed.year;
        if (parsed.hasEmbeddedArtwork && parsed.artworkBytes && parsed.artworkMimeType) {
          embeddedArtworkUrl = bytesToDataUrl(parsed.artworkBytes, parsed.artworkMimeType);
          hasEmbeddedArtwork = true;
        }
      } catch {
        // Ignore malformed tag headers gracefully
      }
    }

    const probed = await probeMediaElementMetadata(sourceUrl, targetKind);
    const extUpper = extLower.toUpperCase();
    const localFilePath =
      typeof window !== 'undefined' && window.luminaDesktop?.getPathForFile
        ? window.luminaDesktop.getPathForFile(file) || undefined
        : undefined;
    const tvMeta =
      targetKind === 'video'
        ? parseEpisodeFromFileNameOrPath(file.name, folderPath || localFilePath)
        : null;

    imported.push({
      id,
      kind: targetKind,
      title: embeddedTitle || parsedName.title,
      artist:
        targetKind === 'audio'
          ? embeddedArtist || parsedName.artist || 'Unknown Artist'
          : undefined,
      album:
        targetKind === 'audio' ? embeddedAlbum || parsedName.album || 'Single' : undefined,
      genre: embeddedGenre,
      year: embeddedYear || parsedName.year,
      durationSec: probed.durationSec,
      artworkUrl: embeddedArtworkUrl || probed.thumbnailUrl,
      hasEmbeddedArtwork,
      sourceUrl,
      fileName: file.name,
      localFilePath,
      folderPath,
      fileSizeBytes: file.size,
      mimeType: file.type || undefined,
      resolution: probed.resolution,
      codecLabel: extUpper || undefined,
      mediaDetails,
      addedAt: Date.now() + i,
      resumePositionSec: 0,
      isSample: false,
      needsRelocate: false,
      ...(tvMeta?.isTvEpisode
        ? {
            isTvEpisode: true,
            showTitle: tvMeta.showTitle,
            seasonNumber: tvMeta.seasonNumber,
            episodeNumber: tvMeta.episodeNumber,
            episodeTitle: tvMeta.episodeTitle,
          }
        : {}),
    });

    await yieldToMainThread();
  }

  return { items: imported, coverCandidates };
}
