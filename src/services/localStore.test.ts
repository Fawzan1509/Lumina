// Lumina Media Player — localStore unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PREFERENCES,
  appendDiagnosticError,
  clearDiagnosticErrors,
  loadDiagnosticErrors,
  loadPlaybackSessionRecovery,
  loadPreferences,
  loadStudyCards,
  mergePreferences,
  savePlaybackSessionRecovery,
  savePreferences,
  saveStudyCards,
} from '../services/localStore';

function mockWindowStorage() {
  const store = new Map<string, string>();
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };
}

test('mergePreferences & savePreferences preserve defaults while persisting fullscreen, battery, and whisper settings', () => {
  mockWindowStorage();
  const merged = mergePreferences({
    fullscreenMode: 'window',
    volume: 1.5,
    whisper: {
      modelId: 'base',
      language: 'en',
      computeMode: 'cpu',
      useVad: true,
      pauseOnBatterySaver: false,
      allowDuringPlayback: true,
    },
  });
  assert.equal(merged.fullscreenMode, 'window');
  assert.equal(merged.volume, 1.5);
  assert.equal(merged.whisper.modelId, 'base');
  assert.equal(merged.engineMode, 'native-libvlc');

  savePreferences(merged);
  const reloaded = loadPreferences();
  assert.equal(reloaded.fullscreenMode, 'window');
  assert.equal(reloaded.whisper.language, 'en');
  assert.equal(reloaded.batterySaver.controlMode, DEFAULT_PREFERENCES.batterySaver.controlMode);
});

test('queue session recovery & diagnostic error ring buffer persist cleanly across reloads', () => {
  mockWindowStorage();
  savePlaybackSessionRecovery({
    currentItemId: 'movie-42',
    queueIds: ['movie-43', 'movie-44'],
    positionSec: 128.4,
    updatedAt: 1000,
  });
  const rec = loadPlaybackSessionRecovery();
  assert.equal(rec?.currentItemId, 'movie-42');
  assert.deepEqual(rec?.queueIds, ['movie-43', 'movie-44']);
  assert.equal(rec?.positionSec, 128.4);

  appendDiagnosticError({ source: 'playback', message: 'Test decode error', detail: 'bad.mkv' });
  assert.equal(loadDiagnosticErrors().length, 1);
  clearDiagnosticErrors();
  assert.equal(loadDiagnosticErrors().length, 0);
});

test('study cards persist locally and strip oversized data URL screenshots safely', () => {
  mockWindowStorage();
  const hugeDataUrl = 'data:image/jpeg;base64,' + 'A'.repeat(20 * 1024);
  const smallDataUrl = 'data:image/jpeg;base64,abc123';
  saveStudyCards(
    [
      {
        id: 'card-1',
        mediaItemId: 'm1',
        mediaTitle: 'Demo Movie',
        timestampSec: 12.5,
        primaryLine: 'Twilight lingers',
        secondaryLine: 'El crepúsculo permanece',
        screenshotDataUrl: hugeDataUrl,
        createdAt: 1000,
        updatedAt: 1000,
      },
      {
        id: 'card-2',
        mediaItemId: 'm1',
        mediaTitle: 'Demo Movie',
        timestampSec: 18,
        primaryLine: 'Every surface shifts',
        screenshotDataUrl: smallDataUrl,
        createdAt: 2000,
        updatedAt: 2000,
      },
    ],
    8
  );
  const loaded = loadStudyCards();
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].screenshotDataUrl, undefined);
  assert.equal(loaded[1].screenshotDataUrl, smallDataUrl);
});
