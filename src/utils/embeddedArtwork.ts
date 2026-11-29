/**
 * Pure local binary metadata & embedded artwork extractor for audio files.
 * Supports:
 * - MP3: ID3v2.3 / ID3v2.4 APIC embedded picture frames + TIT2/TPE1/TALB/TYER/TDRC text frames
 * - FLAC: METADATA_BLOCK_PICTURE (block type 6) + VORBIS_COMMENT (block type 4)
 *
 * Runs 100% locally in memory without uploading or modifying original files.
 */

export interface EmbeddedAudioMetadata {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  year?: number;
  artworkBytes?: Uint8Array;
  artworkMimeType?: string;
  hasEmbeddedArtwork: boolean;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readSynchsafe32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function decodeId3Text(bytes: Uint8Array, encoding: number): string {
  try {
    if (encoding === 0) {
      return new TextDecoder('iso-8859-1').decode(bytes).replace(/\0+$/, '').trim();
    }
    if (encoding === 1) {
      // UTF-16 with BOM
      if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
        return new TextDecoder('utf-16be').decode(bytes.subarray(2)).replace(/\0+$/, '').trim();
      }
      if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
        return new TextDecoder('utf-16le').decode(bytes.subarray(2)).replace(/\0+$/, '').trim();
      }
      return new TextDecoder('utf-16le').decode(bytes).replace(/\0+$/, '').trim();
    }
    if (encoding === 2) {
      return new TextDecoder('utf-16be').decode(bytes).replace(/\0+$/, '').trim();
    }
    return new TextDecoder('utf-8').decode(bytes).replace(/\0+$/, '').trim();
  } catch {
    return '';
  }
}

function normalizeImageMime(rawMime: string, pictureBytes: Uint8Array): string {
  const lower = rawMime.trim().toLowerCase();
  if (lower === 'image/jpeg' || lower === 'image/jpg' || lower === 'jpg') return 'image/jpeg';
  if (lower === 'image/png' || lower === 'png') return 'image/png';
  if (lower === 'image/webp') return 'image/webp';
  if (
    pictureBytes.length >= 3 &&
    pictureBytes[0] === 0xff &&
    pictureBytes[1] === 0xd8 &&
    pictureBytes[2] === 0xff
  ) {
    return 'image/jpeg';
  }
  if (
    pictureBytes.length >= 4 &&
    pictureBytes[0] === 0x89 &&
    pictureBytes[1] === 0x50 &&
    pictureBytes[2] === 0x4e &&
    pictureBytes[3] === 0x47
  ) {
    return 'image/png';
  }
  return 'image/jpeg';
}

/**
 * Parses an ID3v2 header buffer (up to e.g. 2 MB) for tags and APIC embedded artwork.
 */
export function parseId3v2MetadataAndArtwork(buffer: ArrayBuffer): EmbeddedAudioMetadata {
  const bytes = new Uint8Array(buffer);
  const result: EmbeddedAudioMetadata = { hasEmbeddedArtwork: false };

  if (bytes.length < 10) return result;
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
    return result;
  }

  const versionMajor = bytes[3];
  if (versionMajor !== 3 && versionMajor !== 4) return result;

  const flags = bytes[5];
  const tagSize = readSynchsafe32(bytes, 6);
  const limit = Math.min(bytes.length, 10 + tagSize);
  let offset = 10;

  // Skip optional extended header
  if ((flags & 0x40) !== 0 && offset + 4 <= limit) {
    const extSize =
      versionMajor === 4 ? readSynchsafe32(bytes, offset) : readUint32BE(bytes, offset);
    offset += versionMajor === 4 ? extSize : extSize + 4;
  }

  while (offset + 10 <= limit) {
    if (bytes[offset] === 0) break;
    const frameId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

    const frameSize =
      versionMajor === 4
        ? readSynchsafe32(bytes, offset + 4)
        : readUint32BE(bytes, offset + 4);
    offset += 10;
    if (frameSize <= 0 || offset + frameSize > limit) break;

    const payload = bytes.subarray(offset, offset + frameSize);

    if (
      frameId === 'TIT2' ||
      frameId === 'TPE1' ||
      frameId === 'TALB' ||
      frameId === 'TCON' ||
      frameId === 'TYER' ||
      frameId === 'TDRC'
    ) {
      if (payload.length > 1) {
        const text = decodeId3Text(payload.subarray(1), payload[0]);
        if (text) {
          if (frameId === 'TIT2' && !result.title) result.title = text;
          else if (frameId === 'TPE1' && !result.artist) result.artist = text;
          else if (frameId === 'TALB' && !result.album) result.album = text;
          else if (frameId === 'TCON' && !result.genre) result.genre = text;
          else if ((frameId === 'TYER' || frameId === 'TDRC') && !result.year) {
            const m = text.match(/\b(19|20)\d{2}\b/);
            if (m) result.year = Number(m[0]);
          }
        }
      }
    } else if (frameId === 'APIC' && !result.hasEmbeddedArtwork && payload.length > 12) {
      const encoding = payload[0];
      let cursor = 1;
      // MIME type is always Latin-1 null-terminated
      const mimeStart = cursor;
      while (cursor < payload.length && payload[cursor] !== 0) cursor++;
      const mimeRaw = new TextDecoder('iso-8859-1').decode(
        payload.subarray(mimeStart, cursor)
      );
      cursor += 1; // skip null
      if (cursor >= payload.length) {
        offset += frameSize;
        continue;
      }
      cursor += 1; // picture type byte

      // Description is null-terminated (1 byte for Latin-1/UTF-8, 2 bytes for UTF-16)
      if (encoding === 1 || encoding === 2) {
        while (cursor + 1 < payload.length) {
          if (payload[cursor] === 0 && payload[cursor + 1] === 0) {
            cursor += 2;
            break;
          }
          cursor += 2;
        }
      } else {
        while (cursor < payload.length && payload[cursor] !== 0) cursor++;
        cursor += 1;
      }

      if (cursor < payload.length) {
        const imgBytes = payload.slice(cursor);
        if (imgBytes.length >= 16) {
          result.artworkBytes = imgBytes;
          result.artworkMimeType = normalizeImageMime(mimeRaw, imgBytes);
          result.hasEmbeddedArtwork = true;
        }
      }
    }

    offset += frameSize;
  }

  return result;
}

