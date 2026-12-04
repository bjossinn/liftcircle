import { expect, test } from '@playwright/test';
import { completeOnboarding } from './helpers';

/**
 * Design refresh PR 1 (1.0.14): Today's next workout is the hero (24 px radius, 20 px padding, 26 px Barlow name,
 * full-width Start); quick actions are flat; Train's Start is the one dominant action with quiet secondary actions and
 * an inset accent marker on the known next session. Checked at 360 px in English and Icelandic.
 */
test('Today: the next workout is the hero; quick actions are flat; nothing overflows at 360 px (EN and IS)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await completeOnboarding(page);
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') {
      await page.goto('/settings?section=app');
      await page.getByRole('radio', { name: 'Íslenska' }).click();
      await expect(page.getByRole('heading', { name: 'Tungumál og birting' })).toBeVisible();
      await page.goto('/');
    }
    const hero = page.getByTestId('today-hero');
    await expect(hero).toBeVisible();
    const box = await hero.evaluate((h) => {
      const cs = getComputedStyle(h);
      const title = h.querySelector('h2')!;
      const ts = getComputedStyle(title);
      return { radius: cs.borderTopLeftRadius, pad: cs.paddingTop, titleSize: ts.fontSize, titleFont: ts.fontFamily, titleLine: ts.lineHeight, wash: cs.backgroundImage };
    });
    expect(box).toMatchObject({ radius: '24px', pad: '20px', titleSize: '26px', titleLine: '30px' });
    expect(box.titleFont).toContain('Barlow Semi Condensed');
    expect(box.wash).toContain('radial-gradient');
    const start = hero.getByRole('button').last();
    const [heroW, startW] = [(await hero.boundingBox())!.width, (await start.boundingBox())!.width];
    expect(startW).toBeGreaterThanOrEqual(heroW - 40 - 2 - 1); // full width inside 20 px padding and the border
    expect((await start.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    // Quick actions: flat (no border, no shadow), 56 px rows, still below the workout.
    const quick = page.locator('a[href="/train/intervals"]');
    const qs = await quick.evaluate((a) => ({ border: getComputedStyle(a).borderTopWidth, shadow: getComputedStyle(a).boxShadow, h: a.getBoundingClientRect().height, top: a.getBoundingClientRect().top }));
    expect(qs.border).toBe('0px');
    expect(qs.shadow).toBe('none');
    expect(qs.h).toBeGreaterThanOrEqual(56);
    expect(qs.top).toBeGreaterThan((await hero.boundingBox())!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test('Train: Start dominates, secondary actions are quiet, the next session has an inset accent marker', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await completeOnboarding(page);
  await page.goto('/train');
  const start = page.getByTestId('train-start').getByRole('button').first();
  const startBox = (await start.boundingBox())!;
  expect(startBox.height).toBeGreaterThanOrEqual(56);
  for (const b of await page.getByTestId('train-secondary').getByRole('button').all()) {
    const s = await b.evaluate((x) => ({ border: getComputedStyle(x).borderTopWidth, h: x.getBoundingClientRect().height }));
    expect(s.border).toBe('0px');
    expect(s.h).toBeGreaterThanOrEqual(44);
    expect(s.h).toBeLessThan(startBox.height);
  }
  const next = page.getByTestId('train-next-session');
  await expect(next).toBeVisible();
  await expect(next).toContainText('Next session');
  const row = next.locator('xpath=ancestor::*[contains(@class, "before:bg-ember")][1]');
  const marker = await row.evaluate((r) => getComputedStyle(r, '::before').width);
  expect(marker).toBe('4px');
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
  expect(d2.split(',')[0].trim()).toBe('0.1s');
  await ctx2.close();
});
