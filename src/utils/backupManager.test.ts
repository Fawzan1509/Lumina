// Lumina Media Player — backupManager unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PREFERENCES } from '../services/localStore';
import {
  computeBackupStateSignature,
  createAutoBackupSnapshot,
  isValidAutoBackupPayload,
} from './backupManager';

test('createAutoBackupSnapshot strips ephemeral blob URLs and summarizes resume progress', () => {
  const snapshot = createAutoBackupSnapshot({
    appVersion: '1.0.0',
    reason: 'Manual test backup',
    createdAt: 1700000000000,
    preferences: DEFAULT_PREFERENCES,
    library: [
      {
        id: 'vid-1',
        kind: 'video',
        title: 'Test Movie',
        durationSec: 600,
        fileName: 'test.mkv',
        localFilePath: 'C:\\Movies\\test.mkv',
        artworkUrl: 'blob:http://localhost:3000/temp',
        addedAt: 1000,
        resumePositionSec: 124.5,
        lastPlayedAt: 2000,
      },
    ],
    playlists: [
      {
        id: 'pl-1',
        name: 'Favorites',
        itemIds: ['vid-1'],
        createdAt: 1000,
        updatedAt: 2000,
      },
    ],
    folders: [
      {
        id: 'fld-1',
        name: 'Movies',
        kind: 'video',
        createdAt: 1000,
      },
    ],
  });

  assert.equal(snapshot.meta.itemCount, 1);
  assert.equal(snapshot.meta.playlistCount, 1);
  assert.equal(snapshot.meta.folderCount, 1);
  assert.equal(snapshot.meta.resumeTrackedCount, 1);
  assert.equal(snapshot.payload.library[0].artworkUrl, undefined);
  assert.equal(isValidAutoBackupPayload(snapshot.payload), true);
  assert.equal(isValidAutoBackupPayload({ schemaVersion: 1 }), false);
});

test('computeBackupStateSignature changes when watch progress changes', () => {
  const base = computeBackupStateSignature({
    preferences: DEFAULT_PREFERENCES,
    library: [
      {
        id: 'vid-1',
        kind: 'video',
        title: 'Clip',
        durationSec: 100,
        fileName: 'clip.mp4',
        addedAt: 100,
        resumePositionSec: 10,
      },
    ],
    playlists: [],
    folders: [],
  });

  const updated = computeBackupStateSignature({
    preferences: DEFAULT_PREFERENCES,
    library: [
      {
        id: 'vid-1',
        kind: 'video',
        title: 'Clip',
        durationSec: 100,
        fileName: 'clip.mp4',
        addedAt: 100,
        resumePositionSec: 45,
        lastPlayedAt: 999,
      },
    ],
    playlists: [],
    folders: [],
  });

  assert.notEqual(base, updated);
});
