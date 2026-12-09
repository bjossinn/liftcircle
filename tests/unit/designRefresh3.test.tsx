// @vitest-environment jsdom
/**
 * Design refresh PR 3 (1.0.16): the completed-row RIR field (review P3 on PR 2), exercise rows, the nutrition
 * protein/calorie hierarchy, onboarding option cards, quieter list rows, and one motion range (120–220 ms) that
 * reduced motion turns off.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Exercise, LoggedSet } from '@/domain/types';
import { SetRow } from '@/features/train/SessionPage';
import { ExerciseRowContent } from '@/components/ExercisePicker';
import { MacroProgress } from '@/features/nutrition/shared';
import { OptionCard } from '@/features/onboarding/steps';
import { ListRow } from '@/components/ui';
import { LanguageProvider, setLanguage } from '@/i18n';
import { bundledExercise } from '@/data/catalog';
import type { DayTotals } from '@/domain/nutrition/log';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const css: string = readFileSync(resolve(__dirname, '../../src/styles.css'), 'utf8');

let root: Root | null = null;
let el: HTMLDivElement | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  el?.remove();
  root = null;
  setLanguage('en');
});
function mount(node: React.ReactNode, language: 'en' | 'is' = 'en') {
  el = document.createElement('div');
  document.body.append(el);
  root = createRoot(el);
  act(() => root!.render(createElement(MemoryRouter, null, createElement(LanguageProvider, { language, children: node }))));
  return el;
}

describe('logger: completed rows with RIR (PR 2 review P3)', () => {
  const ex = bundledExercise('barbell-bench-press') as Exercise;
  const row = (completed: boolean) =>
    createElement(SetRow, {
      set: { id: 's1', type: 'normal', completed, weightKg: 80, reps: 5, rir: 2 } as LoggedSet,
      sessionId: 'x',
      label: '1',
      ex,
      unit: 'kg',
      showLoad: true,
      showRir: true,
      isNext: !completed,
      onChange: () => ({ ok: true }) as never,
      onComplete: () => undefined,
      onMenu: () => undefined,
    });

  // Workshop (1.0.17): completed fields lose emphasis (no fill, the subtle rule as boundary) but keep a visible boundary,
  // since they stay editable. Product owner (PR 4, 1.0.20): their values are full-strength ink, never secondary text, so a
  // confirmed value can't be mistaken for a faint suggestion.
  it('a completed row styles the RIR field like its load and reps (quiet, still identifiable)', () => {
    const c = mount(row(true));
    const inputs = [...c.querySelectorAll('input')];
    expect(inputs.map((i) => i.value)).toEqual(['80', '5', '2']);
    const rir = c.querySelector('input[aria-label^="Set 1 RIR"], input[aria-label*="RIR"]') ?? inputs[2];
    for (const i of inputs) {
      expect(i.className, i.getAttribute('aria-label') ?? '').toContain('text-ink');
      expect(i.className, i.getAttribute('aria-label') ?? '').not.toContain('text-muted');
      expect(i.className).toContain('bg-transparent');
      expect(i.className).toContain('border-line');
    }
    expect(rir.className).toBe(inputs[0].className);
  });

  it('a pending row keeps normal fields, RIR included', () => {
    const c = mount(row(false));
    for (const i of c.querySelectorAll('input')) {
      expect(i.className).not.toContain('text-muted');
      expect(i.className).not.toContain('bg-transparent');
    }
  });
});

describe('exercise rows (library, picker, substitutions)', () => {
  const ex = bundledExercise('barbell-bench-press') as Exercise;
  // Workshop PR 3 replaced the 13 px two-line clamp with 14/20 metadata that wraps in full, and the gold star with ink.
  it('16/24 names, 14/20 metadata that wraps in full (no clamp or truncation), and an ink (not accent) favourite star', () => {
    const c = mount(createElement('div', null, createElement(ExerciseRowContent, { ex, favorite: true })));
    const name = c.querySelector('[data-testid="exercise-row-name"]')!;
    expect(name.className).toMatch(/text-\[(1rem|16px)\]/);
    expect(name.className).toContain('leading-6');
    expect(name.className).not.toContain('truncate');
    const meta = c.querySelector('[data-testid="exercise-row-meta"]')!;
    expect(meta.className).toMatch(/text-\[(0\.875rem|14px)\]/);
    expect(meta.className).toContain('leading-5');
    expect(meta.className).not.toContain('line-clamp');
    expect(meta.className).not.toContain('truncate');
    expect(meta.textContent!.length).toBeGreaterThan(0);
    const star = c.querySelector('svg[aria-label]')!;
    expect(star.getAttribute('class')).toContain('text-ink');
    expect(star.getAttribute('class')).not.toContain('text-accent');
  });
});

describe('nutrition: protein leads, calories follow', () => {
  const totals = { kcal: 1450, protein: 92, carbs: 150, fat: 50, entries: 3, missing: { kcal: 0, protein: 0, carbs: 0, fat: 0 } } as unknown as DayTotals;
  const targets = { mode: 'full', proteinG: 140, calories: 2300, carbsG: 250, fatG: 70 } as never;

  it('compact (Today): protein is a 28 px tabular figure; calories stay at body size', () => {
    const c = mount(createElement(MacroProgress, { totals, targets, compact: true }));
    const protein = c.querySelector('[data-testid="macro-protein-value"]')!;
    const kcal = c.querySelector('[data-testid="macro-kcal-value"]')!;
    expect(protein.className).toContain('text-[28px]');
    expect(protein.closest('.tabular')).not.toBeNull();
    expect(kcal.className).not.toMatch(/text-\[(28|17)px\]/);
    // Order: protein first.
    const rows = [...c.querySelectorAll('[data-testid^="macro-"][data-testid$="kcal"], [data-testid="macro-protein"]')];
    expect(rows[0].getAttribute('data-testid')).toBe('macro-protein');
  });

  it('full page: protein 17 px; Icelandic labels render', () => {
    const c = mount(createElement(MacroProgress, { totals, targets }), 'is');
    expect(c.querySelector('[data-testid="macro-protein-value"]')!.className).toContain('text-[17px]');
    expect(c.querySelector('[data-testid="macro-protein"]')!.textContent).toMatch(/^Prótein/);
  });
});

describe('onboarding option cards', () => {
  it('16 px titles that wrap, press feedback, and the check settles in when selected', () => {
    const c = mount(createElement(OptionCard, { selected: true, onClick: () => undefined, title: 'Byggja upp vöðvamassa og styrk fyrir lengra komna', body: 'Skýring' }));
    const b = c.querySelector('[role="radio"]')!;
    expect(b.className).toContain('pressable');
    const title = b.querySelector('[data-option-title]')!;
    expect(title.className).toContain('text-[1rem] leading-6');
    expect(title.className).toContain('break-words');
    expect(b.querySelector('svg')!.getAttribute('class')).toContain('set-pop');
    // Workshop PR 4: flat choice, selected = ink edge + soft fill + rail + check (never colour alone), 2 px corners.
    expect(b.className.split(' ')).toEqual(expect.arrayContaining(['rounded-sm', 'border-2', 'border-ink', 'bg-accent-soft', 'ws-rail']));
    expect(b.className).not.toMatch(/shadow|rounded-(md|lg|xl|2xl)/);
  });
});

describe('quieter secondary rows', () => {
  it('a list row subtitle is 14/20 muted and wraps (Workshop PR 3)', () => {
    const c = mount(createElement(ListRow, { title: 'Your data', subtitle: 'Backups and export', onClick: () => undefined }));
    const sub = [...c.querySelectorAll('div')].find((d) => d.textContent === 'Backups and export')!;
    expect(sub.className).toContain('text-[0.875rem] leading-5');
    expect(sub.className).toContain('text-muted');
    expect(sub.className).toContain('break-words');
    expect(sub.className).not.toContain('truncate');
  });
});

describe('motion (styles.css)', () => {
  it('every UI transition and animation is 120–220 ms, except the documented long ones', () => {
    // Long by design: the rest ring follows the 1 s timer tick.
    const allowed = new Set(['1s']);
    const durations = [...css.matchAll(/(?:transition|animation)\s*:[^;]*/g)].flatMap((m) => [...m[0].matchAll(/\b(\d+(?:\.\d+)?m?s)\b/g)].map((x) => x[1]));
    expect(durations.length).toBeGreaterThan(10);
    for (const d of durations) {
      if (allowed.has(d)) continue;
      const ms = d.endsWith('ms') ? parseFloat(d) : parseFloat(d) * 1000;
      if (ms < 1) continue; // the reduced-motion override (0.01ms)
      expect(ms, d).toBeGreaterThanOrEqual(120);
      expect(ms, d).toBeLessThanOrEqual(220);
    }
  });
  it('the new shared motions exist and reduced motion turns every animation and transition off', () => {
    expect(css).toMatch(/\.msg-in \{\s*animation: msg-in 180ms/);
    expect(css).toMatch(/\.ease-ui \{\s*transition: color 120ms/);
    expect(css).toMatch(/\.pressable \{\s*transition: background-color 120ms/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\*,\s*\*::before,\s*\*::after \{\s*animation-duration: 0\.01ms !important;[\s\S]*?transition-duration: 0\.01ms !important;/);
  });
});
