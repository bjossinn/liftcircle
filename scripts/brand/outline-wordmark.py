"""Outlines "HARD EARNED" in Barlow Semi Condensed 700 to SVG path data (no live text in the brand assets).
Writes brand/hard-earned/source/wordmark-paths.json: {d, width, capHeight} in font units, baseline at y=capHeight,
origin top-left of the cap height box. Run: python3 scripts/brand/outline-wordmark.py"""
import json
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

FONT = 'src/assets/fonts/barlow-semi-condensed-latin-700-normal.woff2'
TEXT = 'HARD EARNED'
TRACKING = 0.04  # em, matches the .wordmark letter-spacing

f = TTFont(FONT)
upm = f['head'].unitsPerEm
cap = f['OS/2'].sCapHeight
cmap = f.getBestCmap()
gs = f.getGlyphSet()
hmtx = f['hmtx']
pen = SVGPathPen(gs)
x = 0
for i, ch in enumerate(TEXT):
    g = cmap[ord(ch)]
    # flip y: font y-up -> svg y-down, cap top at 0
    gs[g].draw(TransformPen(pen, (1, 0, 0, -1, x, cap)))
    adv = hmtx[g][0]
    x += adv + (TRACKING * upm if i < len(TEXT) - 1 else 0)
# trim trailing side bearing of the last glyph
last = cmap[ord(TEXT[-1])]
glyf = f['glyf'][last] if 'glyf' in f else None
rsb = hmtx[last][0] - (glyf.xMax if glyf is not None else hmtx[last][0])
first = cmap[ord(TEXT[0])]
lsb = hmtx[first][1]
out = {'d': pen.getCommands(), 'x0': lsb, 'width': x - rsb, 'capHeight': cap, 'upm': upm}
json.dump(out, open('brand/hard-earned/source/wordmark-paths.json', 'w'))
print(out['x0'], out['width'], cap, upm, len(out['d']))
