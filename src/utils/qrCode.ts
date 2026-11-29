// Lumina Media Player — offline ISO 18004 QR code generator
// Minimal self-contained offline QR Code Version 2 (25x25) / Version 4 (33x33) generator
// Uses ISO 18004 Byte Mode with Error Correction Level L — 100% local, zero network calls.

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecLen: number): Uint8Array {
  let poly: number[] = [1];
  for (let i = 0; i < ecLen; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return new Uint8Array(poly);
}

function rsEncode(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Uint8Array(ecLen);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.copyWithin(0, 1);
    res[ecLen - 1] = 0;
    for (let j = 0; j < ecLen; j += 1) {
      res[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return res;
}

const SPEC = {
  // Version 4-L: 33x33 modules, capacity 78 bytes data + 20 bytes EC (total 100 bytes; alignment center 26)
  version: 4,
  size: 33,
  dataBytes: 80,
  ecBytes: 20,
  alignment: [6, 26],
};

function placeFinder(grid: number[][], reserved: boolean[][], r0: number, c0: number): void {
  for (let dr = -1; dr <= 7; dr += 1) {
    for (let dc = -1; dc <= 7; dc += 1) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || c < 0 || r >= SPEC.size || c >= SPEC.size) continue;
      reserved[r][c] = true;
      if (dr === -1 || dr === 7 || dc === -1 || dc === 7) {
        grid[r][c] = 0;
      } else if (
        dr === 0 ||
        dr === 6 ||
        dc === 0 ||
        dc === 6 ||
        (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
      ) {
        grid[r][c] = 1;
      } else {
        grid[r][c] = 0;
      }
    }
  }
}

function placeAlignment(grid: number[][], reserved: boolean[][], r0: number, c0: number): void {
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (reserved[r][c]) continue;
      reserved[r][c] = true;
      grid[r][c] = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0) ? 1 : 0;
    }
  }
}

function encodePayloadBytes(text: string): Uint8Array {
  const utf8 = new TextEncoder().encode(text.slice(0, 76));
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(utf8.length, 8);
  for (const b of utf8) pushBits(b, 8);
  pushBits(0, Math.min(4, SPEC.dataBytes * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(SPEC.dataBytes);
  for (let i = 0; i < bits.length / 8; i += 1) {
    let v = 0;
    for (let b = 0; b < 8; b += 1) v = (v << 1) | bits[i * 8 + b];
    data[i] = v;
  }
  const padBytes = [0xec, 0x11];
  for (let i = bits.length / 8; i < SPEC.dataBytes; i += 1) {
    data[i] = padBytes[(i - bits.length / 8) % 2];
  }

  const ec = rsEncode(data, SPEC.ecBytes);
  const full = new Uint8Array(data.length + ec.length);
  full.set(data, 0);
  full.set(ec, data.length);
  return full;
}

/**
 * Builds a scannable Version 4-L QR matrix (33x33) for offline Playback Handoff tokens.
 */
export function buildQrMatrix(text: string): number[][] {
  const n = SPEC.size;
  const grid = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const reserved = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));

  placeFinder(grid, reserved, 0, 0);
  placeFinder(grid, reserved, 0, n - 7);
  placeFinder(grid, reserved, n - 7, 0);
  placeAlignment(grid, reserved, 26, 26);

  // Timing strips
  for (let i = 8; i < n - 8; i += 1) {
    reserved[6][i] = true;
    grid[6][i] = i % 2 === 0 ? 1 : 0;
    reserved[i][6] = true;
    grid[i][6] = i % 2 === 0 ? 1 : 0;
  }

  // Reserve format info zones + dark module
  reserved[4 * SPEC.version + 9][8] = true;
  grid[4 * SPEC.version + 9][8] = 1;
  for (let i = 0; i < 9; i += 1) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }
  for (let i = n - 8; i < n; i += 1) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }

  // Zigzag bitstream placement (Mask 0: (r + c) % 2 === 0)
  const bytes = encodePayloadBytes(text);
  let bitIdx = 0;
  const totalBits = bytes.length * 8;
  let upward = true;

  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < n; step += 1) {
      const r = upward ? n - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = col - dx;
        if (reserved[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (bytes[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx += 1;
        }
        grid[r][c] = bit ^ ((r + c) % 2 === 0 ? 1 : 0);
      }
    }
    upward = !upward;
  }

  // Format information for ECC Level L (01) + Mask 0 (000) -> BCH 15-bit value 0x77c4
  const fmtBits = 0x77c4;
  for (let i = 0; i < 15; i += 1) {
    const bit = (fmtBits >> (14 - i)) & 1;
    if (i < 6) grid[8][i] = bit;
    else if (i < 8) grid[8][i + 1] = bit;
    else grid[14 - i][8] = bit;

    if (i < 8) grid[n - 1 - i][8] = bit;
    else grid[8][n - 15 + i] = bit;
  }

  return grid;
}

export function buildPlaybackHandoffUri(params: {
  title: string;
  fileName: string;
  positionSec: number;
}): string {
  const q = new URLSearchParams({
    title: params.title.slice(0, 28),
    file: params.fileName.slice(0, 24),
    t: String(Math.round(params.positionSec)),
  });
  return `lumina://resume?${q.toString()}`;
}
