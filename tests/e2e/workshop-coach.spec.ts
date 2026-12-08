import { expect, test, type Locator, type Page } from '@playwright/test';
import { completeOnboarding } from './helpers';
import { brokenWords, hitFailures, minTarget, noSideScroll, outsideViewport, overlaps, toIcelandic, useTheme } from './workshop-helpers';
import { CLIENT_EN } from '../../src/i18n/locales/en';
import { CLIENT_IS } from '../../src/i18n/locales/is';

/**
 * Workshop PR 2 (1.0.18, docs/specs/workshop.md "PR 2"): the Coach conversation and its action cards in a real browser.
 * Runs against the coach harness (tests/harness): the real app, router, Shell, coach screens, styles and Dexie, with the
 * AI and coaching network modules swapped for scripted fakes (the e2e build has no backend). Behaviour of transport,
 * prompts and resolvers is covered by the unit suites; here: construction, targets, reflow, sheets and Apply/Undo.
 */
test.use({ baseURL: 'http://localhost:4176' });

type Lang = 'en' | 'is';
const COMBOS = [['en', 'light'], ['en', 'dark'], ['is', 'light'], ['is', 'dark']] as const;
const S = (lang: Lang) => (lang === 'en' ? CLIENT_EN : CLIENT_IS) as Record<keyof typeof CLIENT_EN, string>;

/** The chat's sticky header (when sticky), composer and tab bar: controls are hit-tested in the area between them. */
const CHAT_CHROME = { top: '[data-testid="ai-header"]', bottom: '[data-testid="ai-composer-region"], [data-testid="tab-bar"]' };
/** Controls in the conversation that must be real 48 px targets. */
const CONTROLS = [
  '[data-testid="ai-composer-region"] button',
  'main button[aria-haspopup="dialog"]',
  '[data-testid="ai-action-card"] button',
  '[data-testid="ai-action-card"] summary',
  '[data-testid="ai-recipe-card"] button',
  '[data-testid="ai-recipe-card"] a',
].join(', ');

async function openCoach(page: Page, query = '') {
  await page.goto(`/coach?seed=1${query}`);
  await expect(page.locator('#ai-composer')).toBeVisible();
  await expect(page.getByTestId('ai-action-card').first()).toBeVisible();
}
/**
 * Type and send like a phone user who dismisses the keyboard first. (Pixel 7 emulation has a coarse pointer but no real
 * keyboard: a focused field hides the tab bar until blur, so a mouse-style click would move the composer between
 * mousedown and click. The keyboard case itself is tested with a simulated keyboard in the scroll test.)
 */
