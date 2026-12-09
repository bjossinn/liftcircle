/**
 * Workshop PR 4 (docs/specs/workshop.md): the complete app is flat. Source guard: no rounded-card radii, no floating
 * shadows, no translucent decorative washes and no removed colour aliases anywhere in src.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|css)$/.test(n) ? [p] : [];
  });
}
const files = walk(join(__dirname, '../../src')).map((p) => ({ p, s: readFileSync(p, 'utf8') }));

const RULES: [string, RegExp][] = [
  ['rounded-card radius', /\brounded(-[trbl]{1,2})?-(md|lg|xl|2xl|3xl)\b/],
  ['floating shadow', /\bshadow-(sm|md|lg|xl|2xl)\b|\b(card|hero)-shadow\b/],
  ['decorative wash', /\b(bg|from|to|via)-(accent|info|ember|warn|danger|success)\/\d+/],
  ['removed alias', /\b(surface-3|accent-2|accent-strong|celebrate-soft|streak-soft|(danger|warn|success)-soft|tint-(accent|2|celebrate|streak))\b|(fill|text|bg|border)-(celebrate|streak)\b/],
  ['sub-12 px text', /text-\[(\d|1[01])px\]/],
];

describe('Workshop source scan', () => {
  it.each(RULES)('no %s in src', (_name, re) => {
    // The theme picker's miniature preview is an aria-hidden thumbnail of a whole screen; its scaled-down text is not UI text.
    const hits = files.filter(({ p, s }) => re.test(_name === 'sub-12 px text' && p.endsWith('ThemeOptions.tsx') ? '' : s)).map(({ p }) => p);
    expect(hits).toEqual([]);
  });
});
