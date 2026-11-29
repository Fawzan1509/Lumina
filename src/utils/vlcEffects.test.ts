import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyEqualizerPreset,
  buildVideoFilterCss,
  clampVolume,
  dbToLinearGain,
  DEFAULT_VIDEO_EFFECTS,
  getCropClipPath,
  getVideoBoxStyle,
  hasCustomVideoColorAdjustments,
} from './vlcEffects.ts';

test('buildVideoFilterCss returns none for neutral defaults', () => {
  assert.equal(buildVideoFilterCss(DEFAULT_VIDEO_EFFECTS), 'none');
});

test('buildVideoFilterCss composes brightness, contrast, saturate, gamma, and hue-rotate', () => {
  const css = buildVideoFilterCss({
    ...DEFAULT_VIDEO_EFFECTS,
    brightness: 1.2,
    contrast: 1.15,
    saturation: 0.8,
    gamma: 1,
    hueDeg: 25,
  });
  assert.equal(
    css,
    'brightness(1.20) contrast(1.15) saturate(0.80) hue-rotate(25deg)'
  );
  const withGamma = buildVideoFilterCss({
    ...DEFAULT_VIDEO_EFFECTS,
    gamma: 1.3,
  });
  assert.ok(withGamma.includes('brightness('));
});

test('getVideoBoxStyle maps Fill Screen (cover), forced aspect ratios, crop, and zoom', () => {
  assert.deepEqual(getVideoBoxStyle('cover', 1), {
    objectFit: 'cover',
    transform: undefined,
    clipPath: undefined,
  });
  assert.deepEqual(getVideoBoxStyle('21:9', 1.25, '21:9'), {
    objectFit: 'fill',
    aspectRatio: '21 / 9',
    transform: 'scale(1.25)',
    clipPath: 'inset(12% 0% 12% 0%)',
  });
  assert.equal(getCropClipPath('4:3'), 'inset(0% 12.5% 0% 12.5%)');
});

test('clampVolume supports VLC-style 0% to 200% range', () => {
  assert.equal(clampVolume(-0.5), 0);
  assert.equal(clampVolume(1.5), 1.5);
  assert.equal(clampVolume(2.8), 2);
});

test('dbToLinearGain converts decibels accurately', () => {
  assert.equal(Math.round(dbToLinearGain(0) * 1000) / 1000, 1);
  assert.ok(dbToLinearGain(6) > 1.99 && dbToLinearGain(6) < 2.01);
  assert.ok(dbToLinearGain(-6) > 0.49 && dbToLinearGain(-6) < 0.51);
});

test('applyEqualizerPreset returns cloned bands and updates preset metadata', () => {
  const cinema = applyEqualizerPreset('cinema', true);
  assert.equal(cinema.enabled, true);
  assert.equal(cinema.preset, 'cinema');
  assert.equal(cinema.bands.length, 5);
  assert.ok(cinema.bands[0] > 0);
  assert.equal(hasCustomVideoColorAdjustments(DEFAULT_VIDEO_EFFECTS), false);
  assert.equal(
    hasCustomVideoColorAdjustments({ ...DEFAULT_VIDEO_EFFECTS, aspectMode: 'cover' }),
    true
  );
});
