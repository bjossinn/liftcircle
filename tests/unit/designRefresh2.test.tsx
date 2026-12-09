// @vitest-environment jsdom
/**
 * Design refresh PR 2 (1.0.15): the workout logger's next-set row, the workout summary (completion headline, three
 * metrics, one gold record spotlight, guarded single celebration with the gold reveal) and the Progress chart anatomy.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Exercise, LoggedSet, WorkoutSession } from '@/domain/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({ app: null as unknown, played: true, reduced: false, calls: [] as string[] }));
vi.mock('@/state/app', () => ({ useApp: () => h.app, useDb: () => (h.app as { db: unknown }).db }));
// The burst itself is a canvas (not in jsdom): record the calls and say whether it "played".
vi.mock('@/components/celebrate', () => ({
  celebrateOnce: (key: string) => {
    h.calls.push(key);
    return h.played;
  },
  celebrate: () => h.played,
  reducedMotion: () => h.reduced,
}));

import { SetRow } from '@/features/train/SessionPage';
import SummaryPage from '@/features/train/SummaryPage';
import { ChartFigure, SERIES, axisProps, gridProps, lastIndexOf, seriesColor, seriesLine, signed, type ChartColors } from '@/features/progress/charts';
import { ToastProvider } from '@/components/toast';
import { LanguageProvider, setLanguage } from '@/i18n';
import { defaultAccountState } from '@/state/defaults';
import { LiftDb } from '@/db/db';
import { bundledExercise } from '@/data/catalog';

const css: string = readFileSync(resolve(__dirname, '../../src/styles.css'), 'utf8');
const rule = (selector: string) => {
  const i = css.indexOf(`${selector} {`);
  if (i < 0) throw new Error(`no rule ${selector}`);
  return css.slice(i, css.indexOf('}', i));
};
const ms = (r: string, re: RegExp) => Number(re.exec(r)![1]);

let root: Root | null = null;
let el: HTMLDivElement | null = null;
beforeEach(() => {
  h.calls = [];
  h.played = true;
  h.reduced = false;
  sessionStorage.clear();
  const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  el?.remove();
  root = null;
  setLanguage('en');
});
async function mount(node: React.ReactNode, language: 'en' | 'is' = 'en') {
  el = document.createElement('div');
  document.body.append(el);
  root = createRoot(el);
  await act(async () => root!.render(createElement(LanguageProvider, { language, children: node })));
  return el;
}

/* ------------------------------------------------------------------ motion */
describe('motion rules (styles.css)', () => {
  it('row tint 120–180 ms, coordinated with the 160 ms ✓ set-pop', () => {
    const row = ms(rule('.set-row'), /background-color (\d+)ms/);
    expect(row).toBeGreaterThanOrEqual(120);
    expect(row).toBeLessThanOrEqual(180);
    expect(ms(rule('.set-pop'), /set-pop (\d+)ms/)).toBe(row);
  });
  it('summary hero entrance is 180–220 ms; rest Ready is a single short fade (no blinking, no loop)', () => {
    const hero = ms(rule('.hero-enter'), /hero-enter (\d+)ms/);
    expect(hero).toBeGreaterThanOrEqual(180);
    expect(hero).toBeLessThanOrEqual(220);
    for (const sel of ['.hero-enter', '.rest-ready', '.record-reveal']) expect(rule(sel)).not.toMatch(/infinite|alternate/);
    expect(ms(rule('.rest-ready'), /rest-ready (\d+)ms/)).toBeLessThanOrEqual(200);
    // The global reduced-motion rule cuts every animation (the new ones have no exceptions).
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\*,\s*\*::before,\s*\*::after \{\s*animation-duration: 0\.01ms !important;/);
  });
});

