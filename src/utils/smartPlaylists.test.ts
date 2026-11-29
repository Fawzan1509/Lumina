// Lumina Media Player — smartPlaylists unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaItem } from '../types/media';
import {
  buildExplorerFolderTree,
  buildSmartPlaylists,
  findLibraryDuplicates,
  remapMissingFilePath,
} from './smartPlaylists';

const MOCK_ITEMS: MediaItem[] = [
  {
    id: '1',
    kind: 'audio',
    title: 'Dawn Track',
    durationSec: 300,
    fileName: 'dawn.flac',
    localFilePath: 'D:\\Music\\Ambient\\dawn.flac',
    fileSizeBytes: 25000000,
    addedAt: 200,
    resumePositionSec: 0,
    playCount: 9,
    lastPlayedAt: 500,
    isFavorite: true,
    moods: ['Calm', 'Focus'],
  },
  {
    id: '2',
    kind: 'audio',
    title: 'Dawn Duplicate',
    durationSec: 300,
    fileName: 'dawn.flac',
    localFilePath: 'D:\\Music\\Ambient\\dawn.flac',
    fileSizeBytes: 25000000,
    addedAt: 250,
    resumePositionSec: 0,
  },
];

test('buildSmartPlaylists computes Favorites, Most Played, Never Played, and Long Tracks', () => {
  const smart = buildSmartPlaylists(MOCK_ITEMS);
  assert.equal(smart.find((s) => s.id === 'smart-favorites')?.items.length, 1);
  assert.equal(smart.find((s) => s.id === 'smart-most-played')?.items[0].id, '1');
  assert.equal(smart.find((s) => s.id === 'smart-never-played')?.items[0].id, '2');
  assert.equal(smart.find((s) => s.id === 'smart-long-tracks')?.items.length, 2);
});

test('findLibraryDuplicates and remapMissingFilePath repair library entries cleanly', () => {
  const dups = findLibraryDuplicates(MOCK_ITEMS);
  assert.equal(dups.length, 1);
  assert.equal(dups[0].items.length, 2);

  const repaired = remapMissingFilePath('D:\\Music\\Ambient\\dawn.flac', 'D:\\Music', 'E:\\AudioLibrary');
  assert.equal(repaired, 'E:\\AudioLibrary\\Ambient\\dawn.flac');

  const tree = buildExplorerFolderTree(MOCK_ITEMS);
  assert.equal(tree[0].folderName, 'Ambient');
});
