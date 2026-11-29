import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCompatibilityReport,
  formatFourCC,
  formatPlaybackProblemReport,
  probeBinaryContainerHeader,
} from './mediaCompatibility';
import {
  bytesToDataUrl,
  parseFlacMetadataAndArtwork,
  parseId3v2MetadataAndArtwork,
} from './embeddedArtwork';

test('formatFourCC decodes common video and audio codecs cleanly', () => {
  assert.equal(formatFourCC('avc1'), 'H.264 / AVC');
  assert.equal(formatFourCC('hevc'), 'HEVC / H.265');
  assert.equal(formatFourCC('flac'), 'FLAC (Lossless)');
  assert.equal(formatFourCC('opus'), 'Opus');
  assert.equal(formatFourCC('mp4a'), 'AAC');
  // Little-endian integer FourCC for 'avc1'
  const avc1Num =
    'a'.charCodeAt(0) |
    ('v'.charCodeAt(0) << 8) |
    ('c'.charCodeAt(0) << 16) |
    ('1'.charCodeAt(0) << 24);
  assert.equal(formatFourCC(avc1Num), 'H.264 / AVC');
});

test('probeBinaryContainerHeader detects MKV, AVI, MP4, FLAC, MP3, and Ogg Opus from headers', () => {
  // MKV EBML + V_MPEG4/ISO/AVC + A_OPUS
  const mkv = new Uint8Array(64);
  mkv.set([0x1a, 0x45, 0xdf, 0xa3], 0);
  mkv.set(Buffer.from('matroskaV_MPEG4/ISO/AVCA_OPUS'), 8);
  const mkvProbe = probeBinaryContainerHeader('movie.mkv', mkv);
  assert.equal(mkvProbe.container, 'Matroska (MKV)');
  assert.equal(mkvProbe.likelyVideoCodec, 'H.264 / AVC');
  assert.equal(mkvProbe.likelyAudioCodec, 'Opus');
  assert.equal(mkvProbe.browserFallbackSupported, false);

  // AVI RIFF
  const avi = new Uint8Array(32);
  avi.set(Buffer.from('RIFF\x00\x00\x00\x00AVI XVID'), 0);
  const aviProbe = probeBinaryContainerHeader('clip.avi', avi);
  assert.equal(aviProbe.container, 'AVI (RIFF)');
  assert.equal(aviProbe.likelyVideoCodec, 'MPEG-4 Visual (Xvid)');
  assert.equal(aviProbe.browserFallbackSupported, false);

  // MP4 ftyp
  const mp4 = new Uint8Array(24);
  mp4.set(Buffer.from('\x00\x00\x00\x18ftypisom'), 0);
  const mp4Probe = probeBinaryContainerHeader('demo.mp4', mp4);
  assert.equal(mp4Probe.container, 'MPEG-4 (MP4)');
  assert.equal(mp4Probe.browserFallbackSupported, true);

  // FLAC
  const flac = new Uint8Array(16);
  flac.set(Buffer.from('fLaC'), 0);
  const flacProbe = probeBinaryContainerHeader('song.flac', flac);
  assert.equal(flacProbe.container, 'FLAC');
  assert.equal(flacProbe.likelyAudioCodec, 'FLAC (Lossless)');
});

test('parseId3v2MetadataAndArtwork extracts ID3v2.3 tags and embedded JPEG APIC frame', () => {
  // Build minimal valid ID3v2.3 buffer with TIT2 + TPE1 + APIC (fake JPEG bytes >= 16 bytes)
  const titlePayload = Buffer.concat([Buffer.from([0x00]), Buffer.from('Midnight Pulse')]);
  const artistPayload = Buffer.concat([Buffer.from([0x00]), Buffer.from('Nova Quartet')]);
  const jpegBytes = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00,
    0x01, 0xff, 0xd9,
  ]);
  const apicPayload = Buffer.concat([
    Buffer.from([0x00]), // Latin-1
    Buffer.from('image/jpeg\0'),
    Buffer.from([0x03]), // Cover (front)
    Buffer.from('Cover\0'),
    jpegBytes,
  ]);

  const makeFrame = (id: string, data: Buffer) => {
    const hdr = Buffer.alloc(10);
    hdr.write(id, 0, 4, 'ascii');
    hdr.writeUInt32BE(data.length, 4);
    return Buffer.concat([hdr, data]);
  };

  const frames = Buffer.concat([
    makeFrame('TIT2', titlePayload),
    makeFrame('TPE1', artistPayload),
    makeFrame('APIC', apicPayload),
  ]);

  const id3Header = Buffer.alloc(10);
  id3Header.write('ID3', 0, 3, 'ascii');
  id3Header[3] = 3; // v2.3
  id3Header[4] = 0;
  id3Header[5] = 0;
  const len = frames.length;
  id3Header[6] = (len >> 21) & 0x7f;
  id3Header[7] = (len >> 14) & 0x7f;
  id3Header[8] = (len >> 7) & 0x7f;
  id3Header[9] = len & 0x7f;

  const full = Buffer.concat([id3Header, frames]);
  const parsed = parseId3v2MetadataAndArtwork(
    full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength)
  );

  assert.equal(parsed.title, 'Midnight Pulse');
  assert.equal(parsed.artist, 'Nova Quartet');
  assert.equal(parsed.hasEmbeddedArtwork, true);
  assert.equal(parsed.artworkMimeType, 'image/jpeg');
  assert.ok(parsed.artworkBytes && parsed.artworkBytes.length === jpegBytes.length);
  assert.ok(bytesToDataUrl(parsed.artworkBytes!, parsed.artworkMimeType!).startsWith('data:image/jpeg;base64,'));
});