/**
 * Parses FLAC metadata blocks (VORBIS_COMMENT + METADATA_BLOCK_PICTURE).
 */
export function parseFlacMetadataAndArtwork(buffer: ArrayBuffer): EmbeddedAudioMetadata {
  const bytes = new Uint8Array(buffer);
  const result: EmbeddedAudioMetadata = { hasEmbeddedArtwork: false };

  // Check "fLaC" magic
  if (
    bytes.length < 8 ||
    bytes[0] !== 0x66 ||
    bytes[1] !== 0x4c ||
    bytes[2] !== 0x61 ||
    bytes[3] !== 0x43
  ) {
    return result;
  }

  let offset = 4;
  let isLast = false;

  while (!isLast && offset + 4 <= bytes.length) {
    const header = bytes[offset];
    isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const blockLength =
      (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
    offset += 4;
    if (offset + blockLength > bytes.length) break;

    const block = bytes.subarray(offset, offset + blockLength);

    if (blockType === 4 && block.length >= 8) {
      // VORBIS_COMMENT
      let c = 0;
      const vendorLen = readUint32LE(block, c);
      c += 4 + vendorLen;
      if (c + 4 <= block.length) {
        const commentCount = readUint32LE(block, c);
        c += 4;
        const utf8 = new TextDecoder('utf-8');
        for (let i = 0; i < commentCount && c + 4 <= block.length; i++) {
          const len = readUint32LE(block, c);
          c += 4;
          if (c + len > block.length) break;
          const entry = utf8.decode(block.subarray(c, c + len));
          c += len;
          const eq = entry.indexOf('=');
          if (eq <= 0) continue;
          const key = entry.slice(0, eq).toUpperCase();
          const val = entry.slice(eq + 1).trim();
          if (!val) continue;
          if (key === 'TITLE' && !result.title) result.title = val;
          else if ((key === 'ARTIST' || key === 'ALBUMARTIST') && !result.artist)
            result.artist = val;
          else if (key === 'ALBUM' && !result.album) result.album = val;
          else if (key === 'GENRE' && !result.genre) result.genre = val;
          else if ((key === 'DATE' || key === 'YEAR') && !result.year) {
            const m = val.match(/\b(19|20)\d{2}\b/);
            if (m) result.year = Number(m[0]);
          }
        }
      }
    } else if (blockType === 6 && !result.hasEmbeddedArtwork && block.length > 32) {
      // METADATA_BLOCK_PICTURE
      let c = 4; // skip picture type (uint32 BE)
      const mimeLen = readUint32BE(block, c);
      c += 4;
      if (c + mimeLen + 4 <= block.length) {
        const mimeRaw = new TextDecoder('iso-8859-1').decode(
          block.subarray(c, c + mimeLen)
        );
        c += mimeLen;
        const descLen = readUint32BE(block, c);
        c += 4 + descLen;
        c += 16; // width, height, depth, indexed colors (4 x uint32)
        if (c + 4 <= block.length) {
          const dataLen = readUint32BE(block, c);
          c += 4;
          if (dataLen >= 16 && c + dataLen <= block.length) {
            const imgBytes = block.slice(c, c + dataLen);
            result.artworkBytes = imgBytes;
            result.artworkMimeType = normalizeImageMime(mimeRaw, imgBytes);
            result.hasEmbeddedArtwork = true;
          }
        }
      }
    }

    offset += blockLength;
  }

  return result;
}

/**
 * Converts extracted image bytes to a compact base64 Data URL for local display & storage.
 */
export function bytesToDataUrl(bytes: Uint8Array, mimeType: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return `data:${mimeType};base64,${base64}`;
}
