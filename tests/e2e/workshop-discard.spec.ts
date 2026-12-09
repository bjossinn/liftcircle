import { expect, test } from '@playwright/test';
import { startEmptyWithBench } from './helpers';
import { hitFailures, noSideScroll, toIcelandic } from './workshop-helpers';

/**
 * Discard workout (product owner, Workshop PR 4, 1.0.20): a labelled danger action in the logger's sticky header, always
 * in reach without scrolling; a confirmation that says the logged sets won't be saved, opening on Keep training;
 * discarding clears the draft so nothing resumes (resume bar, Today, Train, a reload, the old URL), returns to Today
 * and shows a short toast. Finish and the rest timer are unaffected when the person keeps training.
 */
const draftKeys = (page: import('@playwright/test').Page, id: string) =>
  page.evaluate((id) => Object.keys(localStorage).filter((k) => k.includes(id)), id);

test('start → log a set → discard → reload: no active workout anywhere, drafts cleared, back on Today with a toast', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startEmptyWithBench(page);
  const id = page.url().split('/').pop()!;
  await page.getByLabel('Set 1 load in kg').fill('60');
  await page.getByLabel('Set 1 reps').fill('8');
  await page.getByRole('button', { name: 'Mark set 1 done' }).click();
  await expect(page.getByTestId('rest-controls')).toBeVisible(); // the rest timer is running
  await page.getByLabel('Set 2 reps').fill('7'); // a typed, unconfirmed value (a local draft)
  await page.waitForTimeout(300);
  expect((await draftKeys(page, id)).length, 'a local draft exists before discarding').toBeGreaterThan(0);

  // Always in reach: scrolled to the bottom, the header action is still on screen, 48 px, danger-coloured, labelled.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const discard = page.locator('header.sticky').getByRole('button', { name: 'Discard workout' });
  await expect(discard).toBeInViewport();
  await expect(discard).toHaveText('Discard');
  const box = (await discard.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(48);
  const { color, danger } = await discard.evaluate((e) => ({
    color: getComputedStyle(e).borderTopColor,
    danger: (() => {
      const probe = document.createElement('span');
      probe.className = 'text-danger';
      document.body.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    })(),
  }));
  expect(color).toBe(danger);
  expect(await hitFailures(page, '[data-testid="discard-workout"]')).toEqual([]);

  // The confirmation explains what happens and opens on the safe choice; Keep training changes nothing.
  await discard.click();
  const dialog = page.getByRole('dialog', { name: 'Discard this workout?' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('The 1 set you’ve logged won’t be saved');
  const keep = dialog.getByRole('button', { name: 'Keep training' });
  await expect(keep).toBeFocused();
  await page.keyboard.press('Enter'); // Enter on arrival keeps training
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/train/session/${id}$`));
  await expect(page.getByTestId('rest-controls')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Finish', exact: true }).first()).toBeVisible();

  // Discard for real.
  await discard.click();
  await dialog.getByRole('button', { name: 'Discard workout' }).click();
  await page.waitForURL((u) => u.pathname === '/');
  await expect(page.getByRole('status').filter({ hasText: 'Workout discarded' })).toBeVisible();
  await expect(page.getByTestId('resume-bar')).toHaveCount(0);
  expect(await draftKeys(page, id)).toEqual([]);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
  await expect(page.getByTestId('resume-bar')).toHaveCount(0);
  await page.goto('/train');
  await expect(page.getByRole('button', { name: 'Empty workout' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Resume workout/ })).toHaveCount(0);
  await page.goto(`/train/session/${id}`);
  await expect(page.getByRole('button', { name: 'Mark set 1 done' })).toHaveCount(0); // the old URL doesn't resume it
});

test('discard works offline, and a new workout starts cleanly afterwards', async ({ page, context }) => {
  await startEmptyWithBench(page);
  await context.setOffline(true);
  await page.locator('header.sticky').getByRole('button', { name: 'Discard workout' }).click();
  const dialog = page.getByRole('dialog', { name: 'Discard this workout?' });
  await expect(dialog).toContainText('Nothing has been logged yet');
  await dialog.getByRole('button', { name: 'Discard workout' }).click();
  await page.waitForURL((u) => u.pathname === '/');
  await expect(page.getByTestId('resume-bar')).toHaveCount(0);
  await context.setOffline(false);
  await startEmptyWithBench(page);
  await expect(page.locator('header.sticky').getByRole('button', { name: 'Discard workout' })).toBeVisible();
});

test('Icelandic at 360×640: Henda is labelled at 100 %; at 200 % the pinned row is one line (icon-only Henda, 48 px, still named) and the title moves below it; no side scroll', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await toIcelandic(page);
  await page.goto('/train');
  await page.getByRole('button', { name: 'Æfing frá grunni' }).click();
  await page.waitForURL(/\/train\/session\//);
  const discard = page.locator('header.sticky').getByRole('button', { name: 'Henda æfingu' });
  await expect(discard).toHaveText('Henda'); // 100 %: the visible word
  await expect(page.getByTestId('workout-title')).toBeVisible();
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await expect(discard).toBeInViewport();
  // 200 %: icon-only so the pinned row stays one line; same accessible name, danger outline and 48 px (96 px here) target.
  await expect(discard.locator('span')).toBeHidden();
  const box = (await discard.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(96);
  const header = (await page.locator('header.sticky').boundingBox())!;
  expect(header.height, 'one pinned row').toBeLessThanOrEqual(130);
  await expect(page.getByTestId('workout-title')).toBeHidden();
  await expect(page.getByTestId('workout-title-narrow')).toBeVisible();
  expect(await noSideScroll(page)).toBeLessThanOrEqual(0);
  expect(await hitFailures(page, 'header button')).toEqual([]);
  await discard.click();
  const dialog = page.getByRole('dialog', { name: 'Henda þessari æfingu?' });
  await expect(dialog.getByRole('button', { name: 'Halda áfram að æfa' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Henda æfingu' }).click();
  await page.waitForURL((u) => u.pathname === '/');
  await expect(page.getByRole('status').filter({ hasText: 'Æfingu hent' })).toBeVisible();
});
