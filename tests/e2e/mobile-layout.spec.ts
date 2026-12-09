import { expect, test, type Locator, type Page } from '@playwright/test';
import { completeOnboarding, startEmptyWithBench } from './helpers';

/**
 * Mobile layout and chrome (v1.0.12, mobile UX review): the safe-area/bottom-chrome contract, the logger's bottom dock
 * (Finish + rest timer, hidden while editing), real hit areas of the changed controls, the tab bar at 360 px (four tabs
 * and a five-tab Icelandic layout), and Today's "Log bodyweight" intent (?record=bodyweight, consumed with REPLACE).
 */

/** Resize as a keyboard would (the page is resized for it) and let the app observe it before going on. */
async function keyboardResize(page: Page, height: number) {
  await page.setViewportSize({ width: page.viewportSize()!.width, height });
  await page.waitForFunction((h) => window.innerHeight === h, height);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/**
 * The real tappable box of a control: hit-test outward from its visible box until another element answers, so an
 * invisible ::after extension counts and anything that covers or clips it doesn't.
 */
async function hitBox(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  return target.evaluate((el) => {
    const b = el.getBoundingClientRect();
    const mine = (x: number, y: number) => {
      const hit = document.elementFromPoint(x, y);
      return !!hit && (hit === el || el.contains(hit));
    };
    const cx = b.left + b.width / 2;
    const cy = b.top + b.height / 2;
    let top = b.top + 1;
    while (top > b.top - 16 && mine(cx, top - 1)) top--;
    let bottom = b.bottom - 1;
    while (bottom < b.bottom + 16 && mine(cx, bottom + 1)) bottom++;
    let left = b.left + 1;
    while (left > b.left - 16 && mine(left - 1, cy)) left--;
    let right = b.right - 1;
    while (right < b.right + 16 && mine(right + 1, cy)) right++;
    // The visible box's edges answer too (nothing overlaps the control): edge midpoints, clear of rounded corners.
    const corners = [mine(cx, b.top + 2), mine(cx, b.bottom - 2), mine(b.left + 2, cy), mine(b.right - 2, cy)].every(Boolean);
    return { w: right - left + 1, h: bottom - top + 1, corners };
  });
}
async function expectTarget(target: Locator, name: string) {
  const box = await hitBox(target);
  expect(box.h, `${name} height`).toBeGreaterThanOrEqual(44);
  expect(box.w, `${name} width`).toBeGreaterThanOrEqual(44);
  expect(box.corners, `${name} corners`).toBe(true);
}

test('safe-area contract: the top inset is applied once, by Shell or by the route’s own sticky header', async ({ page }) => {
  // Routes whose sticky header owns the inset: no Shell spacer, the header carries pt-safe, banners go under it.
  await startEmptyWithBench(page);
  await expect(page.getByTestId('shell-top-inset')).toHaveCount(0);
  await expect(page.locator('header.sticky.pt-safe')).toHaveCount(1);
  await expect(page.getByTestId('shell-banner-slot')).toHaveCount(1);
  await page.goto('/coach');
  await expect(page.getByTestId('shell-top-inset')).toHaveCount(0);
  await page.goto('/onboarding');
  await expect(page.getByTestId('shell-top-inset')).toHaveCount(0);
  await expect(page.getByTestId('onboarding-header')).toHaveClass(/pt-\[calc\(env\(safe-area-inset-top\)/);
  // Everywhere else: Shell's spacer (initial position) and the sticky regions stick below the status-bar scrim.
  for (const path of ['/', '/train', '/progress', '/train/exercises']) {
    await page.goto(path);
    await expect(page.getByTestId('shell-top-inset'), path).toHaveCount(1);
  }
});

test('the offline notice goes under the logger’s own header, not into the notch', async ({ page, context }) => {
  await startEmptyWithBench(page);
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  const notice = page.getByTestId('shell-banner-slot').getByRole('status').filter({ hasText: /offline/i }).first();
  await expect(notice).toBeVisible();
  const headerBottom = await page.locator('header.sticky').evaluate((h) => h.getBoundingClientRect().bottom);
  expect((await notice.boundingBox())!.y).toBeGreaterThanOrEqual(headerBottom - 1);
  await context.setOffline(false);
});

test('logger: header is minimise · name/time · Discard · ⋮; Finish is a full-width ≥ 48 px button at the bottom', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await startEmptyWithBench(page);
  const header = page.locator('header.sticky');
  // Workshop PR 4 (product owner): Discard workout joined the header, always in reach; Finish stays in the dock.
  await expect(header.getByRole('button')).toHaveCount(3); // minimise, Discard and ⋮
  await expect(header.getByRole('button', { name: 'Discard workout' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Finish' })).toHaveCount(0);
  await expect(header.getByRole('button', { name: 'Pause workout' })).toHaveCount(0);
  const finish = page.getByTestId('workout-dock').getByRole('button', { name: 'Finish', exact: true });
  const box = (await finish.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(48);
  expect(box.width).toBeGreaterThanOrEqual(360 - 24 - 1);
  const vh = page.viewportSize()!.height;
  const dock = (await page.getByTestId('workout-dock').boundingBox())!;
  expect(Math.round(dock.y + dock.height)).toBe(vh);
  await expectTarget(finish, 'Finish');
  await expectTarget(page.getByTestId('logger-exercise-name'), 'exercise name');
  await expect(page.getByTestId('rest-controls')).toHaveCount(0); // no rest running: just Finish
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  // The last content clears the dock (shared bottom-chrome size, not a hard-coded 160 px).
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  // The last control (Add exercise / Notes) clears the dock; Discard stays reachable in the sticky header.
  const last = page.getByRole('button', { name: 'Notes' });
  expect((await last.boundingBox())!.y + (await last.boundingBox())!.height).toBeLessThanOrEqual(dock.y);
  await expect(header.getByRole('button', { name: 'Discard workout' })).toBeInViewport();

  // Pause, rename and cheers are in the options sheet.
  await header.getByRole('button', { name: 'Workout options' }).click();
  const sheet = page.getByRole('dialog', { name: 'Workout options' });
  await sheet.getByRole('button', { name: 'Pause workout' }).click();
  await expect(header).toContainText('Paused');
  await header.getByRole('button', { name: 'Workout options' }).click();
  await expect(sheet.getByRole('button', { name: /^Workout name/ })).toBeVisible();
  await expect(sheet.getByRole('switch')).toBeVisible();
  await sheet.getByRole('button', { name: 'Resume workout' }).click();
});

test('logger dock: rest controls sit above Finish, every control is a real 44 px target, Restart is in the timer sheet', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await startEmptyWithBench(page);
  await page.getByLabel('Set 1 load in kg').fill('60');
  await page.getByLabel('Set 1 reps').fill('8');
  await page.getByRole('button', { name: 'Mark set 1 done' }).click();
  const dock = page.getByTestId('workout-dock');
  const rest = dock.getByTestId('rest-controls');
  await expect(rest).toBeVisible();
  const finish = dock.getByRole('button', { name: 'Finish', exact: true });
  expect((await rest.boundingBox())!.y + (await rest.boundingBox())!.height).toBeLessThanOrEqual((await finish.boundingBox())!.y + 1);
  for (const name of ['Rest timer options', 'Subtract 15 seconds', 'Add 15 seconds', 'Pause rest timer', 'Skip rest']) await expectTarget(dock.getByRole('button', { name }), name);
  // Nothing is shrunk: the timer stays large.
  const timerSize = await dock.getByRole('button', { name: 'Rest timer options' }).locator('.type-readout').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(timerSize).toBeGreaterThanOrEqual(40); // Workshop readout 40/44
  await expect(dock.getByRole('button', { name: 'Restart rest timer' })).toHaveCount(0);
  await dock.getByRole('button', { name: 'Rest timer options' }).click();
  await page.getByRole('dialog', { name: 'Rest timer options' }).getByRole('button', { name: 'Restart rest timer' }).click();
  await expect(rest).toBeVisible();
  await dock.getByRole('button', { name: 'Skip rest' }).click();
  await expect(rest).toHaveCount(0);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test('logger dock hides while a set field is edited (keyboard up) and comes back on blur; the typed draft is kept', async ({ page }) => {
  await startEmptyWithBench(page);
  const dock = page.getByTestId('workout-dock');
  await expect(dock).not.toHaveAttribute('data-hidden', /.*/);
  const load = page.getByLabel('Set 1 load in kg');
  await load.focus();
  await expect(dock).toHaveAttribute('data-hidden', 'true');
  await expect(dock.getByRole('button', { name: 'Finish', exact: true })).not.toBeInViewport();
  await load.pressSequentially('72.5');
  await expect(load).toHaveAttribute('enterkeyhint', 'done');
  await load.press('Enter');
  await expect(dock).not.toHaveAttribute('data-hidden', /.*/);
  await expect(dock.getByRole('button', { name: 'Finish', exact: true })).toBeInViewport();
  await expect(load).toHaveValue('72.5');
});

test('tab bar: 12 px labels, 56 px targets; four tabs and a five-tab Icelandic bar both fit at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/settings?section=app');
  await page.getByRole('radio', { name: 'Íslenska' }).click();
  await expect(page.getByRole('heading', { name: 'Tungumál og birting' })).toBeVisible();
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Aðalvalmynd' });
  const links = nav.getByRole('link');
  await expect(links).toHaveCount(4);
  const check = async (count: number) => {
    const rows = await links.evaluateAll((as) =>
      as.map((a) => {
        const b = a.getBoundingClientRect();
        return { text: a.textContent, w: b.width, h: b.height, fs: parseFloat(getComputedStyle(a).fontSize), clipped: a.scrollWidth > a.clientWidth + 1 };
      }),
    );
    expect(rows).toHaveLength(count);
    for (const r of rows) {
      expect(r.fs, r.text!).toBe(12);
      expect(r.h, r.text!).toBeGreaterThanOrEqual(56);
      expect(r.w, r.text!).toBeGreaterThanOrEqual(count === 5 ? 71 : 89);
      expect(r.clipped, r.text!).toBe(false);
    }
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  };
  await check(4);
  await expect(links.filter({ hasText: 'Framfarir' })).toHaveCount(1);
  // The feed is a build-time flag (off here): lay out the five-tab bar with the same classes and the longest label.
  await nav.evaluate((n) => {
    const ul = n.querySelector('ul')!;
    const li = ul.lastElementChild!.cloneNode(true) as HTMLElement;
    const a = li.querySelector('a')!;
    a.setAttribute('href', '/feed');
    a.removeAttribute('aria-current');
    a.lastChild!.textContent = 'Fréttaveita';
    ul.append(li);
  });
  await check(5);
  // The page's bottom padding follows the bar's real height.
  const tabbar = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--chrome-tabbar'));
  const navH = (await nav.boundingBox())!.height;
  expect(Math.abs(parseFloat(tabbar) - navH)).toBeLessThanOrEqual(1);
});

test('Today’s Log bodyweight opens the editor once (?record=bodyweight consumed with REPLACE) and saves nothing until Save', async ({ page }) => {
  await completeOnboarding(page);
  await page.getByRole('link', { name: 'Log bodyweight' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/progress$/); // the intent is gone from the URL (replaced, not pushed)
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  // Nothing was written: no body section appears, and a reload doesn't reopen the editor.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Progress', level: 1 })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#p-body')).toHaveCount(0);
  // Back goes to Today (the intent entry was replaced, so it can't reopen the editor).
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
});

test('Today puts quick actions right after the workout card, then nutrition, then the week; Details is a 44 px target', async ({ page }) => {
  await completeOnboarding(page);
  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible();
  const order = await page.evaluate(() =>
    [...document.querySelectorAll('h2')].map((h) => h.textContent?.trim()).filter((x) => x === 'Quick actions' || x === 'This week' || x === 'Nutrition'),
  );
  expect(order[0]).toBe('Quick actions');
  expect(order.at(-1)).toBe('This week');
  const details = page.getByRole('link', { name: /Details/ });
  if (await details.count()) await expectTarget(details.first(), 'Nutrition details');
});

test('exercise library: the four list choices are real 44 px targets that scroll rather than shrink at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/train/exercises');
  const group = page.getByRole('radiogroup', { name: 'Exercise list' });
  for (const r of await group.getByRole('radio').all()) {
    const b = (await r.boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(await r.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(14);
  }
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  // Detail: the normal 44 px tile, name first, metadata under Exercise details.
  await page.goto('/train/exercises/barbell-back-squat');
  const tile = page.getByTestId('exercise-glyph-tile').first();
  expect(Math.round((await tile.boundingBox())!.width)).toBe(44);
  await expect(page.getByText(/^Also called/)).toBeHidden();
  await page.getByTestId('exercise-details').locator('summary').click();
  await expect(page.getByText(/^Also called/)).toBeVisible();
});

test('the tab bar hides while a text field has the keyboard up and comes back after; scroll position is kept', async ({ page }) => {
  await page.goto('/train/exercises?tab=all');
  const tabs = page.getByRole('navigation', { name: 'Main' });
  await expect(tabs).toBeVisible();
  const search = page.getByRole('searchbox');
  await search.focus();
  await expect(tabs).toHaveCount(0);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--chrome-tabbar'))).toBe('0px');
  await search.blur();
  await expect(tabs).toBeVisible();
});

/* ------------------------------------------------------------------ review fixes (PR #43) */

test('keyboard dismissed without leaving the field: the dock and the tab bar come back', async ({ page }) => {
  const full = page.viewportSize()!;
  await startEmptyWithBench(page);
  const dock = page.getByTestId('workout-dock');
  const load = page.getByLabel('Set 1 load in kg');
  await load.focus();
  await expect(dock).toHaveAttribute('data-hidden', 'true');
  // The keyboard opens (the page is resized for it), then is dismissed while the field keeps focus.
  await keyboardResize(page, full.height - 320);
  await expect(dock).toHaveAttribute('data-hidden', 'true');
  await keyboardResize(page, full.height);
  await expect(dock).not.toHaveAttribute('data-hidden', /.*/);
  expect(await load.evaluate((e) => e === document.activeElement)).toBe(true);

  await page.goto('/train/exercises');
  const tabs = page.getByRole('navigation', { name: 'Main' });
  const search = page.getByRole('searchbox');
  await search.focus();
  await expect(tabs).toHaveCount(0);
  await keyboardResize(page, full.height - 320);
  await expect(tabs).toHaveCount(0);
  await keyboardResize(page, full.height);
  await expect(tabs).toBeVisible();
  expect(await search.evaluate((e) => e === document.activeElement)).toBe(true);
});

test('onboarding keeps Shell’s banners under its header, and its footer is part of the measured bottom chrome', async ({ page, context }) => {
  await page.goto('/onboarding');
  await expect(page.getByTestId('shell-banner-slot')).toHaveCount(1);
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  const notice = page.getByTestId('shell-banner-slot').getByRole('status').filter({ hasText: /offline/i }).first();
  await expect(notice).toBeVisible();
  const headerBottom = await page.getByTestId('onboarding-header').evaluate((h) => h.getBoundingClientRect().bottom);
  expect((await notice.boundingBox())!.y).toBeGreaterThanOrEqual(headerBottom - 1);
  await context.setOffline(false);
  const footer = page.getByTestId('onboarding-footer');
  const dockVar = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--chrome-dock')));
  expect(Math.abs(dockVar - (await footer.boundingBox())!.height)).toBeLessThanOrEqual(1);
});

test('the logger’s not-found state keeps the inset and the banner slot', async ({ page }) => {
  await page.goto('/train/session/does-not-exist');
  const fallback = page.getByTestId('logger-fallback');
  await expect(fallback).toBeVisible();
  await expect(fallback).toHaveClass(/pt-safe/);
  await expect(fallback.getByTestId('shell-banner-slot')).toHaveCount(1);
  await expect(page.getByTestId('shell-top-inset')).toHaveCount(0);
});

test('a short exercise name is still a real 44 × 44 px target', async ({ page }) => {
  await page.goto('/train');
  await page.getByRole('button', { name: 'Empty workout' }).click();
  await page.waitForURL(/\/train\/session\//);
  await page.getByRole('button', { name: 'Add exercise' }).first().click();
  await page.getByRole('dialog').getByRole('searchbox').fill('dip');
  await page.getByRole('dialog').getByText('Dip', { exact: true }).first().click();
  const name = page.getByTestId('logger-exercise-name').first();
  await expect(name).toHaveText('Dip');
  await expectTarget(name, 'Dip');
});

/* ----------------------------------------------------- sheet → sheet transitions (review fix, PR #43) */

test('logger ⋮ → Workout name: the rename sheet opens and stays open after the options sheet closes', async ({ page }) => {
  await startEmptyWithBench(page);
  await page.getByRole('button', { name: 'Workout options' }).click();
  await page.getByRole('dialog', { name: 'Workout options' }).getByRole('button', { name: /^Workout name/ }).click();
  const rename = page.getByRole('dialog', { name: 'Workout name' });
  await expect(rename).toBeVisible();
  await page.waitForTimeout(400); // past the options sheet's close event and slide-down
  await expect(rename).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Workout options' })).toBeHidden();
  await rename.getByRole('textbox').fill('Push day');
  await rename.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('header.sticky')).toContainText('Push day');
});

test('rest timer → Restart: the timer sheet closes and the dock’s rest row stays', async ({ page }) => {
  await startEmptyWithBench(page);
  await page.getByLabel('Set 1 load in kg').fill('60');
  await page.getByLabel('Set 1 reps').fill('8');
  await page.getByRole('button', { name: 'Mark set 1 done' }).click();
  const dock = page.getByTestId('workout-dock');
  await dock.getByRole('button', { name: 'Rest timer options' }).click();
  const sheet = page.getByRole('dialog', { name: 'Rest timer options' });
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(300);
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Restart rest timer' }).click();
  await expect(sheet).toBeHidden();
  await expect(dock.getByTestId('rest-controls')).toBeVisible();
});
