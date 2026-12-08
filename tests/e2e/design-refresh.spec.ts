import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding } from './helpers';

/**
 * Design refresh PR 1 (1.0.14), updated for Workshop (1.0.17): Today's next workout leads as an open section (0 px,
 * no shadow or wash, a 28/32 Barlow name, a full-width 56 px Start); utilities are ruled 48 px rows; Train's Start is
 * the one dominant action with quiet secondary actions and a 2 px accent-ink rail on the known next session.
 * Checked at 360 px in English and Icelandic.
 */
/** Pick a theme the way Settings does (stored choice + applied theme), then reload so the pre-paint script applies it. */
async function useTheme(page: Page, theme: 'light' | 'dark') {
  await page.evaluate((t) => {
    localStorage.setItem('lc-theme-choice', t);
    localStorage.setItem('lc-theme-applied', t);
  }, theme);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

test('Today: the next workout is the hero; quick actions are flat; nothing overflows at 360 px (EN and IS, light and dark)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await completeOnboarding(page);
  for (const [lang, theme] of [['en', 'light'], ['en', 'dark'], ['is', 'light'], ['is', 'dark']] as const) {
    if (lang === 'is' && theme === 'light') {
      await page.goto('/settings?section=app');
      await page.getByRole('radio', { name: 'Íslenska' }).click();
      await expect(page.getByRole('heading', { name: 'Tungumál og birting' })).toBeVisible();
    }
    await page.goto('/');
    await useTheme(page, theme);
    const hero = page.getByTestId('today-hero');
    await expect(hero).toBeVisible();
    const box = await hero.evaluate((h) => {
      const cs = getComputedStyle(h);
      const title = h.querySelector('h2')!;
      const ts = getComputedStyle(title);
      return { radius: cs.borderTopLeftRadius, pad: cs.paddingTop, titleSize: ts.fontSize, titleFont: ts.fontFamily, titleLine: ts.lineHeight, wash: cs.backgroundImage };
    });
    expect(box, `${lang}/${theme}`).toMatchObject({ radius: '0px', titleSize: '28px', titleLine: '32px', wash: 'none' });
    expect(await hero.evaluate((h) => getComputedStyle(h).boxShadow)).toBe('none');
    expect(box.titleFont).toContain('Barlow Semi Condensed');
    const start = hero.locator('button.ember-fill');
    const [heroW, startW] = [(await hero.boundingBox())!.width, (await start.boundingBox())!.width];
    expect(startW).toBeGreaterThanOrEqual(heroW - 1); // full width of the open section
    expect((await start.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    // Utilities: open ruled rows (no fill, no shadow), 48 px, still below the workout.
    const quick = page.locator('a[href="/train/intervals"]');
    const qs = await quick.evaluate((a) => ({ shadow: getComputedStyle(a).boxShadow, h: a.getBoundingClientRect().height, top: a.getBoundingClientRect().top, rule: getComputedStyle(a.parentElement!).borderBottomWidth }));
    expect(qs.rule).toBe('1px');
    expect(qs.shadow).toBe('none');
    expect(qs.h).toBeGreaterThanOrEqual(48);
    expect(qs.top).toBeGreaterThan((await hero.boundingBox())!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test('Train: Start dominates, secondary actions are quiet, the next session has a 2 px accent-ink rail', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await completeOnboarding(page);
  await page.goto('/train');
  const start = page.getByTestId('train-start').getByRole('button').first();
  const startBox = (await start.boundingBox())!;
  expect(startBox.height).toBeGreaterThanOrEqual(56);
  for (const b of await page.getByTestId('train-secondary').getByRole('button').all()) {
    const s = await b.evaluate((x) => ({ border: getComputedStyle(x).borderTopWidth, h: x.getBoundingClientRect().height }));
    expect(s.border).toBe('0px');
    expect(s.h).toBeGreaterThanOrEqual(48);
    expect(s.h).toBeLessThan(startBox.height);
  }
  const next = page.getByTestId('train-next-session');
  await expect(next).toBeVisible();
  await expect(next).toContainText('Next session');
  const row = next.locator('xpath=ancestor::*[contains(@class, "ws-rail")][1]');
  const marker = await row.evaluate((r) => getComputedStyle(r).boxShadow);
  expect(marker).toMatch(/2px 0px 0px 0px inset|inset 2px 0px 0px 0px/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('press feedback is quick and reduced motion turns it off', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('http://localhost:4173/train');
  const d = await page.getByRole('button', { name: 'Empty workout' }).evaluate((b) => getComputedStyle(b).transitionDuration);
  expect(d.split(',').every((x) => parseFloat(x) < 0.01 || x.trim() === '1e-05s')).toBe(true);
  await ctx.close();
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await p2.goto('http://localhost:4173/train');
  const d2 = await p2.getByRole('button', { name: 'Empty workout' }).evaluate((b) => getComputedStyle(b).transitionDuration);
  expect(d2.split(',')[0].trim()).toBe('0.12s');
  await ctx2.close();
});

test('a long Icelandic workout name wraps in the hero (never shrinks), also with enlarged text, in both themes', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await completeOnboarding(page);
  await page.goto('/settings?section=app');
  await page.getByRole('radio', { name: 'Íslenska' }).click();
  await expect(page.getByRole('heading', { name: 'Tungumál og birting' })).toBeVisible();
  // A workout in progress with a long user-given name: the Resume hero shows it verbatim.
  const long = 'Efri líkami og axlir með handlóðum fyrir lengra komna';
  await page.goto('/train');
  await page.getByRole('button', { name: 'Æfing frá grunni' }).click();
  await page.waitForURL(/\/train\/session\//);
  await page.getByRole('button', { name: 'Valkostir æfingar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Heiti æfingar/ }).click();
  const rename = page.getByRole('dialog', { name: 'Heiti æfingar' });
  await rename.getByRole('textbox').fill(long);
  await rename.getByRole('button', { name: 'Vista' }).click();
  await expect(page.locator('header.sticky')).toContainText(long);
  for (const theme of ['light', 'dark'] as const) {
    for (const enlarged of [false, true]) {
      await page.goto('/');
      await useTheme(page, theme);
      if (enlarged) await page.addStyleTag({ content: 'html { font-size: 125% !important; } body { font-size: 20px; }' });
      const title = page.getByTestId('today-hero').locator('h2');
      await expect(title).toHaveText(long);
      const t = await title.evaluate((h) => ({ size: getComputedStyle(h).fontSize, h: h.getBoundingClientRect().height, scroll: h.scrollWidth - h.clientWidth }));
      // Workshop: 28/32 in rem, so enlarged text grows it (125 % → 35 px); never shrunk to fit.
      expect(t.size, `${theme}${enlarged ? ' enlarged' : ''}`).toBe(enlarged ? '35px' : '28px');
      expect(t.h).toBeGreaterThan(32 * 1.5); // wrapped onto more than one 32 px line
      expect(t.scroll).toBeLessThanOrEqual(0); // nothing clipped sideways
      await expect(page.getByTestId('today-hero').getByRole('button', { name: 'Halda áfram æfingu' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${theme}${enlarged ? ' enlarged' : ''}`).toBeLessThanOrEqual(0);
    }
  }
});
