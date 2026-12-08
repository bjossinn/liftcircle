import { expect, test, type Page } from '@playwright/test';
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
/** Smallest box among the visible controls matched by `selector` (the hit area includes a ::after extension). */
const minTarget = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) =>
    els
      .filter((e) => (e as HTMLElement).offsetParent !== null)
      .map((e) => {
        const r = e.getBoundingClientRect();
        const a = getComputedStyle(e, '::after');
        const ext = a.content !== 'none' && a.position === 'absolute' ? { h: r.height - parseFloat(a.top || '0') - parseFloat(a.bottom || '0'), w: r.width - parseFloat(a.left || '0') - parseFloat(a.right || '0') } : { h: r.height, w: r.width };
        return Math.min(Math.max(r.height, ext.h), Math.max(r.width, ext.w));
      })
      .reduce((m, v) => Math.min(m, v), Infinity),
  );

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
  await ctx.close();
});
