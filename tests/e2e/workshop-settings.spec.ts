import { expect, test, type Page } from '@playwright/test';
import { hitFailures, minTarget, noSideScroll, outsideViewport, toIcelandic, useTheme } from './workshop-helpers';
import { CLIENT_EN } from '../../src/i18n/locales/en';
import { CLIENT_IS } from '../../src/i18n/locales/is';

/**
 * Workshop PR 4 (1.0.20, docs/specs/workshop.md "PR 4"): onboarding, settings, profile and toasts complete the flat app.
 * Construction (no card islands, shadows or washes; selected = ink edge + fill + check), real 48 px pointer targets,
 * reflow at 175–200 % down to a 360×640 phone, EN/IS and light/dark, keyboard focus and reduced motion. Behaviour
 * (the six questions, plan generation, the five settings groups) is covered by onboarding.spec and design-refresh-3.
 */
const COMBOS = [['en', 'light'], ['en', 'dark'], ['is', 'light'], ['is', 'dark']] as const;
const S = (lang: 'en' | 'is') => (lang === 'en' ? CLIENT_EN : CLIENT_IS) as Record<keyof typeof CLIENT_EN, string>;
const CONTROLS = 'main a, main button:not([disabled]), main summary, main [role="radio"], main [role="checkbox"], main input:not([type="file"]):not([type="checkbox"]):not([type="radio"]), main select';

async function scaleText(page: Page, pct: number) {
  await page.addStyleTag({ content: `html { font-size: ${pct}% !important; }` });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
const wide = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5 && !e.closest('[class*="overflow-x-auto"]')).slice(0, 4).map((e) => `${e.tagName}.${String((e as HTMLElement).className).slice(0, 60)} "${e.textContent?.slice(0, 24)}"`).join('; '));
/** Rounded-card islands, floating shadows or translucent washes anywhere on the page. */
const islands = (page: Page) =>
  page.evaluate(() => {
    // 2 px corners are 0.125rem, so they scale with the text size.
    const max = (parseFloat(getComputedStyle(document.documentElement).fontSize) / 16) * 2 + 0.5;
    return [...document.querySelectorAll('body *')]
      .filter((e) => (e as HTMLElement).offsetParent !== null)
      .filter((e) => {
        const cs = getComputedStyle(e);
        const r = parseFloat(cs.borderTopLeftRadius);
        const box = e.getBoundingClientRect();
        // Meaningful circles (radio dots, avatars, markers) stay round; anything else wider than a control is ≤ 2 px.
        const circle = cs.borderTopLeftRadius.includes('%') || r >= Math.min(box.width, box.height) / 2 - 1;
        const roundedBox = !circle && r > max;
        const shadow = cs.boxShadow !== 'none' && !/inset/.test(cs.boxShadow);
        const wash = /gradient/.test(cs.backgroundImage);
        return roundedBox || shadow || wash;
      })
      .slice(0, 4)
      .map((e) => `${e.tagName}.${String((e as HTMLElement).className).slice(0, 70)}`);
  });
async function sweep(page: Page, at: string, chrome?: { top?: string; bottom?: string }) {
  expect(await noSideScroll(page), `${at} side scroll: ${await wide(page)}`).toBeLessThanOrEqual(0);
  expect(await outsideViewport(page, CONTROLS), `${at} cut off`).toEqual([]);
  expect(await page.locator(CONTROLS).count(), `${at} controls`).toBeGreaterThan(0);
  expect(await minTarget(page, CONTROLS), `${at} smallest target`).toBeGreaterThanOrEqual(48);
  expect(await hitFailures(page, CONTROLS, chrome ?? { bottom: '[data-testid="tab-bar"]' }), `${at} hit test`).toEqual([]);
  expect(await islands(page), `${at} islands`).toEqual([]);
}
const ONB_CHROME = { top: '[data-testid="onboarding-header"]', bottom: '[data-testid="onboarding-footer"]' };