async function sendMessage(page: Page, text: string) {
  const field = page.locator('#ai-composer');
  await field.fill(text);
  await field.blur();
  await page.getByTestId('ai-send').click();
}
/** Simulate the on-screen keyboard: the page is resized for it (as in mobile-layout.spec.ts). */
async function keyboardResize(page: Page, height: number) {
  await page.setViewportSize({ width: page.viewportSize()!.width, height });
  await page.waitForFunction((h) => window.innerHeight === h, height);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
/** Larger text (as a browser text-size setting would apply it); a resize event lets rem-measured layout re-evaluate. */
async function scaleText(page: Page, pct: number) {
  await page.addStyleTag({ content: `html { font-size: ${pct}% !important; }` });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
const styleOf = (l: Locator) =>
  l.evaluate((e) => {
    const cs = getComputedStyle(e);
    return { radius: cs.borderTopLeftRadius, shadow: cs.boxShadow, bg: cs.backgroundColor, border: cs.borderTopWidth };
  });
/** The ember fill colour of the current theme (from the Send button once it is available). */
const emberOf = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--he-ember').trim() || getComputedStyle(document.documentElement).getPropertyValue('--c-accent').trim());

test('transcript and composer: a quiet transcript, flat user blocks, a square composer, ember only on Send and the primary Apply (EN/IS, light/dark, 360/430)', async ({ page }) => {
  await completeOnboarding(page);
  for (const [lang, theme] of COMBOS) {
    if (lang === 'is' && theme === 'light') await toIcelandic(page);
    for (const width of [360, 430]) {
      await page.setViewportSize({ width, height: 800 });
      await openCoach(page);
      await useTheme(page, theme);
      await expect(page.getByTestId('ai-action-card').first()).toBeVisible();
      const at = `${lang}/${theme}/${width}`;
      const t = S(lang);
      // The person's message: a flat raised block, 2px corners, no tail, no shadow, on the right.
      const mine = page.getByTestId('ai-user-bubble').last();
      const ms = await styleOf(mine);
      expect(ms, at).toMatchObject({ radius: '2px', shadow: 'none' });
      const mineBox = (await mine.boundingBox())!;
      expect(mineBox.x + mineBox.width, at).toBeGreaterThan(width - 40);
      // The coach's reply: text on the canvas (no fill, border or corners).
      const coach = await styleOf(page.getByTestId('ai-message-body').last());
      expect(coach, at).toMatchObject({ bg: 'rgba(0, 0, 0, 0)', radius: '0px', shadow: 'none' });
      // Square composer with a visible 2px boundary; separate + and Send.
      expect(await styleOf(page.locator('#ai-composer')), at).toMatchObject({ radius: '2px', border: '2px' });
      const send = page.getByTestId('ai-send');
      await expect(send).not.toHaveClass(/ember-fill/);
      await page.locator('#ai-composer').fill('How was my week?');
      await expect(send).toHaveClass(/ember-fill/);
      await expect.poll(async () => (await styleOf(send)).bg, { message: at }).not.toBe('rgba(0, 0, 0, 0)');
      await page.locator('#ai-composer').fill('');
      // Ember appears only on Send and on each card's primary Apply; proposal sections are flat (no shadow, square).
      const ember = await page.locator('.ember-fill').evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => (e.closest('[data-testid="ai-action-card"]') ? 'card' : e.getAttribute('data-testid') ?? e.textContent?.trim())));
      expect(ember.every((x) => x === 'card'), `${at} ${ember.join(',')}`).toBe(true);
      for (const card of await page.getByTestId('ai-action-card').all()) {
        expect(await styleOf(card), at).toMatchObject({ radius: '0px', shadow: 'none' });
        await expect(card.locator('.ember-fill')).toHaveCount(1);
      }
      expect(await minTarget(page, CONTROLS), at).toBeGreaterThanOrEqual(48);
      expect(await hitFailures(page, CONTROLS, CHAT_CHROME), at).toEqual([]);
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
      expect(await emberOf(page)).not.toBe('');
      // Plain labels on the composer and the header are as before.
      await expect(page.getByRole('button', { name: t['ai.chat.suggestedQuestions'] })).toBeVisible();
      await expect(page.getByRole('button', { name: t['ai.chat.menu'] })).toBeVisible();
    }
  }
});

