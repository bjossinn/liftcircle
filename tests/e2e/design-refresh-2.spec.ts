import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding, finishWorkout, startEmptyWithBench } from './helpers';

/**
 * Design refresh PR 2 (1.0.15): the workout logger (next-set row, quieter completed rows, a single Ready state at rest
 * end), the workout summary (completion headline, three metrics, one gold record spotlight) and Progress (a leading
 * observation, one chart anatomy, 12 px axes, a light grid, a ringed latest point). Checked at 360/390/430 px, in
 * English and Icelandic, light and dark, with a long Icelandic workout name.
 */
const WIDTHS = [360, 390, 430] as const;

async function useTheme(page: Page, theme: 'light' | 'dark') {
  await page.evaluate((t) => {
    localStorage.setItem('lc-theme-choice', t);
    localStorage.setItem('lc-theme-applied', t);
  }, theme);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const toIcelandic = async (page: Page) => {
  await page.goto('/settings?section=app');
  await page.getByRole('radio', { name: 'Íslenska' }).click();
  await expect(page.getByRole('heading', { name: 'Tungumál og birting' })).toBeVisible();
};

/** Onboarding picks the locale's unit; these checks use kilograms. */
async function useKg(page: Page) {
  await page.goto('/settings?section=app');
  await page.getByRole('radio', { name: 'Kilograms' }).click();
  await expect(page.getByRole('radio', { name: 'Kilograms' })).toHaveAttribute('aria-checked', 'true');
}

/** One bench workout: set 1 at `kg` × 8, finished (lands on the summary). */
async function benchWorkout(page: Page, kg: number) {
  await startEmptyWithBench(page);
  await page.getByLabel('Set 1 load in kg').fill(String(kg));
  await page.getByLabel('Set 1 reps').fill('8');
  await page.getByRole('button', { name: 'Mark set 1 done' }).click();
  await finishWorkout(page);
}

for (const width of WIDTHS) {
  test(`logger at ${width} px: the next set is marked across the row; a done row is quiet; rest ends in one Ready state`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await startEmptyWithBench(page);
    const name = page.getByTestId('logger-exercise-name').first();
    expect(await name.evaluate((e) => getComputedStyle(e.closest('h2')!).fontSize)).toBe('18px');
    const rows = page.locator('[role="row"].set-row');
    const first = rows.first();
    await expect(first).toHaveAttribute('data-next', 'true');
    // Workshop (1.0.17): a 2 px accent-ink rail and aria-current, no wash.
    const look = await first.evaluate((r) => ({ bg: getComputedStyle(r).backgroundColor, rail: getComputedStyle(r, '::before').width, railBg: getComputedStyle(r, '::before').backgroundColor }));
    expect(look.bg).toBe('rgba(0, 0, 0, 0)');
    expect(look.rail).toBe('2px');
    expect(look.railBg).not.toBe('rgba(0, 0, 0, 0)');
    await expect(first).toHaveAttribute('aria-current', 'step');
    const done = page.getByRole('button', { name: 'Mark set 1 done' });
    const box = (await done.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(48);
    expect(box.height).toBeGreaterThanOrEqual(48);
    // The row's tint follows the ✓ in 160 ms.
    expect(await first.evaluate((r) => getComputedStyle(r).transitionDuration.split(',')[0].trim())).toBe('0.16s');

    await page.getByLabel('Set 1 load in kg').fill('60');
    await page.getByLabel('Set 1 reps').fill('8');
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await done.click();
    await expect(first).toHaveAttribute('data-done', 'true');
    await expect(first).not.toHaveAttribute('data-next', 'true');
    // Values stay readable; nothing collapses or scrolls on its own.
    await expect(page.getByLabel('Set 1 load in kg')).toHaveValue('60');
    await expect(page.getByLabel('Set 1 load in kg')).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
    if ((await rows.count()) > 1) await expect(rows.nth(1)).toHaveAttribute('data-next', 'true');
    expect(await noSideScroll(page)).toBeLessThanOrEqual(0);

    // Run the rest down to its end: one switch to Ready, a single short fade (no blink loop).
    const dock = page.getByTestId('workout-dock');
    await expect(dock.getByTestId('rest-controls')).toBeVisible();
    for (let i = 0; i < 20 && (await dock.getByTestId('rest-ready').count()) === 0; i++) {
      // The −15 control goes away the moment the rest ends, so a click may find it gone.
      await dock.getByRole('button', { name: 'Subtract 15 seconds' }).click({ timeout: 2000 }).catch(() => undefined);
    }
    const ready = dock.getByTestId('rest-ready');
    await expect(ready).toHaveText('Ready');
    const anim = await ready.evaluate((e) => ({ name: getComputedStyle(e).animationName, count: getComputedStyle(e).animationIterationCount, dur: getComputedStyle(e).animationDuration }));
    expect(anim).toEqual({ name: 'rest-ready', count: '1', dur: '0.18s' });
  });
}

test('logger in Icelandic, dark: the next-set row and 15 px next target read; no sideways scroll at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await completeOnboarding(page);
  await toIcelandic(page);
  await page.goto('/train');
  await useTheme(page, 'dark');
  await page.locator('button[aria-label^="Byrja: "]').first().click();
  await page.waitForURL(/\/train\/session\//);
  // Workshop review: one current set in the whole session (the first exercise with pending work), not one per exercise.
  await expect(page.locator('[role="row"].set-row').first()).toBeVisible();
  const tables = await page.locator('[role="table"]').count();
  expect(tables).toBeGreaterThan(1);
  await expect(page.locator('[role="row"][data-next="true"]')).toHaveCount(1);
  await expect(page.locator('[role="table"]').first().locator('[role="row"][data-next="true"]')).toHaveCount(1);
  const target = page.getByTestId('logger-next-target').first();
  if (await target.count()) expect(await target.evaluate((e) => getComputedStyle(e).fontSize)).toBe('15px');
  for (const h of await page.getByTestId('logger-exercise-name').all()) expect(await h.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
});

test('summary: completion headline, three metrics and one flat record band (EN/IS, light/dark, 360/390/430 px)', async ({ page }) => {
  await completeOnboarding(page);
  await useKg(page);
  await benchWorkout(page, 60);
  await expect(page.getByTestId('record-spotlight')).toHaveCount(0); // a first session is a baseline, not a record
  await page.getByRole('button', { name: 'Done' }).click();
  await page.waitForURL((u) => u.pathname === '/');
  await benchWorkout(page, 70);
  const summaryUrl = page.url();
  // Fresh finish: the hero settles in and the record value is revealed once.
  await expect(page.getByTestId('summary-hero')).toHaveClass(/hero-enter/);
  await expect(page.getByTestId('record-value')).toHaveClass(/record-reveal/);
  await expect(page.getByTestId('record-value')).toHaveText('70 kg × 8');

  for (const [lang, theme] of [['en', 'light'], ['en', 'dark'], ['is', 'light'], ['is', 'dark']] as const) {
    if (lang === 'is' && theme === 'light') await toIcelandic(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(summaryUrl);
      await useTheme(page, theme);
      const at = `${lang}/${theme}/${width}`;
      const hl = page.getByTestId('summary-headline');
      await expect(hl).toHaveText(lang === 'en' ? 'Workout complete' : 'Æfingu lokið');
      const f = await hl.evaluate((e) => ({ size: getComputedStyle(e).fontSize, line: getComputedStyle(e).lineHeight, font: getComputedStyle(e).fontFamily }));
      expect(f, at).toMatchObject({ size: '40px', line: '44px' }); // Workshop: major heading 40/44
      expect(f.font).toContain('Barlow Semi Condensed');
      const metrics = page.getByTestId('summary-metrics').locator('dd.tabular');
      await expect(metrics).toHaveCount(3);
      expect(await metrics.first().evaluate((e) => getComputedStyle(e).fontVariantNumeric)).toContain('tabular-nums');
      const spot = page.getByTestId('record-spotlight');
      await expect(spot).toHaveCount(1);
      const value = spot.getByTestId('record-value');
      // Workshop (1.0.17): the value stays primary text (no record gold).
      expect(await value.evaluate((e) => getComputedStyle(e).color), at).toBe(await page.evaluate(() => getComputedStyle(document.body).color));
      // Reopened (a replay): the reveal does not repeat. (The 200 ms CSS settle may; it never blocks anything.)
      await expect(value).not.toHaveClass(/record-reveal/);
      const nt = page.getByTestId('next-target').first();
      if (await nt.count()) expect(await nt.evaluate((e) => parseFloat(getComputedStyle(e).fontSize)), at).toBeGreaterThanOrEqual(14);
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
    }
  }
  // Done is never held back.
  await page.getByRole('button', { name: 'Lokið' }).click();
  await page.waitForURL((u) => u.pathname === '/');
});

test('summary with reduced motion: no entrance or reveal animation runs, the content is all there', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 800 } });
  const page = await ctx.newPage();
  await page.goto('http://localhost:4173/');
  await completeOnboarding(page);
  await useKg(page);
  await benchWorkout(page, 60);
  await page.getByRole('button', { name: 'Done' }).click();
  await benchWorkout(page, 70);
  // The burst is skipped under reduced motion, so the value is not "revealed" either.
  await expect(page.getByTestId('record-value')).toHaveText('70 kg × 8');
  await expect(page.getByTestId('record-value')).not.toHaveClass(/record-reveal/);
  const d = await page.getByTestId('summary-hero').evaluate((e) => parseFloat(getComputedStyle(e).animationDuration));
  expect(d).toBeLessThan(0.01);
  await ctx.close();
});