test('onboarding: flat choices (ink edge, fill, rail and check), every question and the plan reflow at 175–200 % on 360×640 (EN/IS, light/dark)', async ({ browser }) => {
  test.setTimeout(240_000);
  for (const [lang, theme] of COMBOS) {
    // A fresh context per combination: a saved onboarding draft would otherwise reopen at its last question.
    const ctx = await browser.newContext({ ...test.info().project.use, baseURL: 'http://localhost:4173', viewport: { width: 360, height: 640 } });
    const page = await ctx.newPage();
    await page.goto('/');
    if (lang === 'is') await toIcelandic(page);
    const s = S(lang);
    await page.goto('/onboarding');
    await useTheme(page, theme);
    await expect(page.getByTestId('onboarding-heading')).toBeVisible();
    const pct = theme === 'light' ? 200 : 175;
    await scaleText(page, pct);
    const at = (q: string) => `${lang}/${theme}/${pct}% ${q}`;
    await sweep(page, at('welcome'), ONB_CHROME);
    await page.getByRole('button', { name: s['onboarding.getStarted'] }).click();
    for (let q = 1; q <= 6; q++) {
      await expect(page.getByTestId('onboarding-heading')).toBeVisible();
      const option = page.locator('main [role="radio"], main [role="checkbox"]').first();
      if (q === 1 || q === 2 || q === 4 || q === 5) {
        await option.click();
        await expect(option).toHaveAttribute('aria-checked', 'true');
        const cls = (await option.getAttribute('class'))!.split(' ');
        expect(cls, at(`q${q} selected`)).toEqual(expect.arrayContaining(['border-ink', 'bg-accent-soft', 'ws-rail', 'rounded-sm']));
        await expect(option.locator('svg')).toBeVisible(); // the check: never colour alone
      }
      await sweep(page, at(`q${q}`), ONB_CHROME);
      // Question 5's optional equipment list sits in a closed disclosure: open it and check its chips too.
      const more = page.locator('main details[data-flat="section"]:not([open]) > summary');
      if (await more.count()) {
        await more.first().click();
        await sweep(page, at(`q${q} details`), ONB_CHROME);
      }
      await page.getByTestId('onboarding-footer').getByRole('button').last().click();
    }
    await expect(page.getByTestId('onboarding-plan-summary')).toBeVisible();
    await sweep(page, at('plan'), ONB_CHROME);
    await expect(page.getByTestId('week-strip')).toBeVisible();
    // Lettered sessions ("Full body A") show their letter in the narrow day cell; the full name stays for screen readers.
    const letters = page.getByTestId('week-strip').locator('[data-session-letter]');
    expect(await letters.count(), at('week strip letters')).toBeGreaterThan(0);
    await expect(letters.first().locator('.sr-only')).toHaveText(/\s[A-Z]$/);
    await ctx.close();
  }
});

test('onboarding keyboard: Tab reaches each option with a visible focus ring; Space selects it', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/onboarding');
  await page.getByRole('button', { name: 'Get started' }).click();
  const options = page.locator('main [role="radio"]');
  await expect(options.first()).toBeVisible();
  // Real keyboard navigation (so :focus-visible applies): Tab from the top of the question to the first option.
  for (let i = 0; i < 12 && (await page.evaluate(() => document.activeElement?.getAttribute('role'))) !== 'radio'; i++) await page.keyboard.press('Tab');
  for (let i = 0; i < 2; i++) {
    const focused = page.locator(':focus');
    await expect(focused).toHaveAttribute('role', 'radio');
    const ring = await focused.evaluate((e) => {
      const cs = getComputedStyle(e);
      return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2;
    });
    expect(ring, `option ${i} focus ring`).toBe(true);
    await page.keyboard.press('Space');
    await expect(focused).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Tab');
  }
});

