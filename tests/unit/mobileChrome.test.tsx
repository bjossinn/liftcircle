// @vitest-environment jsdom
/**
 * Mobile layout contract (v1.0.12): which routes own the top safe-area inset, what counts as a keyboard field, measured
 * bottom chrome, footerless sheets reserving the home-indicator inset, scrolling segmented choices, the Resume bar's
 * display name and the five-tab bar (Feed flag on).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { isTextEntry, ownsTopInset, useChromeHeight } from '@/lib/chrome';
import { ChipGroup, Segmented, Sheet } from '@/components/ui';
import ResumeBarView from '@/app/ResumeBarView';
import { setLanguage } from '@/i18n';
import type { WorkoutSession } from '@/domain/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const flags = vi.hoisted(() => ({ socialFeed: false }));
vi.mock('@/config/featureFlags', async (orig) => ({
  ...(await orig<typeof import('@/config/featureFlags')>()),
  isFeatureEnabled: (f: string) => (f === 'socialFeed' ? flags.socialFeed : false),
}));

let root: Root | null = null;
let el: HTMLDivElement | null = null;
function render(node: React.ReactNode) {
  el = document.createElement('div');
  document.body.append(el);
  root = createRoot(el);
  act(() => root!.render(createElement(MemoryRouter, null, node)));
  return el;
}
beforeEach(() => {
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
  flags.socialFeed = false;
  document.documentElement.removeAttribute('style');
});

describe('top inset contract', () => {
  it('only routes with their own sticky header own the inset (applied once)', () => {
    for (const p of ['/train/session/abc', '/coach', '/coach/', '/coaching/ai', '/onboarding']) expect(ownsTopInset(p), p).toBe(true);
    for (const p of ['/', '/train', '/progress', '/coaching', '/coaching/ai/settings', '/coaching/messages/r1', '/settings', '/train/exercises/x']) expect(ownsTopInset(p), p).toBe(false);
  });
});

describe('keyboard fields', () => {
  it('text-like inputs, textareas and contenteditable bring up the keyboard; buttons, checkboxes and read-only fields don’t', () => {
    const make = (html: string) => {
      const d = document.createElement('div');
      d.innerHTML = html;
      return d.firstElementChild!;
    };
    expect(isTextEntry(make('<input inputmode="decimal">'))).toBe(true);
    expect(isTextEntry(make('<input type="search">'))).toBe(true);
    expect(isTextEntry(make('<textarea></textarea>'))).toBe(true);
    expect(isTextEntry(make('<input type="checkbox">'))).toBe(false);
    expect(isTextEntry(make('<input readonly>'))).toBe(false);
    expect(isTextEntry(make('<button>x</button>'))).toBe(false);
    expect(isTextEntry(null)).toBe(false);
  });
});

describe('measured bottom chrome', () => {
  it('a bar publishes its height as --chrome-<part> while mounted and 0 after', () => {
    function Bar() {
      const ref = useChromeHeight<HTMLDivElement>('dock');
      return createElement('div', { ref });
    }
    const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 123.4 } as DOMRect);
    render(createElement(Bar));
    expect(document.documentElement.style.getPropertyValue('--chrome-dock')).toBe('123px');
    act(() => root!.unmount());
    root = null;
    expect(document.documentElement.style.getPropertyValue('--chrome-dock')).toBe('0px');
    spy.mockRestore();
  });
});

describe('sheets and segmented choices', () => {
  it('a sheet without a footer reserves the home-indicator inset under its content; with a footer, the footer does', () => {
    const c = render(createElement(Sheet, { open: true, onClose: () => undefined, title: 'T', children: 'Body' }));
    const body = [...c.querySelectorAll('div')].find((d) => d.textContent === 'Body')!;
    expect(body.className).toContain('pb-[max(1rem,env(safe-area-inset-bottom))]');
    act(() => root!.render(createElement(MemoryRouter, null, createElement(Sheet, { open: true, onClose: () => undefined, title: 'T', footer: 'F', children: 'Body' }))));
    const body2 = [...c.querySelectorAll('div')].find((d) => d.textContent === 'Body')!;
    expect(body2.className).toContain('pb-4');
  });

  it('scrolling segmented choices are real 44 px boxes (no clipped invisible extension)', () => {
    const c = render(createElement(Segmented, { scroll: true, label: 'L', value: 'a', onChange: () => undefined, options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] }));
    expect(c.querySelector('[role="radiogroup"]')!.className).toContain('overflow-x-auto');
    for (const r of c.querySelectorAll('[role="radio"]')) {
      expect(r.className).toContain('min-h-12'); // Workshop: 48 px
      expect(r.className).not.toContain('after:');
    }
  });

  it('Workshop PR 4: non-scrolling segments and chips wrap long labels in place (175–200 % text, Icelandic compounds)', () => {
    const seg = render(createElement(Segmented, { label: 'L', value: 'a', onChange: () => undefined, options: [{ value: 'a', label: 'Fet og tommur' }, { value: 'b', label: 'Sentímetrar' }] }));
    for (const r of seg.querySelectorAll('[role="radio"]')) expect(r.className.split(' ')).toEqual(expect.arrayContaining(['min-w-0', 'break-words']));
    const chips = render(createElement(ChipGroup, { label: 'L', values: ['a'], onChange: () => undefined, options: [{ value: 'a', label: 'Upphífingarstöng' }, { value: 'b', label: 'Bekkur' }] }));
    const on = chips.querySelector('[aria-checked="true"]')!;
    expect(on.className.split(' ')).toEqual(expect.arrayContaining(['max-w-full', 'border-ink', 'bg-accent-soft']));
    expect(on.querySelector('svg')).not.toBeNull(); // the check: never colour alone
    expect(on.querySelector('span')!.className).toContain('break-words');
  });
});

describe('Resume bar', () => {
  const active = (over: Partial<WorkoutSession>): WorkoutSession =>
    ({ id: 's1', name: 'Session A', status: 'active', templateId: 'custom:a', startedAt: Date.now() - 60_000, pausedTotalMs: 0, exercises: [], ...over }) as unknown as WorkoutSession;

  it('shows the display name like Today: generated/manual names localized, user-edited names verbatim', () => {
    setLanguage('is');
    const c = render(createElement(ResumeBarView, { active: active({}), onOpen: () => undefined }));
    expect(c.textContent).toContain('Æfing A');
    expect(c.textContent).not.toContain('Session A');
    act(() => root!.render(createElement(MemoryRouter, null, createElement(ResumeBarView, { active: active({ nameEdited: true }), onOpen: () => undefined }))));
    expect(c.textContent).toContain('Session A');
  });
});

describe('tab bar', () => {
  it('four tabs by default; five with the Feed flag (Fréttaveita in Icelandic)', async () => {
    const { mainTabs } = await import('@/app/Shell');
    setLanguage('is');
    expect(mainTabs().map((t) => t.label)).toEqual(['Í dag', 'Æfingar', 'Þjálfari', 'Framfarir']);
    flags.socialFeed = true;
    expect(mainTabs().map((t) => t.label)).toEqual(['Í dag', 'Æfingar', 'Þjálfari', 'Framfarir', 'Fréttaveita']);
  });
});

describe('review fixes (PR #43)', () => {
  it('toast timers are cleared when the provider unmounts, and a late show() schedules nothing', async () => {
    const { ToastProvider, useToast } = await import('@/components/toast');
    vi.useFakeTimers();
    try {
      let show: ((m: string) => void) | null = null;
      function Grab() {
        show = useToast().show;
        return null;
      }
      render(createElement(ToastProvider, null, createElement(Grab)));
      act(() => show!('Saved'));
      expect(vi.getTimerCount()).toBeGreaterThan(0);
      act(() => root!.unmount());
      root = null;
      expect(vi.getTimerCount()).toBe(0);
      show!('Too late'); // e.g. a write that settles after the screen has gone
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a screen that explains being offline itself (the Coach chat) hides Shell’s offline strip while it’s mounted', async () => {
    const { BannerSlotProvider, useBannerSlot, useOwnOfflineNotice } = await import('@/app/bannerSlot');
    let shown: boolean | null = null;
    function Chat({ offline }: { offline: boolean }) {
      useOwnOfflineNotice(offline);
      return null;
    }
    function Host({ mountChat, offline }: { mountChat: boolean; offline: boolean }) {
      const s = useBannerSlot();
      shown = s.offlineShown;
      return createElement(BannerSlotProvider, { setSlot: s.setSlot, setOfflineShown: s.setOfflineShown }, mountChat ? createElement(Chat, { offline }) : null);
    }
    render(createElement(Host, { mountChat: true, offline: true }));
    expect(shown).toBe(true);
    act(() => root!.render(createElement(MemoryRouter, null, createElement(Host, { mountChat: true, offline: false }))));
    expect(shown).toBe(false);
    act(() => root!.render(createElement(MemoryRouter, null, createElement(Host, { mountChat: true, offline: true }))));
    expect(shown).toBe(true);
    act(() => root!.render(createElement(MemoryRouter, null, createElement(Host, { mountChat: false, offline: true }))));
    expect(shown).toBe(false);
  });
});

describe('keyboard baseline (review fix: rotation)', () => {
  it('re-learns the full height on orientation change, so the old orientation is never read as a keyboard', async () => {
    const { keyboardBaseline, useKeyboardOpen } = await import('@/lib/chrome');
    const setH = (h: number) => Object.defineProperty(window, 'innerHeight', { value: h, configurable: true, writable: true });
    let open: boolean | null = null;
    function Probe() {
      open = useKeyboardOpen();
      return createElement('input', { 'data-testid': 'f' });
    }
    setH(800);
    const c = render(createElement(Probe));
    expect(keyboardBaseline()).toBe(800);
    // Rotate to landscape with no field focused: the shorter height is the new full height, not a keyboard.
    setH(400);
    act(() => void window.dispatchEvent(new Event('orientationchange')));
    await act(async () => void (await new Promise((r) => requestAnimationFrame(() => r(null)))));
    act(() => void window.dispatchEvent(new Event('resize')));
    expect(keyboardBaseline()).toBe(400);
    expect(open).toBe(false);
    // Typing in landscape: a keyboard that resizes the page is seen against the landscape height.
    const input = c.querySelector('input')!;
    act(() => input.focus());
    setH(200);
    act(() => void window.dispatchEvent(new Event('resize')));
    expect(open).toBe(true);
    setH(400);
    act(() => void window.dispatchEvent(new Event('resize')));
    expect(open).toBe(false); // keyboard seen and dismissed while the field keeps focus (no coarse pointer in jsdom)
    expect(document.activeElement).toBe(input);
    // Rotating while the field keeps focus: the new orientation's height is the baseline, not a 400 px "keyboard".
    setH(800);
    act(() => void window.dispatchEvent(new Event('orientationchange')));
    await act(async () => void (await new Promise((r) => requestAnimationFrame(() => r(null)))));
    setH(400);
    act(() => void window.dispatchEvent(new Event('orientationchange')));
    await act(async () => void (await new Promise((r) => requestAnimationFrame(() => r(null)))));
    act(() => void window.dispatchEvent(new Event('resize')));
    expect(keyboardBaseline()).toBe(400);
    expect(open).toBe(false);
  });
});
