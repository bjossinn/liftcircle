/**
 * Builds every Hard Earned logo and icon asset from exact geometry (concept "02 Added Load"): a chalk H whose crossbar
 * is the bar, two outer plates in Ember. Flat shapes, brand colours only, corners ≤ 2 px at the rendered size.
 *
 *   python3 scripts/brand/outline-wordmark.py   # once, if the font or the word changes
 *   node scripts/brand/build-brand.mjs           # writes brand/hard-earned/assets/** and src/components/brandPaths.ts
 *   npm run icons                                # copies the launcher files into public/
 *
 * Three drawings of the same mark: the master (any size ≥ 48 px), a 32 px pixel-snapped one and a 16 px simplified
 * one (shorter bar, 2 px plates) so the favicons stay crisp instead of being a blurred downscale.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const CHARCOAL = '#17191B';
const CHALK = '#F3EFE7';
const EMBER = '#FF694F';
const OUT = 'brand/hard-earned/assets';
mkdirSync(`${OUT}/svg`, { recursive: true });

/** Master geometry on a 1024 grid, art box 128..896 × 312..712 (centred). r = corner radius in grid units. */
const MASTER = {
  size: 1024,
  r: 4,
  h: [
    [240, 312, 128, 400], // left upright
    [368, 456, 288, 112], // crossbar (the bar)
    [656, 312, 128, 400], // right upright
  ],
  plates: [
    [128, 384, 80, 256],
    [816, 384, 80, 256],
  ],
};
/** 32 px: every edge on a whole pixel, symmetric about 16. */
const PX32 = {
  size: 32,
  r: 0,
  h: [
    [7, 9, 4, 14],
    [11, 14, 10, 4],
    [21, 9, 4, 14],
  ],
  plates: [
    [4, 12, 2, 8],
    [26, 12, 2, 8],
  ],
};
/** 16 px: simplified (shorter bar, 2 px plates, 1 px gaps) so the H and both plates survive. */
const PX16 = {
  size: 16,
  r: 0,
  h: [
    [4, 3, 3, 10],
    [7, 7, 2, 2],
    [9, 3, 3, 10],
  ],
  plates: [
    [1, 5, 2, 6],
    [13, 5, 2, 6],
  ],
};

const rect = ([x, y, w, h], r, fill, t = (v) => v) =>
  `<rect x="${t(x)}" y="${t(y)}" width="${t(w)}" height="${t(h)}"${r ? ` rx="${t(r)}"` : ''} fill="${fill}"/>`;

/** Mark shapes only (no background). scale/offset place the master grid inside another canvas. */
function markShapes(g, ink, { scale = 1, dx = 0, dy = 0 } = {}) {
  const t = (v) => +(v * scale).toFixed(3);
  const move = (b) => [b[0] * scale + dx, b[1] * scale + dy, b[2] * scale, b[3] * scale].map((v) => +v.toFixed(3));
  const r = g.r ? t(g.r) : 0;
  return [...g.h.map((b) => rect(move(b), r, ink)), ...g.plates.map((b) => rect(move(b), r, EMBER))].join('');
}

/**
 * Minimal ICO writer (no ImageMagick): an ICONDIR header plus one directory entry per image, each image stored as its
 * PNG bytes (PNG-in-ICO, supported by every current browser and Windows Vista+). Sizes come from the PNG IHDR.
 */