test('reading older messages does not jump while a reply streams; Send, Stop and the field stay above the keyboard', async ({ page }) => {
  await completeOnboarding(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openCoach(page, '&slow=1');
  // The keyboard comes up (the page is resized for it): type and tap Send; the field and Send sit inside the visible area.
  const field = page.locator('#ai-composer');
  await field.focus();
  await keyboardResize(page, 480);
  await field.fill('Plan tomorrow');
  const send = page.getByTestId('ai-send');
  for (const l of [field, send]) {
    const b = (await l.boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(480 + 0.5);
  }
  await send.tap();
  await expect(field).toHaveValue('');
  const stop = page.getByRole('button', { name: CLIENT_EN['ai.chat.stopReply'] });
  await expect(stop).toBeVisible();
  const sb = (await stop.boundingBox())!;
  expect(sb.y + sb.height).toBeLessThanOrEqual(480 + 0.5);
  expect(sb.y).toBeGreaterThan(0);
  expect(await hitFailures(page, '[data-testid="ai-composer-region"] button')).toEqual([]);
  // Keyboard down; scroll back to an older message and keep reading while the reply's phase and preview change.
  await field.blur();
  await keyboardResize(page, 844);
  const older = page.getByText('Older question 3:', { exact: false });
  await older.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  const y0 = (await older.boundingBox())!.y;
  await expect(page.getByTestId('ai-status-line')).toBeVisible();
  // The reply keeps streaming now, after the scroll-back: several chunks, each adding lines to the preview below.
  const preview = page.getByTestId('ai-reply-preview');
  const h0 = (await preview.boundingBox())!.height;
  const chunk = ' Keep the first two sets light, then add weight only if the bar speed stays good and your form holds.';
  for (let i = 0; i < 6; i++) {
    await page.evaluate((c) => (window as unknown as { harnessStream: (t: string) => void }).harnessStream(c), chunk);
    await page.waitForTimeout(200);
    expect(Math.abs((await older.boundingBox())!.y - y0), `after chunk ${i + 1}`).toBeLessThanOrEqual(1);
  }
  // The stream really grew while the older message stayed put.
  await expect(preview).toContainText('your form holds. Keep the first');
  expect((await preview.boundingBox())!.height).toBeGreaterThan(h0 + 100);
  // Stop is still reachable (in the composer band, not in the transcript) and works.
  await stop.click();
  await expect(stop).toHaveCount(0);
  expect(Math.abs((await older.boundingBox())!.y - y0)).toBeLessThanOrEqual(1);
});

test('Apply and Undo work the same for the workout, week and meal plan cards; Add and edit stays (EN/IS)', async ({ page }) => {
  await completeOnboarding(page);
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') await toIcelandic(page);
    const t = S(lang);
    await page.setViewportSize({ width: 390, height: 844 });
    await openCoach(page);
    await expect(page.getByRole('button', { name: t['aiCard.mealPlan.addEdit'] })).toBeVisible();
    for (const label of [t['aiCard.week.apply'], t['aiCard.mealPlan.add'], t['aiCard.session.apply']]) {
      const card = page.getByTestId('ai-action-card').filter({ has: page.getByRole('button', { name: label }) });
      await card.getByRole('button', { name: label }).click();
      // Applying today's workout change may open the workout; come back to the conversation.
      if (!/\/coach/.test(page.url())) await openCoach(page);
      const applied = page.getByTestId('ai-action-card').filter({ has: page.getByRole('button', { name: t['aiCard.undo'] }) });
      await expect(applied.first(), `${lang} ${label}`).toBeVisible();
      await applied.first().getByRole('button', { name: t['aiCard.undo'] }).click();
      await expect(page.getByRole('button', { name: label }), `${lang} ${label} after Undo`).toBeVisible();
    }
  }
});

test('sheets: Details, +, channel, Review meals, recipe options and the menu open with a transition, keep 48 px controls and return focus (EN/IS)', async ({ page }) => {
  await completeOnboarding(page);
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') await toIcelandic(page);
    const t = S(lang);
    await page.setViewportSize({ width: 360, height: 780 });
    await openCoach(page);
    const triggers: [string, Locator][] = [
      ['details', page.getByRole('button', { name: t['ai.chat.messageDetails'] }).last()],
      ['plus', page.getByTestId('ai-suggestions-button')],
      ['channel', page.locator('main button[aria-haspopup="dialog"]').first()],
      ['review', page.getByRole('button', { name: t['aiCard.mealPlan.review'] })],
      ['recipe', page.getByRole('button', { name: t['aiCard.recipe.moreOptions'] }).first()],
      ['menu', page.getByRole('button', { name: t['ai.chat.menu'] })],
    ];
    for (const [name, trigger] of triggers) {
      const at = `${lang} ${name}`;
      await trigger.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await trigger.click();
      const sheet = page.locator('dialog.sheet[open]');
      await expect(sheet, at).toHaveCount(1);
      // A real transition runs (slide + fade) and settles fully open.
      const running = await sheet.evaluate((d) => d.getAnimations().map((a) => (a as CSSTransition).transitionProperty).filter(Boolean));
      expect(running.length, `${at} transition`).toBeGreaterThan(0);
      await expect.poll(() => sheet.evaluate((d) => getComputedStyle(d).opacity), { message: at }).toBe('1');
      expect(await styleOf(sheet), at).toMatchObject({ shadow: 'none' });
      expect(await brokenWords(sheet.locator('h2')), at).toEqual([]);
      expect(await minTarget(page, 'dialog.sheet[open] button, dialog.sheet[open] a, dialog.sheet[open] summary'), at).toBeGreaterThanOrEqual(48);
      await sheet.getByRole('button', { name: t['common.close'] }).first().click();
      await expect(page.locator('dialog.sheet[open]'), at).toHaveCount(0);
      await expect(trigger, `${at} focus returns`).toBeFocused();
      await page.waitForTimeout(250); // closing slide-down
    }
    // Sheet → dialog hand-off: menu → Clear history opens its confirmation, which stays open after the menu closes.
    await page.getByRole('button', { name: t['ai.chat.menu'] }).click();
    await page.locator('dialog.sheet[open]').getByRole('button', { name: new RegExp(t['ai.history.clear']) }).click();
    const confirm = page.getByRole('dialog', { name: t['ai.history.clearConfirm.title'] });
    await expect(confirm).toBeVisible();
    await page.waitForTimeout(300);
    await expect(confirm).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
  }
});