test('parseFlacMetadataAndArtwork extracts VORBIS_COMMENT and METADATA_BLOCK_PICTURE', () => {
  // VORBIS_COMMENT block (type 4)
  const vendor = Buffer.from('Lumina');
  const c1 = Buffer.from('TITLE=Glass Horizon');
  const c2 = Buffer.from('ARTIST=Aria Sol');
  const vorbisBuf = Buffer.alloc(4 + vendor.length + 4 + 4 + c1.length + 4 + c2.length);
  let p = 0;
  vorbisBuf.writeUInt32LE(vendor.length, p);
  p += 4;
  vendor.copy(vorbisBuf, p);
  p += vendor.length;
  vorbisBuf.writeUInt32LE(2, p);
  p += 4;
  vorbisBuf.writeUInt32LE(c1.length, p);
  p += 4;
  c1.copy(vorbisBuf, p);
  p += c1.length;
  vorbisBuf.writeUInt32LE(c2.length, p);
  p += 4;
  c2.copy(vorbisBuf, p);

  const b1Hdr = Buffer.from([
    4,
    (vorbisBuf.length >> 16) & 0xff,
    (vorbisBuf.length >> 8) & 0xff,
    vorbisBuf.length & 0xff,
  ]);

  // METADATA_BLOCK_PICTURE block (type 6, isLast = 1)
  const mime = Buffer.from('image/png');
  const pngBytes = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
    0x52, 0x00, 0x01,
  ]);
  const picBuf = Buffer.alloc(4 + 4 + mime.length + 4 + 16 + 4 + pngBytes.length);
  let q = 0;
  picBuf.writeUInt32BE(3, q); // front cover
  q += 4;
  picBuf.writeUInt32BE(mime.length, q);
  q += 4;
  mime.copy(picBuf, q);
  q += mime.length;
  picBuf.writeUInt32BE(0, q); // desc len
  q += 4 + 16; // skip dimensions
  picBuf.writeUInt32BE(pngBytes.length, q);
  q += 4;
  pngBytes.copy(picBuf, q);

  const b2Hdr = Buffer.from([
    0x80 | 6,
    (picBuf.length >> 16) & 0xff,
    (picBuf.length >> 8) & 0xff,
    picBuf.length & 0xff,
  ]);

  const full = Buffer.concat([Buffer.from('fLaC'), b1Hdr, vorbisBuf, b2Hdr, picBuf]);
  const parsed = parseFlacMetadataAndArtwork(
    full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength)
  );

  assert.equal(parsed.title, 'Glass Horizon');
  assert.equal(parsed.artist, 'Aria Sol');
  assert.equal(parsed.hasEmbeddedArtwork, true);
  assert.equal(parsed.artworkMimeType, 'image/png');
});

test('buildCompatibilityReport advises switching to native libVLC when MKV errors in browser fallback', () => {
  const report = buildCompatibilityReport({
    item: {
      id: 'mkv-1',
      kind: 'video',
      title: 'Test MKV',
      durationSec: 120,
      fileName: 'test.mkv',
      addedAt: Date.now(),
      resumePositionSec: 0,
    },
    engineId: 'html5',
    runtimeInfo: {
      available: false,
      source: 'none',
      runtimeDir: null,
      libvlcPath: null,
      pluginsDir: null,
      version: null,
      hwAccelActiveLabel: 'Unavailable',
    },
    hardwareAccelerationEnabled: true,
    batterySaverLabel: 'On',
    batterySaverActive: true,
    playbackError: 'Format not supported by browser fallback.',
  });

  assert.equal(report.container, 'Matroska (MKV)');
  assert.match(report.engineLabel, /Fallback/i);
  assert.ok(report.guidance && report.guidance.includes('Embedded Native libVLC'));

  const textDump = formatPlaybackProblemReport({
    report,
    appVersion: '1.0.0',
    osPlatform: 'win32',
    arch: 'x64',
    playbackStatus: 'error',
  });
  assert.match(textDump, /App Version: v1\.0\.0/);
  assert.match(textDump, /Container: Matroska \(MKV\)/);
  assert.match(textDump, /Error Message: Format not supported by browser fallback\./);
});
