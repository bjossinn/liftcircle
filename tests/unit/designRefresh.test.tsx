// @vitest-environment jsdom
/**
 * Design refresh PR 1 (1.0.14): card variants (the default card is unchanged), sentence-case section headings, and the
 * typography / press-feedback rules in styles.css.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Card, SectionTitle } from '@/components/ui';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const css: string = readFileSync(resolve(__dirname, '../../src/styles.css'), 'utf8');
let root: Root | null = null;
let el: HTMLDivElement | null = null;
const render = (node: React.ReactNode) => {
  el = document.createElement('div');
  document.body.append(el);
  root = createRoot(el);
  act(() => root!.render(node));
  return el.firstElementChild as HTMLElement;
};
afterEach(() => {
  if (root) act(() => root!.unmount());
  el?.remove();
  root = null;
});
const rule = (selector: string) => {
  const i = css.indexOf(`${selector} {`);
  if (i < 0) throw new Error(`no rule ${selector}`);
  return css.slice(i, css.indexOf('}', i));
};

describe('Card variants', () => {
  it('the default card is exactly the existing card (no more dramatic)', () => {
    const c = render(createElement(Card, { className: 'p-4', children: 'x' }));
    expect(c.className).toBe('rounded-2xl bg-surface border border-line card-shadow p-4');
    expect(c.getAttribute('data-card')).toBeNull();
  });
  it('grouped is flat; hero and achievement are 24 px with 20 px padding and the hero shadow; achievement adds the gold wash', () => {
    expect(render(createElement(Card, { variant: 'grouped', children: 'x' })).className).toBe('rounded-2xl bg-surface border border-line');
    act(() => root!.unmount());
    const hero = render(createElement(Card, { variant: 'hero', children: 'x' }));
    expect(hero.className.split(' ')).toEqual(expect.arrayContaining(['rounded-3xl', 'p-5', 'hero-shadow']));
    expect(hero.className).not.toContain('card-shadow');
    expect(hero.getAttribute('data-card')).toBe('hero');
    act(() => root!.unmount());
    expect(render(createElement(Card, { variant: 'achievement', children: 'x' })).className).toContain('tint-celebrate');
  });
});

describe('SectionTitle', () => {
  it('eyebrow (default) stays a short uppercase label; heading is sentence case 17/24 semibold and wraps', () => {
    const eyebrow = render(createElement(SectionTitle, { children: 'This week' })).querySelector('h2')!;
    expect(eyebrow.className).toContain('uppercase');
    act(() => root!.unmount());
    const heading = render(createElement(SectionTitle, { variant: 'heading', children: 'Æfingaáætlunin þín fyrir næstu vikur' })).querySelector('h2')!;
    expect(heading.className).toContain('type-section');
    expect(heading.className).toContain('break-words');
    expect(heading.className).not.toContain('uppercase');
  });
});

describe('styles.css roles', () => {
  it('typography roles: completion 32/36 and workout title 26/30 in Barlow, stat 28 Inter tabular, section 17/24', () => {
    expect(rule('.type-completion')).toMatch(/font-family: var\(--font-display\);[\s\S]*font-size: 32px;\s*line-height: 36px;/);
    expect(rule('.type-hero-title')).toMatch(/font-family: var\(--font-display\);[\s\S]*font-size: 26px;\s*line-height: 30px;/);
    expect(rule('.type-stat')).toMatch(/font-weight: 600;\s*font-size: 28px;[\s\S]*tabular-nums/);
    expect(rule('.type-section')).toMatch(/font-weight: 600;\s*font-size: 17px;\s*line-height: 24px;/);
  });
  it('press feedback is 80–120 ms, and reduced motion turns transitions off', () => {
    const ms = Number(/transition: transform (\d+)ms/.exec(rule('.pressable'))![1]);
    expect(ms).toBeGreaterThanOrEqual(80);
    expect(ms).toBeLessThanOrEqual(120);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\*,\s*\*::before,\s*\*::after \{[\s\S]*transition-duration: 0\.01ms !important;/);
  });
  it('the hero shadow is the soft lift in light and surface contrast + a top edge in dark', () => {
    expect(css).toContain('--c-hero-shadow: 0 6px 20px rgba(23, 25, 27, 0.07);');
    expect(css).toMatch(/--c-hero-shadow: inset 0 1px 0 rgba\(243, 239, 231, 0\.07\)/);
  });
});