test('larger text: the conversation, cards, composer and sheets reflow at 175 % and 200 %, including a short 360×640 phone (EN/IS)', async ({ page }) => {
  await completeOnboarding(page);
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') await toIcelandic(page);
    const t = S(lang);
    for (const [pct, height] of [[175, 780], [200, 780], [200, 640]] as const) {
      await page.setViewportSize({ width: 360, height });
      await openCoach(page);
      await scaleText(page, pct);
      const at = `${lang} 360x${height} @${pct}%`;
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
      expect(await outsideViewport(page, `${CONTROLS}, [data-testid="ai-user-bubble"], [data-testid="ai-message-body"]`), at).toEqual([]);
      expect(await overlaps(page.getByTestId('ai-composer-region'), 'button, textarea'), at).toEqual([]);
      for (const card of await page.getByTestId('ai-action-card').all()) expect(await overlaps(card, 'button, summary, h3'), at).toEqual([]);
      expect(await minTarget(page, CONTROLS), at).toBeGreaterThanOrEqual(48);
      expect(await hitFailures(page, CONTROLS, CHAT_CHROME), at).toEqual([]);
      // The composer stays on screen, above the tab bar, on the short phone too.
      const field = (await page.locator('#ai-composer').boundingBox())!;
      expect(field.y + field.height, at).toBeLessThanOrEqual(height);
      // A sheet at this size: the title wraps between words and the close button stays a 48 px target.
      await page.getByRole('button', { name: t['aiCard.mealPlan.review'] }).click();
      const sheet = page.locator('dialog.sheet[open]');
      await expect(sheet).toHaveCount(1);
      expect(await brokenWords(sheet.locator('h2')), at).toEqual([]);
      expect(await minTarget(page, 'dialog.sheet[open] button'), at).toBeGreaterThanOrEqual(48);
      expect(await outsideViewport(page, 'dialog.sheet[open] button, dialog.sheet[open] h2'), at).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(page.locator('dialog.sheet[open]')).toHaveCount(0);
    }
  }
});

test('a failed send keeps Retry and Edit beside the message, as real 48 px targets, at 100 % and 200 % (EN/IS)', async ({ page }) => {
  await completeOnboarding(page);
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') await toIcelandic(page);
    const t = S(lang);
    for (const pct of [100, 200]) {
      await page.setViewportSize({ width: 360, height: 780 });
      await openCoach(page, '&fail=1');
      if (pct !== 100) await scaleText(page, pct);
      const at = `${lang} @${pct}%`;
      const composer = page.locator('#ai-composer');
      if (await composer.isEnabled() && !(await page.getByRole('button', { name: t['ai.chat.retry'], exact: true }).count())) await sendMessage(page, 'Hello');
      // (Remove is offered when Training sharing blocks a message; that case is covered in tests/unit/aiContextUi.test.tsx.)
      for (const name of [t['ai.chat.retry'], t['ai.chat.edit']]) await expect(page.getByRole('button', { name, exact: true }), at).toBeVisible();
      const failed = page.getByTestId('ai-user-bubble').last();
      expect(await failed.evaluate((e) => getComputedStyle(e).borderTopWidth), at).toBe('2px');
      const sel = ['ai.chat.retry', 'ai.chat.edit'].map((k) => `button:text-is("${t[k as keyof typeof CLIENT_EN]}")`).join(', ');
      expect(await minTarget(page, sel), at).toBeGreaterThanOrEqual(48);
      expect(await hitFailures(page, sel, CHAT_CHROME), at).toEqual([]);
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
    }
    // Edit takes the text back into the composer (and clears the failed message, so the next language starts clean).
    await page.getByRole('button', { name: t['ai.chat.edit'], exact: true }).click();
    await expect(page.locator('#ai-composer')).toHaveValue('Hello');
    await expect(page.getByRole('button', { name: t['ai.chat.retry'], exact: true })).toHaveCount(0);
    await page.locator('#ai-composer').fill('');
  }
});