test('a long Icelandic workout name wraps in the summary hero at 360 px (light and dark), headline stays 40 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await completeOnboarding(page);
  await toIcelandic(page);
  const long = 'Efri líkami og axlir með handlóðum fyrir lengra komna';
  await page.goto('/train');
  await page.locator('button[aria-label^="Byrja: "]').first().click();
  await page.waitForURL(/\/train\/session\//);
  await page.getByLabel(/^Þyngd í setti 1/).first().fill('60');
  await page.getByLabel('Endurtekningar í setti 1').first().fill('8');
  await page.getByRole('button', { name: 'Merkja sett 1 sem lokið' }).first().click();
  await page.getByRole('button', { name: 'Valkostir æfingar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Heiti æfingar/ }).click();
  const rename = page.getByRole('dialog', { name: 'Heiti æfingar' });
  await rename.getByRole('textbox').fill(long);
  await rename.getByRole('button', { name: 'Vista' }).click();
  await page.getByRole('button', { name: 'Ljúka æfingu', exact: true }).first().click();
  const confirm = page.getByRole('dialog').getByRole('button', { name: 'Ljúka æfingu', exact: true });
  await Promise.race([page.waitForURL(/\/train\/summary\//), confirm.click().catch(() => undefined)]);
  await page.waitForURL(/\/train\/summary\//);
  for (const theme of ['light', 'dark'] as const) {
    await useTheme(page, theme);
    const hero = page.getByTestId('summary-hero');
    const name = hero.getByText(long, { exact: true });
    await expect(name).toBeVisible();
    const n = await name.evaluate((e) => ({ h: e.getBoundingClientRect().height, scroll: e.scrollWidth - e.clientWidth }));
    expect(n.h).toBeGreaterThan(30); // wrapped, not clipped
    expect(n.scroll).toBeLessThanOrEqual(0);
    expect(await page.getByTestId('summary-headline').evaluate((e) => getComputedStyle(e).fontSize)).toBe('40px');
    expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
  }
});

test('progress: the first observation leads; charts share one anatomy, 12 px axes, a light grid and a ringed latest point', async ({ page }) => {
  await completeOnboarding(page);
  await useKg(page);
  await benchWorkout(page, 60);
  await page.getByRole('button', { name: 'Done' }).click();
  await benchWorkout(page, 70);
  for (const [lang, theme] of [['en', 'light'], ['en', 'dark'], ['is', 'dark']] as const) {
    if (lang === 'is') await toIcelandic(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/progress');
      await useTheme(page, theme);
      const at = `${lang}/${theme}/${width}`;
      const obs = page.getByTestId('progress-observations');
      if (await obs.count()) {
        const lead = obs.getByTestId('progress-lead-observation');
        expect(await lead.evaluate((e) => getComputedStyle(e).fontSize), at).toBe('18px');
      }
      const fig = page.getByTestId('chart-figure').filter({ has: page.getByTestId('chart-stat') }).first();
      await expect(fig).toBeVisible();
      await expect(fig.getByTestId('chart-stat')).toContainText(lang === 'en' ? '+10 kg in this period' : '+10 kg á tímabilinu');
      // Anatomy order: heading, value/change, chart, explanation.
      const order = await fig.evaluate((f) => ['figcaption', '[data-testid="chart-stat"]', '[role="img"]', 'p.text-muted'].map((s) => f.querySelector(s)!.getBoundingClientRect().top));
      expect([...order].sort((a, b) => a - b), at).toEqual(order);
      await expect(fig.locator('[data-latest="true"]')).toHaveCount(1);
      const tick = fig.locator('.recharts-cartesian-axis-tick-value').first();
      expect(await tick.evaluate((e) => getComputedStyle(e).fontSize), at).toBe('12px');
      // Workshop PR 3: the canonical chart grid is solid (was dashed '2 4').
      expect(await fig.locator('.recharts-cartesian-grid line').first().getAttribute('stroke-dasharray')).toBeNull();
      // 12 px y-axis labels with units ("90 kg") fit: none starts left of the chart area.
      const clipped = await fig.locator('[role="img"]').evaluate((box) => {
        const left = box.getBoundingClientRect().left;
        return [...box.querySelectorAll('.recharts-yAxis .recharts-cartesian-axis-tick-value')].filter((t) => t.getBoundingClientRect().left < left - 0.5).map((t) => t.textContent);
      });
      expect(clipped, at).toEqual([]);
      // The accessible table is still there.
      await expect(fig.locator('details summary')).toBeVisible();
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
    }
  }
});
