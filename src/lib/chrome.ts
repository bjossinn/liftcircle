import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';

/**
 * One owner for the phone chrome around a screen (mobile UX review, item 1).
 *
 * Top: the notch / status-bar inset (env(safe-area-inset-top)) is applied exactly once. Routes listed in
 * TOP_INSET_OWNERS render their own sticky header with `pt-safe`, so Shell renders neither its spacer nor its status-bar
 * scrim there (a header that can scroll away, like the short-viewport Coach header, renders its own background-only
 * scrim). Every other route gets Shell's spacer (initial position) plus a fixed scrim over the inset (scrolled
 * position); their sticky regions stick below it with `top-safe` (styles.css).
 *
 * Bottom: fixed bars measure themselves (useChromeHeight) into CSS variables on <html>, and everything that has to clear
 * them reads `--chrome-bottom` (styles.css) instead of a hard-coded height: the tab bar (its real height, so a wrapped
 * label at a large text size is counted), the Resume bar (only while it's shown) and the workout dock.
 *
 * Keyboard: `--keyboard-inset` is how much of the layout viewport the on-screen keyboard covers (0 where the browser
 * already resized the layout viewport, so it's never counted twice). While the keyboard is open the tab bar and the
 * Resume bar are hidden (useKeyboardOpen) and composers sit on top of the keyboard.
 */
export const TOP_INSET_OWNERS: readonly RegExp[] = [/^\/train\/session\//, /^\/coach\/?$/, /^\/coaching\/ai\/?$/, /^\/onboarding(\/|$)/];

export function ownsTopInset(pathname: string): boolean {
  return TOP_INSET_OWNERS.some((r) => r.test(pathname));
}

export type ChromePart = 'tabbar' | 'resume' | 'dock';

function setVar(name: string, px: number) {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty(name, `${Math.round(px)}px`);
}

/**
 * Measure a fixed bottom bar into `--chrome-<part>` while it's mounted (0 when it unmounts). A callback ref, so it works
 * for bars that appear after a loading state too.
 */
export function useChromeHeight<T extends HTMLElement>(part: ChromePart): (el: T | null) => (() => void) | undefined {
  return useCallback(
    (el: T | null) => {
      if (!el) return undefined;
      const name = `--chrome-${part}`;
      const measure = () => setVar(name, el.getBoundingClientRect().height);
      measure();
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
      ro?.observe(el);
      return () => {
        ro?.disconnect();
        setVar(name, 0);
      };
    },
    [part],
  );
}

/* ------------------------------------------------------------- keyboard */

/** Height of the on-screen keyboard covering the bottom of the layout viewport (0 when it isn't, or the page resized). */
export function useKeyboardInset(active = true): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!active || !vv) return;
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      setInset(0);
    };
  }, [active]);
  return inset;
}

/** Insets smaller than this are browser toolbars collapsing, not a keyboard. */
export const KEYBOARD_MIN_PX = 80;

const NOT_TEXT = new Set(['button', 'checkbox', 'radio', 'range', 'color', 'file', 'submit', 'reset', 'image', 'hidden']);

/** Whether this element brings up the on-screen keyboard when focused. */
export function isTextEntry(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) return !NOT_TEXT.has(el.type) && !el.readOnly && !el.disabled;
  return (el as HTMLElement).isContentEditable === true;
}

let focusVersion = 0;
const focusListeners = new Set<() => void>();
function subscribeFocus(cb: () => void) {
  if (focusListeners.size === 0 && typeof document !== 'undefined') {
    document.addEventListener('focusin', bumpFocus);
    document.addEventListener('focusout', bumpFocus);
  }
  focusListeners.add(cb);
  return () => {
    focusListeners.delete(cb);
    if (focusListeners.size === 0 && typeof document !== 'undefined') {
      document.removeEventListener('focusin', bumpFocus);
      document.removeEventListener('focusout', bumpFocus);
    }
  };
}
function bumpFocus() {
  // focusout fires before the next element is focused: read the result after the move settles.
  queueMicrotask(() => {
    focusVersion++;
    focusListeners.forEach((l) => l());
  });
}