test('consent and AI settings: neutral marks, one ember action, 48 px disclosure controls, reflow at 200 % (EN/IS)', async ({ page }) => {
  await completeOnboarding(page);
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') await toIcelandic(page);
    for (const pct of [100, 200]) {
      await page.setViewportSize({ width: 360, height: 780 });
      await page.goto('/coach?s=consent');
      const consent = page.locator('section[aria-labelledby="ai-consent-title"]');
      await expect(consent).toBeVisible();
      if (pct !== 100) await scaleText(page, pct);
      const at = `${lang} consent @${pct}%`;
      await expect(consent.locator('.ember-fill')).toHaveCount(1);
      expect(await consent.locator('.text-accent, .bg-accent-soft').count(), at).toBe(0);
      expect(await minTarget(page, 'section[aria-labelledby="ai-consent-title"] summary, section[aria-labelledby="ai-consent-title"] button'), at).toBeGreaterThanOrEqual(48);
      expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
      await page.goto('/coaching/ai/settings');
      await expect(page.locator('h1')).toBeVisible();
      if (pct !== 100) await scaleText(page, pct);
      expect(await noSideScroll(page), `${lang} settings @${pct}%`).toBeLessThanOrEqual(0);
      expect(await minTarget(page, 'main summary, main button'), `${lang} settings @${pct}%`).toBeGreaterThanOrEqual(48);
    }
  }
});

test('short Coach screen: when the header scrolls away, a fixed background-only scrim keeps the conversation out of the status bar (simulated 44 px inset)', async ({ page }) => {
  await completeOnboarding(page);
  await page.setViewportSize({ width: 360, height: 640 });
  await openCoach(page);
  // A notch / translucent status bar: env(safe-area-inset-top) = 44 px (headless has no real inset).
  await page.addStyleTag({ content: '.pt-safe { padding-top: 44px !important; }' });
  await scaleText(page, 200);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const header = page.getByTestId('ai-header');
  const scrim = page.getByTestId('ai-top-scrim');
  await expect(scrim).toHaveCount(1);
  expect(await header.evaluate((e) => getComputedStyle(e).position)).toBe('relative');
  // The inset is applied once: Shell adds no spacer here, and the header's content starts right below the inset.
  await expect(page.getByTestId('shell-top-inset')).toHaveCount(0);
  const top = await header.evaluate((e) => [e.getBoundingClientRect().top, e.firstElementChild!.getBoundingClientRect().top]);
  expect(top).toEqual([0, 44]);
  // The scrim is fixed, 44 px tall (the inset only), opaque in the page background, and takes no taps.
  const s = await scrim.evaluate((e) => {
    const cs = getComputedStyle(e);
    return { pos: cs.position, h: e.getBoundingClientRect().height, top: e.getBoundingClientRect().top, bg: cs.backgroundColor, body: getComputedStyle(document.body).backgroundColor, pe: cs.pointerEvents };
  });
  expect(s).toMatchObject({ pos: 'fixed', h: 44, top: 0, pe: 'none' });
  expect(s.bg).toBe(s.body);
  // Scroll the conversation: the header is gone, and conversation text passing y = 0…44 is under the scrim, not over it.
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect((await header.boundingBox())!.y + (await header.boundingBox())!.height).toBeLessThan(0);
  expect((await scrim.boundingBox())!.y).toBe(0);
  const hits = await page.evaluate(() => {
    const scrim = document.querySelector('[data-testid="ai-top-scrim"]') as HTMLElement;
    scrim.style.pointerEvents = 'auto'; // hit-test what is painted on top
    const out = [2, 22, 42].flatMap((y) => [20, 180, 340].map((x) => document.elementFromPoint(x, y) === scrim));
    scrim.style.pointerEvents = '';
    return out;
  });
  expect(hits.every(Boolean)).toBe(true);
  // Something from the conversation really is behind it (the transcript scrolled under the inset area).
  const under = await page.evaluate(() => [...document.querySelectorAll('main li')].some((li) => { const r = li.getBoundingClientRect(); return r.top < 44 && r.bottom > 0; }));
  expect(under).toBe(true);
  // A tall screen keeps the sticky header (which carries the inset itself) and needs no scrim.
  await page.setViewportSize({ width: 390, height: 844 });
  await scaleText(page, 100);
  await expect(scrim).toHaveCount(0);
  expect(await header.evaluate((e) => getComputedStyle(e).position)).toBe('sticky');
});

