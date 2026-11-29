// Lumina Media Player — tvShows unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaItem } from '../types/media';
import {
  findNextEpisode,
  getResolvedEpisodeMeta,
  groupTvShows,
  isItemWatched,
  parseEpisodeFromFileNameOrPath,
} from './tvShows';

function makeVideo(overrides: Partial<MediaItem>): MediaItem {
  return {
    id: 'vid-1',
    kind: 'video',
    title: 'Sample',
    durationSec: 1200,
    fileName: 'sample.mp4',
    addedAt: 1000,
    resumePositionSec: 0,
    ...overrides,
  };
}

test('parseEpisodeFromFileNameOrPath extracts SxxExx, NxNN, and folder-based episodes cleanly', () => {
  const p1 = parseEpisodeFromFileNameOrPath('The.Expanse.S02E05.Home.1080p.mkv');
  assert.equal(p1.isTvEpisode, true);
  assert.equal(p1.showTitle, 'The Expanse');
  assert.equal(p1.seasonNumber, 2);
  assert.equal(p1.episodeNumber, 5);
  assert.equal(p1.episodeTitle, 'Home');
  assert.equal(p1.metadataComplete, true);

  const p2 = parseEpisodeFromFileNameOrPath('Starline - 1x03 - Orbit.mp4');
  assert.equal(p2.isTvEpisode, true);
  assert.equal(p2.showTitle, 'Starline');
  assert.equal(p2.seasonNumber, 1);
  assert.equal(p2.episodeNumber, 3);

  const p3 = parseEpisodeFromFileNameOrPath('02 - Opening.mkv', 'Series Archive/Cosmos/Season 01');
  assert.equal(p3.isTvEpisode, true);
  assert.equal(p3.showTitle, 'Cosmos');
  assert.equal(p3.seasonNumber, 1);
  assert.equal(p3.episodeNumber, 2);

  // Gracefully handles incomplete show metadata when filename only has S01E01
  const p4 = parseEpisodeFromFileNameOrPath('S01E01.mp4');
  assert.equal(p4.isTvEpisode, true);
  assert.equal(p4.seasonNumber, 1);
  assert.equal(p4.episodeNumber, 1);
  assert.equal(p4.metadataComplete, false);
});

test('groupTvShows groups seasons/episodes numerically, tracks watched counts, and finds next episode', () => {
  const ep1 = makeVideo({
    id: 'e1',
    fileName: 'Atlas.S01E01.Pilot.mkv',
    resumePositionSec: 1150,
    durationSec: 1200,
  });
  const ep2 = makeVideo({
    id: 'e2',
    fileName: 'Atlas.S01E02.Arrival.mkv',
    resumePositionSec: 200,
    durationSec: 1200,
  });
  const ep3 = makeVideo({
    id: 'e3',
    fileName: 'Atlas.S02E01.Return.mkv',
    resumePositionSec: 0,
    durationSec: 1200,
  });
  const movie = makeVideo({
    id: 'm1',
    title: 'Regular Feature Movie',
    fileName: 'Regular Feature Movie (2024).mp4',
  });

  const shows = groupTvShows([ep3, ep1, movie, ep2], 90);
  assert.equal(shows.length, 1);
  assert.equal(shows[0].showTitle, 'Atlas');
  assert.equal(shows[0].seasons.length, 2);
  assert.equal(shows[0].seasons[0].seasonNumber, 1);
  assert.equal(shows[0].seasons[0].episodes.map((e) => e.id).join(','), 'e1,e2');
  assert.equal(shows[0].watchedCount, 1);
  assert.equal(isItemWatched(ep1, 90), true);
  assert.equal(isItemWatched(ep2, 90), false);

  assert.equal(findNextEpisode([ep3, ep1, ep2], ep1)?.id, 'e2');
  assert.equal(findNextEpisode([ep3, ep1, ep2], ep2)?.id, 'e3');
  assert.equal(findNextEpisode([ep3, ep1, ep2], ep3), null);

  // Manual override updates resolved metadata cleanly
  const manual = makeVideo({
    id: 'manual-ep',
    fileName: 'raw_capture_04.mp4',
    isTvEpisode: true,
    showTitle: 'Custom Show',
    seasonNumber: 3,
    episodeNumber: 4,
    episodeTitle: 'Fixed Title',
  });
  const meta = getResolvedEpisodeMeta(manual);
  assert.equal(meta.showTitle, 'Custom Show');
  assert.equal(meta.seasonNumber, 3);
  assert.equal(meta.episodeNumber, 4);
  assert.equal(meta.metadataComplete, true);
});
