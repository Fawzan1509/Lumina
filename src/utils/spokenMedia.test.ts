// Lumina Media Player — spokenMedia unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaItem } from '../types/media';
import { buildSmartPlaylists } from './smartPlaylists';
import {
  classifySpokenMedia,
  moveTheaterFocusIndex,
  splitMusicAndSpokenLibrary,
} from './spokenMedia';

function makeAudio(overrides: Partial<MediaItem>): MediaItem {
  return {
    id: 'a1',
    kind: 'audio',
    title: 'Track',
    durationSec: 200,
    fileName: 'track.mp3',
    addedAt: 1000,
    resumePositionSec: 0,
    ...overrides,
  };
}

test('classifySpokenMedia & splitMusicAndSpokenLibrary isolate podcasts and audiobooks from music mixes', () => {
  const song = makeAudio({ id: 's1', title: 'Midnight Jazz', playCount: 5, genre: 'Jazz' });
  const pod = makeAudio({
    id: 'p1',
    title: 'Tech Daily Ep 42',
    fileName: 'tech-daily-ep42.mp3',
    folderPath: 'Audio/Podcasts',
    playCount: 99,
  });
  const book = makeAudio({
    id: 'b1',
    title: 'Dune Chapter 1',
    spokenKind: 'audiobook',
    durationSec: 3600,
    playCount: 12,
  });

  assert.equal(classifySpokenMedia(song), 'music');
  assert.equal(classifySpokenMedia(pod), 'podcast');
  assert.equal(classifySpokenMedia(book), 'audiobook');

  const split = splitMusicAndSpokenLibrary([song, pod, book]);
  assert.equal(split.ordinaryMusic.map((m) => m.id).join(','), 's1');
  assert.equal(split.podcasts.map((m) => m.id).join(','), 'p1');
  assert.equal(split.audiobooks.map((m) => m.id).join(','), 'b1');

  const smart = buildSmartPlaylists([song, pod, book]);
  const mostPlayed = smart.find((p) => p.id === 'smart-most-played');
  assert.deepEqual(mostPlayed?.items.map((i) => i.id), ['s1']);
});

test('moveTheaterFocusIndex handles 4-column D-pad grid movement safely', () => {
  assert.equal(moveTheaterFocusIndex(0, 8, 4, 'right'), 1);
  assert.equal(moveTheaterFocusIndex(0, 8, 4, 'left'), 0);
  assert.equal(moveTheaterFocusIndex(1, 8, 4, 'down'), 5);
  assert.equal(moveTheaterFocusIndex(5, 8, 4, 'up'), 1);
  assert.equal(moveTheaterFocusIndex(7, 8, 4, 'right'), 7);
});