test('settings index, the five groups, data, install and profile: grouped row bands, 48 px targets, reflow at 175–200 % on 360×640 (EN/IS, light/dark)', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/');
  for (const [lang, theme] of COMBOS) {
    if (lang === 'is' && theme === 'light') await toIcelandic(page);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/settings');
    await useTheme(page, theme);
    for (const pct of [175, 200]) {
      for (const path of ['/settings', '/settings?section=app', '/settings?section=training', '/settings?section=coaching', '/settings?section=privacy', '/settings?section=account', '/settings/data', '/install', '/profile']) {
        await page.goto(path);
        await expect(page.locator('main h1, main h2').first()).toBeVisible();
        await scaleText(page, pct);
        const at = `${lang}/${theme}/${pct}% ${path}`;
        await sweep(page, at);
        expect(await page.locator('main [data-card]').count(), `${at} no card islands`).toBe(0);
      }
    }
  }
});

test('theme options: the selected theme is an ink edge, a soft fill and a check, never colour alone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/settings?section=app');
  const group = page.locator('[role="radiogroup"]').filter({ has: page.getByRole('radio', { name: /^Dark/ }) }).first();
  await group.getByRole('radio', { name: /^Dark/ }).click();
  const selected = group.locator('[aria-checked="true"]');
  await expect(selected).toHaveCount(1);
  expect((await selected.getAttribute('class'))!.split(' ')).toEqual(expect.arrayContaining(['border-ink', 'bg-accent-soft']));
  await expect(selected.getByTestId('theme-check')).toBeVisible();
});

test('toast: an opaque band with a semantic edge and a 48 px dismiss that wraps at 200 % (EN/IS, light/dark)', async ({ page }) => {
  await page.goto('/');
  for (const [lang, theme] of COMBOS) {
    if (lang === 'is' && theme === 'light') await toIcelandic(page);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/settings/data');
    await useTheme(page, theme);
    await scaleText(page, 200);
    const at = `${lang}/${theme}`;
    await page.getByRole('button', { name: S(lang)['settings.downloadFullBackup'] }).click();
    const toast = page.locator('[data-tone="success"]');
    await expect(toast).toBeVisible();
    const st = await toast.evaluate((e) => {
      const cs = getComputedStyle(e);
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return { shadow: cs.boxShadow, radius: parseFloat(cs.borderTopLeftRadius) / (rem / 16), left: parseFloat(cs.borderLeftWidth), bg: cs.backgroundColor };
    });
    expect(st.shadow, at).toBe('none');
    expect(st.radius, at).toBeLessThanOrEqual(2);
    expect(st.left, at).toBe(4);
    expect(st.bg, at).not.toMatch(/rgba\(.*, 0\.\d+\)/);
    const box = (await toast.boundingBox())!;
    expect(box.x, at).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, at).toBeLessThanOrEqual(360);
    const dismiss = toast.getByRole('button', { name: S(lang)['common.dismiss'] });
    const d = (await dismiss.boundingBox())!;
    expect(Math.min(d.width, d.height), at).toBeGreaterThanOrEqual(48);
    expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
    await dismiss.click();
    await expect(toast).toHaveCount(0);
  }
});

test('reduced motion: onboarding choices, settings rows and toasts have no transition or entrance animation', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 360, height: 640 } });
  const page = await ctx.newPage();
  const motion = (sel: string) => page.locator(sel).first().evaluate((e) => {
    const cs = getComputedStyle(e);
    return Math.max(parseFloat(cs.transitionDuration), parseFloat(cs.animationDuration) || 0);
  });
  await page.goto('http://localhost:4173/onboarding');
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.locator('main [role="radio"]').first().click();
  expect(await motion('main [role="radio"]')).toBeLessThan(0.01);
  expect(await motion('main [role="radio"] svg')).toBeLessThan(0.01);
  await page.goto('http://localhost:4173/settings');
  expect(await motion('nav [data-flat="group"] a')).toBeLessThan(0.01);
  await page.goto('http://localhost:4173/settings/data');
  await page.getByRole('button', { name: 'Download full backup (JSON)' }).click();
  await expect(page.locator('[data-tone="success"]')).toBeVisible();
  expect(await motion('[data-tone="success"]')).toBeLessThan(0.01);
  await ctx.close();
});
