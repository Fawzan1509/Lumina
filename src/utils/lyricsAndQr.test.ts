// Lumina Media Player — lyrics & QR unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import { getActiveLyricIndex, isSyncedLrcContent, parseLyricsText } from './lyrics';
import { buildPlaybackHandoffUri, buildQrMatrix } from './qrCode';

test('parseLyricsText handles synced LRC and active line index lookup', () => {
  const sample = `[ti:Test]\n[00:05.00]First verse\n[00:12.50]Chorus line\n`;
  assert.equal(isSyncedLrcContent(sample), true);
  const lines = parseLyricsText(sample);
  assert.equal(lines.length, 2);
  assert.equal(getActiveLyricIndex(lines, 6.2), 0);
  assert.equal(getActiveLyricIndex(lines, 13.0), 1);
});

test('buildQrMatrix builds a 33x33 offline QR grid with valid finder corners', () => {
  const uri = buildPlaybackHandoffUri({ title: 'Movie', fileName: 'movie.mkv', positionSec: 94 });
  assert.match(uri, /^lumina:\/\/resume\?/);
  const matrix = buildQrMatrix(uri);
  assert.equal(matrix.length, 33);
  assert.equal(matrix[0][0], 1);
  assert.equal(matrix[0][6], 1);
  assert.equal(matrix[1][1], 0);
});