/* ------------------------------------------------------------------ logger */
describe('logger set rows', () => {
  const ex = bundledExercise('barbell-bench-press') as Exercise;
  const row = (set: Partial<LoggedSet>, isNext: boolean) =>
    createElement(SetRow, {
      set: { id: 's1', type: 'normal', completed: false, ...set } as LoggedSet,
      sessionId: 'x',
      label: '1',
      ex,
      unit: 'kg',
      showLoad: true,
      showRir: false,
      isNext,
      onChange: () => ({ ok: true }) as never,
      onComplete: () => undefined,
      onMenu: () => undefined,
    });

  // Workshop (1.0.17): the current set is a 2 px accent-ink rail plus aria-current and a spoken cue (no wash); its ✓ is
  // the logger's one local ember action, a 48 px target.
  it('the current set has an accent-ink rail, aria-current and a spoken cue; its 48 px ✓ is the ember action', async () => {
    const c = await mount(row({}, true));
    const r = c.querySelector('[role="row"]')!;
    expect(r.getAttribute('data-next')).toBe('true');
    expect(r.getAttribute('aria-current')).toBe('step');
    expect(r.className).toContain('set-row');
    expect(r.className).not.toContain('bg-accent-soft');
    expect(r.className).toContain('before:bg-accent');
    expect(r.className).toContain('before:w-0.5');
    expect(r.textContent).toContain('Current set');
    const done = c.querySelector('button[aria-pressed]')!;
    expect(done.className).toContain('size-12');
    expect(done.className).toContain('ember-fill');
  });

  // PR 4 (product owner): the row is quieter (no field fill) but confirmed values are full-strength ink.
  it('a completed row is quieter but readable: no wash, full-strength values, the ✓ settles in', async () => {
    const c = await mount(row({ completed: true, weightKg: 80, reps: 5 }, true));
    const r = c.querySelector('[role="row"]')!;
    expect(r.getAttribute('data-next')).toBeNull();
    expect(r.getAttribute('data-done')).toBe('true');
    expect(r.className).not.toContain('bg-accent-soft');
    expect(r.className).not.toContain('bg-success-soft');
    const inputs = [...c.querySelectorAll('input')];
    expect(inputs.map((i) => i.value)).toEqual(['80', '5']);
    for (const i of inputs) {
      expect(i.className).toContain('text-ink');
      expect(i.className).not.toContain('text-muted');
      expect(i.getAttribute('data-suggested')).toBeNull();
    }
    expect(c.querySelector('button[aria-pressed="true"] svg')!.getAttribute('class')).toContain('set-pop');
  });

  // Product owner (PR 4, 1.0.20): a pre-filled suggestion is faint and regular weight; a typed or confirmed value is
  // full-strength ink at the set-value weight.
  it('suggested values are faint and regular weight; entered values are full strength', async () => {
    const c = await mount(row({ weightKg: 80, reps: 8, suggested: ['reps'] }, true));
    const [load, reps] = [...c.querySelectorAll('input')];
    expect(reps.getAttribute('data-suggested')).toBe('true');
    expect(reps.className).toContain('text-faint!');
    expect(reps.className).toContain('font-normal!');
    expect(load.getAttribute('data-suggested')).toBeNull(); // the person's own value
    expect(load.className).not.toContain('text-faint!');
    expect(load.className).toContain('type-set-value');
  });

  it('typing over a suggestion shows it at full strength at once and commits it as the person\'s value', async () => {
    const patches: { p: Partial<LoggedSet>; confirmed?: string[] }[] = [];
    const node = createElement(SetRow, {
      set: { id: 's1', type: 'normal', completed: false, weightKg: 80, reps: 8, suggested: ['weight', 'reps'] } as LoggedSet,
      sessionId: 'x', label: '1', ex, unit: 'kg', showLoad: true, showRir: false, isNext: true,
      onChange: (p: Partial<LoggedSet>, confirmed?: string[]) => (patches.push({ p, confirmed }), { ok: true }) as never,
      onComplete: () => undefined, onMenu: () => undefined,
    });
    const c = await mount(node);
    const reps = c.querySelectorAll('input')[1] as HTMLInputElement;
    expect(reps.getAttribute('data-suggested')).toBe('true');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(reps, '9');
      reps.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(reps.getAttribute('data-suggested')).toBeNull();
    expect(reps.className).not.toContain('text-faint!');
    await act(async () => reps.dispatchEvent(new FocusEvent('blur', { bubbles: true })));
    await act(async () => reps.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
    // The row reports the value and the confirmed field; the editor clears that flag from the stored set inside the
    // serialized write (review fix: never derived from the rendered set; see loggerRaces.test.ts).
    expect(patches.some(({ p, confirmed }) => p.reps === 9 && !('suggested' in p) && JSON.stringify(confirmed) === '["reps"]')).toBe(true);
  });

  it('other pending rows stay plain', async () => {
    const c = await mount(row({}, false));
    const r = c.querySelector('[role="row"]')!;
    expect(r.getAttribute('data-next')).toBeNull();
    expect(r.className).not.toContain('before:bg-ember');
  });
});

/* ------------------------------------------------------------------ charts */
describe('chart anatomy', () => {
  const c = { line: '#999', muted: '#777', surface: '#111', info: '#9cccf5', series: ['#a', '#b', '#c', '#d', '#e'] } as unknown as ChartColors;

  it('heading → value/change → legend → chart → explanation, in that order', async () => {
    const root = await mount(
      createElement(ChartFigure, {
        title: 'Bench press',
        summary: 'Went from 80 to 85 kg.',
        stat: { value: '85 kg', change: '+5 kg' },
        legend: createElement('ul', { 'data-testid': 'legend' }),
        children: createElement('svg'),
      }),
    );
    const fig = root.querySelector('figure')!;
    const order = ['figcaption', '[data-testid="chart-stat"]', '[data-testid="legend"]', '[role="img"]', 'p.text-muted'].map((s) => fig.querySelector(s)!);
    for (let i = 1; i < order.length; i++) expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fig.querySelector('[data-testid="chart-stat"]')!.textContent).toBe('85 kg+5 kg in this period');
    expect(fig.querySelector('[data-testid="chart-stat"] .tabular')).not.toBeNull();
  });

  it('Icelandic change text; no value line without a stat', async () => {
    const r = await mount(createElement(ChartFigure, { title: 'Þyngd', summary: 's', stat: { value: '80 kg', change: '−1 kg' } }), 'is');
    expect(r.querySelector('[data-testid="chart-stat"]')!.textContent).toContain('−1 kg á tímabilinu');
    act(() => root!.unmount());
    root = null;
    const r2 = await mount(createElement(ChartFigure, { title: 'X', summary: 's' }));
    expect(r2.querySelector('[data-testid="chart-stat"]')).toBeNull();
  });

  it('12 px axes, a flat solid grid, canonical series colours (series 2 = chart-2, square, dashed), and a ringed latest point', () => {
    // Workshop PR 3 (replaces the PR 2 design-refresh assertion of a dashed grid and a blue comparison series): dashes
    // only ever mean a series, and series identity never borrows the information-status colour.
    expect(axisProps(c).tick.fontSize).toBe(12);
    expect(gridProps(c).strokeDasharray).toBeUndefined();
    expect(gridProps(c).stroke).toBe('#999');
    for (let i = 0; i < 5; i++) expect(seriesColor(i, c)).toBe(c.series[i]);
    expect(seriesColor(1, c)).not.toBe(c.info);
    expect(SERIES[1]).toEqual({ shape: 'square', dash: '8 4' });
    expect(seriesLine(1, c)).toMatchObject({ stroke: '#b', strokeDasharray: '8 4' });
    // All five series differ in marker shape and in line style (no two share both, none rely on colour alone).
    expect(new Set(SERIES.map((x) => x.shape)).size).toBe(5);
    expect(new Set(SERIES.map((x) => x.dash ?? 'solid')).size).toBe(5);
    const rows = [{ v: 1 }, { v: 2 }, { v: null }];
    expect(lastIndexOf(rows, 'v')).toBe(1);
    const { dot } = seriesLine(0, c, 1);
    const latest = dot({ cx: 10, cy: 10, index: 1 }) as React.ReactElement<{ 'data-latest'?: string }>;
    const other = dot({ cx: 10, cy: 10, index: 0 }) as React.ReactElement<{ 'data-latest'?: string }>;
    expect(latest.props['data-latest']).toBe('true');
    expect(other.props['data-latest']).toBeUndefined();
  });

  it('signed changes use + and a real minus, and nothing for no change', () => {
    expect(signed(2.5, (v) => `${v} kg`)).toBe('+2.5 kg');
    expect(signed(-1, (v) => `${v} kg`)).toBe('−1 kg');
    expect(signed(0, (v) => `${v} kg`)).toBeNull();
  });
});

