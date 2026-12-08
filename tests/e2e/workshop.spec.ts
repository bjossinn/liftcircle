import { expect, test, type Locator, type Page } from '@playwright/test';
import { completeOnboarding, finishWorkout, startEmptyWithBench } from './helpers';

/**
 * Workshop PR 1 (1.0.17, docs/specs/workshop.md): the foundation and the training loop (Today → logger → Summary) at
 * 360/390/430 px, EN/IS, light/dark, with larger text and in landscape. Construction checks only; the behaviour of each
 * screen is covered by its own specs (logging, discomfort/finish, summary, chrome).
 */
const WIDTHS = [360, 390, 430] as const;
const COMBOS = [['en', 'light'], ['en', 'dark'], ['is', 'light'], ['is', 'dark']] as const;

async function useTheme(page: Page, theme: 'light' | 'dark') {
  await page.evaluate((t) => {
    localStorage.setItem('lc-theme-choice', t);
    localStorage.setItem('lc-theme-applied', t);
  }, theme);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function useKg(page: Page) {
  await page.goto('/settings?section=app');
  await page.getByRole('radio', { name: 'Kilograms' }).click();
  await expect(page.getByRole('radio', { name: 'Kilograms' })).toHaveAttribute('aria-checked', 'true');
}
const toIcelandic = async (page: Page) => {
  await page.goto('/settings?section=app');
  await page.getByRole('radio', { name: 'Íslenska' }).click();
  await expect(page.getByRole('heading', { name: 'Tungumál og birting' })).toBeVisible();
};
/**
 * Smallest hit box among the visible controls matched by `selector`. An ::after extension is positioned from the
 * padding box, so the element's own borders are subtracted before its offsets are added back.
 */
const minTarget = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) =>
    els
      .filter((e) => (e as HTMLElement).offsetParent !== null)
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
      .reduce((m, v) => Math.min(m, v), Infinity),
  );
/**
 * Real pointer hit test: for every visible control matched by `selector`, the browser's own hit testing
 * (elementFromPoint) must land on that control at the edges of a 48×48 px square around its centre (inset 1 px), so
 * the target is really 48 px and no neighbour covers part of it. Returns the failures, labelled.
 */
const hitFailures = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) => {
    const bad: string[] = [];
    for (const e of els as HTMLElement[]) {
      if (e.offsetParent === null) continue;
      e.scrollIntoView({ block: 'center', inline: 'nearest' });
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
  });
/** Pairs of boxes (by label) among `selector`'s visible matches (within `root`) that overlap by more than half a pixel. */
const overlaps = (root: Page | Locator, selector: string) =>
  root.locator(selector).evaluateAll((els) => {
    const boxes = (els as HTMLElement[]).filter((e) => e.offsetParent !== null).map((e) => ({ n: e.getAttribute('aria-label') ?? e.textContent?.trim().slice(0, 16) ?? e.tagName, r: e.getBoundingClientRect() }));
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
const outsideViewport = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) =>
    (els as HTMLElement[])
      .filter((e) => e.offsetParent !== null)
      .map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.left < -0.5 || r.right > document.documentElement.clientWidth + 0.5)
      .map(({ e, r }) => `${e.getAttribute('aria-label') ?? e.textContent?.trim().slice(0, 16)} ${Math.round(r.left)}–${Math.round(r.right)}`),
  );