function ico(pngs) {
  const header = Buffer.alloc(6 + 16 * pngs.length);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach((png, i) => {
    const w = png.readUInt32BE(16);
    const h = png.readUInt32BE(20);
    const e = 6 + 16 * i;
    header.writeUInt8(w >= 256 ? 0 : w, e); // 0 means 256
    header.writeUInt8(h >= 256 ? 0 : h, e + 1);
    header.writeUInt8(0, e + 2); // no palette
    header.writeUInt8(0, e + 3);
    header.writeUInt16LE(1, e + 4); // colour planes
    header.writeUInt16LE(32, e + 6); // bits per pixel
    header.writeUInt32LE(png.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...pngs]);
}

const svg = (w, h, body, extra = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"${extra}>${body}</svg>\n`;

/** Square tile: opaque full-bleed charcoal, chalk H, mark scaled about the centre. */
function tile(g, size, markScale = 1, bgRadius = 0) {
  const s = (size / g.size) * markScale;
  const off = (size - g.size * s) / 2;
  const bg = `<rect width="${size}" height="${size}"${bgRadius ? ` rx="${bgRadius}"` : ''} fill="${CHARCOAL}"/>`;
  const crisp = g.r === 0 ? ' shape-rendering="crispEdges"' : '';
  return svg(size, size, bg + markShapes(g, CHALK, { scale: s, dx: off, dy: off }), crisp);
}

// ---- Wordmark lockup ---------------------------------------------------------------------------------------------
const wm = JSON.parse(readFileSync('brand/hard-earned/source/wordmark-paths.json', 'utf8'));
/** Lockup: mark art box (768×400 in master units) + gap + outlined HARD EARNED, cap height = 0.5 × mark height. */
function lockup(ink, bg) {
  const markH = 400;
  const capH = markH * 0.5;
  const k = capH / wm.capHeight;
  const gap = 112;
  const textW = (wm.width - wm.x0) * k;
  const pad = bg ? 96 : 0;
  const W = Math.ceil(768 + gap + textW + pad * 2);
  const H = markH + pad * 2;
  const mark = markShapes(MASTER, ink, { dx: pad - 128, dy: pad - 312 });
  const tx = pad + 768 + gap - wm.x0 * k;
  const ty = pad + (markH - capH) / 2;
  const text = `<path transform="translate(${+tx.toFixed(2)} ${+ty.toFixed(2)}) scale(${+k.toFixed(5)})" fill="${ink}" d="${wm.d}"/>`;
  return svg(W, H, (bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>` : '') + mark + text);
}

const files = {
  // Masters
  'svg/hard-earned-mark-on-dark.svg': svg(768, 400, markShapes(MASTER, CHALK, { dx: -128, dy: -312 })),
  'svg/hard-earned-mark-on-light.svg': svg(768, 400, markShapes(MASTER, CHARCOAL, { dx: -128, dy: -312 })),
  'svg/hard-earned-icon.svg': tile(MASTER, 1024),
  'svg/hard-earned-icon-maskable.svg': tile(MASTER, 1024, 0.8),
  'svg/favicon.svg': tile(PX32, 32),
  'svg/favicon-16.svg': tile(PX16, 16),
  'svg/hard-earned-wordmark-on-dark.svg': lockup(CHALK, CHARCOAL),
  'svg/hard-earned-wordmark-on-light.svg': lockup(CHARCOAL, CHALK),
  'svg/hard-earned-wordmark-chalk.svg': lockup(CHALK),
  'svg/hard-earned-wordmark-charcoal.svg': lockup(CHARCOAL),
};
for (const [f, s] of Object.entries(files)) writeFileSync(`${OUT}/${f}`, s);

// ---- PNG exports (opaque RGB, sRGB) ------------------------------------------------------------------------------
const png = (svgText, size, file) =>
  sharp(Buffer.from(svgText), { density: 72 * (size / Number(svgText.match(/width="(\d+)"/)[1])) })
    .resize(size, size)
    .flatten({ background: CHARCOAL })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile(`${OUT}/${file}`);

await png(files['svg/hard-earned-icon.svg'], 1024, 'hard-earned-icon-1024.png');
await png(files['svg/hard-earned-icon.svg'], 512, 'hard-earned-pwa-512.png');
await png(files['svg/hard-earned-icon.svg'], 512, 'hard-earned-play-store-512.png');
await png(files['svg/hard-earned-icon.svg'], 192, 'hard-earned-pwa-192.png');
await png(files['svg/hard-earned-icon.svg'], 180, 'apple-touch-icon-180.png');
await png(files['svg/hard-earned-icon-maskable.svg'], 512, 'hard-earned-maskable-512.png');
await png(files['svg/favicon.svg'], 32, 'favicon-32.png');
await png(files['svg/favicon-16.svg'], 16, 'favicon-16.png');
await png(tile(MASTER, 48), 48, 'favicon-48.png');
writeFileSync(`${OUT}/favicon.ico`, ico([16, 32, 48].map((n) => readFileSync(`${OUT}/favicon-${n}.png`))));
writeFileSync(`${OUT}/favicon.svg`, files['svg/favicon.svg']);

// ---- In-app component geometry -----------------------------------------------------------------------------------
const k = 200 / wm.capHeight;
writeFileSync(
  'src/components/brandPaths.ts',
  `// Generated by scripts/brand/build-brand.mjs. Do not edit by hand.
/** Mark on a 768×400 box: H parts (theme ink) and the two Ember plates. */
export const MARK_H = ${JSON.stringify(MASTER.h.map(([x, y, w, h]) => [x - 128, y - 312, w, h]))} as const;
export const MARK_PLATES = ${JSON.stringify(MASTER.plates.map(([x, y, w, h]) => [x - 128, y - 312, w, h]))} as const;
/** HARD EARNED outlined from Barlow Semi Condensed 700, cap height 200, origin at the cap-height top-left. */
export const WORDMARK = { d: ${JSON.stringify(wm.d)}, scale: ${+k.toFixed(5)}, x0: ${wm.x0}, width: ${+((wm.width - wm.x0) * k).toFixed(1)} } as const;
`,
);
console.log('Wrote', Object.keys(files).length, 'SVGs, 9 PNGs, favicon.ico, src/components/brandPaths.ts');
