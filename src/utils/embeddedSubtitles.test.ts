// Lumina Media Player — embeddedSubtitles unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifySubtitleCodec,
  extractMatroskaTextSubtitles,
  formatEmbeddedTrackLabel,
  getSubtitleExtractionGuidance,
  inspectMatroskaContainerBytes,
} from './embeddedSubtitles';

function ebmlVint(len: number): Uint8Array {
  if (len < 0x7f) return new Uint8Array([0x80 | len]);
  if (len < 0x3fff) return new Uint8Array([0x40 | ((len >> 8) & 0x3f), len & 0xff]);
  return new Uint8Array([0x20 | ((len >> 16) & 0x1f), (len >> 8) & 0xff, len & 0xff]);
}

function ebmlEl(idBytes: number[], payload: Uint8Array): Uint8Array {
  const sz = ebmlVint(payload.length);
  const out = new Uint8Array(idBytes.length + sz.length + payload.length);
  out.set(idBytes, 0);
  out.set(sz, idBytes.length);
  out.set(payload, idBytes.length + sz.length);
  return out;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

test('classifySubtitleCodec classifies text and bitmap subtitle codecs accurately', () => {
  const srt = classifySubtitleCodec('S_TEXT/UTF8');
  assert.equal(srt.format, 'srt');
  assert.equal(srt.isImageBased, false);
  assert.equal(srt.extractableToText, true);

  const pgs = classifySubtitleCodec('S_HDMV/PGS');
  assert.equal(pgs.format, 'pgs');
  assert.equal(pgs.isImageBased, true);
  assert.equal(pgs.extractableToText, false);
});

test('inspectMatroskaContainerBytes detects tracks, defaults, forced flags, chapters, and extracts SRT text', () => {
  const str = (s: string) => new TextEncoder().encode(s);

  const ebmlHeader = ebmlEl([0x1a, 0x45, 0xdf, 0xa3], str('matroska'));
  const segInfo = ebmlEl([0x15, 0x49, 0xa9, 0x66], ebmlEl([0x2a, 0xd7, 0xb1], new Uint8Array([0x0f, 0x42, 0x40])));

  const subTrack1 = ebmlEl(
    [0xae],
    concatBytes([
      ebmlEl([0xd7], new Uint8Array([3])),
      ebmlEl([0x83], new Uint8Array([0x11])),
      ebmlEl([0x86], str('S_TEXT/UTF8')),
      ebmlEl([0x22, 0xb5, 0x9c], str('eng')),
      ebmlEl([0x53, 0x6e], str('English Dialogue')),
      ebmlEl([0x88], new Uint8Array([1])),
    ])
  );
  const subTrack2 = ebmlEl(
    [0xae],
    concatBytes([
      ebmlEl([0xd7], new Uint8Array([4])),
      ebmlEl([0x83], new Uint8Array([0x11])),
      ebmlEl([0x86], str('S_HDMV/PGS')),
      ebmlEl([0x22, 0xb5, 0x9c], str('jpn')),
      ebmlEl([0x55, 0xaa], new Uint8Array([1])),
    ])
  );
  const tracks = ebmlEl([0x16, 0x54, 0xae, 0x6b], concatBytes([subTrack1, subTrack2]));

  // SimpleBlock for Track 3 at relTimecode 1500ms
  const line = str('Hello from MKV!');
  const sbPayload = new Uint8Array(4 + line.length);
  sbPayload[0] = 0x83; // Track 3 VINT
  sbPayload[1] = (1500 >> 8) & 0xff;
  sbPayload[2] = 1500 & 0xff;
  sbPayload[3] = 0x80;
  sbPayload.set(line, 4);

  const cluster = ebmlEl(
    [0x1f, 0x43, 0xb6, 0x75],
    concatBytes([ebmlEl([0xe7], new Uint8Array([0])), ebmlEl([0xa3], sbPayload)])
  );

  // Chapter atom
  const chapterAtom = ebmlEl(
    [0xb6],
    concatBytes([
      ebmlEl([0x91], new Uint8Array([0])),
      ebmlEl([0x80], ebmlEl([0x85], str('Prologue'))),
    ])
  );
  const chapters = ebmlEl([0x10, 0x43, 0xa7, 0x70], ebmlEl([0x45, 0xb9], chapterAtom));

  const segment = ebmlEl([0x18, 0x53, 0x80, 0x67], concatBytes([segInfo, tracks, chapters, cluster]));
  const mkvBytes = concatBytes([ebmlHeader, segment]);

  const inspected = inspectMatroskaContainerBytes(mkvBytes);
  assert.equal(inspected.subtitles.length, 2);
  assert.equal(inspected.subtitles[0].format, 'srt');
  assert.equal(inspected.subtitles[0].isDefault, true);
  assert.equal(inspected.subtitles[1].isForced, true);
  assert.equal(inspected.subtitles[1].isImageBased, true);
  assert.equal(inspected.chapters[0].title, 'Prologue');

  assert.match(formatEmbeddedTrackLabel(inspected.subtitles[0]), /English Dialogue.*SRT.*Default/);
  assert.match(getSubtitleExtractionGuidance(inspected.subtitles[1]), /require.*OCR|OCR tool/i);

  const srtText = extractMatroskaTextSubtitles(mkvBytes, 3, 'srt');
  assert.match(srtText, /00:00:01,500 --> 00:00:04,000/);
  assert.match(srtText, /Hello from MKV!/);
});
