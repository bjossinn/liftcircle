// @vitest-environment jsdom
/**
 * Review fixes for PR #51 (Workshop PR 4), on the real SessionPage + Dexie with a slow device (every write waits first):
 *  - Discard: once confirmed it runs to the end. While it waits for queued writes, Keep training, the close button,
 *    Escape and a backdrop tap do nothing, so no closed dialog hides a pending delete.
 *  - Suggested flags: two quick field commits before a slow first write both clear their flags (the flag is cleared
 *    from the stored set inside the serialized write), and the ± load controls confirm the weight. Survives a reload.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({ db: null as unknown, account: null as unknown, failSave: false, delayMs: 0, shares: 0 }));

vi.mock('@/state/app', () => ({
  useApp: () => ({ db: h.db, account: h.account, auth: { status: 'guest' }, updateAccount: async () => undefined }),
  useDb: () => h.db,
}));
vi.mock('@/social/autoShare', () => ({
  maybeAutoShare: async () => {
    h.shares++;
    return false;
  },
}));
vi.mock('@/db/repo', async (orig) => {
  const actual = (await orig()) as typeof import('@/db/repo');
  return {
    ...actual,
    // delayMs: every write waits first (a slow device), so the UI can act before a queued change is stored.
    saveRecord: async (...args: Parameters<typeof actual.saveRecord>) => {
      if (h.delayMs) await new Promise((r) => setTimeout(r, h.delayMs));
      return h.failSave ? Promise.reject(new Error('The device storage is full')) : actual.saveRecord(...args);
    },
  };
});

import { LiftDb } from '@/db/db';
import { defaultAccountState } from '@/state/defaults';
import { ToastProvider } from '@/components/toast';
import SessionPage from '@/features/train/SessionPage';
import type { WorkoutSession } from '@/domain/types';

let dbCount = 0;
let root: Root | null = null;
let container: HTMLElement | null = null;

function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(
      createElement(
        ToastProvider,
        null,
        createElement(MemoryRouter, { initialEntries: ['/train/session/s1'] }, createElement(Routes, null, createElement(Route, { path: '/train/session/:id', element: createElement(SessionPage) }), createElement(Route, { path: '*', element: createElement('div', null, 'elsewhere') }))),
      ),
    );
  });
}
function unmount() {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
}
const tick = (ms = 0) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
async function waitFor<T>(fn: () => T | Promise<T>, timeout = 3000): Promise<T> {
  const start = Date.now();
  for (;;) {
    try {
      return await fn();
    } catch (e) {
      if (Date.now() - start > timeout) throw e;
      await tick(15);
    }
  }
}
const input = (label: string) => {
  const el = document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  if (!el) throw new Error(`no input ${label}`);
  return el;
};
const button = (label: string | RegExp) => {
  const el = [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => (typeof label === 'string' ? b.getAttribute('aria-label') === label || b.textContent?.trim() === label : label.test(b.getAttribute('aria-label') ?? b.textContent ?? '')));
  if (!el) throw new Error(`no button ${label}`);
  return el;
};
function type(el: HTMLInputElement, value: string) {
  act(() => {
    el.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
function click(el: Element) {
  act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
}
const db = () => h.db as LiftDb;
const set = async (i: number) => (await db().sessions.get('s1'))!.exercises[0].sets[i];

function seed(): WorkoutSession {
  const s = (id: string) => ({ id, type: 'normal' as const, weightKg: 60, entered: { value: 60, unit: 'kg' as const }, reps: 8, completed: false, suggested: ['weight', 'reps'] as ('weight' | 'reps')[] });
  return {
    id: 's1', createdAt: 1, updatedAt: 1, name: 'Push', status: 'active', date: '2026-10-28', timeZone: 'UTC', startedAt: Date.now() - 60_000, pausedTotalMs: 0,
    exercises: [{ id: 'e1', exerciseId: 'barbell-bench-press', order: 0, prescription: { sets: 2, repMin: 8, repMax: 10, targetRir: 2, restSec: 90 }, sets: [s('a'), s('b')] }],
  };
}

beforeEach(async () => {
  h.failSave = false;
  h.delayMs = 0;
  h.db = new LiftDb(`logger-races-${++dbCount}`);
  h.account = defaultAccountState();
  localStorage.clear();
  const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  await db().sessions.put(seed());
  mount();
  await waitFor(() => input('Set 1 load in kg'));
});
afterEach(() => unmount());

const openDialog = () => document.querySelector<HTMLDialogElement>('dialog[open]');
const within = (root: Element, label: string) => {
  const el = [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label);
  if (!el) throw new Error(`no button ${label}`);
  return el;
};

describe('discard while queued writes are still landing', () => {
  it('Keep training, Close, Escape and the backdrop cannot dismiss it mid-wait; the discard completes and nothing resumes', async () => {
    h.delayMs = 400; // every write waits 400 ms
    type(input('Set 1 reps'), '9'); // a queued edit that discard has to wait for
    act(() => input('Set 1 reps').blur());
    click(document.querySelector('[data-testid="discard-workout"]')!);
    const dialog = await waitFor(() => openDialog() ?? Promise.reject(new Error('no dialog')));
    click(within(dialog, 'Discard workout'));
    await tick(30); // now waiting on the slow write

    const keep = within(dialog, 'Keep training');
    const close = within(dialog, 'Close');
    expect(keep.disabled).toBe(true);
    expect(close.disabled).toBe(true);
    click(keep);
    click(close);
    act(() => void dialog.dispatchEvent(new Event('cancel', { cancelable: true }))); // Escape
    click(dialog); // a tap on the backdrop targets the dialog element itself
    expect(dialog.hasAttribute('open'), 'still open, still discarding').toBe(true);
    expect(await db().sessions.get('s1'), 'not deleted yet: the queued write is still waiting').toBeTruthy();

    // It settles: tombstoned with a queued delete (nothing pending is left behind), back off the logger.
    await waitFor(() => expect(document.body.textContent).toContain('elsewhere'), 5000);
    const gone = await db().sessions.get('s1');
    expect(gone?.deletedAt, 'tombstoned').toBeTruthy();
    expect(gone?.exercises[0].sets[0].reps, 'the queued edit landed before the delete').toBe(9);
    expect((await db().outbox.toArray()).filter((o) => o.recordId === 's1').map((o) => o.op)).toEqual(['delete']);
    unmount(); // "reload": nothing to resume
    mount();
    await tick(200);
    expect(document.querySelector('input[aria-label="Set 1 load in kg"]')).toBeNull();
  });

  it('before confirming, Keep training still closes the dialog and changes nothing', async () => {
    click(document.querySelector('[data-testid="discard-workout"]')!);
    const dialog = await waitFor(() => openDialog() ?? Promise.reject(new Error('no dialog')));
    click(within(dialog, 'Keep training'));
    await tick(20);
    expect(openDialog()).toBeNull();
    expect((await db().sessions.get('s1'))?.status).toBe('active');
  });
});

describe('suggestion flags under slow writes', () => {
  it('two quick commits on different fields (before the first write lands) clear both flags, also after a reload', async () => {
    h.delayMs = 300;
    expect(input('Set 1 load in kg').dataset.suggested).toBe('true');
    expect(input('Set 1 reps').dataset.suggested).toBe('true');
    type(input('Set 1 load in kg'), '62.5');
    act(() => input('Set 1 load in kg').blur());
    type(input('Set 1 reps'), '7');
    act(() => input('Set 1 reps').blur());
    await waitFor(async () => {
      const a = await set(0);
      expect([a.weightKg, a.reps]).toEqual([62.5, 7]);
      expect(a.suggested).toBeUndefined();
    }, 5000);
    expect((await set(1)).suggested, 'the other set is untouched').toEqual(['weight', 'reps']);
    unmount();
    h.delayMs = 0;
    mount();
    await waitFor(() => expect(input('Set 1 load in kg').value).toBe('62.5'));
    expect(input('Set 1 load in kg').dataset.suggested).toBeUndefined();
    expect(input('Set 1 reps').dataset.suggested).toBeUndefined();
    expect(input('Set 2 reps').dataset.suggested).toBe('true');
  });

  it('the ± load controls confirm the weight of every pending set (reps stay suggested)', async () => {
    h.delayMs = 150;
    click(button(/^Increase remaining sets by/));
    await waitFor(async () => {
      for (const i of [0, 1]) {
        const st = await set(i);
        expect(st.weightKg).toBeGreaterThan(60);
        expect(st.suggested).toEqual(['reps']);
      }
    }, 5000);
    unmount();
    h.delayMs = 0;
    mount();
    await waitFor(() => expect(input('Set 1 load in kg').dataset.suggested).toBeUndefined());
    expect(input('Set 2 load in kg').dataset.suggested).toBeUndefined();
    expect(input('Set 1 reps').dataset.suggested).toBe('true');
  });
});