/** Whether a text field that opens the on-screen keyboard currently has focus (optionally only inside `within`). */
export function useTextEntryFocused(within?: RefObject<HTMLElement | null>): boolean {
  useSyncExternalStore(subscribeFocus, () => focusVersion, () => 0);
  if (typeof document === 'undefined') return false;
  const el = document.activeElement;
  if (!isTextEntry(el)) return false;
  return within ? !!within.current?.contains(el) : true;
}

const coarsePointer = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

/**
 * How much the keyboard takes away, for detection only (not positioning): the visual-viewport inset, or how far the
 * layout viewport shrank below its height without a focused field (browsers that resize the page for the keyboard).
 */
let baselineHeight = 0;
/** Test hook: the learnt full height (0 before any measurement). */
export const keyboardBaseline = () => baselineHeight;
function useKeyboardSignal(): number {
  const inset = useKeyboardInset(true);
  const [shrink, setShrink] = useState(0);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const update = () => {
      const h = window.innerHeight;
      // The full height is learnt whenever no field is focused; while typing it only grows (the keyboard shrinks it).
      baselineHeight = isTextEntry(document.activeElement) ? Math.max(baselineHeight, h) : h;
      setShrink(Math.max(0, baselineHeight - h));
    };
    // A rotation changes the full height itself: start over from the new height (re-learnt as the viewport settles),
    // so the old orientation's height is never read as a keyboard.
    const rotated = () => {
      baselineHeight = window.innerHeight;
      setShrink(0);
      requestAnimationFrame(() => {
        baselineHeight = window.innerHeight;
        update();
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', rotated);
    const so = typeof screen !== 'undefined' ? screen.orientation : undefined;
    so?.addEventListener?.('change', rotated);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', rotated);
      so?.removeEventListener?.('change', rotated);
    };
  }, []);
  return Math.max(inset, shrink);
}

/**
 * Keyboard state for a focused text field. On a touch device a focused field counts as "keyboard up" right away (it is
 * opening, and some browsers never report it), but once the keyboard has been seen during this focus, its closing is
 * believed: dismissing the keyboard without leaving the field (Android back, iOS "Done") brings the chrome back.
 */
function useKeyboardFor(within?: RefObject<HTMLElement | null>): boolean {
  const signal = useKeyboardSignal();
  const focused = useTextEntryFocused(within);
  const seen = useRef<{ el: Element | null; seen: boolean }>({ el: null, seen: false });
  const el = typeof document !== 'undefined' && focused ? document.activeElement : null;
  if (el !== seen.current.el) seen.current = { el, seen: false };
  const up = signal > KEYBOARD_MIN_PX;
  if (up && el) seen.current.seen = true;
  if (!focused) return within ? false : up;
  return up || (coarsePointer() && !seen.current.seen);
}

/**
 * Whether the on-screen keyboard is (about to be) open: a measured keyboard, or a text field focused on a touch device
 * whose keyboard hasn't been seen closing yet.
 */
export function useKeyboardOpen(): boolean {
  return useKeyboardFor();
}

/** Publish `--keyboard-inset` on <html> (Shell mounts this once). */
export function useKeyboardInsetVar(): void {
  const inset = useKeyboardInset(true);
  useLayoutEffect(() => setVar('--keyboard-inset', inset > KEYBOARD_MIN_PX ? inset : 0), [inset]);
}

/**
 * Whether the user is typing into a field inside `within` with the on-screen keyboard up. The workout dock hides
 * meanwhile, and comes back when the field loses focus or the keyboard is dismissed.
 */
export function useEditingWithin(within: RefObject<HTMLElement | null>): boolean {
  return useKeyboardFor(within);
}

/**
 * A short viewport measured in rem (a phone in landscape, or very large text on a small phone): true when the window is
 * under `rems` root-font-sizes tall, so text size counts. Re-evaluated on resize (and on every render). Used by the
 * logger's compact rest dock and the Coach chat's non-sticky header (Workshop PR 1/2).
 */
export function useShortViewport(rems = 30): boolean {
  const [, force] = useState(0);
  useEffect(() => {
    const on = () => force((n) => n + 1);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  if (typeof window === 'undefined') return false;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return window.innerHeight / rem < rems;
}
