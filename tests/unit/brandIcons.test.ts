// @vitest-environment node
/**
 * Brand assets ("02 Added Load", v1.0.20): every icon the manifest and index.html reference exists in public/, is the
 * size it claims, is opaque, and uses only the brand colours. The maskable icon keeps all artwork inside the centred
 * 80% safe circle, and the old corner accent is gone (no Ember in the corners).
 */
import { existsSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { MARK_H, MARK_PLATES, WORDMARK } from '@/components/brandPaths';

const vite = readFileSync('vite.config.ts', 'utf8');
const html = readFileSync('index.html', 'utf8');
const manifestIcons = [...vite.matchAll(/\{ src: '([^']+)', sizes: '(\d+)x(\d+)', type: 'image\/png', purpose: '(\w+)' \}/g)].map((m) => ({
  src: m[1],
  size: Number(m[2]),
  purpose: m[4],
}));

const CHARCOAL = [0x17, 0x19, 0x1b];
const CHALK = [0xf3, 0xef, 0xe7];
const EMBER = [0xff, 0x69, 0x4f];
const near = (a: number[], b: number[], tol = 6) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

async function pixels(file: string) {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  return { data, info, at: (x: number, y: number) => Array.from(data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)) };
}

describe('brand icons', () => {
  it('manifest lists 192, 512 and maskable 512, and each file exists at that size, opaque', async () => {
    expect(manifestIcons.map((i) => `${i.size}:${i.purpose}`)).toEqual(['192:any', '512:any', '512:maskable']);
    for (const i of manifestIcons) {
      const file = `public${i.src}`;
      expect(existsSync(file), file).toBe(true);
      const meta = await sharp(file).metadata();
      expect([meta.width, meta.height, meta.format]).toEqual([i.size, i.size, 'png']);
      expect(meta.hasAlpha, `${file} must be opaque`).toBe(false);
    }
  });

  it('index.html favicons and touch icon exist (and the root copies browsers probe)', async () => {
    const hrefs = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual(expect.arrayContaining(['/favicon.ico', '/icons/favicon.svg', '/icons/favicon-32.png', '/icons/favicon-16.png', '/icons/apple-touch-icon-180.png']));
    for (const h of [...hrefs, '/apple-touch-icon.png']) expect(existsSync(`public${h}`), h).toBe(true);
    expect((await sharp('public/icons/favicon-16.png').metadata()).width).toBe(16);
    expect((await sharp('public/icons/favicon-32.png').metadata()).width).toBe(32);
    expect((await sharp('public/icons/apple-touch-icon-180.png').metadata()).width).toBe(180);
    expect(readFileSync('public/favicon.ico').subarray(0, 4)).toEqual(Buffer.from([0, 0, 1, 0]));
    expect(readFileSync('public/icons/favicon.svg', 'utf8')).not.toMatch(/<text|<image/);
  });

  it('launcher icons use only charcoal, chalk and ember; full-bleed charcoal corners (no corner accent)', async () => {
    for (const f of ['public/icons/hard-earned-pwa-512.png', 'public/icons/hard-earned-maskable-512.png', 'public/icons/favicon-32.png', 'public/icons/favicon-16.png']) {
      const { info, at } = await pixels(f);
      const n = info.width - 1;
      for (const [x, y] of [[0, 0], [n, 0], [0, n], [n, n], [Math.round(n * 0.85), Math.round(n * 0.15)]]) expect(near(at(x, y), CHARCOAL), `${f} @${x},${y}`).toBe(true);
      // Sample the uprights (chalk) and the plates (ember) at their centres.
      const k = info.width / 1024;
      if (info.width >= 192) {
        const s = f.includes('maskable') ? 0.8 : 1;
        const c = (v: number) => Math.round((512 + (v - 512) * s) * k);
        expect(near(at(c(304), c(512)), CHALK), `${f} upright`).toBe(true);
        expect(near(at(c(168), c(512)), EMBER), `${f} plate`).toBe(true);
      }
    }
    // The pixel-snapped favicons: H in chalk, plates in ember, exact colours.
    const f32 = await pixels('public/icons/favicon-32.png');
    expect(f32.at(8, 16)).toEqual(CHALK);
    expect(f32.at(15, 15)).toEqual(CHALK); // the bar
    expect(f32.at(4, 16)).toEqual(EMBER);
    const f16 = await pixels('public/icons/favicon-16.png');
    expect(f16.at(5, 8)).toEqual(CHALK);
    expect(f16.at(7, 7)).toEqual(CHALK);
    expect(f16.at(1, 8)).toEqual(EMBER);
    expect(f16.at(14, 8)).toEqual(EMBER);
  });

  it('maskable 512: every non-charcoal pixel sits inside the centred 80% safe circle', async () => {
    const { info, at } = await pixels('public/icons/hard-earned-maskable-512.png');
    let max = 0;
    for (let y = 0; y < info.height; y++)
      for (let x = 0; x < info.width; x++) if (!near(at(x, y), CHARCOAL, 2)) max = Math.max(max, Math.hypot(x + 0.5 - 256, y + 0.5 - 256));
    expect(max).toBeGreaterThan(100);
    expect(max).toBeLessThanOrEqual(0.4 * 512);
  });

  it('in-app geometry: symmetric H and plates, outlined wordmark path (no live text)', () => {
    for (const [a, b] of [[MARK_H[0], MARK_H[2]], [MARK_PLATES[0], MARK_PLATES[1]]]) expect(a[0] + b[0] + b[2]).toBe(768);
    expect(MARK_H[1][0]).toBe(MARK_H[0][0] + MARK_H[0][2]); // the bar meets the uprights: it's an H
    expect(WORDMARK.d.length).toBeGreaterThan(1000);
    expect(WORDMARK.d).toMatch(/^M/);
  });
});
