import { expect, test, type Page, type Route } from '@playwright/test';
import { completeOnboarding } from './helpers';
import { CLIENT_EN } from '../../src/i18n/locales/en';
import { CLIENT_IS } from '../../src/i18n/locales/is';
import { brokenWords, hitFailures, minTarget, noSideScroll, outsideViewport, overlaps, toIcelandic, useTheme } from './workshop-helpers';

/**
 * Workshop PR 3 (1.0.19, docs/specs/workshop.md "PR 3"): library, history, progress and nutrition in a real browser.
 * Construction checks (ruled lists, flat sections, canonical chart cues, real 48 px targets, reflow at 175–200 % text
 * down to 360×640) in EN/IS and light/dark; behaviour of each screen stays covered by its own specs (scroll.spec for
 * Back restoration, csv-import, daily-use, the nutrition/progress unit suites). Plus the PR 2 follow-up: a cold load of
 * Today at 200 % in Icelandic must not widen the page.
 */
const COMBOS = [['en', 'light'], ['en', 'dark'], ['is', 'light'], ['is', 'dark']] as const;
const SCALES = [100, 175, 200] as const;
const TAB_BAR = { bottom: '[data-testid="tab-bar"]' };

/** Larger text, as a browser text-size setting would apply it (same as the PR 1–2 specs). */
async function scaleText(page: Page, pct: number) {
  await page.addStyleTag({ content: `html { font-size: ${pct}% !important; }` });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** A Strong-format CSV of `n` workouts, one every 4 days back from yesterday, so Progress has recent data. */
function strongCsv(n: number) {
  const rows = ['Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE'];
  const day = (k: number) => new Date(Date.now() - (1 + 4 * k) * 86_400_000).toISOString().slice(0, 10);
  for (let k = 0; k < n; k++) {
    const d = `${day(k)} 07:30:00`;
    const name = k % 2 ? 'Pull Day' : 'Push Day';
    const lifts = k % 2 ? [['Deadlift (Barbell)', 120], ['Pull Up', 0]] : [['Bench Press (Barbell)', 80], ['Squat (Barbell)', 100]];
    for (const [ex, w] of lifts) for (let s = 1; s <= 3; s++) rows.push(`${d},"${name}",55m,"${ex}",${s},${Number(w) - k},${6 + s},0,0,"","",8`);
  }
  return rows.join('\n') + '\n';
}
async function importHistory(page: Page) {
  await page.goto('/settings/data');
  await page.getByLabel('Choose Strong or Hevy CSV file').setInputFiles({ name: 'strong.csv', mimeType: 'text/csv', buffer: Buffer.from(strongCsv(8)) });
  const preview = page.getByTestId('workout-import-preview');
  await preview.getByRole('radio', { name: 'Kilograms' }).click();
  await preview.getByRole('button', { name: 'Import 8 workouts' }).click();
  await expect(page.getByText('Imported 8 workouts')).toBeVisible();
}

/** Two bodyweight entries through the real editor (Today's "Log bodyweight" link), so Progress renders its Body section. */
async function seedBodyweight(page: Page) {
  for (const [value, daysAgo] of [[181.6, 3], [180.4, 1]] as const) {
    await page.goto('/progress?record=bodyweight');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/^Bodyweight \((kg|lb)\)$/).fill(String(value));
    await dialog.getByLabel('Date').fill(new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10));
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);
  }
}

/** What sticks out past the viewport (named in a failing side-scroll assertion). */
const wide = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5 && !e.closest('[class*="overflow-x-auto"]')).slice(0, 4).map((e) => `${e.tagName}.${String((e as HTMLElement).className).slice(0, 60)} "${e.textContent?.slice(0, 24)}"`).join('; '));
/** The reflow/target sweep every screen gets: no sideways scroll, nothing cut off, real 48 px targets. */
async function sweep(page: Page, at: string, controls: string, chrome: { top?: string; bottom?: string } = TAB_BAR) {
  expect(await noSideScroll(page), `${at} side scroll: ${await wide(page)}`).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => window.innerWidth), `${at} layout viewport`).toBe(page.viewportSize()!.width);
  expect(await outsideViewport(page, `main ${controls.split(',').join(', main ')}`), `${at} cut off`).toEqual([]);
  expect(await minTarget(page, controls), `${at} smallest target`).toBeGreaterThanOrEqual(48);
  expect(await hitFailures(page, controls, chrome), `${at} hit test`).toEqual([]);
}

