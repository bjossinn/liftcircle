// @vitest-environment jsdom
/**
 * Workshop PR 1 (1.0.17, docs/specs/workshop.md §4): the primitives' construction (48 px targets, 56 px primary,
 * 2 px corners and functional borders, no coloured icon wells, opaque notices), the logger row (56–64 px, a 2 px rail on
 * the current set) and the new EN/IS strings. Behaviour is covered by the existing logger/summary/Today tests.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { Plus } from 'lucide-react';
import type { Exercise, LoggedSet } from '@/domain/types';
import { Badge, Button, ChipGroup, EmptyState, IconButton, Input, Notice, Segmented, Toggle } from '@/components/ui';
import { SetRow } from '@/features/train/SessionPage';
import { LanguageProvider, setLanguage, t } from '@/i18n';
import { bundledExercise } from '@/data/catalog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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

describe('Workshop primitives', () => {
  it('buttons: md and sm are real 48 px boxes (no pseudo-element hit extension, which would ignore the 2 px border), the primary CTA 56 px and growing with a wrapped label; 2 px corners', () => {
    const c = mount(
      createElement('div', null, [
        createElement(Button, { key: 1, children: 'md' }),
        createElement(Button, { key: 2, variant: 'primary', size: 'lg', children: 'Start' }),
        createElement(Button, { key: 3, size: 'sm', children: 'sm' }),
      ]),
    );
    const [md, lg, sm] = [...c.querySelectorAll('button')];
    expect(md.className).toContain('min-h-12');
    expect(md.className).toContain('rounded-sm');
    expect(md.className).toContain('border-2');
    expect(lg.className).toContain('min-h-14');
    expect(lg.className).toContain('ember-fill');
    expect(lg.className).not.toMatch(/(^|\s)h-14(\s|$)/); // min-height, so a wrapped label grows the button
    expect(sm.className).toContain('min-h-12');
    expect(sm.className).not.toContain('after:');
  });

  it('icon buttons are real 48 px boxes at both sizes', () => {
    const c = mount(createElement('div', null, [createElement(IconButton, { key: 1, label: 'Add', children: createElement(Plus) }), createElement(IconButton, { key: 2, size: 'sm', label: 'Add', children: createElement(Plus) })]));
    const [md, sm] = [...c.querySelectorAll('button')];
    expect(md.className).toContain('size-12');
    expect(sm.className).toContain('size-12');
    expect(sm.className).not.toContain('after:');
  });

  it('fields: opaque field surface, 2 px functional border, 48 px, persistent label', () => {
    const c = mount(createElement(Input, { label: 'Name' }));
    const input = c.querySelector('input')!;
    expect(input.className).toContain('bg-field');
    expect(input.className).toContain('border-2');
    expect(input.className).toContain('border-line-input');
    expect(input.className).toContain('min-h-12');
    expect(c.querySelector('label')!.textContent).toBe('Name');
  });

  it('badges are rectangular; notices are opaque with a semantic edge; empty states have no coloured icon well', () => {
    const c = mount(
      createElement('div', null, [
        createElement(Badge, { key: 1, tone: 'warn', children: 'Discomfort' }),
        createElement(Notice, { key: 2, tone: 'danger', children: 'Not saved' }),
        createElement(EmptyState, { key: 3, icon: createElement(Plus), title: 'Nothing yet' }),
      ]),
    );
    const badge = c.querySelector('span')!;
    expect(badge.className).toContain('rounded-sm');
    expect(badge.className).not.toContain('rounded-full');
    expect(badge.className).not.toMatch(/-soft\b/);
    const notice = [...c.querySelectorAll('div')].find((d) => d.textContent === 'Not saved')!;
    expect(notice.className).toContain('bg-surface-2');
    expect(notice.className).toContain('border-l-danger');
    expect(notice.className).not.toMatch(/\/\d+/); // no translucent colour
    const well = c.querySelector('h3')!.previousElementSibling!;
    expect(well.className).not.toContain('bg-accent-soft');
  });

  it('choices: selection is a surface plus a 2 px boundary or a check, never colour alone; switches are rectangular', () => {
    const c = mount(
      createElement('div', null, [
        createElement(Segmented, { key: 1, label: 'Type', value: 'a', onChange: () => undefined, options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] }),
        createElement(ChipGroup, { key: 2, label: 'Days', values: ['x'], onChange: () => undefined, options: [{ value: 'x', label: 'X' }] }),
        createElement(Toggle, { key: 3, label: 'Sound', checked: true, onChange: () => undefined }),
      ]),
    );
    const selected = c.querySelector('[role="radio"][aria-checked="true"]')!;
    expect(selected.className).toContain('inset_0_0_0_2px');
    expect(selected.className).toContain('font-semibold');
    const chip = c.querySelector('[role="checkbox"][aria-checked="true"]')!;
    expect(chip.querySelector('svg')).not.toBeNull();
    // Chips and the switch are real 48 px boxes; the switch draws its flat track inside that box.
    expect(chip.className).toContain('min-h-12');
    expect(chip.className).not.toContain('after:');
    const sw = c.querySelector('[role="switch"]')!;
    expect(sw.className).toContain('h-12');
    expect(sw.className).not.toContain('after:');
    const track = sw.querySelector('span')!;
    expect(track.className).toContain('rounded-sm');
    expect(track.className).not.toContain('rounded-full');
  });
});

describe('Workshop logger row', () => {
  const ex = bundledExercise('barbell-bench-press') as Exercise;
  const row = (completed: boolean, isNext: boolean) =>
    createElement(SetRow, {
      set: { id: 's1', type: 'normal', completed, weightKg: 62.5, reps: 8 } as LoggedSet,
      sessionId: 'x',
      label: '3',
      ex,
      unit: 'kg',
      showLoad: true,
      showRir: false,
      isNext,
      onChange: () => ({ ok: true }) as never,
      onComplete: () => undefined,
      onMenu: () => undefined,
    });

  it('a ruled row of at least 64 px with separate 48 px fields and ✓; values use the 20/24 set-value role', () => {
    const c = mount(row(false, true));
    const r = c.querySelector('[role="row"]')!;
    expect(r.className).toContain('min-h-16');
    expect(r.className).toContain('border-b');
    const inputs = [...c.querySelectorAll('input')];
    expect(inputs).toHaveLength(2);
    for (const i of inputs) {
      expect(i.className).toContain('type-set-value');
      expect(i.className).toContain('min-h-12');
      expect(i.className).toContain('border-2');
    }
    expect(inputs[0].value).toBe('62.5');
  });

  it('Icelandic: the decimal comma in the load and the spoken current-set cue', () => {
    const c = mount(row(false, true), 'is');
    expect(c.querySelector('input')!.value).toBe('62,5');
    expect(c.querySelector('[role="row"]')!.textContent).toContain('Núverandi sett');
  });

  it('a completed row stays fully opaque (no parent opacity) and its ✓ is a neutral box with the check', () => {
    const c = mount(row(true, false));
    const r = c.querySelector('[role="row"]')!;
    expect(r.className).not.toMatch(/opacity/);
    const done = c.querySelector('button[aria-pressed="true"]')!;
    expect(done.className).not.toContain('ember-fill');
    expect(done.className).not.toContain('bg-success');
    expect(done.querySelector('svg')).not.toBeNull();
  });
});

describe('Workshop strings (EN/IS)', () => {
  it.each([
    ['today.weekSessionsDone', { done: 2, planned: 3 }, '2 of 3 sessions done', 'Lokið: 2 af 3'],
    ['today.rxReps', { sets: 3, reps: '6–8' }, '3 × 6–8', '3 × 6–8'],
    ['today.rxTimed', { sets: 2, seconds: 20 }, '2 × 20 s', '2 × 20 sek.'],
    ['workout.exercisePosition', { index: 1, count: 5 }, 'Exercise 1 of 5', 'Æfing 1 af 5'],
    ['workout.upNext', undefined, 'Up next', 'Næst á dagskrá'],
    ['workout.currentSet', undefined, 'Current set', 'Núverandi sett'],
    ['summary.nextTargets', undefined, 'Next time', 'Næst'],
  ] as const)('%s', (key, vars, en, is) => {
    expect(t(key, vars as never, 'en')).toBe(en);
    expect(t(key, vars as never, 'is')).toBe(is);
  });
});

describe('Workshop motion', () => {
  it('the reduced-motion rule that removes entrances comes after every entrance declaration (equal specificity: last wins)', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/styles.css', 'utf8');
    const decl = (cls: string) => css.search(new RegExp(`\\n\\.${cls} \\{\\n  animation: ${cls} `));
    const off = css.search(/@media \(prefers-reduced-motion: reduce\) \{\n  \.set-pop,\n  \.hero-enter,\n  \.record-reveal,\n  \.rest-ready,\n  \.msg-in \{\n    animation: none;/);
    expect(off).toBeGreaterThan(0);
    for (const cls of ['set-pop', 'hero-enter', 'record-reveal', 'rest-ready', 'msg-in']) {
      expect(decl(cls), cls).toBeGreaterThan(0);
      expect(off, cls).toBeGreaterThan(decl(cls));
    }
  });
});
