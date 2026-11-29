// Lumina Media Player — whisperManager unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WHISPER_PREFERENCES,
  detectSpeechRegions,
  resolveWhisperExecutionPolicy,
  serializeCuesToSrt,
} from './whisperManager';

test('detectSpeechRegions separates active dialogue from silent intervals cleanly', () => {
  const sr = 16000;
  const samples = new Int16Array(sr * 5); // 5 seconds
  // Seconds 1.0..2.5 have speech energy
  for (let i = sr * 1; i < sr * 2.5; i += 1) {
    samples[i] = Math.round(Math.sin(i * 0.1) * 12000);
  }
  const res = detectSpeechRegions(samples, sr, 0.02, 0.6, 0.1);
  assert.equal(res.segments.length, 1);
  assert.ok(res.segments[0].startSec >= 0.8 && res.segments[0].startSec <= 1.1);
  assert.ok(res.segments[0].endSec >= 2.4 && res.segments[0].endSec <= 2.7);
  assert.ok(res.speechRatio < 0.45);
});

test('resolveWhisperExecutionPolicy enforces isolation during playback and pauses/downsizes on battery saver', () => {
  const blockedWhilePlaying = resolveWhisperExecutionPolicy({
    prefs: DEFAULT_WHISPER_PREFERENCES,
    models: [{ id: 'tiny.en', label: 'Fast', badge: 't', description: '', sizeMb: 32, downloaded: true, fileName: 'tiny.bin' }],
    batterySaverActive: false,
    isMediaPlaying: true,
    gpuAvailable: true,
  });
  assert.equal(blockedWhilePlaying.allowedToRun, false);

  const pausedOnBattery = resolveWhisperExecutionPolicy({
    prefs: { ...DEFAULT_WHISPER_PREFERENCES, pauseOnBatterySaver: true },
    models: [],
    batterySaverActive: true,
    isMediaPlaying: false,
    gpuAvailable: true,
  });
  assert.equal(pausedOnBattery.allowedToRun, false);
  assert.equal(pausedOnBattery.shouldAutoPause, true);

  const cpuOnlyOnBatteryIfAllowed = resolveWhisperExecutionPolicy({
    prefs: { ...DEFAULT_WHISPER_PREFERENCES, modelId: 'small', pauseOnBatterySaver: false },
    models: [{ id: 'tiny.en', label: 'Fast', badge: 't', description: '', sizeMb: 32, downloaded: true, fileName: 'tiny.bin' }],
    batterySaverActive: true,
    isMediaPlaying: false,
    gpuAvailable: true,
  });
  assert.equal(cpuOnlyOnBatteryIfAllowed.allowedToRun, true);
  assert.equal(cpuOnlyOnBatteryIfAllowed.effectiveModelId, 'tiny.en');
  assert.equal(cpuOnlyOnBatteryIfAllowed.useGpu, false);
});

test('serializeCuesToSrt outputs valid SRT cue blocks', () => {
  const out = serializeCuesToSrt([
    { id: 'c1', startSec: 1.5, endSec: 4.25, text: 'Line one' },
  ]);
  assert.match(out, /^1\n00:00:01,500 --> 00:00:04,250\nLine one\n$/);
});
