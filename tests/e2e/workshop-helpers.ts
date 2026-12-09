import { expect, type Locator, type Page } from '@playwright/test';

/** Shared Workshop e2e helpers (PR 1 patterns, reused by the coach spec in PR 2). */
export async function useTheme(page: Page, theme: 'light' | 'dark') {
  await page.evaluate((t) => {
    localStorage.setItem('lc-theme-choice', t);
    localStorage.setItem('lc-theme-applied', t);
  }, theme);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}
export const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
export async function useKg(page: Page) {
  await page.goto('/settings?section=app');
  await page.getByRole('radio', { name: 'Kilograms' }).click();
  await expect(page.getByRole('radio', { name: 'Kilograms' })).toHaveAttribute('aria-checked', 'true');
}
export const toIcelandic = async (page: Page) => {
  await page.goto('/settings?section=app');
  await page.getByRole('radio', { name: 'Íslenska' }).click();
  await expect(page.getByRole('heading', { name: 'Tungumál og birting' })).toBeVisible();
};
/**
 * Smallest hit box among the visible controls matched by `selector`. An ::after extension is positioned from the
 * padding box, so the element's own borders are subtracted before its offsets are added back.
 */
export const minTarget = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) =>
    els
      .filter((e) => ((e as HTMLElement).offsetParent !== null && e.checkVisibility()))
      .map((e) => {
        const r = e.getBoundingClientRect();
        const cs = getComputedStyle(e);
        const a = getComputedStyle(e, '::after');
        if (!(a.content !== 'none' && a.position === 'absolute')) return Math.min(r.height, r.width);
        const padH = r.height - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth);
        const padW = r.width - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
        const h = padH - parseFloat(a.top || '0') - parseFloat(a.bottom || '0');
        const w = padW - parseFloat(a.left || '0') - parseFloat(a.right || '0');
        return Math.min(Math.max(r.height, h), Math.max(r.width, w));
      })
      // Nothing visible matched: 0, so a mistyped or stale selector fails a ">= 48" check instead of passing vacuously.
      .reduce((m, v) => Math.min(m, v), Infinity),
  ).then((v) => (v === Infinity ? 0 : v));
/**
 * Real pointer hit test: for every visible control matched by `selector`, the browser's own hit testing
 * (elementFromPoint) must land on that control at the edges of a 48×48 px square around its centre (inset 1 px), so
 * the target is really 48 px and no neighbour covers part of it. Returns the failures, labelled.
 */
export const hitFailures = (page: Page, selector: string, chrome?: { top?: string; bottom?: string }) =>
  page.locator(selector).evaluateAll((els, chrome) => {
    const bad: string[] = [];
    // A selector that matches nothing visible is itself a failure (no vacuous pass).
    if (!els.some((e) => ((e as HTMLElement).offsetParent !== null && e.checkVisibility()))) return ['no visible element matched'];
    // With sticky/fixed chrome (a header above, a composer and tab bar below), a control is checked where a person can
    // reach it: centred in the free area between them. Controls inside the chrome itself are checked where they are.
    const tops = chrome?.top ? [...document.querySelectorAll(chrome.top)] : [];
    const bottoms = chrome?.bottom ? [...document.querySelectorAll(chrome.bottom)] : [];
    const inChrome = (e: Element) => [...tops, ...bottoms].some((c) => c.contains(e));
    for (const e of els as HTMLElement[]) {
      if (e.offsetParent === null || !e.checkVisibility()) continue; // closed <details> content is laid out but hidden
      e.scrollIntoView({ block: 'center', inline: 'nearest' });
      if (chrome && !inChrome(e)) {
        const sticky = (c: Element) => ['sticky', 'fixed'].includes(getComputedStyle(c).position);
        const top = Math.max(0, ...tops.filter(sticky).map((c) => c.getBoundingClientRect().bottom));
        const bottom = Math.min(innerHeight, ...bottoms.map((c) => c.getBoundingClientRect().top));
        const r0 = e.getBoundingClientRect();
        window.scrollBy(0, r0.top + r0.height / 2 - (top + bottom) / 2);
      }
      const r = e.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const d = 23;
      const pts = [[cx, cy - d], [cx, cy + d], [cx - d, cy], [cx + d, cy]];
      for (const [x, y] of pts) {
        const hit = document.elementFromPoint(x, y);
        if (!hit || !(hit === e || e.contains(hit))) {
          bad.push(`${e.getAttribute('aria-label') ?? e.textContent?.trim().slice(0, 24)} @${Math.round(x - cx)},${Math.round(y - cy)} → ${hit?.tagName ?? 'none'}${hit?.getAttribute('aria-label') ? ` "${hit.getAttribute('aria-label')}"` : ''}`);
          break;
        }
      }
    }
    return bad;
  }, chrome);
/** Pairs of boxes (by label) among `selector`'s visible matches (within `root`) that overlap by more than half a pixel. */
export const overlaps = (root: Page | Locator, selector: string) =>
  root.locator(selector).evaluateAll((els) => {
    const boxes = (els as HTMLElement[]).filter((e) => e.offsetParent !== null && e.checkVisibility()).map((e) => ({ n: e.getAttribute('aria-label') ?? e.textContent?.trim().slice(0, 16) ?? e.tagName, r: e.getBoundingClientRect() }));
    const out: string[] = [];
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r;
        const b = boxes[j].r;
        const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ix > 0.5 && iy > 0.5) out.push(`${boxes[i].n} × ${boxes[j].n}`);
      }
    return out;
  });
/** Visible elements whose box leaves the viewport horizontally (cut off or causing a sideways scroll). */
export const outsideViewport = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) =>
    (els as HTMLElement[])
      .filter((e) => e.offsetParent !== null && e.checkVisibility())
      .map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.left < -0.5 || r.right > document.documentElement.clientWidth + 0.5)
      .map(({ e, r }) => `${e.getAttribute('aria-label') ?? e.textContent?.trim().slice(0, 16)} ${Math.round(r.left)}–${Math.round(r.right)}`),
  );
/** Inputs whose text doesn't fit (the value is clipped). */
export const clipped = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) => (els as HTMLInputElement[]).filter((e) => e.offsetParent !== null && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.getAttribute('aria-label')} "${e.value}" ${e.scrollWidth}>${e.clientWidth}`));


/**
 * Words of a heading that the browser broke across lines (Workshop PR 2, P3 from PR 1 review): every word's text range
 * must sit on one line, so long Icelandic titles wrap only between words.
 */
export const brokenWords = (heading: Locator) =>
  heading.evaluate((h) => {
    const out: string[] = [];
    const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent ?? '';
      for (const m of text.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(n, m.index!);
        r.setEnd(n, m.index! + m[0].length);
        const lines = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top)));
        if (lines.size > 1) out.push(m[0]);
      }
    }
    return out;
  });
