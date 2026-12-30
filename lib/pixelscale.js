/* Pixel-art resizing for the project pixel size (8, 16, 32, 48 or 64 pixels per square).
 * Works on raw 4-bytes-per-pixel buffers (RGBA or BGRA: the channel order doesn't matter, alpha is byte 3).
 *   - Bigger (×2, ×3, ×4…, any whole number): every pixel becomes a solid block, so the art stays sharp (nearest neighbour).
 *   - Smaller (½, ⅓, ¼…): each block of pixels becomes the colour most of its solid pixels share (ties go to the
 *     darker colour, which keeps outlines), and it is see-through when at least half the block is.
 * Used by main.js (through Electron's nativeImage) when a project is made at another pixel size and when art
 * from the asset library is added to such a project. */
'use strict';

// A factor pixel art can be resized by cleanly: a whole number (×2, ×3) or one over a whole number (½, ⅓).
function isScaleFactor(f) { if (!(f > 0) || !Number.isFinite(f)) return false; const k = f >= 1 ? f : 1 / f; return Math.abs(k - Math.round(k)) < 1e-9; }
const isPow2Factor = isScaleFactor; // the old name

function scaleBuffer(src, w, h, factor) {
  if (!isScaleFactor(factor)) throw new Error('Pixel art can only be resized by a whole number (×2, ×3) or one over a whole number (½, ⅓), not ×' + factor);
  if (factor === 1) return { buf: Buffer.from(src), w, h };
  if (factor > 1) {
    const k = Math.round(factor), W = w * k, H = h * k, out = Buffer.alloc(W * H * 4);
    for (let y = 0; y < H; y++) {
      const sy = Math.floor(y / k);
      for (let x = 0; x < W; x++) {
        const s = (sy * w + Math.floor(x / k)) * 4, d = (y * W + x) * 4;
        out[d] = src[s]; out[d + 1] = src[s + 1]; out[d + 2] = src[s + 2]; out[d + 3] = src[s + 3];
      }
    }
    return { buf: out, w: W, h: H };
  }
  const k = Math.round(1 / factor), W = Math.max(1, Math.floor(w / k)), H = Math.max(1, Math.floor(h / k)), out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const counts = new Map(); let solid = 0, total = 0;
    for (let yy = 0; yy < k; yy++) for (let xx = 0; xx < k; xx++) {
      const sx = x * k + xx, sy = y * k + yy; if (sx >= w || sy >= h) continue;
      const s = (sy * w + sx) * 4; total++;
      if (src[s + 3] < 128) continue;
      solid++;
      const key = (src[s] << 16) | (src[s + 1] << 8) | src[s + 2];
      const c = counts.get(key); if (c) c.n++; else counts.set(key, { n: 1, s });
    }
    const d = (y * W + x) * 4;
    if (solid * 2 < total || !counts.size) { out[d + 3] = 0; continue; }
    let best = null;
    for (const [key, c] of counts) {
      const lum = ((key >> 16) & 255) + ((key >> 8) & 255) + (key & 255);
      if (!best || c.n > best.n || (c.n === best.n && lum < best.lum)) best = { n: c.n, s: c.s, lum };
    }
    out[d] = src[best.s]; out[d + 1] = src[best.s + 1]; out[d + 2] = src[best.s + 2]; out[d + 3] = 255;
  }
  return { buf: out, w: W, h: H };
}

const SIZES = [8, 16, 32, 48, 64];
const DEFAULT_NEW = 32; // new projects start at 32 × 32
const BASE = 16;        // the built-in art is drawn at 16 × 16
// Kinds of art that are measured in map squares, so they follow the project's pixel size.
const SQUARE_KINDS = ['tilesets', 'characters', 'decorations'];

module.exports = { scaleBuffer, isScaleFactor, isPow2Factor, SIZES, DEFAULT_NEW, BASE, SQUARE_KINDS };