test('cold load: Today at 175–200 % in Icelandic keeps the page at the viewport width, before and after the web fonts arrive (PR 2 follow-up a)', async ({ browser }) => {
  // Truly cold: a fresh context per scale whose web-font requests are held from the first navigation, so no font has
  // loaded (none cached, none warmed by onboarding) when the scaled page is measured in the fallback font. Then the
  // fonts are released and the same checks run on the final metrics. The week stats' three fixed columns used to let
  // "hreyfingu" overflow at 200 % and widen the layout viewport.
  for (const pct of [175, 200]) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const held: Route[] = [];
    let release = false;
    await ctx.route(/\.woff2(\?.*)?$/, (route) => (release ? route.continue() : void held.push(route)));
    const page = await ctx.newPage();
    await completeOnboarding(page);
    await toIcelandic(page);
    await page.goto('/');
    await expect(page.getByTestId('today-week-stats')).toBeVisible();
    await scaleText(page, pct);
    const at = `is 360x640 @${pct}%`;
    const checks = async (when: string) => {
      expect(await page.evaluate(() => window.innerWidth), `${at} ${when}`).toBe(360);
      expect(await noSideScroll(page), `${at} ${when}`).toBeLessThanOrEqual(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${at} ${when}`).toBeLessThanOrEqual(360);
      // The stats reflow instead: every label sits inside its own cell.
      const spill = await page.getByTestId('today-week-stats').locator('dt, dd').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
      expect(spill, `${at} ${when}`).toEqual([]);
      // The header's wordmark and actions don't overlap (the actions move to their own line at large text).
      expect(await overlaps(page.getByTestId('today-header'), '[data-testid="today-wordmark"], a, button'), `${at} ${when}`).toEqual([]);
    };
    // Before: the fonts were requested and are still held, so nothing has loaded and the fallback face is in use.
    expect(held.length, `${at} font requests held`).toBeGreaterThan(0);
    expect(await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family)), `${at} no web font loaded yet`).toEqual([]);
    await checks('before fonts');
    // After: release every held request (later ones pass straight through) and measure again on the real fonts.
    release = true;
    for (const r of held.splice(0)) await r.continue().catch(() => {});
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.status === 'loaded')), { message: `${at} web fonts loaded` }).toBe(true);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await checks('after fonts');
    await ctx.close();
  }
});

test('exercise library and detail: ruled list, wrapping rows, a clear detail hierarchy; search/filter query state unchanged (EN/IS, light/dark, 175–200 %)', async ({ page }) => {
  await completeOnboarding(page);
  await importHistory(page);
  for (const [lang, theme] of COMBOS) {
    if (lang === 'is' && theme === 'light') await toIcelandic(page);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/train/exercises?tab=all&q=bench');
    await useTheme(page, theme);
    const list = page.getByTestId('exercise-list');
    await expect(list.locator('li').first()).toBeVisible();
    // Query state: the search field shows ?q, and typing/filters still write the URL.
    await expect(page.getByRole('searchbox').or(page.locator('input[type="search"]')).first()).toHaveValue('bench');
    expect(await list.evaluate((e) => ({ top: getComputedStyle(e).borderTopWidth, card: e.closest('[data-card]') === null })), lang).toEqual({ top: '1px', card: true });
    for (const pct of SCALES) {
      if (pct !== 100) await scaleText(page, pct);
      const at = `library ${lang}/${theme} @${pct}%`;
      await sweep(page, at, 'main a[href^="/train/exercises/"], main [aria-pressed], main input:not([type="file"])');
      // The page title moves to its own line rather than breaking mid-word ("Æfingar" beside back and + at 200 %).
      expect(await brokenWords(page.locator('main h1').first()), at).toEqual([]);
      // Names and metadata wrap in full: nothing truncated or clamped.
      const cut = await list.locator('[data-testid="exercise-row-name"], [data-testid="exercise-row-meta"]').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).webkitLineClamp !== 'none').length);
      expect(cut, at).toBe(0);
    }
    await page.reload();
    await page.locator('input[type="search"]').first().fill('squat');
    await expect(page).toHaveURL(/q=squat/);
    await expect(list.locator('a[href^="/train/exercises/"]').first()).toContainText(/squat|hnébeyg/i);
    // Dismiss the (emulated) keyboard first: a focused field hides the tab bar, so the page shifts under a click.
    await page.locator('input[type="search"]').first().blur();
    // Detail: a 28/32 Barlow title, then sections under rules; recent sets and substitutes are ruled lists.
    await list.locator('a[href^="/train/exercises/"]').first().click();
    await expect(page).toHaveURL(/\/train\/exercises\/[^/?]+$/);
    const h1 = page.getByTestId('exercise-name');
    await expect(h1).toBeVisible();
    expect(await h1.evaluate((e) => [getComputedStyle(e).fontSize, getComputedStyle(e).lineHeight])).toEqual(['28px', '32px']);
    await expect(page.getByTestId('exercise-history')).toBeVisible();
    for (const pct of [175, 200]) {
      await scaleText(page, pct);
      await sweep(page, `detail ${lang}/${theme} @${pct}%`, 'main a, main button, main summary');
    }
    await page.goBack();
    await expect(page).toHaveURL(/q=squat/);
  }
});

test('history, session detail and templates: ruled lists and calendar marks distinguishable without colour (EN/IS, light/dark, 175–200 %)', async ({ page }) => {
  await completeOnboarding(page);
  await importHistory(page);
  for (const [lang, theme] of COMBOS) {
    if (lang === 'is' && theme === 'light') await toIcelandic(page);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/train/history');
    await useTheme(page, theme);
    const list = page.getByTestId('history-list');
    await expect(list.locator('button, a').first()).toBeVisible();
    // Workout and activity marks differ by shape (a dot vs a square), not only colour.
    const mark = page.getByTestId('history-calendar').locator('[data-mark="workout"]').first();
    expect(await mark.evaluate((e) => getComputedStyle(e).borderTopLeftRadius)).not.toBe('0px');
    for (const pct of SCALES) {
      if (pct !== 100) await scaleText(page, pct);
      await sweep(page, `history ${lang}/${theme} @${pct}%`, 'main [data-testid="history-list"] button, main [data-testid="history-calendar"] button, main [data-testid="history-calendar"] [role="gridcell"]');
    }
    await page.reload();
    await list.locator('button, a').first().click();
    await expect(page.getByTestId('session-detail-exercise').first()).toBeVisible();
    for (const pct of [175, 200]) {
      await scaleText(page, pct);
      await sweep(page, `session ${lang}/${theme} @${pct}%`, 'main button, main input');
    }
    await page.goto('/train/templates');
    for (const pct of [175, 200]) {
      await scaleText(page, pct);
      await sweep(page, `templates ${lang}/${theme} @${pct}%`, 'main button, main a');
    }
  }
});

test('progress: every data-bearing section stays available; canonical chart series (solid grid, square/dashed series 2) and flat sections (EN/IS, light/dark, 175–200 %)', async ({ page }) => {
  await completeOnboarding(page);
  await importHistory(page);
  await seedBodyweight(page);
  for (const [lang, theme] of COMBOS) {
    if (lang === 'is' && theme === 'light') await toIcelandic(page);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/progress');
    await useTheme(page, theme);
    const at = `${lang}/${theme}`;
    for (const id of ['p-consistency', 'p-exercise', 'p-volume', 'p-body']) await expect(page.locator(`#${id}`), `${at} ${id}`).toBeVisible();
    // The Sections sheet lists exactly the rendered sections.
    const rendered = await page.locator('[id^="p-"]').count();
    await page.getByTestId('progress-sections').click();
    await expect(page.getByRole('dialog').getByRole('navigation').locator('button, a')).toHaveCount(rendered);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Charts: a solid grid, no series drawn in the information/status blue, every bar series distinguishable by pattern.
    const charts = await page.locator('.recharts-wrapper').evaluateAll((ws) =>
      ws.map((w) => ({
        dashedGrid: [...w.querySelectorAll('.recharts-cartesian-grid line')].some((l) => (l.getAttribute('stroke-dasharray') ?? 'none') !== 'none'),
        info: [...w.querySelectorAll('path, rect')].some((p) => (p.getAttribute('fill') ?? '').includes('--c-info') || (p.getAttribute('stroke') ?? '').includes('--c-info')),
      })),
    );
    expect(charts.length, at).toBeGreaterThan(0);
    for (const c of charts) expect(c, at).toEqual({ dashedGrid: false, info: false });
    expect(await page.locator('.recharts-wrapper').first().locator('xpath=ancestor::*[@data-card]').count(), `${at} charts sit in open sections`).toBe(0);
    for (const pct of SCALES) {
      if (pct !== 100) await scaleText(page, pct);
      await sweep(page, `progress ${at} @${pct}%`, 'main button:not(dialog *), main summary:not(dialog *), main select:not(dialog *), main [data-testid="progress-range-bar"] [role="radio"]', { top: '[data-testid="progress-range-bar"]', ...TAB_BAR });
      // PR 3 review P2-3: the measurement selector and Add share a wrapping row; at large text Add drops below the field
      // instead of pushing either past the section edge.
      const body = await page.getByTestId('body-controls').evaluate((row) => {
        const r = row.getBoundingClientRect();
        const [field, add] = [row.querySelector('select')!.getBoundingClientRect(), row.querySelector('button')!.getBoundingClientRect()];
        return { inside: [field, add].every((b) => b.left >= r.left - 0.5 && b.right <= r.right + 0.5), wrapped: add.top >= field.bottom - 0.5, overflow: row.scrollWidth - row.clientWidth };
      });
      expect(body.inside && body.overflow <= 0, `${at} @${pct}% body controls ${JSON.stringify(body)}`).toBe(true);
      if (pct === 200) expect(body.wrapped, `${at} @200% Add wraps under the selector`).toBe(true);
    }
  }
});

const STR = (lang: 'en' | 'is') => (lang === 'en' ? CLIENT_EN : CLIENT_IS) as Record<keyof typeof CLIENT_EN, string>;

test('exercise picker (Add and Swap in the logger) at 175–200 %: results stay reachable and pointer-selectable (EN/IS)', async ({ page }) => {
  // PR 3 review P2-1: search, filters and the fit note were pinned together; at 360×640 and large text that panel was
  // taller than the sheet's scroll area and covered every result. On short viewports the panel now scrolls away.
  await completeOnboarding(page);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/train');
  await page.getByRole('button', { name: STR('en')['train.empty'] }).click();
  await page.waitForURL(/\/train\/session\//);
  const sessionUrl = page.url();
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') await toIcelandic(page);
    const t = STR(lang);
    for (const pct of [175, 200]) {
      const at = `${lang} 360x640 @${pct}%`;
      await page.goto(sessionUrl);
      await scaleText(page, pct);
      for (const step of ['add', 'swap'] as const) {
        if (step === 'add') await page.getByRole('button', { name: t['workout.addExercise'] }).first().click();
        else {
          await page.getByRole('button', { name: new RegExp(t['workout.exerciseOptions'].replace('{{exercise}}', '.+')) }).first().click();
          await page.getByRole('button', { name: t['workout.swapExercise'] }).click();
        }
        const dialog = page.getByRole('dialog');
        const controls = dialog.getByTestId('picker-controls');
        await expect(controls).toBeVisible();
        expect(await controls.evaluate((e) => getComputedStyle(e).position), `${at} ${step}`).not.toBe('sticky');
        const rows = dialog.locator('li > button').filter({ has: page.getByTestId('exercise-row-name') });
        await expect(rows.first()).toBeVisible();
        // Real pointer hit testing on the first results, then a mouse click on the first one.
        const firstRow = 'dialog[open] li > button:has([data-testid="exercise-row-name"]) >> nth=0';
        expect(await page.locator(firstRow).count(), `${at} ${step} first result found`).toBe(1);
        expect(await hitFailures(page, firstRow), `${at} ${step}`).toEqual([]);
        const name = (await rows.first().getByTestId('exercise-row-name').textContent())!.trim();
        // locator.click waits for the sheet to settle, verifies the row itself receives the hit, then clicks with the mouse.
        await rows.first().click();
        await expect(dialog).toHaveCount(0);
        await expect(page.getByRole('button', { name: t['workout.exerciseOptions'].replace('{{exercise}}', name) }).first(), `${at} ${step} picked ${name}`).toBeVisible();
        expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
      }
    }
  }
});