/** Inputs whose text doesn't fit (the value is clipped). */
const clipped = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) => (els as HTMLInputElement[]).filter((e) => e.offsetParent !== null && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.getAttribute('aria-label')} "${e.value}" ${e.scrollWidth}>${e.clientWidth}`));

test('Today: compact header, a 40/44 Barlow "Today", an open next-workout section with a ruled preview and a 56 px Start (EN/IS, light/dark, 3 widths)', async ({ page }) => {
  await completeOnboarding(page);
  for (const [lang, theme] of COMBOS) {
    if (lang === 'is' && theme === 'light') await toIcelandic(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await useTheme(page, theme);
      const at = `${lang}/${theme}/${width}`;
      const h1 = page.locator('h1').first();
      await expect(h1).toHaveText(lang === 'en' ? 'Today' : 'Í dag');
      const f = await h1.evaluate((e) => ({ size: getComputedStyle(e).fontSize, line: getComputedStyle(e).lineHeight, font: getComputedStyle(e).fontFamily }));
      expect(f, at).toMatchObject({ size: '40px', line: '44px' });
      expect(f.font).toContain('Barlow Semi Condensed');
      const hero = page.getByTestId('today-hero');
      expect(await hero.evaluate((e) => ({ shadow: getComputedStyle(e).boxShadow, radius: getComputedStyle(e).borderTopLeftRadius, bg: getComputedStyle(e).backgroundColor })), at).toEqual({ shadow: 'none', radius: '0px', bg: 'rgba(0, 0, 0, 0)' });
      await expect(page.getByTestId('today-exercises').locator('li').first()).toBeVisible();
      const start = hero.locator('button.ember-fill');
      await expect(start).toHaveCount(1); // one ember action in the section
      expect((await start.boundingBox())!.height, at).toBeGreaterThanOrEqual(56);
      expect(await start.evaluate((e) => getComputedStyle(e).borderTopLeftRadius)).toBe('2px');
      // The selected tab: accent ink, an indicator bar and aria-current; no pill behind the icon.
      const tab = page.getByTestId('tab-bar').locator('a[aria-current="page"]');
      await expect(tab).toHaveCount(1);
      await expect(tab.getByTestId('tab-indicator')).toHaveCount(1);
      expect(await page.getByTestId('tab-bar').evaluate((e) => getComputedStyle(e).backgroundColor)).not.toMatch(/rgba\(.*, 0\.\d+\)/); // opaque
      expect(await minTarget(page, '[data-testid="today-utilities"] a'), at).toBeGreaterThanOrEqual(48);
      expect(await hitFailures(page, '[data-testid="today-utilities"] a, [data-testid="today-header"] a, [data-testid="today-header"] button'), at).toEqual([]);
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
    }
  }
});

test('logger: a ruled set table with one current-set rail, 48 px fields and ✓, one ember ✓, a 40 px rest readout (EN/IS, light/dark, 3 widths)', async ({ page }) => {
  await completeOnboarding(page);
  await useKg(page);
  await startEmptyWithBench(page);
  const url = page.url();
  // Log set 1 so the rest strip runs and a completed row exists.
  await page.getByLabel('Set 1 load in kg').fill('62.5');
  await page.getByLabel('Set 1 reps').fill('8');
  await page.getByRole('button', { name: 'Mark set 1 done' }).click();
  for (const [lang, theme] of COMBOS) {
    if (lang === 'is' && theme === 'light') {
      await toIcelandic(page);
      await page.goto(url);
    }
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(url);
      await useTheme(page, theme);
      const at = `${lang}/${theme}/${width}`;
      const rows = page.locator('[role="row"].set-row');
      await expect(rows.first()).toBeVisible();
      await expect(page.locator('[role="row"][aria-current="step"]')).toHaveCount(1);
      const rail = await page.locator('[role="row"][aria-current="step"]').evaluate((r) => ({ w: getComputedStyle(r, '::before').width, bg: getComputedStyle(r).backgroundColor }));
      expect(rail, at).toEqual({ w: '2px', bg: 'rgba(0, 0, 0, 0)' });
      expect(await minTarget(page, '[role="row"].set-row input, [role="row"].set-row button'), at).toBeGreaterThanOrEqual(48);
      // Ember in the exercise list: only the current set's ✓ (Add, Ask, completed ✓ stay neutral).
      await expect(page.locator('[data-exercise-section] .ember-fill')).toHaveCount(1);
      const value = await rows.first().locator('input').first().evaluate((e) => ({ size: getComputedStyle(e).fontSize, weight: getComputedStyle(e).fontWeight, num: getComputedStyle(e).fontVariantNumeric }));
      expect(value, at).toMatchObject({ size: '20px', weight: '600' });
      expect(value.num).toContain('tabular-nums');
      // Exercise section: open (no card radius or shadow).
      expect(await page.locator('[data-exercise-section]').first().evaluate((e) => [getComputedStyle(e).boxShadow, getComputedStyle(e).borderTopLeftRadius])).toEqual(['none', '0px']);
      const rest = page.getByTestId('rest-controls');
      if (await rest.count()) {
        const readout = rest.locator('.type-readout');
        expect(await readout.evaluate((e) => getComputedStyle(e).fontSize), at).toBe('40px');
        expect(await minTarget(page, '[data-testid="rest-controls"] button'), at).toBeGreaterThanOrEqual(48);
      }
      // Real pointer hits: every set-table control, the exercise header controls and the rest strip.
      expect(await hitFailures(page, '[role="row"].set-row input, [role="row"].set-row button, [data-exercise-section] [data-testid="exercise-thumb"], [data-testid="rest-controls"] button'), at).toEqual([]);
      const finish = page.getByTestId('workout-finish');
      expect((await finish.boundingBox())!.height, at).toBeGreaterThanOrEqual(56);
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
    }
  }
});

test('larger text (125 %) and landscape: logger inputs stay ≥ 48 px and reachable, Finish stays in the dock, nothing scrolls sideways', async ({ page }) => {
  await completeOnboarding(page);
  await useKg(page);
  await startEmptyWithBench(page);
  await page.addStyleTag({ content: 'html { font-size: 125% !important; }' });
  for (const [w, h] of [[360, 800], [844, 390]] as const) {
    await page.setViewportSize({ width: w, height: h });
    const load = page.getByLabel('Set 1 load in kg');
    await load.scrollIntoViewIfNeeded();
    await load.fill('70');
    expect((await load.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await load.press('Enter'); // Done: the keyboard closes and the dock (hidden while editing) comes back
    await expect(page.getByTestId('workout-finish')).toBeInViewport();
    await expect(load).toHaveValue('70');
    expect(await noSideScroll(page), `${w}x${h}`).toBeLessThanOrEqual(0);
  }
  // Today with larger text.
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.addStyleTag({ content: 'html { font-size: 125% !important; }' });
  expect(await page.locator('h1').first().evaluate((e) => getComputedStyle(e).fontSize)).toBe('50px'); // rem: scales with text size
  expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
});

test('larger text (125, 175 and 200 %) at 360 px with RIR on and rest running: the whole set row and the rest controls reflow, nothing overlaps, leaves the viewport or is clipped, pointer hits land (EN/IS)', async ({ page }) => {
  await completeOnboarding(page);
  await useKg(page);
  await page.goto('/settings?section=training');
  const rir = page.getByRole('switch', { name: 'Show reps-in-reserve column' });
  await rir.click();
  await expect(rir).toHaveAttribute('aria-checked', 'true');
  await startEmptyWithBench(page);
  const url = page.url();
  await page.getByLabel('Set 1 load in kg').fill('102.5');
  await page.getByLabel('Set 1 reps', { exact: true }).fill('12');
  await page.getByLabel('Set 1 reps in reserve').fill('2');
  await page.getByRole('button', { name: 'Mark set 1 done' }).click();
  // Completing set 1 carries its values into set 2 (asynchronously); wait for that rather than racing it with typing.
  await expect(page.getByLabel('Set 2 load in kg')).toHaveValue('102.5');
  await expect(page.getByLabel('Set 2 reps', { exact: true })).toHaveValue('12');
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') await toIcelandic(page);
    // Tall portrait views at 175/200 % so the rows are visible above the (much taller) dock.
    for (const [w, h, scale] of [[360, 800, 125], [390, 844, 100], [360, 800, 100], [844, 390, 125], [360, 1400, 175], [360, 1600, 200]] as const) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(url);
      await page.addStyleTag({ content: `html { font-size: ${scale}% !important; }` });
      const at = `${lang} ${w}x${h} @${scale}%`;
      const rows = page.locator('[role="row"].set-row');
      await expect(rows).toHaveCount(3);
      await expect(page.getByLabel(lang === 'en' ? 'Set 2 load in kg' : 'Þyngd í setti 2, í kg')).toHaveValue(lang === 'en' ? '102.5' : '102,5');
      // Rest is running (set 1 was just completed).
      const rest = page.getByTestId('rest-controls');
      await expect(rest.getByTestId('rest-readout')).toBeVisible();
      // Short viewports (landscape) get the compact strip; the controls are then in the options sheet.
      const compact = h / (16 * (scale / 100)) < 30;
      if (compact) await expect(rest).toHaveAttribute('data-compact', 'true');
      else expect(await rest.getAttribute('data-compact'), at).toBeNull();
      if (!compact) await expect(rest.getByTestId('rest-actions').locator('button')).toHaveCount(4);
      expect(await overlaps(page, '[data-testid="rest-readout"], [data-testid="rest-actions"] button'), at).toEqual([]);
      expect(await outsideViewport(page, '[data-testid="rest-controls"] button, [data-testid="workout-finish"]'), at).toEqual([]);
      if (!compact) {
        const ro = (await rest.getByTestId('rest-readout').locator('.type-readout').boundingBox())!;
        const readoutText = await rest.getByTestId('rest-readout').locator('.type-readout').evaluate((e) => e.scrollWidth <= e.clientWidth + 1);
        expect(readoutText, `${at}: readout fits`).toBe(true);
        expect(ro.width, at).toBeGreaterThanOrEqual(7.5 * 16 * (scale / 100) - 1);
      }
      expect(await minTarget(page, '[data-testid="rest-controls"] button'), at).toBeGreaterThanOrEqual(48);
      expect(await hitFailures(page, '[data-testid="rest-controls"] button'), at).toEqual([]);
      // Set rows: cells never overlap, no value is clipped, load/reps keep their minimum widths.
      for (let i = 0; i < 2; i++) {
        const row = rows.nth(i);
        await row.scrollIntoViewIfNeeded();
        expect(await overlaps(page, `[role="row"].set-row >> nth=${i} >> [role="cell"]`), `${at} row ${i + 1}`).toEqual([]);
        // Every control in the row (inputs and buttons together); a non-zero count so the check can't pass vacuously.
        expect(await row.locator('input, button').count(), `${at} row ${i + 1} controls`).toBeGreaterThanOrEqual(5);
        expect(await overlaps(row, 'input, button'), `${at} row ${i + 1} controls`).toEqual([]);
      }
      expect(await clipped(page, '[role="row"].set-row input'), at).toEqual([]);
      expect(await outsideViewport(page, '[role="row"].set-row input, [role="row"].set-row button, [role="columnheader"]'), at).toEqual([]);
      const loadW = (await page.getByLabel(lang === 'en' ? 'Set 1 load in kg' : 'Þyngd í setti 1, í kg').first().boundingBox())!.width;
      expect(loadW, at).toBeGreaterThanOrEqual(4.5 * 16 * (scale / 100) - 1);
      expect(await minTarget(page, '[role="row"].set-row input, [role="row"].set-row button'), at).toBeGreaterThanOrEqual(48);
      // Pointer hits on the rows in portrait (in a 390 px tall landscape view the dock covers most of the list).
      if (h > w) expect(await hitFailures(page, '[role="row"].set-row input, [role="row"].set-row button'), at).toEqual([]);
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
    }
  }
});

test('multi-exercise workout: exactly one current set and one ember ✓ in the whole session; other exercises stay editable and completable; Up next skips finished exercises', async ({ page }) => {
  await completeOnboarding(page);
  await useKg(page);
  await startEmptyWithBench(page);
  for (const name of ['Barbell back squat', 'Conventional deadlift']) {
    await page.getByRole('button', { name: 'Add exercise' }).last().click();
    await page.getByRole('dialog').getByRole('searchbox').fill(name);
    await page.getByRole('dialog').getByText(name, { exact: true }).first().click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  const sections = page.locator('[data-exercise-section]');
  await expect(sections).toHaveCount(3);
  const current = page.locator('[role="row"][aria-current="step"]');
  await expect(current).toHaveCount(1);
  await expect(sections.first().locator('[role="row"][aria-current="step"]')).toHaveCount(1);
  await expect(page.locator('[data-exercise-section] .ember-fill')).toHaveCount(1);
  await expect(page.getByText('Current set', { exact: false })).toHaveCount(1);
  await expect(sections.first().getByTestId('logger-up-next')).toContainText('Barbell back squat');
  // A set in another exercise is still editable and completable, without becoming "current".
  const squat = sections.nth(1);
  await squat.getByLabel('Set 1 load in kg').fill('80');
  await squat.getByLabel('Set 1 reps', { exact: true }).fill('5');
  await squat.getByRole('button', { name: 'Mark set 1 done' }).click();
  await expect(squat.getByRole('button', { name: /Set 1 done/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(current).toHaveCount(1);
  await expect(sections.first().locator('[role="row"][aria-current="step"]')).toHaveCount(1);
  await expect(page.locator('[data-exercise-section] .ember-fill')).toHaveCount(1);
  // Finish every squat set: Up next (from bench) now skips squat and names deadlift.
  const squatRows = squat.locator('[role="row"].set-row');
  const n = await squatRows.count();
  for (let i = 1; i < n; i++) {
    await squat.getByLabel(`Set ${i + 1} load in kg`).fill('80');
    await squat.getByLabel(`Set ${i + 1} reps`).fill('5');
    await squat.getByRole('button', { name: `Mark set ${i + 1} done` }).click();
    await expect(squat.getByRole('button', { name: new RegExp(`Set ${i + 1} done`) })).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(sections.first().getByTestId('logger-up-next')).toContainText('Conventional deadlift');
  await expect(current).toHaveCount(1);
});

test('short phone at 200 % text (360×640) with rest running: a compact dock leaves the logger usable; the secondary rest controls work from the options sheet (EN/IS)', async ({ page }) => {
  await completeOnboarding(page);
  await useKg(page);
  await page.goto('/settings?section=training');
  await page.getByRole('switch', { name: 'Show reps-in-reserve column' }).click();
  await startEmptyWithBench(page);
  const url = page.url();
  await page.getByLabel('Set 1 load in kg').fill('60');
  await page.getByLabel('Set 1 reps', { exact: true }).fill('8');
  await page.getByRole('button', { name: 'Mark set 1 done' }).click();
  await expect(page.getByLabel('Set 2 load in kg')).toHaveValue('60'); // carried forward
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') await toIcelandic(page);
    const L = lang === 'en'
      ? { load: 'Set 3 load in kg', options: 'Rest timer options', minus: 'Subtract 15 seconds', pause: 'Pause rest timer', resume: 'Resume rest timer', finish: 'Finish' }
      : { load: 'Þyngd í setti 3, í kg', options: 'Stillingar hvíldartíma', minus: 'Draga frá 15 sekúndur', pause: 'Setja hvíldartíma í bið', resume: 'Halda hvíldartíma áfram', finish: 'Ljúka æfingu' };
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto(url);
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    const at = `${lang} 360x640 @200%`;
    const rest = page.getByTestId('rest-controls');
    await expect(rest, at).toHaveAttribute('data-compact', 'true');
    await expect(page.getByTestId('rest-actions')).toHaveCount(0);
    // Timer and Finish stay visible and inside the screen.
    await expect(rest.getByTestId('rest-readout')).toBeInViewport();
    await expect(page.getByTestId('workout-finish')).toBeInViewport({ ratio: 1 });
    expect(await outsideViewport(page, '[data-testid="rest-controls"] button, [data-testid="workout-finish"]'), at).toEqual([]);
    // The logger keeps real room between the sticky header and the dock.
    const room = await page.evaluate(() => {
      const dock = document.querySelector('[data-testid="workout-dock"]')!.getBoundingClientRect();
      const header = document.querySelector('[data-testid="session-header"]')?.getBoundingClientRect() ?? document.querySelector('header')?.getBoundingClientRect();
      return dock.top - (header?.bottom ?? 0);
    });
    expect(room, at).toBeGreaterThanOrEqual(2 * 96); // at least two 48 px (96 px at 200 %) rows of fields
    // A set field can really be tapped (pointer hit lands on it) and edited.
    const load = page.getByLabel(L.load);
    await load.scrollIntoViewIfNeeded();
    expect(await hitFailures(page, `[role="row"].set-row input[aria-label="${L.load}"]`), at).toEqual([]);
    const box = (await load.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(load).toBeFocused();
    await page.keyboard.type(lang === 'en' ? '65' : '67');
    await page.keyboard.press('Enter');
    await expect(load).toHaveValue(lang === 'en' ? '65' : '67');
    // Secondary controls from the options sheet, with the same handlers: −15 s lowers the time, pause toggles.
    await page.getByRole('button', { name: L.options }).click();
    const sheet = page.getByRole('dialog', { name: L.options });
    await expect(sheet).toBeVisible();
    const before = await sheet.getByTestId('rest-sheet-readout').locator('.type-metric').textContent();
    const secs = (txt: string | null) => { const [m, s2] = (txt ?? '0:0').split(':').map(Number); return m * 60 + s2; };
    await sheet.getByRole('button', { name: L.minus }).click();
    await expect.poll(async () => secs(await sheet.getByTestId('rest-sheet-readout').locator('.type-metric').textContent())).toBeLessThanOrEqual(secs(before) - 14);
    await sheet.getByRole('button', { name: L.pause }).click();
    await expect(sheet.getByRole('button', { name: L.resume })).toBeVisible();
    await sheet.getByRole('button', { name: L.resume }).click();
    await expect(sheet.getByRole('button', { name: L.pause })).toBeVisible();
    expect(await minTarget(page, '[role="dialog"] button')).toBeGreaterThanOrEqual(48);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  }
  // Ordinary phone at normal text keeps the full strip.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  expect(await page.getByTestId('rest-controls').getAttribute('data-compact')).toBeNull();
  await expect(page.getByTestId('rest-actions').locator('button')).toHaveCount(4);
});

test('Today: Start is in view on first paint with a six-exercise plan in Icelandic, above the preview and this week', async ({ page }) => {
  await completeOnboarding(page);
  await toIcelandic(page);
  for (const [w, h] of [[360, 640], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    const hero = page.getByTestId('today-hero');
    await expect(hero.getByTestId('today-exercises').locator('li')).toHaveCount(6);
    const start = hero.locator('button.ember-fill');
    await expect(start, `${w}x${h}`).toBeInViewport({ ratio: 1 });
    const sy = (await start.boundingBox())!.y;
    expect((await hero.getByTestId('today-exercises').boundingBox())!.y).toBeGreaterThan(sy);
    expect((await hero.getByTestId('today-week-evidence').boundingBox())!.y).toBeGreaterThan(sy);
    await expect(hero.getByTestId('today-week-evidence')).toContainText(/Lokið: \d+ af \d+/);
  }
});

test('switches, chips and small bordered buttons are real 48 px targets that pointer hits land on', async ({ page }) => {
  // Chips: the onboarding training-day choices (a real ChipGroup), reached by walking the onboarding steps.
  await page.goto('/onboarding');
  const chips = page.locator('[role="group"] [role="checkbox"]');
  for (let i = 0; i < 12 && !(await chips.count()); i++) {
    await page.getByRole('button', { name: /^(Get started|Continue)$/ }).last().click();
    await page.waitForTimeout(150);
  }
  await expect(chips.first()).toBeVisible();
  expect(await chips.evaluateAll((els) => els.filter((e) => getComputedStyle(e).borderTopWidth === '2px').length)).toBeGreaterThan(0);
  expect(await minTarget(page, '[role="group"] [role="checkbox"]')).toBeGreaterThanOrEqual(48);
  expect(await hitFailures(page, '[role="group"] [role="checkbox"]')).toEqual([]);

  await completeOnboarding(page);
  // Switches (Settings → Training).
  await page.goto('/settings?section=training');
  await expect(page.getByRole('switch').first()).toBeVisible();
  expect(await minTarget(page, '[role="switch"]')).toBeGreaterThanOrEqual(48);
  expect(await hitFailures(page, '[role="switch"]')).toEqual([]);
  // Small bordered buttons: Train's per-session Start (Button size sm, secondary, 2 px border), side by side in a list.
  await page.goto('/train');
  const small = page.locator('button[aria-label^="Start "]');
  await expect(small.first()).toBeVisible();
  expect(await small.first().evaluate((e) => getComputedStyle(e).borderTopWidth)).toBe('2px');
  expect(await minTarget(page, 'button[aria-label^="Start "]')).toBeGreaterThanOrEqual(48);
  expect(await hitFailures(page, 'button[aria-label^="Start "]')).toEqual([]);
});

test('summary: "Workout complete" 40/44, three metrics between rules, a flat record band with the value in primary text (EN/IS, light/dark)', async ({ page }) => {
  await completeOnboarding(page);
  await useKg(page);
  for (const kg of [60, 70]) {
    await startEmptyWithBench(page);
    await page.getByLabel('Set 1 load in kg').fill(String(kg));
    await page.getByLabel('Set 1 reps').fill('8');
    await page.getByRole('button', { name: 'Mark set 1 done' }).click();
    await finishWorkout(page);
    if (kg === 60) {
      await expect(page.getByTestId('record-spotlight')).toHaveCount(0); // a baseline, not a record
      await page.getByRole('button', { name: 'Done' }).click();
      await page.waitForURL((u) => u.pathname === '/');
    }
  }
  const url = page.url();
  for (const [lang, theme] of COMBOS) {
    if (lang === 'is' && theme === 'light') await toIcelandic(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(url);
      await useTheme(page, theme);
      const at = `${lang}/${theme}/${width}`;
      const hl = page.getByTestId('summary-headline');
      await expect(hl).toHaveText(lang === 'en' ? 'Workout complete' : 'Æfingu lokið');
      expect(await hl.evaluate((e) => [getComputedStyle(e).fontSize, getComputedStyle(e).lineHeight]), at).toEqual(['40px', '44px']);
      await expect(page.getByTestId('summary-metrics').locator('dd.tabular')).toHaveCount(3);
      const band = page.getByTestId('record-spotlight');
      await expect(band).toHaveCount(1);
      const look = await band.evaluate((e) => {
        const v = e.querySelector('[data-testid="record-value"]')!;
        return { shadow: getComputedStyle(e).boxShadow, image: getComputedStyle(e).backgroundImage, radius: getComputedStyle(e).borderTopLeftRadius, value: getComputedStyle(v).color, text: getComputedStyle(document.body).color };
      });
      expect(look.shadow, at).toBe('none');
      expect(look.image, at).toBe('none');
      expect(look.radius, at).toBe('0px');
      expect(look.value, at).toBe(look.text); // primary text, not gold
      await expect(band.getByTestId('record-value')).toHaveText('70 kg × 8');
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
    }
  }
});

test('reduced motion: the summary, logger and Today have no entrance animation or transition; press feedback never scales', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', baseURL: 'http://localhost:4173', viewport: { width: 390, height: 800 } });
  const page = await ctx.newPage();
  await completeOnboarding(page);
  await page.goto('/');
  const start = page.getByTestId('today-hero').locator('button.ember-fill');
  expect(parseFloat(await start.evaluate((e) => getComputedStyle(e).transitionDuration))).toBeLessThan(0.01);
  await start.dispatchEvent('pointerdown');
  expect(await start.evaluate((e) => getComputedStyle(e).transform)).toBe('none');
  // Every entrance class is removed outright under reduced motion (the rule must come after the declarations).
  const names = await page.evaluate(() => {
    const out: Record<string, string> = {};
    for (const c of ['set-pop', 'hero-enter', 'record-reveal', 'rest-ready', 'msg-in']) {
      const el = document.createElement('div');
      el.className = c;
      document.body.appendChild(el);
      out[c] = getComputedStyle(el).animationName;
      el.remove();
    }
    return out;
  });
  expect(names).toEqual({ 'set-pop': 'none', 'hero-enter': 'none', 'record-reveal': 'none', 'rest-ready': 'none', 'msg-in': 'none' });
  // The real summary entrance (fresh finish): no animation.
  await useKg(page);
  await startEmptyWithBench(page);
  await page.getByLabel('Set 1 load in kg').fill('60');
  await page.getByLabel('Set 1 reps').fill('8');
  await page.getByRole('button', { name: 'Mark set 1 done' }).click();
  await finishWorkout(page);
  const hero = page.getByTestId('summary-hero');
  await expect(hero).toBeVisible();
  expect(await hero.evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  await ctx.close();
});
