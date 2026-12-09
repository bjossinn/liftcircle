import { expect, test, type Page } from '@playwright/test';
import { completeOnboarding } from './helpers';

/**
 * Design refresh PR 3 (1.0.16): exercise library and detail hierarchy, onboarding personality (hero + Barlow), grouped
 * Settings and Profile, and short motion that reduced motion turns off. Checked at 360/390/430 px, EN/IS, light/dark.
 * (The coach chat needs the AI backend, so its bubbles, composer and action cards are covered by unit tests.)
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
const toIcelandic = async (page: Page) => {
  await page.goto('/settings?section=app');
  await page.getByRole('radio', { name: 'Íslenska' }).click();
  await expect(page.getByRole('heading', { name: 'Tungumál og birting' })).toBeVisible();
};
const style = (page: Page, testId: string, props: string[]) =>
  page.getByTestId(testId).first().evaluate((e, ps) => Object.fromEntries(ps.map((p) => [p, getComputedStyle(e).getPropertyValue(p)])), props);

test('exercise library and detail: 16 px names, readable metadata, a Barlow hero, accent only on actions (EN/IS, light/dark, 3 widths)', async ({ page }) => {
  await page.goto('/');
  for (const [lang, theme] of COMBOS) {
    if (lang === 'is' && theme === 'light') await toIcelandic(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      const at = `${lang}/${theme}/${width}`;
      await page.goto('/train/exercises?tab=all');
      await useTheme(page, theme);
      const name = await style(page, 'exercise-row-name', ['font-size', 'font-weight']);
      // Workshop PR 3: 16/24 medium names; 14/20 metadata that wraps in full (no clamp).
      expect(name, at).toEqual({ 'font-size': '16px', 'font-weight': '500' });
      const meta = await style(page, 'exercise-row-meta', ['font-size', '-webkit-line-clamp']);
      expect(meta['font-size'], at).toBe('14px');
      expect(meta['-webkit-line-clamp'], at).toBe('none');
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
      // Detail: hero card, Barlow 28/32 name that wraps, muscles and equipment readable without opening details.
      await page.goto('/train/exercises/barbell-back-squat');
      const hero = page.getByTestId('exercise-hero');
      await expect(hero).toHaveAttribute('data-card', 'hero');
      const h1 = await style(page, 'exercise-name', ['font-size', 'line-height', 'font-family']);
      expect(h1['font-size'], at).toBe('28px');
      expect(h1['line-height'], at).toBe('32px');
      expect(h1['font-family']).toContain('Barlow Semi Condensed');
      const metaBox = page.getByTestId('exercise-meta');
      await expect(metaBox).toBeVisible();
      expect(await metaBox.locator('dd').first().evaluate((e) => getComputedStyle(e).fontSize), at).toBe('16px'); // Workshop PR 3: 16/24 (was 15 px)
      expect((await metaBox.locator('dd').count()) >= 2).toBe(true); // muscles and equipment
      // Accent is not used for decoration in the hero or the details badges.
      const accent = await page.evaluate(() => {
        const s = document.createElement('span');
        s.style.color = 'var(--c-accent)';
        document.body.append(s);
        const c = getComputedStyle(s).color;
        s.remove();
        return c;
      });
      // (The exercise glyph is brand art in coral; it is not counted.)
      const accentText = await hero.evaluate(
        (h, a) => [...h.querySelectorAll('*')].filter((x) => !x.closest('[data-testid="exercise-glyph-tile"]') && getComputedStyle(x).color === a).length,
        accent,
      );
      expect(accentText, at).toBe(0);
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
    }
  }
});

test('a long Icelandic exercise name wraps in the detail hero at 360 px (never shrinks or overflows)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await toIcelandic(page);
  // The three longest Icelandic catalog names.
  for (const [id, name] of [
    ['chest-supported-dumbbell-row', 'Róður með handlóðum og brjóststuðningi'],
    ['half-kneeling-hip-flexor-stretch', 'Teygja á mjaðmabeygjuvöðvum á öðru hné'],
    ['overhead-dumbbell-triceps-extension', 'Þríhöfðarétta yfir höfði með handlóði'],
  ]) {
    await page.goto(`/train/exercises/${id}`);
    await expect(page.getByTestId('exercise-name')).toHaveText(name);
    const box = await page.getByTestId('exercise-name').evaluate((e) => ({ size: getComputedStyle(e).fontSize, h: e.getBoundingClientRect().height, scroll: e.scrollWidth - e.clientWidth }));
    expect(box.size, id).toBe('28px');
    expect(box.h, id).toBeGreaterThan(32 * 1.5); // wrapped onto more than one line
    expect(box.scroll, id).toBeLessThanOrEqual(0);
    expect(await noSideScroll(page), id).toBeLessThanOrEqual(0);
  }
});

test('onboarding: a hero welcome and Barlow headings on every step; steps and their handlers unchanged (EN/IS, light/dark)', async ({ browser }) => {
  for (const [lang, theme] of COMBOS) {
    // A fresh context per combination: onboarding keeps its draft, so each run starts at the welcome step.
    const ctx = await browser.newContext({ baseURL: 'http://localhost:4173', viewport: { width: lang === 'en' ? 390 : 360, height: 800 } });
    const page = await ctx.newPage();
    await page.goto('/');
    if (lang === 'is') await toIcelandic(page);
    await page.goto('/onboarding');
    await useTheme(page, theme);
    const at = `${lang}/${theme}`;
    const hero = page.getByTestId('onboarding-welcome-hero');
    await expect(hero).toBeVisible();
    expect(await hero.evaluate((h) => getComputedStyle(h).borderTopLeftRadius), at).toBe('0px'); // Workshop: open hero, 0 px
    for (let i = 0; i < 3; i++) {
      const h = await style(page, 'onboarding-heading', ['font-size', 'line-height', 'font-family']);
      expect(h['font-size'], at).toBe('28px');
      expect(h['line-height'], at).toBe('32px');
      expect(h['font-family']).toContain('Barlow Semi Condensed');
      const titles = page.locator('[data-option-title]');
      if (await titles.count()) expect(await titles.first().evaluate((e) => getComputedStyle(e).fontSize), at).toBe('16px');
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
      await page.getByTestId('onboarding-footer').getByRole('button').last().click();
      await page.waitForTimeout(150);
    }
    if (lang === 'en' && theme === 'light') {
      // The flow itself is unchanged: the six questions still save a plan.
      await page.goto('/');
      await completeOnboarding(page);
    }
    await ctx.close();
  }
});

test('settings and profile: flat grouped row bands (Workshop PR 4), quiet neutral rows, consistent spacing (EN/IS, light/dark)', async ({ page }) => {
  await page.goto('/');
  for (const [lang, theme] of COMBOS) {
    if (lang === 'is' && theme === 'light') await toIcelandic(page);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/settings');
    await useTheme(page, theme);
    const at = `${lang}/${theme}`;
    const index = page.locator('nav [data-flat="group"]').first();
    await expect(index).toBeVisible();
    expect(await index.evaluate((e) => getComputedStyle(e).boxShadow), at).toBe('none');
    const rows = index.locator('a');
    for (const r of await rows.all()) {
      const b = (await r.boundingBox())!;
      expect(b.height, at).toBeGreaterThanOrEqual(64);
    }
    await rows.first().click();
    const groupCards = page.locator('section:not([hidden]) [data-flat="group"]');
    await expect(groupCards.first()).toBeVisible();
    for (const c of await groupCards.all()) expect(await c.evaluate((e) => getComputedStyle(e).boxShadow)).toBe('none');
    expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);

    await page.goto('/profile');
    const shortcuts = page.locator('nav[data-flat="group"]');
    await expect(shortcuts).toBeVisible();
    expect(await shortcuts.evaluate((e) => getComputedStyle(e).boxShadow), at).toBe('none');
    expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
  }
});

test('motion: short shared transitions; reduced motion turns them off', async ({ browser }) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    const ctx = await browser.newContext({ reducedMotion, viewport: { width: 390, height: 800 } });
    const page = await ctx.newPage();
    await page.goto('http://localhost:4173/onboarding');
    const opt = page.locator('[role="radio"]').first();
    await expect(opt).toBeVisible();
    const press = await opt.evaluate((e) => getComputedStyle(e).transitionDuration.split(',')[0].trim());
    await page.goto('http://localhost:4173/train/exercises?tab=all');
    const row = await page.locator('a[href^="/train/exercises/"]').first().evaluate((e) => getComputedStyle(e).transitionDuration.split(',')[0].trim());
    if (reducedMotion === 'reduce') {
      expect(parseFloat(press)).toBeLessThan(0.01);
      expect(parseFloat(row)).toBeLessThan(0.01);
    } else {
      expect(press).toBe('0.12s');
      expect(row).toBe('0.12s'); // Workshop: state colours 120 ms
    }
    await ctx.close();
  }
});
