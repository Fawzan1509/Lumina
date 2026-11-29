import type { AmbientEdgeColors, AmbientRgb } from '../types/media';

export const DEFAULT_AMBIENT_COLORS: AmbientEdgeColors = {
  top: { r: 78, g: 112, b: 162 },
  right: { r: 108, g: 92, b: 148 },
  bottom: { r: 58, g: 82, b: 122 },
  left: { r: 122, g: 96, b: 118 },
};

/**
 * Clamps RGB channels gently so dark frames remain softly lit without harsh neon spikes.
 */
export function normalizeAmbientRgb(rgb: AmbientRgb): AmbientRgb {
  const clamp = (v: number) => Math.max(24, Math.min(230, Math.round(v)));
  return {
    r: clamp(rgb.r),
    g: clamp(rgb.g),
    b: clamp(rgb.b),
  };
}

/**
 * Computes dominant edge colors (top, right, bottom, left) from a small downsampled RGBA buffer.
 */
export function sampleEdgeColorsFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number
): AmbientEdgeColors {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) {
    return DEFAULT_AMBIENT_COLORS;
  }

  const acc = {
    top: { r: 0, g: 0, b: 0, count: 0 },
    right: { r: 0, g: 0, b: 0, count: 0 },
    bottom: { r: 0, g: 0, b: 0, count: 0 },
    left: { r: 0, g: 0, b: 0, count: 0 },
  };

  const edgeRows = Math.max(1, Math.floor(height * 0.28));
  const edgeCols = Math.max(1, Math.floor(width * 0.28));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      if (y < edgeRows) {
        acc.top.r += r;
        acc.top.g += g;
        acc.top.b += b;
        acc.top.count++;
      }
      if (y >= height - edgeRows) {
        acc.bottom.r += r;
        acc.bottom.g += g;
        acc.bottom.b += b;
        acc.bottom.count++;
      }
      if (x < edgeCols) {
        acc.left.r += r;
        acc.left.g += g;
        acc.left.b += b;
        acc.left.count++;
      }
      if (x >= width - edgeCols) {
        acc.right.r += r;
        acc.right.g += g;
        acc.right.b += b;
        acc.right.count++;
      }
    }
  }

  const avg = (bucket: { r: number; g: number; b: number; count: number }, fallback: AmbientRgb) =>
    bucket.count > 0
      ? normalizeAmbientRgb({
          r: bucket.r / bucket.count,
          g: bucket.g / bucket.count,
          b: bucket.b / bucket.count,
        })
      : fallback;

  return {
    top: avg(acc.top, DEFAULT_AMBIENT_COLORS.top),
    right: avg(acc.right, DEFAULT_AMBIENT_COLORS.right),
    bottom: avg(acc.bottom, DEFAULT_AMBIENT_COLORS.bottom),
    left: avg(acc.left, DEFAULT_AMBIENT_COLORS.left),
  };
}

/**
 * Exponential moving average smoothing between previous and next edge colors.
 */
export function blendEdgeColors(
  prev: AmbientEdgeColors,
  next: AmbientEdgeColors,
  alpha = 0.18
): AmbientEdgeColors {
  const factor = Math.max(0.05, Math.min(1, alpha));
  const lerp = (a: number, b: number) => Math.round(a + (b - a) * factor);
  const lerpRgb = (a: AmbientRgb, b: AmbientRgb): AmbientRgb => ({
    r: lerp(a.r, b.r),
    g: lerp(a.g, b.g),
    b: lerp(a.b, b.b),
  });

  return {
    top: lerpRgb(prev.top, next.top),
    right: lerpRgb(prev.right, next.right),
    bottom: lerpRgb(prev.bottom, next.bottom),
    left: lerpRgb(prev.left, next.left),
  };
}

/**
 * Builds a subtle multi-radial CSS background string from edge colors and intensity.
 */
export function buildAmbientGradient(
  colors: AmbientEdgeColors,
  intensity: number
): string {
  const clamped = Math.max(0, Math.min(1, intensity));
  if (clamped <= 0.01) return 'none';

  const a = +(0.12 + clamped * 0.42).toFixed(3);
  const aSoft = +(0.04 + clamped * 0.16).toFixed(3);

  return [
    `radial-gradient(ellipse 68% 44% at 50% 6%, rgba(${colors.top.r}, ${colors.top.g}, ${colors.top.b}, ${a}), transparent 72%)`,
    `radial-gradient(ellipse 46% 68% at 94% 50%, rgba(${colors.right.r}, ${colors.right.g}, ${colors.right.b}, ${a}), transparent 72%)`,
    `radial-gradient(ellipse 68% 44% at 50% 94%, rgba(${colors.bottom.r}, ${colors.bottom.g}, ${colors.bottom.b}, ${aSoft}), transparent 74%)`,
    `radial-gradient(ellipse 46% 68% at 6% 50%, rgba(${colors.left.r}, ${colors.left.g}, ${colors.left.b}, ${a}), transparent 72%)`,
  ].join(', ');
}
