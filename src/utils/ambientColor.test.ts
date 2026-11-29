import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blendEdgeColors,
  buildAmbientGradient,
  DEFAULT_AMBIENT_COLORS,
  sampleEdgeColorsFromRgba,
} from './ambientColor';

test('sampleEdgeColorsFromRgba extracts distinct edge colors from RGBA buffer', () => {
  const width = 4;
  const height = 4;
  const data = new Uint8ClampedArray(width * height * 4);

  // Paint top row warm amber (220, 140, 60) and bottom row cool blue (40, 90, 210)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (y === 0) {
        data[idx] = 220;
        data[idx + 1] = 140;
        data[idx + 2] = 60;
      } else {
        data[idx] = 40;
        data[idx + 1] = 90;
        data[idx + 2] = 210;
      }
      data[idx + 3] = 255;
    }
  }

  const sampled = sampleEdgeColorsFromRgba(data, width, height);
  assert.equal(sampled.top.r, 220);
  assert.equal(sampled.top.g, 140);
  assert.equal(sampled.bottom.b, 210);
});

test('blendEdgeColors smoothly interpolates between frames', () => {
  const next = {
    top: { r: 200, g: 200, b: 200 },
    right: { r: 200, g: 200, b: 200 },
    bottom: { r: 200, g: 200, b: 200 },
    left: { r: 200, g: 200, b: 200 },
  };
  const blended = blendEdgeColors(DEFAULT_AMBIENT_COLORS, next, 0.5);
  assert.equal(
    blended.top.r,
    Math.round((DEFAULT_AMBIENT_COLORS.top.r + 200) / 2)
  );
});

test('buildAmbientGradient returns none at zero intensity and 4 radial gradients when active', () => {
  assert.equal(buildAmbientGradient(DEFAULT_AMBIENT_COLORS, 0), 'none');
  const css = buildAmbientGradient(DEFAULT_AMBIENT_COLORS, 0.7);
  assert.equal(css.split('radial-gradient').length - 1, 4);
});