test('human-coach thread at 360×640 and 200 %: the field gets its own full-width line; type, attach a photo and Send (EN/IS)', async ({ page }) => {
  await completeOnboarding(page);
  // A 2×2 PNG for the photo picker.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8DwnwEIGBmhDBgDAD0aA/1yPOKpAAAAAElFTkSuQmCC', 'base64');
  for (const lang of ['en', 'is'] as const) {
    if (lang === 'is') await toIcelandic(page);
    const t = S(lang);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/coaching/messages/rel-1?seed=1');
    const field = page.getByRole('textbox', { name: t['coaching.messages.message_x'].replace('{{name}}', 'Anna Coach') });
    await expect(field).toBeVisible();
    await scaleText(page, 200);
    const at = `${lang} 360x640 @200%`;
    const row = page.getByTestId('thread-composer-row');
    const photo = row.getByRole('button', { name: t['coaching.messages.add_photos'] });
    const send = row.getByRole('button', { name: t['coaching.messages.send_message'] });
    // The field has the whole row to itself; the photo and Send buttons sit together on the line below it.
    const [rb, fb, pb, sb] = await Promise.all([row, field, photo, send].map(async (l) => (await l.boundingBox())!));
    expect(fb.width, at).toBeGreaterThanOrEqual(rb.width - 1);
    expect(pb.y, at).toBeGreaterThanOrEqual(fb.y + fb.height - 1);
    expect(Math.abs(sb.y - pb.y), at).toBeLessThanOrEqual(1);
    expect(sb.x + sb.width, at).toBeGreaterThanOrEqual(rb.x + rb.width - 1);
    // Typing: a sentence wraps at a readable measure (10+ characters a line at 32 px; the one-row layout gave about two).
    const text = lang === 'en' ? 'Squats felt heavy today. Should I drop the weight next week?' : 'Hnébeygjurnar voru þungar í dag. Á ég að létta í næstu viku?';
    await field.fill(text);
    const lines = await field.evaluate((e) => {
      const cs = getComputedStyle(e);
      return Math.round((e.scrollHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / parseFloat(cs.lineHeight));
    });
    expect(lines, at).toBeLessThanOrEqual(Math.ceil(text.length / 10));
    // Attach a photo: the preview and its remove button appear above the field; nothing overlaps or scrolls sideways.
    await page.locator('form input[type="file"]').setInputFiles({ name: 'squat.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByTestId('remove-photo')).toHaveCount(1);
    expect(await minTarget(page, 'form button'), at).toBeGreaterThanOrEqual(44);
    expect(await overlaps(page.locator('form'), 'button, textarea'), at).toEqual([]);
    expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
    expect(await outsideViewport(page, 'form button, form textarea'), at).toEqual([]);
    expect(await hitFailures(page, '[data-testid="thread-composer-row"] button, [data-testid="remove-photo"]'), at).toEqual([]);
    // Remove photo really removes it (by its accessible name, as a user would), then attaching again brings it back.
    await page.getByRole('button', { name: t['coaching.messages.remove_photo_x'].replace('{{n}}', '1') }).click();
    await expect(page.getByTestId('remove-photo')).toHaveCount(0);
    await expect(page.getByRole('img', { name: t['coaching.messages.photo_x_to_send'].replace('{{n}}', '1') })).toHaveCount(0);
    expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
    await page.locator('form input[type="file"]').setInputFiles({ name: 'squat-2.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByTestId('remove-photo')).toHaveCount(1);
    // Send (keyboard dismissed first, as in sendMessage above): the message joins the thread and the composer clears.
    await field.blur();
    await expect(send).toBeEnabled();
    await send.click();
    await expect(field).toHaveValue('');
    await expect(page.getByTestId('remove-photo')).toHaveCount(0);
    await expect(page.getByText(text)).toBeVisible();
  }
});

test('tab bar at 200 % in Icelandic: 0.75rem labels (24 px) wrap between words; four tabs fit whole words, five break only at marked points', async ({ page }) => {
  await completeOnboarding(page);
  await toIcelandic(page);
  const nav = page.getByTestId('tab-bar');
  const check = async (count: number, pct: number) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await openCoach(page);
    if (pct !== 100) await scaleText(page, pct);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const at = `${count} tabs @${pct}%`;
    const labels = nav.getByTestId('tab-label');
    await expect(labels, at).toHaveCount(count);
    const rows = await nav.locator('li').evaluateAll((lis) =>
      lis.map((li) => {
        const a = li.querySelector('a')!;
        const label = li.querySelector('[data-testid="tab-label"]')!;
        const r = li.getBoundingClientRect();
        const l = label.getBoundingClientRect();
        return { text: label.textContent!, fs: parseFloat(getComputedStyle(a).fontSize), li: [r.left, r.right], label: [l.left, l.right], h: a.getBoundingClientRect().height, w: r.width };
      }),
    );
    for (const r of rows) {
      expect(r.fs, `${at} ${r.text}`).toBe(12 * (pct / 100)); // no cap: 200 % text gives 24 px labels
      expect(r.label[0], `${at} ${r.text}`).toBeGreaterThanOrEqual(r.li[0] - 0.5); // the label stays inside its tab
      expect(r.label[1], `${at} ${r.text}`).toBeLessThanOrEqual(r.li[1] + 0.5);
      expect(r.h, `${at} ${r.text}`).toBeGreaterThanOrEqual(56);
    }
    expect(rows.at(-1)!.li[1], at).toBeLessThanOrEqual(360.5);
    expect(await noSideScroll(page), at).toBeLessThanOrEqual(0);
    // Breaks: between words; inside a word only at a marked compound/syllable point (shown with a hyphen).
    const broken = (await Promise.all((await labels.all()).map((l) => brokenWords(l)))).flat();
    // Lines: two at most.
    for (const l of await labels.all()) {
      const lines = await l.evaluate((e) => Math.round((e.getBoundingClientRect().height - parseFloat(getComputedStyle(e).paddingBottom)) / parseFloat(getComputedStyle(e).lineHeight)));
      expect(lines, `${at} ${await l.textContent()}`).toBeLessThanOrEqual(2);
    }
    // The page's bottom padding follows the bar's real (taller) height.
    const tabbar = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--chrome-tabbar')));
    expect(Math.abs(tabbar - (await nav.boundingBox())!.height), at).toBeLessThanOrEqual(1);
    return { broken, rows, tight: await nav.locator('ul').getAttribute('data-tight') };
  };
  // Four tabs (the shipped bar): every word whole, no break marks in use, equal shares at 100 %.
  const four100 = await check(4, 100);
  expect(four100.broken).toEqual([]);
  expect(new Set(four100.rows.map((r) => Math.round(r.w))).size).toBe(1);
  const four = await check(4, 200);
  expect(four.broken).toEqual([]);
  expect(four.tight).toBeNull();
  expect(four.rows.map((r) => r.text)).toEqual(['Í dag', 'Æfingar', 'Þjálfari', 'Framfarir']);
  // Five tabs (with the Feed tab): still whole words at 100 %; at 200 % long words break only at their marked points.
  await page.evaluate(() => localStorage.setItem('harness.flags', JSON.stringify({ socialFeed: true })));
  const five100 = await check(5, 100);
  expect(five100.broken).toEqual([]);
  expect(five100.tight).toBeNull();
  const five = await check(5, 200);
  expect(five.tight).toBe('true');
  for (const w of five.broken) expect(w, 'a word may only break at a soft hyphen').toContain('­');
  await page.evaluate(() => localStorage.removeItem('harness.flags'));
});
