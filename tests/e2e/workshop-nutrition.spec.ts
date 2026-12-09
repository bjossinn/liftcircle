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

/**
 * PR 3 review P2-2: an open form sheet at 360×640 and 200 % text. Every field and button stays inside the sheet (no
 * field wider than the ~278 px the sheet leaves), nothing scrolls sideways, and each control takes a real pointer hit.
 */
// Sheet renders a native <dialog> (implicit role, no role attribute), so match the open element itself.
const SHEET_CONTROLS = 'dialog[open] input:not([type="checkbox"]):not([type="radio"]), dialog[open] select, dialog[open] textarea, dialog[open] button';
async function sheetCheck(page: Page, at: string) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const r = await dialog.evaluate((d) => {
    const b = d.getBoundingClientRect();
    const out = [...d.querySelectorAll('input, select, textarea, button, label')]
      .filter((f) => {
        const x = f.getBoundingClientRect();
        return x.width > 0 && (x.left < b.left - 0.5 || x.right > b.right + 0.5);
      })
      .map((f) => `${f.tagName} ${f.getAttribute('aria-label') ?? f.textContent?.slice(0, 24)} ${Math.round(f.getBoundingClientRect().right)}>${Math.round(b.right)}`);
    const sideways = [d, ...d.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)).map((e) => String((e as HTMLElement).className).slice(0, 50));
    return { out, sideways };
  });
  expect(r.out, `${at} fields outside the sheet`).toEqual([]);
  expect(r.sideways, `${at} sideways scroll inside the sheet`).toEqual([]);
  expect(await noSideScroll(page), `${at} page side scroll: ${await wide(page)}`).toBeLessThanOrEqual(0);
  expect(await page.locator(SHEET_CONTROLS).count(), `${at} sheet controls found`).toBeGreaterThan(2);
  expect(await minTarget(page, SHEET_CONTROLS), `${at} smallest target`).toBeGreaterThanOrEqual(48);
  expect(await hitFailures(page, SHEET_CONTROLS), `${at} hit test`).toEqual([]);
}

test('nutrition form sheets at 200 % (Log this meal, custom food, edit entry): fields stay inside the sheet and take pointer hits (EN/IS)', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page.getByTestId('today-nutrition')).toBeVisible();
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') await toIcelandic(page);
    const t = S(lang);
    await page.setViewportSize({ width: 360, height: 640 });
    // Recipe detail → Log this meal.
    await page.goto('/nutrition/recipes');
    await page.locator('main a[href^="/nutrition/recipes/"]').first().click();
    await expect(page).toHaveURL(/\/nutrition\/recipes\/[^/?]+/);
    await scaleText(page, 200);
    await page.getByRole('button', { name: t['nutrition.recipe.log_this_meal'] }).first().click();
    await sheetCheck(page, `${lang} log this meal`);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Food Log → Custom → New custom food.
    await page.goto('/nutrition/log');
    await scaleText(page, 200);
    await page.getByRole('tab', { name: t['foodLog.tab.custom'] }).click();
    await page.getByRole('button', { name: t['foodLog.custom.new'] }).first().click();
    await sheetCheck(page, `${lang} custom food`);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Nutrition → edit a logged entry (logged with Quick protein first).
    await page.getByRole('tab', { name: t['foodLog.tab.recent'] }).click();
    await page.getByRole('button', { name: t['foodLog.quickProtein.add'].replace('{{grams}}', '30') }).click();
    // Wait for the saved confirmation before leaving, so the entry exists.
    await expect(page.getByText(t['foodLog.added'].split('{{')[0].trim()).first()).toBeVisible();
    await page.goto('/nutrition');
    await scaleText(page, 200);
    const editPrefix = t['foodLog.editNamed'].split('{{name}}')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await page.getByRole('button', { name: new RegExp(`^${editPrefix}`) }).first().click();
    await sheetCheck(page, `${lang} edit entry`);
    await page.keyboard.press('Escape');
  }
});

test('nutrition targets: ingredient checkbox labels and populated meal-plan recipe links are real 48 px pointer targets (EN/IS, 100–200 %)', async ({ page }) => {
  // PR 3 review P2-4: the clickable label (not the list item around it) and the plan's recipe links carry the 48 px.
  await page.goto('/?seed=1');
  await expect(page.getByTestId('today-nutrition')).toBeVisible();
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') await toIcelandic(page);
    const t = S(lang);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/nutrition/plan');
    const generate = page.getByRole('button', { name: t['nutrition.mealPlan.generate_a_week_plan'] });
    await expect(generate.or(page.getByTestId('plan-recipe-link').first())).toBeVisible();
    if (await generate.isVisible()) await generate.click();
    await expect(page.getByTestId('plan-recipe-link').first()).toBeVisible();
    for (const pct of [100, 175, 200]) {
      if (pct !== 100) await scaleText(page, pct);
      const at = `${lang} meal plan @${pct}%`;
      expect(await page.getByTestId('plan-recipe-link').count(), at).toBeGreaterThan(3);
      expect(await minTarget(page, '[data-testid="plan-recipe-link"]'), at).toBeGreaterThanOrEqual(48);
      expect(await hitFailures(page, '[data-testid="plan-recipe-link"]', TAB_BAR), at).toEqual([]);
    }
    await page.reload();
    await page.getByTestId('plan-recipe-link').first().click();
    await expect(page).toHaveURL(/\/nutrition\/recipes\/[^/?]+/);
    await expect(page.getByTestId('tick-label').first()).toBeVisible();
    for (const pct of [100, 175, 200]) {
      if (pct !== 100) await scaleText(page, pct);
      const at = `${lang} recipe checklist @${pct}%`;
      expect(await minTarget(page, '[data-testid="tick-label"]'), at).toBeGreaterThanOrEqual(48);
      // A row action (Swap) wraps below rather than squeezing the ingredient: each label keeps its 12rem (or the full row).
      const squeezed = await page.getByTestId('tick-label').evaluateAll((ls) => {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        return ls.filter((l) => l.getBoundingClientRect().width < Math.min(12 * rem, l.parentElement!.getBoundingClientRect().width) - 1).map((l) => l.textContent?.slice(0, 30));
      });
      expect(squeezed, `${at} squeezed ingredient labels`).toEqual([]);
      expect(await hitFailures(page, '[data-testid="tick-label"]', TAB_BAR), at).toEqual([]);
    }
    // A pointer tap anywhere in the 48 px label (here its top-right padding, away from the text and the checkbox) toggles
    // that ingredient and only that one.
    const first = page.getByTestId('tick-label').first();
    await first.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const box = (await first.boundingBox())!;
    const boxes = page.locator('[data-testid="tick-label"] input[type="checkbox"]');
    const before = await boxes.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).checked));
    await page.mouse.click(box.x + box.width - 8, box.y + 4);
    // The checked state is persisted and read back, so poll for it.
    await expect
      .poll(async () => (await boxes.evaluateAll((els) => els.map((e) => (e as HTMLInputElement).checked))).map((c, i) => c !== before[i]), { message: `${lang} only the tapped ingredient toggles` })
      .toEqual(before.map((_, i) => i === 0));
  }
});
