// @vitest-environment jsdom
/**
 * Card variants, section headings and the typography / press-feedback rules in styles.css. Rewritten for Workshop
 * (1.0.17, docs/specs/workshop.md): the 1.0.14 rounded-card assertions were replaced deliberately; the APIs are the same.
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

describe('Card variants (Workshop: flat, 0 px corners, no shadow, no wash)', () => {
  it('plain is a flat surface with a subtle rule; no data-card', () => {
    const c = render(createElement(Card, { className: 'p-4', children: 'x' }));
    expect(c.className).toBe('rounded-none bg-surface border border-line p-4');
    expect(c.getAttribute('data-card')).toBeNull();
  });
  it('grouped is flat; hero is an open composition with a 2 px top rule; achievement is a raised band with an accent-ink edge', () => {
    const grouped = render(createElement(Card, { variant: 'grouped', children: 'x' }));
    expect(grouped.getAttribute('data-card')).toBe('grouped');
    const hero = render(createElement(Card, { variant: 'hero', tint: 'accent', children: 'x' }));
    expect(hero.className.split(' ')).toEqual(expect.arrayContaining(['rounded-none', 'border-t-2', 'py-5']));
    expect(hero.className).not.toMatch(/\bbg-surface\b|shadow|rounded-(2|3)xl/);
    const ach = render(createElement(Card, { variant: 'achievement', children: 'x' }));
    expect(ach.className.split(' ')).toEqual(expect.arrayContaining(['bg-surface-2', 'border-accent']));
    expect(ach.className).not.toMatch(/celebrate|shadow/);
    // The tint prop still renders (older screens pass it) but every tint token is none.
    expect(hero.className).toContain('tint-accent');
    expect(css).toMatch(/--c-tint-accent: none;/);
  });
});

describe('SectionTitle', () => {
  it('eyebrow (default) is a sentence-case 14/20 label (no all caps); heading is 18/24 semibold and wraps', () => {
    const eyebrow = render(createElement(SectionTitle, { children: 'This week' })).querySelector('h2')!;
    expect(eyebrow.className).not.toContain('uppercase');
    expect(eyebrow.className).toContain('text-[0.875rem]');
    const heading = render(createElement(SectionTitle, { variant: 'heading', children: 'Næstu markmið' })).querySelector('h2')!;
    expect(heading.className).toContain('type-section');
    expect(heading.className).toContain('break-words');
  });
});

describe('styles.css roles', () => {
  it('typography roles in rem: major 40/44 and page 28/32 Barlow; readout 40/44 and set value 20/24 Inter tabular; section 18/24', () => {
    expect(rule('.type-completion')).toMatch(/font-size: 2\.5rem;\s*line-height: 2\.75rem;/);
    expect(rule('.type-hero-title')).toMatch(/font-size: 1\.75rem;\s*line-height: 2rem;/);
    expect(rule('.type-sheet')).toMatch(/font-size: 1\.5rem;\s*line-height: 1\.75rem;/);
    expect(rule('.type-stat')).toMatch(/font-weight: 700;\s*font-size: 2\.5rem;[\s\S]*tabular-nums/);
    expect(rule('.type-set-value')).toMatch(/font-weight: 600;\s*font-size: 1\.25rem;\s*line-height: 1\.5rem;[\s\S]*tabular-nums/);
    expect(rule('.type-section')).toMatch(/font-weight: 600;\s*font-size: 1\.125rem;\s*line-height: 1\.5rem;/);
  });
  it('press feedback is a 120 ms colour change (no scale), and reduced motion turns transitions off', () => {
    expect(rule('.pressable')).toMatch(/background-color 120ms/);
    expect(css).not.toMatch(/\.pressable:active[^{]*\{[^}]*scale/);
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*transition-duration: 0\.01ms !important/);
  });
  it('geometry amendment: controls 2 px, sections 0 px; no shadows or washes in either theme', () => {
    expect(css).toMatch(/--radius-xl: 0\.125rem;/);
    expect(css).toMatch(/--radius-2xl: 0;/);
    expect(css).toMatch(/--radius-3xl: 0;/);
    for (const role of ['card-shadow', 'hero-shadow', 'tint-accent', 'tint-2', 'tint-celebrate', 'tint-streak']) expect(css.match(new RegExp(`--c-${role}: none;`, 'g'))?.length, role).toBe(2);
  });
});
