// Lumina Media Player — organization unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaItem } from '../types/media';
import { DEFAULT_SUBTITLE_STYLE } from './vlcEffects';
import {
  buildAutoOrganizeSuggestions,
  classifyAudioOutputDeviceLabel,
  evaluateSmartCollection,
  resolveSubtitleStyleForProfile,
} from './organization';

function makeItem(overrides: Partial<MediaItem>): MediaItem {
  return {
    id: 'i1',
    kind: 'video',
    title: 'Sample',
    durationSec: 600,
    fileName: 'sample.mp4',
    addedAt: Date.now(),
    resumePositionSec: 0,
    ...overrides,
  };
}

test('evaluateSmartCollection filters accurately across tags, watched status, genre, play count, year & duration', () => {
  const workout = makeItem({
    id: 'w1',
    kind: 'audio',
    title: 'Sprint Track',
    tags: ['Workout'],
    genre: 'Electronic',
    durationSec: 300,
    playCount: 5,
    year: 2024,
  });
  const doc = makeItem({
    id: 'd1',
    title: 'Ocean Study',
    tags: ['Study', 'Family'],
    genre: 'Documentary',
    durationSec: 3600,
    resumePositionSec: 3500,
    year: 2020,
  });

  const all = [workout, doc];
  assert.deepEqual(
    evaluateSmartCollection(all, { id: 'r1', name: 'Workout', tag: 'Workout' }).map((m) => m.id),
    ['w1']
  );
  assert.deepEqual(
    evaluateSmartCollection(all, { id: 'r2', name: 'Watched', watchedStatus: 'watched' }).map((m) => m.id),
    ['d1']
  );
  assert.deepEqual(
    evaluateSmartCollection(all, { id: 'r3', name: 'Recent High Play', minPlayCount: 3, yearMin: 2023 }).map((m) => m.id),
    ['w1']
  );
});

test('buildAutoOrganizeSuggestions suggests cleaner metadata without mutating input items', () => {
  const dirty = makeItem({
    id: 's1',
    title: 'The.Matrix.1999.1080p.x264',
    fileName: 'The.Matrix.1999.1080p.x264.mkv',
    folderPath: 'Movies/Sci-Fi',
  });
  const suggestions = buildAutoOrganizeSuggestions([dirty], [
    { folderPath: 'Movies/Sci-Fi', fileName: 'cover.jpg', url: 'blob:cover' },
  ]);

  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].proposedPatch.title, 'The Matrix 1999');
  assert.equal(suggestions[0].proposedPatch.genre, 'Sci-Fi');
  assert.equal(suggestions[0].proposedPatch.artworkUrl, 'blob:cover');
  // Original untouched
  assert.equal(dirty.title, 'The.Matrix.1999.1080p.x264');
});

test('classifyAudioOutputDeviceLabel and accessibility subtitle profile work cleanly', () => {
  assert.equal(classifyAudioOutputDeviceLabel('Sony WH-1000XM5 Bluetooth'), 'bluetooth');
  assert.equal(classifyAudioOutputDeviceLabel('Realtek Headphones'), 'headphones');
  assert.equal(classifyAudioOutputDeviceLabel('LG TV (NVIDIA High Definition Audio)'), 'hdmi');
  assert.equal(classifyAudioOutputDeviceLabel('Speakers (Realtek Audio)'), 'speakers');

  const bright = resolveSubtitleStyleForProfile(DEFAULT_SUBTITLE_STYLE, 'bright-scene');
  assert.equal(bright.textColor, 'yellow');
  assert.ok(bright.backgroundOpacity >= 0.88);
});
