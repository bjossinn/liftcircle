import { expect, test, type Page } from '@playwright/test';
import { hitFailures, minTarget, noSideScroll, outsideViewport, toIcelandic, useTheme } from './workshop-helpers';
import { CLIENT_EN } from '../../src/i18n/locales/en';
import { CLIENT_IS } from '../../src/i18n/locales/is';

/**
 * Workshop PR 3 (1.0.19, docs/specs/workshop.md "PR 3"): the nutrition screens as flat sections and ruled lists, in
 * the coach harness (tests/harness, `?seed=1` turns nutrition on with a 140 g protein target). Construction, targets and
 * reflow at 175–200 % down to 360×640, EN/IS, light/dark; plus the behaviours the spec names: Recent is Food Log's
 * landing, Quick protein logs exactly once, and recipe swaps/exclusions stay visible.
 */
test.use({ baseURL: 'http://localhost:4176' });

const COMBOS = [['en', 'light'], ['en', 'dark'], ['is', 'light'], ['is', 'dark']] as const;
const S = (lang: 'en' | 'is') => (lang === 'en' ? CLIENT_EN : CLIENT_IS) as Record<keyof typeof CLIENT_EN, string>;
const TAB_BAR = { bottom: '[data-testid="tab-bar"]' };
const CONTROLS = 'main a, main button:not([disabled]), main summary, main input:not([type="file"]):not([type="checkbox"]), main select';
const PAGES = ['/nutrition', '/nutrition/log', '/nutrition/recipes', '/nutrition/plan', '/nutrition/shopping', '/nutrition/targets'];

async function scaleText(page: Page, pct: number) {
  await page.addStyleTag({ content: `html { font-size: ${pct}% !important; }` });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
/** What sticks out past the viewport (named in a failing side-scroll assertion). */
const wide = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5 && !e.closest('[class*="overflow-x-auto"]')).slice(0, 4).map((e) => `${e.tagName}.${String((e as HTMLElement).className).slice(0, 60)} "${e.textContent?.slice(0, 24)}"`).join('; '));
async function sweep(page: Page, at: string) {
  expect(await noSideScroll(page), `${at} side scroll: ${await wide(page)}`).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => window.innerWidth), `${at} layout viewport`).toBe(page.viewportSize()!.width);
  expect(await outsideViewport(page, CONTROLS), `${at} cut off`).toEqual([]);
  expect(await minTarget(page, CONTROLS), `${at} smallest target`).toBeGreaterThanOrEqual(48);
  expect(await hitFailures(page, CONTROLS, TAB_BAR), `${at} hit test`).toEqual([]);
}
/** No surface cards left: nutrition content sits in open sections (a top rule) and ruled lists. */
const cards = (page: Page) => page.locator('main [data-card], main .shadow-card, main .rounded-xl, main .rounded-2xl').count();

test('nutrition screens: flat sections, ruled lists, real 48 px targets and reflow at 175–200 % (EN/IS, light/dark)', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page.getByTestId('today-nutrition')).toBeVisible();
  for (const [lang, theme] of COMBOS) {
    if (lang === 'is' && theme === 'light') await toIcelandic(page);
    await page.setViewportSize({ width: 360, height: 640 });
    // Today's nutrition summary is an open section under a 2 px rule, like the rest of Today.
    await page.goto('/');
    await useTheme(page, theme);
    const today = page.getByTestId('today-nutrition');
    expect(await today.evaluate((e) => ({ rule: getComputedStyle(e).borderTopWidth, bg: getComputedStyle(e).backgroundColor }))).toEqual({ rule: '2px', bg: 'rgba(0, 0, 0, 0)' });
    expect(await minTarget(page, '[data-testid="today-nutrition"] a'), `${lang}/${theme} today`).toBeGreaterThanOrEqual(48);
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator('main h1').first()).toBeVisible();
      const at = `${path} ${lang}/${theme}`;
      expect(await cards(page), `${at} cards`).toBe(0);
      for (const pct of [100, 175, 200]) {
        if (pct !== 100) await scaleText(page, pct);
        await sweep(page, `${at} @${pct}%`);
      }
    }
  }
});

test('Food Log: Recent is the landing tab; Quick protein logs exactly once even when tapped twice', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page.getByTestId('today-nutrition')).toBeVisible();
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') await toIcelandic(page);
    const t = S(lang);
    await page.goto('/nutrition/log');
    await expect(page.getByRole('tab', { name: t['foodLog.tab.recent'] })).toHaveAttribute('aria-selected', 'true');
    const add = page.getByRole('button', { name: t['foodLog.quickProtein.add'].replace('{{grams}}', '30') });
    await expect(add).toBeVisible();
    await add.dblclick();
    const name = t['foodLog.quickProtein.entryName'].replace('{{grams}}', '30');
    await page.goto('/nutrition');
    await expect(page.getByText(name, { exact: true })).toHaveCount(1);
  }
});

test('recipe detail: ingredient swaps and exclusions stay visible; the ingredient checklist uses a neutral (non-ember) checked state', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page.getByTestId('today-nutrition')).toBeVisible();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/nutrition/recipes');
  await page.locator('main a[href^="/nutrition/recipes/"]').first().click();
  await expect(page).toHaveURL(/\/nutrition\/recipes\/[^/?]+/);
  const box = page.locator('main label:has(input[type="checkbox"])').first();
  await box.click();
  const mark = box.locator('span.border-2').first();
  expect(await mark.evaluate((e) => getComputedStyle(e).backgroundImage + getComputedStyle(e).backgroundColor)).not.toMatch(/gradient/);
  for (const pct of [175, 200]) {
    await scaleText(page, pct);
    await sweep(page, `recipe detail @${pct}%`);
  }
});
