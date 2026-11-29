import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaItem } from '../types/media';
import {
  classifyMediaFile,
  computeStoredResumePosition,
  deduplicateMediaCandidates,
  filterAndSortMedia,
  formatTime,
  getContinueWatchingItems,
  getRecentlyPlayedItems,
  parseId3v2Header,
  parseMetadataFromFileName,
} from './libraryUtils';

test('classifyMediaFile distinguishes video, audio, and unsupported files', () => {
  assert.equal(classifyMediaFile('cinema.mkv'), 'video');
  assert.equal(classifyMediaFile('track.flac'), 'audio');
  assert.equal(classifyMediaFile('notes.txt'), null);
});

test('parseMetadataFromFileName extracts movie titles and years cleanly', () => {
  const movie = parseMetadataFromFileName('Solstice_Over_Lysefjord_(2025).mp4', undefined, 'video');
  assert.equal(movie.title, 'Solstice Over Lysefjord');
  assert.equal(movie.year, 2025);
});

test('parseMetadataFromFileName extracts audio track artist, album, and title', () => {
  const track = parseMetadataFromFileName(
    '02 - Clara Lindqvist - Sunlit Travertine.mp3',
    'Music/Clara Lindqvist/Glass Horizon',
    'audio'
  );
  assert.equal(track.artist, 'Clara Lindqvist');
  assert.equal(track.title, 'Sunlit Travertine');
  assert.equal(track.album, 'Glass Horizon');
});

test('parseId3v2Header decodes ID3v2.3 TIT2 and TPE1 text frames safely', () => {
  const titlePayload = new TextEncoder().encode('\0Nordic Dawn');
  const artistPayload = new TextEncoder().encode('\0Kestrel');

  const frame1Size = titlePayload.length;
  const frame2Size = artistPayload.length;
  const tagSize = 10 + frame1Size + 10 + frame2Size;

  const bytes = new Uint8Array(10 + tagSize);
  // Header: ID3 v2.3.0
  bytes.set([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, (tagSize >> 7) & 0x7f, tagSize & 0x7f], 0);
  // TIT2 frame
  bytes.set([0x54, 0x49, 0x54, 0x32, 0, 0, 0, frame1Size, 0, 0], 10);
  bytes.set(titlePayload, 20);
  // TPE1 frame
  const offset2 = 20 + frame1Size;
  bytes.set([0x54, 0x50, 0x45, 0x31, 0, 0, 0, frame2Size, 0, 0], offset2);
  bytes.set(artistPayload, offset2 + 10);

  const parsed = parseId3v2Header(bytes.buffer);
  assert.equal(parsed.title, 'Nordic Dawn');
  assert.equal(parsed.artist, 'Kestrel');
});

test('computeStoredResumePosition ignores near-start and near-end positions', () => {
  assert.equal(computeStoredResumePosition(1.2, 120), 0);
  assert.equal(computeStoredResumePosition(45.34, 120), 45.3);
  assert.equal(computeStoredResumePosition(116, 120), 0);
});

test('filterAndSortMedia filters by kind & query and sorts deterministically', () => {
  const items: MediaItem[] = [
    {
      id: '1',
      kind: 'video',
      title: 'Zeta',
      durationSec: 100,
      fileName: 'zeta.mp4',
      addedAt: 10,
      resumePositionSec: 0,
    },
    {
      id: '2',
      kind: 'video',
      title: 'Alpha',
      durationSec: 200,
      fileName: 'alpha.mp4',
      addedAt: 20,
      resumePositionSec: 0,
    },
    {
      id: '3',
      kind: 'audio',
      title: 'Alpha Song',
      durationSec: 180,
      fileName: 'alpha.mp3',
      addedAt: 30,
      resumePositionSec: 0,
    },
  ];

  const sortedMovies = filterAndSortMedia(items, 'video', '', 'title', 'asc');
  assert.deepEqual(
    sortedMovies.map((m) => m.id),
    ['2', '1']
  );

  const searched = filterAndSortMedia(items, 'video', 'alp', 'title', 'asc');
  assert.deepEqual(
    searched.map((m) => m.id),
    ['2']
  );
});

test('formatTime formats mm:ss and h:mm:ss', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(75), '1:15');
  assert.equal(formatTime(3665), '1:01:05');
});

test('deduplicateMediaCandidates skips items already in library or repeated in batch', () => {
  const existing: MediaItem[] = [
    {
      id: 'm1',
      kind: 'video',
      title: 'Existing Movie',
      durationSec: 120,
      fileName: 'movie.mkv',
      localFilePath: 'D:/Videos/movie.mkv',
      fileSizeBytes: 50000,
      addedAt: 100,
      resumePositionSec: 0,
    },
  ];
  const { unique, duplicateCount } = deduplicateMediaCandidates(
    [
      { fileName: 'movie.mkv', localFilePath: 'D:\\Videos\\movie.mkv', fileSizeBytes: 50000, kind: 'video' },
      { fileName: 'new.mkv', localFilePath: 'D:\\Videos\\new.mkv', fileSizeBytes: 60000, kind: 'video' },
      { fileName: 'new.mkv', localFilePath: 'D:\\Videos\\new.mkv', fileSizeBytes: 60000, kind: 'video' },
    ],
    existing
  );
  assert.equal(unique.length, 1);
  assert.equal(unique[0].fileName, 'new.mkv');
  assert.equal(duplicateCount, 2);
});

test('getContinueWatchingItems and getRecentlyPlayedItems order recent progress accurately', () => {
  const lib: MediaItem[] = [
    {
      id: 'v1',
      kind: 'video',
      title: 'Started Video',
      durationSec: 200,
      fileName: 'v1.mp4',
      addedAt: 10,
      resumePositionSec: 45,
      lastPlayedAt: 500,
    },
    {
      id: 'v2',
      kind: 'video',
      title: 'Finished Video',
      durationSec: 200,
      fileName: 'v2.mp4',
      addedAt: 20,
      resumePositionSec: 195,
      lastPlayedAt: 900,
    },
    {
      id: 'a1',
      kind: 'audio',
      title: 'Recent Track',
      durationSec: 180,
      fileName: 'a1.flac',
      addedAt: 30,
      resumePositionSec: 0,
      lastPlayedAt: 1000,
    },
  ];

  assert.deepEqual(
    getContinueWatchingItems(lib).map((i) => i.id),
    ['v1']
  );
  assert.deepEqual(
    getRecentlyPlayedItems(lib).map((i) => i.id),
    ['a1', 'v2', 'v1']
  );
  assert.deepEqual(
    getRecentlyPlayedItems(lib, 'video').map((i) => i.id),
    ['v2', 'v1']
  );
});