/* ------------------------------------------------------------------ summary */
describe('workout summary', () => {
  let n = 0;
  const set = (p: Partial<LoggedSet>): LoggedSet => ({ id: `set${n++}`, type: 'normal', completed: true, ...p }) as LoggedSet;
  const session = (id: string, date: string, startedAt: number, sets: LoggedSet[][], endedAt = startedAt + 3600_000): WorkoutSession =>
    ({
      id,
      name: 'Session A',
      status: 'completed',
      date,
      timeZone: 'UTC',
      startedAt,
      endedAt,
      pausedTotalMs: 0,
      createdAt: startedAt,
      updatedAt: startedAt,
      exercises: sets.map((s, i) => ({ id: `${id}-se${i}`, exerciseId: i === 0 ? 'barbell-bench-press' : 'barbell-back-squat', order: i, sets: s })),
    }) as unknown as WorkoutSession;

  async function open(cur: WorkoutSession, history: WorkoutSession[], opts: { celebrations?: boolean; language?: 'en' | 'is' } = {}) {
    const account = defaultAccountState();
    account.settings.workout.celebrations = opts.celebrations ?? true;
    const db = new LiftDb(`design-refresh-2-${++n}`);
    await db.sessions.bulkPut([cur, ...history]);
    h.app = { account, db, auth: { status: 'signed_out' }, online: true, backendConfigured: false };
    el = document.createElement('div');
    document.body.append(el);
    root = createRoot(el);
    await act(async () =>
      root!.render(
        createElement(
          ToastProvider,
          null,
          createElement(
            MemoryRouter,
            { initialEntries: [`/train/summary/${cur.id}`] },
            createElement(LanguageProvider, {
              language: opts.language ?? 'en',
              children: createElement(Routes, null, createElement(Route, { path: '/train/summary/:id', element: createElement(SummaryPage) })),
            }),
          ),
        ),
      ),
    );
    await vi.waitFor(() => expect(el!.querySelector('[data-testid="summary-headline"]')).not.toBeNull(), { timeout: 3000 });
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    return el;
  }
  const now = Date.now();
  const old = session('old', '2026-01-01', now - 7 * 86400_000, [[set({ weightKg: 80, reps: 5 })], [set({ weightKg: 100, reps: 5 })]]);

  it('completion headline (Barlow 40/44), three metrics, one flat record band with the value; extra records as rows', async () => {
    const cur = session('cur', '2026-01-08', now - 3600_000, [[set({ weightKg: 85, reps: 5 })], [set({ weightKg: 110, reps: 5 })]], now - 60_000);
    const c = await open(cur, [old]);
    const hl = c.querySelector('[data-testid="summary-headline"]')!;
    expect(hl.tagName).toBe('H1');
    expect(hl.className).toContain('type-completion');
    expect(hl.textContent).toBe('Workout complete');
    expect(c.querySelectorAll('[data-testid="summary-metrics"] dd.tabular')).toHaveLength(3);
    const spot = c.querySelector('[data-testid="record-spotlight"]')!;
    expect(spot.getAttribute('data-card')).toBe('achievement');
    const value = spot.querySelector('[data-testid="record-value"]')!;
    // Workshop: a flat record band; the value stays primary text (no gold).
    expect(value.className).not.toContain('text-celebrate');
    expect(value.className).toContain('text-ink');
    expect(value.className).toContain('type-readout');
    expect(value.textContent).toBe('85 kg × 5');
    expect(spot.querySelectorAll('[data-testid="record-rows"] li').length).toBeGreaterThan(0);
    expect(spot.querySelectorAll('[data-testid="record-value"]')).toHaveLength(1);
    // Done is there from the first frame (the entrance is CSS only).
    expect([...c.querySelectorAll('button')].some((b) => b.textContent === 'Done')).toBe(true);
    expect(c.querySelector('[data-testid="summary-hero"]')!.className).toContain('hero-enter');
  });

  it('a real PR plays the single burst once and reveals the value in gold; not again in this tab, not with reduced motion', async () => {
    const cur = session('cur2', '2026-01-08', now - 3600_000, [[set({ weightKg: 85, reps: 5 })]], now - 60_000);
    const c = await open(cur, [old]);
    expect(h.calls).toEqual(['workout:cur2']);
    expect(c.querySelector('[data-testid="record-value"]')!.className).toContain('record-reveal');
    act(() => root!.unmount());
    root = null;
    // Reopened in the same tab (e.g. a reload): the burst's own guard decides about the burst; no second reveal.
    h.calls = [];
    const c2 = await open(cur, [old]);
    expect(c2.querySelector('[data-testid="record-value"]')!.className).not.toContain('record-reveal');
    act(() => root!.unmount());
    root = null;
    h.reduced = true;
    const c3 = await open(session('cur3', '2026-01-08', now - 3600_000, [[set({ weightKg: 85, reps: 5 })]], now - 60_000), [old]);
    expect(h.calls).toEqual(['workout:cur2', 'workout:cur3']);
    expect(c3.querySelector('[data-testid="record-value"]')!.className).not.toContain('record-reveal');
  });

  it('celebrations off, or an old summary reopened: no burst, no reveal, no entrance', async () => {
    const cur = session('cur4', '2026-01-08', now - 3600_000, [[set({ weightKg: 85, reps: 5 })]], now - 60_000);
    const c = await open(cur, [old], { celebrations: false });
    expect(h.calls).toEqual([]);
    expect(c.querySelector('[data-testid="record-value"]')!.className).not.toContain('record-reveal');
    act(() => root!.unmount());
    root = null;
    const stale = session('cur5', '2026-01-08', now - 86400_000, [[set({ weightKg: 85, reps: 5 })]], now - 86000_000);
    const c2 = await open(stale, [old]);
    expect(h.calls).toEqual([]);
    expect(c2.querySelector('[data-testid="summary-hero"]')!.className).not.toContain('hero-enter');
    expect(c2.querySelector('[data-testid="record-value"]')!.className).not.toContain('record-reveal');
  });

  it('no records: no record band; next targets read as a semibold tabular value; Icelandic headline', async () => {
    const cur = session('cur6', '2026-01-08', now - 3600_000, [[set({ weightKg: 70, reps: 5 })]], now - 60_000);
    const c = await open(cur, [old], { language: 'is' });
    expect(c.querySelector('[data-testid="record-spotlight"]')).toBeNull();
    expect(c.querySelector('[data-testid="summary-headline"]')!.textContent).toBe('Æfingu lokið');
    const nt = c.querySelector('[data-testid="next-target"]');
    if (nt) expect(nt.querySelector('.tabular')!.className).toContain('font-semibold');
  });
});
