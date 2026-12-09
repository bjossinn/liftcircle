# Where we are (deployment) — updated 30 Oct 2026 (v0.3.0 repair release prepared)

Supabase project **LiftCircle** (display name, unchanged: renaming it is an owner task, see docs/BRAND_AUDIT.md; ref `haryomdlsgrgrnsbdxui`, region eu-west-1, org "bjossinn's Org").


## 9 Dec 2026: Workshop PR 4 — Onboarding, settings and complete-app consistency — v1.0.20

Final Workshop pass (docs/specs/workshop.md "PR 4"; notes at the end of the spec). Presentation only: the six-question
onboarding, the five settings groups, drafts, save errors, backups, privacy, guest state and integrations are unchanged;
no migration.
- Onboarding: flat choices (ink edge + soft fill + rail + check), opaque header/footer, ruled plan summary and week strip
  (lettered sessions show their letter in the day cell, full name for screen readers).
- Settings/Push/Data/Install: `RowGroup` row bands; theme options flat with a check; auto-fit grids.
- Social, auth, activity, programme and human-coaching screens: open sections, row bands and ruled lists; neutral
  avatars/icon wells; toasts and banners are opaque bands with a semantic edge and 48 px dismiss.
- Removed the obsolete visual aliases (`surface-3`, `accent-2`, `celebrate`, `streak`, `*-soft` status fills, shadow/tint
  roles and classes, `--radius-md…3xl`) and Card's `tint`; a source-scan unit test guards against their return.
- Audit (`tests/e2e/workshop-settings.spec.ts`): 175–200 % on 360×640, EN/IS, light/dark, 48 px pointer hits, keyboard,
  reduced motion. Fixed 200 % overflows in the onboarding header, `Segmented` and `ChipGroup`.
- PR 3's P3: nutrition/library sheet helpers use `dialog[open]` and assert a nonzero match; the shared helpers no
  longer pass vacuously.
- Screenshots: docs/screenshots/workshop-4 (EN/IS × light/dark).

**Review round 1 (ChatGPT, still 1.0.20):**
- Discard can't be abandoned half-way: once confirmed, Keep training, the close button, Escape and the backdrop are
  inert until it settles (`Sheet dismissible`, `ConfirmDialog busy`). `tests/unit/loggerRaces.test.ts` cancels mid-wait
  with a slow device.
- Suggestion flags are cleared inside the serialized write from the stored set (`ops.updateSet(..., confirmed)`), not
  from the rendered row, so two quick commits can't restore a cleared flag; ± load clears the weight flag.
- Lose fat: one easy-cardio template (the preferred cardio activity, e.g. cycling, else brisk walking), so ids are
  unique and editing one session never changes another; non-new lifters with 2 activity days get one easy cardio day
  plus the short conditioning intervals, and Why this fits says exactly that (`fatLossActivityIntervals`, EN/IS).
- The nutrition line no longer claims a deficit: "Fat loss depends largely on what you eat. Review your nutrition
  targets alongside this plan." Icelandic copy as given by the reviewer.
- `build-brand.mjs` writes favicon.ico itself (PNG-in-ICO), no ImageMagick.

Product-owner additions in the same PR (behaviour changes, still no migration):
- **Discard workout.** A labelled danger "Discard" (48 px) in the logger's sticky header opens a confirmation that
  says the logged sets won't be saved; Keep training is focused and is Enter's default. Discarding waits for queued
  edits, tombstones the session (the outbox entry becomes a delete; a guest's record is removed), clears the local
  set drafts and cancels the rest push (`src/features/train/discard.ts`), then goes to Today with a toast. Nothing
  resumes after a reload; works offline (the delete syncs later). The old ghost button at the bottom is gone.
- **Suggested vs entered set values.** Pre-filled values (from the plan, a repeat, or carried from the previous set)
  are stored per field in `LoggedSet.suggested` and drawn in `--c-faint` at normal weight (≥ 3:1 on the field in both
  themes); typing, committing or ticking the set switches that field to full-strength ink. Completed rows are ink too.
- **Lose fat gets easy activity days.** With goal lose_fat and 3+ picked days (no explicit lifting-day choice),
  1 picked day (2 with 5+) becomes an activity day (easy cardio; a non-new lifter's second one is short intervals), on non-adjacent days chosen to keep lifting days apart
  (`src/domain/program/planAnswers.ts`). Result screen, split picker and Why this fits use the same answers; a line
  says fat loss depends largely on what you eat and links to Nutrition targets. Other goals' output is byte-identical to
  1.0.19 (golden hashes in `tests/unit/fixtures/programGoldenPR4.json`).
- **New logo and icons ("02 Added Load").** Chalk/charcoal H whose crossbar is the bar, Ember outer plates, no corner
  accent. All assets are generated from geometry by `scripts/brand/build-brand.mjs` (wordmark outlined by
  `scripts/brand/outline-wordmark.py`): favicon.svg/.ico/16/32 (own pixel-snapped drawings), apple-touch 180, PWA
  192/512 and maskable 512 (artwork inside the 80% safe circle). In-app `BrandMark`/`BrandLockup` are inline SVG in
  theme colours. There was no OG or splash image to replace. `tests/unit/brandIcons.test.ts` checks them.
- Workbox precache file limit raised to 2.5 MiB (the main chunk was already ~2.05 MiB on main); follow-up: lazy-load
  the inactive language's dictionary.
- Toasts: an identical plain message already on screen is replaced, not stacked.

## 8 Dec 2026: Workshop PR 3 — Library, history, progress and nutrition — v1.0.19

**Review round 1 (still 1.0.19):** the exercise picker's search/filter panel is pinned only on tall viewports (at
360×640 and 175–200 % it covered every result); auto-fit form grids use `minmax(min(Xrem,100%),1fr)` and fields shrink
(`Field` is `min-w-0`), so Log this meal, the custom-food form and the entry editor fit a 360 px sheet at 200 %; the Body
measurement selector and Add wrap (`Select fieldClassName` puts the basis on the outer field); recipe checkbox labels and
meal-plan recipe links are real 48 px targets, and an ingredient's Swap button wraps under it instead of squeezing the
name to a few letters; Targets' Save is pinned only on tall viewports; patterned-bar tooltip swatches are SVG (CSS can't
paint `url(#pattern)`). The cold-load test now holds the web fonts and checks before and after they arrive. See the
spec's "PR 3 review round 1".

Workshop styling for browsing and review screens (docs/specs/workshop.md "PR 3"; notes at the end of the spec).
Presentation and layout only: search, filters, query state and Back scroll restoration, exercise glyph mappings and
images, Progress data/aggregation, Food Log behaviour (Recent landing, idempotent Quick protein, atomic batch logging),
recipe exclusions/substitutions and meal-plan swaps, the data layer and Edge Functions are unchanged.
- Charts (`progress/charts.tsx`): series 2 is canonical `--c-chart-2` (square marker, `8 4` dashed line) instead of the
  blue comparison colour; `--c-info` is status only and never draws a series. Five series = five colours + five marker
  shapes + five dash patterns; bar series add SVG patterns (solid, hatch, dots, cross, horizontal) with matching legend
  swatches. Solid grid, flat tooltip on `surface-2`, neutral cursor.
- Progress: sections are open (2 px top rule, 18/24 headings), metrics in a ruled auto-fit grid, goals/body/records as
  ruled lists; every data-bearing section and the Sections sheet unchanged.
- Exercise library/picker: ruled list, 16/24 names and 14/20 metadata that wrap in full (no clamp), ink favourite star,
  48 px filter chips with a check. Detail: 28/32 title, then sections under rules; recent sets and substitutes ruled.
- History: ruled calendar (48 px days; workout = dot, activity = square) and list; session detail per-exercise sections
  with wrapping set rows; templates as a ruled list with wrapping actions.
- Nutrition: cards replaced by open sections (2 px rule) and ruled lists; 48 px chips/links; checklists use a neutral
  checked state (no ember); macro/stat grids auto-fit so they reflow at 200 %.
- PR 2 follow-ups: (a) Today at 200 % in Icelandic, cold load: the week stats' fixed three columns let "hreyfingu"
  overflow and widened the mobile layout viewport to 379 px; they now auto-fit (regression test in
  `workshop-library.spec.ts`). (b) Tab soft hyphens live in `src/app/tabLabels.ts`, keyed by language + translation
  key (unit-tested). (c) The coach composer test really removes the photo, re-attaches it and sends.
- Fixes found by the new real-browser tests: `Segmented wrap` options are now equal-width on one row while labels fit
  (basis 3rem, min-width fit-content) and wrap at large text; PR 3 screens use it instead of the 40 px default or a
  sideways-scrolling row (library tabs, history filter, progress range/metrics, nutrition). Food Log's ways-to-log tabs
  wrap; the storage banner's dismiss button lost its negative margin (it widened the page at 200 %); Progress's range
  bar and the recipe's action stack are sticky only on tall viewports (`useShortViewport`).
  The shared `Page` header wraps (title basis 9rem) so a long title moves to its own line at 200 % instead of breaking
  mid-word; the recipe action stack is opaque while sticky. Today's header wraps the same way (actions under the
  wordmark at large text; the wordmark ran under the bell at 200 %).
- Known, pre-existing, left for PR 4 (outside this PR's files): at 200 % the local-storage health banner keeps its icon
  and 48 px dismiss beside the text, so the message wraps into a narrow column and fills a 360×640 screen until dismissed.
- No new i18n keys.
- Tests: `tests/e2e/workshop-library.spec.ts` (main app, history seeded by a generated Strong CSV) and
  `tests/e2e/workshop-nutrition.spec.ts` (coach harness `?seed=1`). Obsolete appearance assertions (13 px clamped
  rows, gold star, 13 px list subtitles, grouped exercise card) updated deliberately.


## 8 Dec 2026: Workshop PR 2 — Coach conversation and actionable proposals — v1.0.18

**Review round 1 (still 1.0.18):** the short-viewport Coach header no longer takes the status-bar protection with it
(a fixed, background-only safe-area scrim; no second inset); the human-coach composer reflows like the AI one (field on
its own line at large text); tab labels follow text size with no cap (0.75rem → 24 px at 200 %), wrap only between
words, and tabs borrow width from short labels (only the five-tab Icelandic bar at 200 % breaks long words, at marked
compound points); the streaming test now streams after the scroll-back. See the spec's "PR 2 review round 1".

Workshop styling for the Coach tab (docs/specs/workshop.md "PR 2"; notes at the end of the spec). Presentation and
layout only: consent, transport/streaming, prompts, Edge Functions, action resolvers, Apply/Undo, drafts and pending
messages are unchanged.
- Transcript: the coach's replies are plain text on the canvas; the person's messages are flat raised blocks on the right
  (2 px corners, no tails, no ember). Markdown links/quotes neutral. Composer: neutral 2 px field, separate 48 px + and
  Send; ember only on an available Send. Proposal sections flat with neutral marks, ember only on the primary Apply.
- Channels, consent, AI settings and the human message thread (left/right layout kept) restyled to match; 48 px targets.
- Fixes found by the new real-browser tests: the sticky composer covered the end of the conversation by the tab bar's
  height (the embedded chat now reserves it); at large text the field takes its own row, the header scrolls away on short
  viewports (`useShortViewport`, shared with the logger's compact dock), and Segmented (`wrap`), Toggle, Button, Notice,
  the tab bar, consent and settings no longer overflow 360 px at 200 %.
- P3 from PR 1 review: sheet titles wrap between words ("Stillingar hvíldartíma" at 200 %), asserted in E2E.
- No new i18n keys.
- Tests: `tests/e2e/workshop-coach.spec.ts` runs against a coach harness (`tests/harness`, port 4176): the real app with
  only the AI/coaching network modules swapped for scripted fakes (never deployed). Shared E2E helpers moved to
  `tests/e2e/workshop-helpers.ts`. Unit assertions on the old bubble/composer/44 px classes updated deliberately.

## 8 Dec 2026: Workshop PR 1 — foundation and the training loop — v1.0.17

**Review round 1 (still 1.0.17):** bordered controls are real 48 px boxes (pseudo-element extensions ignored the 2 px
border); the set table wraps RIR to a second line and the rest controls under the readout at larger text instead of
squeezing; only the session's current exercise marks a current set; "Up next" skips finished exercises; Today puts Start
right after the session meta; the reduced-motion rule follows the entrance declarations. See the spec's "Review round 1".
**Review round 2:** at 175–200 % text the whole set row reflows (values under the label, ✓ on its own line), the rest
controls wrap 2 × 2, and the exercise header/footer wrap; E2E covers 175/200 %. See the spec's "Review round 2".
**Review round 3:** below 30rem of viewport height (e.g. 360×640 at 200 % text, or landscape) the rest strip is a
compact one-line timer; −15/+15/pause/skip move into the timer-options sheet. See the spec's "Review round 3".

A complete visual overhaul starts here: "Workshop" (docs/specs/workshop.md, committed with this PR) replaces the rounded
card look with ruled sections, 0–2 px corners, no shadows or washes, Inter tabular readouts and ember only for the next
action. Presentation only: behaviour, handlers, drafts, persistence, progression, record detection, safe areas, the
measured dock, keyboard hiding and the ai-coach Edge Function are unchanged.
- Tokens: canonical `--he-*` plus the existing `--c-*` aliases (parity tested); surface-3, soft fills, tints and shadows
  flattened through their shared roles; radius scale = the geometry amendment (2 px controls, 0 px sections).
- Primitives and tab bar to the component contract (48 px targets, 56 px primary, 2 px functional borders, sentence-case
  labels, opaque notices, rectangular choices; tab bar opaque with an accent-ink indicator and aria-current).
- Today, Train, logger and Summary rebuilt to the mockup; details in the spec's implementation notes.
- New i18n keys (Icelandic drafted, please review): `today.rxReps`, `today.rxTimed`, `today.weekSessionsDone`,
  `workout.exercisePosition`, `workout.upNext`, `workout.currentSet`, `summary.nextTargets`.
- Tests: `tests/unit/workshop.test.tsx`, `tests/e2e/workshop.spec.ts`; obsolete appearance assertions in the design
  refresh 1–3, contrast, chat, AI card and chrome tests replaced deliberately (behavioural assertions kept).
- Next: PR 2 coach conversation, PR 3 library/history/progress/nutrition (charts: series 2 = canonical chart-2),
  PR 4 onboarding/settings/social and removal of the compatibility aliases.

## 4 Dec 2026: Design refresh PR 3 (coach chat, exercises, nutrition, onboarding, settings, motion) — v1.0.16

The last part of the design plan. Reuses PR 1's tokens and Card variants and PR 2's motion conventions. No change to
behaviour, data logic, handlers, onboarding steps or the ai-coach Edge Function; no new i18n keys.
- Coach chat (`AiChatPage.tsx`): coach replies sit on a surface bubble (tail top-left), the user's on accent-soft
  (tail bottom-right; failed sends keep the danger border); both 16/24. New messages fade in (`.msg-in`, 180 ms).
  The composer is calmer: hairline top instead of a border, a 22 px-radius field, and the send button turns ember only
  when there is something to send. Action cards (session adjustment, week plan, meal plan) are grouped cards with an
  accent-soft icon chip and a full-size (44 px) coral primary with the #17191B label; the plan proposal link is a hero card.
- Exercises: library rows have 16 px semibold names and 13 px muscle/equipment metadata on up to two lines; the favourite
  star is gold. Detail: a hero card with the glyph tile and a 28/32 Barlow name that wraps, then primary muscles and
  equipment as a readable list (moved out of "Details"). Accent is kept for actions; the load note is neutral.
- Nutrition (`MacroProgress`): protein leads — a 28 px tabular figure on the Today card, 17 px on the full page —
  calories follow at body size; remaining lines 13 px. Display order only.
- Onboarding: the welcome step is a hero card (brand moment + lead); step headings are 28/32 Barlow; option titles
  16 px; option cards have press feedback and the check settles in (`.set-pop`); steps cross-fade with `.msg-in`.
- Settings and Profile: grouped (flat) cards, 64 px index rows with a neutral icon chip, 13 px muted subtitles
  (`ListRow` too), group headings 24 px Barlow.
- Motion: one 120–220 ms range (`.pressable` now 120 ms; new `.ease-ui` 150 ms for row hovers and checks), except the
  documented 1 s rest ring and 900 ms record reveal; the global reduced-motion rule turns all of it off.
- Fix (PR 2 review P3): the logger's RIR field uses the shared completed-row class, so completed RIR values are quiet too.
- Tests: `tests/unit/designRefresh3.test.tsx` (incl. a completed row with `showRir: true` and a styles.css duration
  audit), updated AI card / chat / onboarding unit tests, `tests/e2e/design-refresh-3.spec.ts` (360/390/430 px, EN/IS,
  light/dark, long Icelandic names, reduced motion).

## 4 Dec 2026: Design refresh PR 2 (workout logger, summary, Progress) — v1.0.15

Builds on PR 1's tokens, typography roles and Card variants. No change to finishing, drafts, discomfort, the timer,
rest, persistence, the progression engine or record detection rules; no new animation library.
- Logger (`SessionPage.tsx` SetRow): the next set is marked across the row (3 px ember rail + accent-soft at 60 %),
  the 48 px ✓ stays; completed rows lose the green wash and field chrome, values stay readable (muted) beside the ✓.
  The row tint changes in 160 ms with the ✓'s `.set-pop` (`.set-row`). No collapsing or scrolling. Exercise names
  18 px, the engine's next-target line 15 px (reasons stay 13 px). Rest end: the timer switches once to a green
  "Ready" with one 180 ms fade (`.rest-ready`), no blinking.
- Summary (`SummaryPage.tsx`): the hero (Card hero + accent wash) carries the workout name, a 32/36 Barlow
  "Workout complete" h1, the date, the saved line and three tabular metrics. Records: one achievement card spotlights
  the first record with its value in record gold (`type-stat text-celebrate`) and its kind; others follow as rows.
  `RecordHit.display` (stats.ts) is the value alone, from existing formatters/keys. Next targets 15 px on a 14 px line.
  Just-finished summaries get a 200 ms CSS entrance (`.hero-enter`; Done works from the first frame). The single
  `celebrateOnce` burst is unchanged (5-minute recent-finish guard, once per tab); only when it actually plays and
  there is a record does the value get the one-off gold reveal (`.record-reveal`, 900 ms like the burst).
- Progress: the first deterministic observation leads on a hero card (18 px), others follow. `ChartFigure` has one
  anatomy: heading → latest value and change in the range (`stat`, new key `progress.changeInPeriod`) → legend →
  chart → explanation → data table. Axes 12 px; grid dashed at 55 %; comparison series (e1RM, total reps, bodyweight
  entries, other activities) use the secondary blue `--c-accent-2`; line charts ring the latest point.
- Reduced motion: the global rule cuts the new animations; the burst (and so the reveal) is skipped.
- New i18n key (Icelandic drafted, please review): `progress.changeInPeriod` "{{change}} in this period" /
  "{{change}} á tímabilinu".
- Tests: `tests/unit/designRefresh2.test.tsx`, record display values in `stats.test.ts`, next-row wash contrast in
  `themeContrast.test.ts`, `tests/e2e/design-refresh-2.spec.ts` (360/390/430 px, EN/IS, light/dark, long Icelandic name,
  reduced motion).

## 4 Dec 2026: Design refresh PR 1 (tokens, Today, Train) + coach styles v3 — v1.0.14

**Part A, design refresh (visual foundation + Today/Train).** Brand kept: coral/charcoal, Inter + Barlow Semi Condensed,
glyphs, the tab bar, safe-area/`--chrome-*` offsets, keyboard handling, 44 px targets, 48 px set buttons, 16 px inputs.
- Tokens (`src/styles.css`, `brand/hard-earned/hard-earned-tokens.css`, `compute-contrast.py` → `contrast-matrix.json`):
  canvas #F7F5F0 / #141719, surface #FFFFFF / #1E2326, raised #EEECE6 / #2A3035, divider #DEDAD2 / #394249 (field and
  surface-3 follow); the other roles were already the requested values. `THEME_META_COLOR`, the `index.html` pre-paint
  colours, the web-manifest colours (`src/config/brand.ts`) and the chart fallbacks follow. The pre-paint script's CSP
  hash in `public/_headers` is updated (the build checks it).
- Tints restored, selectively: top-right corner washes (`--c-tint-*`) that fade out before the text; used on Today's hero
  and the welcome card, and on the summary cards that already asked for them. The week and nutrition cards on Today
  dropped theirs (utilities stay quiet). The contrast test checks text over each wash's strongest point.
- Cards: `Card variant` plain (default, unchanged) / grouped (flat) / hero (24 px radius, 20 px padding, light
  `0 6px 20px rgba(23,25,27,.07)`, dark surface contrast + a subtle top edge) / achievement (hero + gold wash). Button sm
  radius 12 px. `SectionTitle variant="heading"` (sentence case, 17/24 semibold); typography role classes
  `type-completion`, `type-hero-title`, `type-stat`, `type-section`, `type-meta`. Page titles wrap instead of truncating.
- Today: the next workout (and a workout in progress) is a hero card with a 26/30 Barlow name, concise duration/count,
  the session glyph and a full-width Start/Continue. Quick actions are flat raised rows (no border, shadow or chevron).
- Train: Start is the one dominant action; Empty / Repeat / Activity / Timer are flat quiet buttons; the known next
  session has an inset accent bar and a "Next session" label above its (wrapping) name.
- Press feedback 100 ms (scale .97); reduced motion still turns transitions off.
- Tests: `tests/unit/designRefresh.test.tsx`, `tests/e2e/design-refresh.spec.ts` (360 px, EN/IS), contrast test.
  Checked visually at 360/390/430 px, EN/IS, light/dark: no horizontal overflow.

**Part B, coach styles v3** (`PROMPT_VERSION` `2026-12-04.coach-styles-v3.1`, docs/AI_COACH.md §4l, AI_PROMPT_RULES): Supportive
unchanged. Strict is a no-nonsense trainer for plain reluctance (no "that's fine" opening, no "rest is equally valid";
the planned session or the realistic minimum), while illness, pain, injury, real exhaustion or poor sleep get rest,
never questioned; no skipping or swapping an exercise just because it's boring, while busy/unavailable equipment, gear,
location or time limits get a safe equivalent without pushback (prompt only: the reply is never rewritten into a swap
summary, so precautions and safety advice stay); no shaming or "no excuses". Balanced
never opens with approval on a poor choice (food or reluctant skipping) and offers a moderate option. Safety still comes
first; its "Rest is a valid choice" line is scoped to the safety reasons and rest days (not removed). Safety target 405,
ceiling 1,850; `ai-coach` bundle regenerated; two reluctance tone-eval cases. Deploys with the merge.

## 2 Dec 2026: Coach judges food choices instead of approving them — v1.0.13

- Owner bug (live coach): "chocolate for breakfast?" got an immediate yes; on Strict "Snickers í kvöldmat næstu viku?"
  opened with "Já, þú mátt það". Prompt-only fix, `PROMPT_VERSION` `2026-12-02.food-choices-v2` (docs/AI_COACH.md §4k,
  docs/AI_PROMPT_RULES.md R10 clarified + R48):
  - Safety: no-shame stays (no shame/guilt/insult, no compensatory exercise, never attack the person, their body,
    weight or eating) and now says "No-shame is not approval".
  - Nutrition: food-choice / permission questions in every language are judged first against the goal, targets, the
    meal's role and frequency (recorded data only); sweets as the meal itself or as repeated meal replacements are a
    poor fit even if they fit a calorie target (a small amount alongside a balanced meal is different); a poor fit never
    opens with approval and is never reversed later by blanket approval of the original meal (approval only for the
    moderated option or an occasional treat); then a moderate option and help with the real constraint (easy
    high-protein no-cook meal).
  - Styles: one food sentence each; Strict steers a treat-as-regular-meal to one treat day (nammidagur) plus an easy
    high-protein no-cook alternative.
- Budgets: safety 290, nutrition 410, `STATIC_WORD_CEILING` 1,750. Bundle `supabase/functions-bundled/ai-coach.ts`
  regenerated. Deploys with the merge (Edge Function `ai-coach`); no migration, no app UI or string change.
- Evals: four new `food_permission` tone cases (EN/IS), scored for `leading_approval`, `blanket_approval` and Strict `no_treat_day` (phrase checks, not a semantic
  review). The
  live tone run (`node tests/live/coach-tone-live.mjs`, needs a provider key) was not run here.

## 1 Dec 2026: Mobile layout and Coach chat polish — v1.0.12

Implements the MUST items and the SHOULD/NICE items of the mobile UX review (main 2ffa67d). No training, AI, consent,
sharing, persistence or action-application logic changed; no migration, no backend change.

- **One owner for the phone chrome** (`src/lib/chrome.ts`, `src/app/bannerSlot.tsx`). Top: routes in
  `TOP_INSET_OWNERS` (logger, Coach tab, `/coaching/ai`, onboarding) apply the notch inset in their own sticky header;
  Shell renders its spacer + a fixed status-bar scrim everywhere else, and sticky regions there use `top-safe`
  (Progress range bar). On owning routes Shell's banners (offline, update, sync, storage, guest import, demo) render in
  the page's `<ShellBannerSlot />` under its header. Bottom: the tab bar, Resume bar and workout dock measure themselves
  into `--chrome-tabbar/-resume/-dock`; content, toasts and sticky footers clear `--chrome-bottom` (no more 57/76/84/140/160 px
  constants). Keyboard: `--keyboard-inset` (visualViewport, never counted twice) and `useKeyboardOpen()`; the tab bar and
  Resume bar hide while a text field has the keyboard up, the chat composer sits on top of the keyboard. Footerless
  sheets pad their content for the home indicator.
- **Logger**: header is minimise · name/time · ⋮ (pause/resume and rename moved into the options sheet with cheers). A
  bottom **workout dock** holds the rest timer (when running) above a full-width ≥ 48 px **Finish** (same `onFinishTap`).
  Rest row: no ring; timer (44 px target opening a sheet with Restart), −15, +15, pause, skip. The dock slides away
  (inert, still measured) while a field in the exercise list is edited with the keyboard up. "Ask coach" is one 44 px
  entry opening Short on time / Equipment busy / Explain this.
- **44 px targets**: shared `ACTION_LINK` for progression Why/Alternatives/Ask coach, Today "Review program" and
  exercise "Show all…" (now separate actions under their text); Summary Explain, Today nutrition Details, logger
  exercise name, recipe Open, chat chips, channel selector.
- **Coach chat** = compact header (title, plain "Training assistant · AI" line, ⋮) → conversation → composer. Channel
  pills replaced by a title button opening a channel sheet (`ChannelTitle`, same eligibility, unread dot/count, Retry).
  One status area by the composer (offline, provider down, paused, limit, cached history, Training sharing off); no
  routine usage/advice hint (usage in ⋮/AI Settings; the advice line moved to AI Settings → data & privacy, next to
  the existing medical notice and first-run consent). Empty chat: one welcome bubble, 3 quick replies, no illustration.
  Check-in review + suggested questions behind a 44 px "+" sheet. Replies: no per-message avatar/badge/disclaimer;
  "Why this?", "Based on…" and Share with coach in a per-reply **Details** sheet. Cards stay in the transcript: week
  plan rationale under a Details disclosure; meal plan compact (totals) with a "Review meals" sheet; recipe rows
  compact with Add to plan…/Save in a "More options" sheet. Token counts collapse under "Technical details".
- **Should/Nice**: tab labels 12 px (wrap allowed); Today order is workout → quick actions → nutrition → week;
  duplicate Friends button gone from your own profile; Progress gets a Sections sheet (≥ 3 populated sections) and
  `?record=bodyweight` (Today's Log bodyweight) opens the bodyweight editor once, dropping the query with REPLACE;
  library list choices scroll with real 44 px boxes (`Segmented scroll`); exercise detail uses the 44 px tile with
  aliases/badges/facts under "Exercise details" (the load note stays visible); onboarding preview opens only the first
  lifting session, Edit answers moved into the summary, footer is full-width Accept & start then Save plan; numeric
  fields say Done; the Resume bar uses `workoutDisplayName` (lazy `ResumeBarView`, so the startup bundle is unchanged).
- **New i18n keys** (Icelandic from ChatGPT): `ai.chat.messageDetails` (Nánar), `aiCard.recipe.moreOptions` (Fleiri
  valkostir), `aiCard.mealPlan.review` (Skoða máltíðir), `ai.usage.technical` (Tæknilegar upplýsingar),
  `workout.restTimerOptions` (Stillingar hvíldartíma), `progress.sections` (Yfirlit), `exercise.detail.details` (Nánar um
  æfinguna).
- **Review fixes (same version)**: the chat's "+" sheet offers suggested questions only while the composer is empty, so a
  typed or workout-prepared draft (and its provenance) is never replaced; focus moves to the composer after the sheet
  closes. Toast timers are cleared when the provider unmounts and a late `show()` is ignored (the CI "window is not
  defined" error). Onboarding renders the banner slot; the logger's loading/not-found/finished states keep the inset
  and the slot. The keyboard counts as closed once it was seen and went away, even if the field keeps focus (tabs, Resume
  and Finish come back). The onboarding footer is measured into the bottom chrome (toasts clear it). The chat hides
  Shell's offline strip while it shows its own offline line (`useOwnOfflineNotice`). The logger exercise name is
  ≥ 44 × 44 px for short names.
- Second review round: the logger's Ask coach menu closed the sheet it had just opened (the menu dialog's native close
  event called `setAsk(null)` after `setAsk('time'|'swap'|'explain')`); each of those sheets now clears only its own
  state (`closeAsk`). Audited the other sheet → sheet transitions in this PR (options → rename, rest timer → Restart,
  chat +, channel title, Details → Share, recipe More options → Add to plan, Review meals, Sections): each clears its own
  flag, so no change was needed. The keyboard baseline height is re-learnt on `orientationchange` /
  `screen.orientation` change. Unit tests use a dialog polyfill that fires `close` like browsers.
- Tests: `tests/e2e/mobile-layout.spec.ts` (safe-area contract, banners under owning headers, logger header/dock, rest
  row hit areas and Restart sheet, dock hidden while editing, tab bar 4/5 tabs at 360 px in Icelandic, tab bar hidden
  with the keyboard, ?record=bodyweight REPLACE, Today order, library 44 px choices, exercise detail);
  `tests/unit/mobileChrome.test.tsx`; chat structure tests in `aiUi.test.ts`; updated logger/channel/card tests.
- Needs a real-device check (iPhone Safari + installed PWA): notch and home indicator, keyboard open/close with the chat
  composer and the logger dock.

## 28 Nov 2026: Pages open at the top (scroll reset on navigation) — v1.0.11

- Bug: tapping an exercise in the Library opened its detail page scrolled to the bottom. The window is the scroll
  container, Shell stays mounted and only `<Outlet />` swaps, and nothing reset `window.scrollY` on navigation, so the
  105-row list's position carried over and the browser clamped it to the bottom of the shorter page.
- Fix: `src/app/ScrollReset.tsx`, mounted in Shell before `<Outlet />` (sibling layout effects run in tree order, so page
  effects run after it). PUSH/REPLACE to a new pathname → top; search-only updates (library `?q=`/`?tab=`,
  `/settings?section=`, nutrition dates) keep the position; POP → the position saved for that history entry
  (`location.key`), retried for up to 1.5 s while a lazy page grows, stopped by user input; first load and `#hash`
  locations are left alone; `/feed` keeps restoring itself (FeedPage's own layout effect). `history.scrollRestoration`
  is set to `manual`. Deliberately not `<ScrollRestoration />` (it would jump on search-param updates and fight
  Settings' `scrollIntoView`).
- E2E `tests/e2e/scroll.spec.ts`: scrolled library → detail at the top → Back restores the list; typing in the library
  search keeps the position; `/settings?section=app` still lands on (and focuses) its heading, directly and from the index.
- Review fixes (same version): every history entry's position is seeded when it is reached and re-captured on the way
  out (the location effect's cleanup runs in the next commit before the old page's DOM is removed, so a scroll whose
  event hadn't fired yet still counts); a search-only REPLACE carries the position to the new key and drops the replaced
  key; at most 50 positions are kept (LRU, `ScrollPositions`). FeedPage now saves its scroll in a layout cleanup, which
  runs before ScrollReset's reset (its passive cleanup used to remember 0 after opening a post).
  FeedPage also restores a saved 0 (it used to skip y = 0, so a Feed left at the top inherited the post's scroll on Back).
  Unit tests `tests/unit/scrollReset.test.tsx` (incl. Feed → post → Back with the social feature on); e2e adds an
  unscrolled list → detail → Back, search → detail → Back, and scroll-then-tap in the same frame.
- Also: fixed the stale `prone_pulldown` comment in `ExerciseGlyph.tsx` (it is a side view since v1.0.10).

## 28 Nov 2026: Glyph polish for the real 24 px size — v1.0.10

- Redrawn after checking every glyph at 24 px (1×) as well as 96 px: `prone_pulldown` (side view, face down on the
  floor, chest up, elbow pulled back; no frame), `standing_calf_raise` / `seated_calf_raise` (solid step block, foot
  angled up off it so the raised heel is obvious; no dashed line), `overhead_triceps_extension` (elbows up beside the
  head, forearms folded behind it in solid strokes, small dumbbell — no longer reads as an overhead press),
  `slider_leg_curl` (legs more extended, solid slider disc under the heels, standard 1.75 stroke), `bird_dog`
  (supporting hand and knee solid and on the floor), `leg_press` and `lying_fly` (fewer parts).
- Mapping unchanged. `npm run glyphs:sheet` is now cross-platform (`scripts/glyph-sheet.mjs` sets the env var);
  contact sheet and PNG regenerated.

## 28 Nov 2026: Per-exercise glyphs (76 movement pictograms + fallbacks) — v1.0.9

- Exercise tiles no longer pick their picture from the movement pattern alone (a push-up showed a bench press, a
  lateral raise / triceps pushdown / fly showed a curl, a leg curl or calf raise showed a leg extension, a
  chest-supported row showed a seated cable row, …). Every library exercise now has an explicit glyph key:
  `EXERCISE_GLYPHS` in `src/data/exerciseGlyphs.ts` (105 ids → 76 keys, from the ChatGPT audit on the temporary branch
  `temp-exercise-glyph-spec`; ids checked against the catalog, none needed fixing; that branch's spec/CSV are not merged).
- 79 hand-drawn 24×24 Direction B glyphs in `src/components/ExerciseGlyph.tsx` (stroke 1.75, `currentColor`, filled
  head, 0.35/0.6-opacity floors, cables and equipment): the 76 movement keys plus three kept on purpose —
  `conditioning_pulse` and `seated_forward_fold` (the old conditioning/mobility marks, now pattern fallbacks for custom
  exercises) and `neutral` (a dumbbell, last resort).
- Resolution (`exerciseGlyphKey`): library id → explicit key; custom exercises and unknown ids → `PATTERN_GLYPHS[pattern]`;
  anything else → `neutral`. Used by `ExerciseThumb` (lists, picker, compact logger row) and the exercise page header.
  Program-session marks still pass a pattern. `full.webp` + cues remain only on the exercise page and the expanded
  logger row. SVGs carry `data-glyph` (and `data-pattern` when known).
- Review: `docs/exercise-glyphs.html` (every key at 96 px and as the real 44 px tile in light and dark, with the
  exercises that use it) and `docs/screenshots/exercise-glyphs.png`. The sheet is generated from the live code; a unit
  test fails when it is stale — regenerate with `npm run glyphs:sheet`, then `npm run glyphs:png`.
- Tests: `tests/unit/exerciseGlyphs.test.tsx` (every catalog exercise resolves to a drawn key; no unknown ids; every key
  used or a reachable fallback; all glyphs distinct, 24×24, stroke 1.75, currentColor, in-bounds); e2e checks push-up,
  chest-supported row and lateral raise rows show their own glyphs.
- No migration, no backend change.

## 28 Nov 2026: Fully Icelandic app when the language is Icelandic — v1.0.8

- Dictionaries: 4,500 approved keys added to `en.ts` / `is.ts` (exercise names/aliases/setup/execution/mistakes, recipe
  names/steps/notes, ingredient names, amount/prep phrases, piece/category/protein-example labels, UI), Icelandic verbatim;
  concatenated UI sentences were merged into whole templates with named placeholders (fragment keys removed). 8,769 keys
  total (client + shared), identical in both languages.
- Catalog text stays canonical English in data and storage and is localized at display time through
  `src/data/catalogText.ts` (`exerciseDisplayName`, `exerciseAliases/Setup/Execution/Mistakes`, `recipeDisplayName`,
  `recipeSteps/Notes`, `ingredientDisplayName`, `foodDisplayText/PrepText`, `pieceLabel`, `ingredientCategoryLabel`,
  `proteinExampleText`). Custom exercises/foods and other user content are never translated.
- Exercise search indexes names and aliases in every app language plus English; sorting follows the UI language.
- Every screen that bypassed `t()` is wired (coaching, nutrition, social, activities, exercise library/detail, auth,
  install, session detail, templates, program page); push reminder/missed/rest texts use `push.*` keys; recipe/meal-plan
  screens use `mealLabel`/`allergenLabel`/`dietTagLabel`/`proteinGroupLabel` with the current language; shared meal-plan
  warnings/day status take an optional display language via `PlanContext` (server output unchanged, bundles regenerated).
- Workouts carry `nameEdited` (renamed template or renamed during the workout) so user-named sessions are never
  auto-translated; History search matches localized and stored titles; History shows each session's real mark.
- Review fixes: read-only workout labels (logger header, summary, history detail, coach client views) use
  `workoutDisplayName` (templateId + name + nameEdited); editable fields keep the stored name. Additive migration
  `supabase/migrations/20261201000001_client_overview_session_provenance.sql` adds `template_id` / `name_edited` to
  `coach_client_overview` recent sessions (same signature, grants kept) — apply it before deploying the app.
- Auth errors: `src/features/auth/authErrors.ts` maps Supabase auth error codes (and redirect `error_code`) to
  translated messages with a localized fallback; provider prose is never shown.
- Startup JS grew from ~873 KiB to ~2.0 MiB raw (230 → ~480 KiB gz) because both dictionaries ship in the entry chunk.
  Follow-up worth doing: lazy-load the Icelandic dictionary (or the catalog half) before first render.

## 28 Nov 2026: Direction B icons, pattern tiles in lists, distinct program-session marks — v1.0.7

- Direction B icon system (owner-approved mockup `icon-draft-B.png`): Lucide outlines at stroke 1.75 app-wide (`LucideProvider`
  in `src/main.tsx`), a strict 16 / 20 / 24 px grid, theme-token colours. New `src/components/Icon.tsx` (`Icon`, `IconTile`).
  `IconButton` sizes its icon itself (20 px; `iconSize="lg"` = 24 px for every back chevron); `Button` icons 16 px (20 px on
  `size="lg"` CTAs); tab bar icons 24 px (bottom tab bar kept). No `size-3`/`size-3.5`/`size-[22px]` left on Lucide icons.
- The 13 movement-pattern glyphs (`ExerciseGlyph.tsx`) are redrawn on a 24×24 grid for a 24 px mark in a 44 px tile.
- Exercise lists, the picker and the compact logger row always show the pattern tile (`ExerciseThumb`); `thumb.webp` is no
  longer requested (files stay on disk). `full.webp` + cues still show on the exercise page and in the expanded logger row.
- Program sessions get a deterministic mark (`src/domain/program/sessionMark.ts`, `SessionMarkTile` in `features/program/parts.tsx`):
  a family icon (upper, lower, push, pull, legs, full body, strength, walk, cardio/long/steady, mobility, conditioning) plus an
  A/B/C/D letter badge, derived from the generated id or the stored English name — so Upper A ≠ Upper B etc. Used on session
  cards, Train, Today and History. Cardio no longer reuses the walk icon; conditioning has its own mark.
- Today and Train show wizard session names in the display language (`displaySessionName`); stored data stays English.
- Icon-only controls keep a ≥ 44×44 px hit area (e2e `tests/e2e/icons.spec.ts` checks the main screens and the logger).
- No migration, no backend change.

## 28 Nov 2026: Exercise illustrations and technique cues (roadmap item 13, PR 2 of 3) — v1.0.5

- All 105 library exercises show a first-party, AI-generated illustration (made with ChatGPT; ours, no attribution):
  one 800×800 two-panel image (start | end position) on the exercise page and in the logger (tap the 44 px thumbnail
  next to the exercise name), and 256×256 thumbnails in exercise lists and the picker. Custom exercises keep the
  movement-pattern glyph; a failed load falls back to it (or hides the image and keeps the cues). A failure is
  remembered per image, so a swapped-in exercise is always tried.
- 4 short technique cues per exercise under the image, as i18n strings `exercise.cues.<id>.<n>`, in English and
  Icelandic (Icelandic made with ChatGPT from `cues-is.json` on branch `ai-exercise-media-v2`, pasted verbatim; a
  native-speaker review is still worthwhile).
- Files: `public/exercise-media/v2/<id>/{full,thumb}.webp` (~3.1 MB), from `hard-earned-exercise-media-v2.tar.gz`
  (branch `ai-exercise-media-v2`). Not precached; one Workbox runtime route (same-origin `/exercise-media/`,
  CacheFirst, cache `exercise-media-v2`, 220 entries / 90 days). `public/_headers` serves them immutable (versioned path).
- Owner task: check each AI image against its exercise for form/anatomy errors before release.
- The earlier Everkinetic (CC BY-SA) drawings and their credits page were removed. docs/THIRD_PARTY_MEDIA.md records
  the sources. Also fixed the Icelandic `import.error.dateOrder` wording. No migration, no backend change.

## 27 Nov 2026: CSV workout import from Strong and Hevy (roadmap item 13, PR 1 of 3) — v1.0.4

- Settings → Data → *Import from Strong or Hevy*: parsers for both CSV exports (auto-detected; comma/semicolon,
  quotes, decimal commas, kg/lb, warm-up/drop sets), exercise matching to the library (unmatched → custom exercises),
  a preview before anything is written, and one atomic write through the normal sync queue (`preferRemote`).
- Idempotent: each workout's id is a SHA-256 hash (source + start time + sets) shaped as a UUID; a workout whose
  `imported.key` (source + start time) exists on the device, even deleted, is skipped. Sessions carry an optional
  `imported` field (payload only; no migration, no backend change).
- Imports bypass the logger, so no cheers, auto-share, analytics "first workout" events or push sends.
- Review fixes: an exercise block whose library match can't hold the recorded values (weight on a timed exercise,
  rep-count Mountain Climbers) gets a compatible custom variant "<name> (Strong|Hevy)"; loaded carries/holds keep their
  weight. Slash dates use one order per file (from unambiguous dates; otherwise the preview asks; mixed files are
  rejected). The file, preview and write are bound to the account database they started in.
- Code: `src/features/import/`. New EN/IS strings under `import.*` (Icelandic awaits native review). Details:
  docs/USER_GUIDE.md "Backups & your data".

## 27 Nov 2026: Hotfix — `gpt-5.4` + tools needs `reasoning_effort: none`

- Live `ai-coach` calls after the gpt-5.4 switch failed with OpenAI HTTP 400 ("Function tools with reasoning_effort
  are not supported for gpt-5.4 in /v1/chat/completions"). Default effort is now `none` (0 reasoning allowance), and
  any gpt-5.4+ request with tools is forced to `none` regardless of `OPENAI_REASONING_EFFORT`. Verified live: tools,
  `tool_choice` and `json_schema` work, Icelandic is strong and natural.
- `medium` reasoning with tools on gpt-5.4+ requires a `/v1/responses` migration (not done). An
  `OPENAI_REASONING_EFFORT=low`/`medium` secret is now harmless on gpt-5.4+ but has no effect; remove it for clarity.
- Reminder copy unchanged (`gpt-5.4-mini` + `none`). Bundles regenerated: `ai-coach.ts`, `push-send.ts`. Deploys on
  merge; no migration. Details: docs/AI_COACH.md §4j.

## 27 Nov 2026: GPT-5 retirement — `gpt-5.4` for chat, `gpt-5.4-mini` for reminder copy

- OpenAI retires `gpt-5` and `gpt-5-mini` on 11 Dec 2026. The training assistant's OpenAI default is now `gpt-5.4`
  (`medium` effort at the time; now `none`, see the hotfix above); reminder push copy defaults to `gpt-5.4-mini` with
  `reasoning_effort: none` (0 reasoning tokens, `max_completion_tokens` 160; ~1.1 s live, where `gpt-5-mini` hit the
  3 s timeout). Both verified live on the owner's key.
- `minimal` / `none` are mapped per model (`compatibleReasoningEffort`): `minimal` only on gpt-5/-mini/-nano, `none`
  only on gpt-5.1+, otherwise `low`. All env overrides still win.
- Eval candidate `gpt-5.4-medium-structured` added. Dashboard bundles regenerated: `ai-coach.ts` and `push-send.ts`.
  Deploys on merge; no migration.
- Owner task: if `OPENAI_MODEL=gpt-5`/`gpt-5-mini` or `PUSH_COPY_MODEL=gpt-5-mini` is set as a function secret,
  remove it before 11 Dec 2026.
- Details: docs/AI_COACH.md §4i.

## 27 Nov 2026: Training assistant default reasoning is now `medium`

- After the owner tested Icelandic replies from coach voice v1, the OpenAI default is `gpt-5` with
  `OPENAI_REASONING_EFFORT=medium` (was `low`) and a 4,000-token reasoning allowance (was 2,000), so medium replies
  don't stop on `max_completion_tokens`. Explicit secrets still win: `OPENAI_REASONING_EFFORT=low` (2,000 tokens) or
  `OPENAI_MODEL=gpt-5-mini OPENAI_REASONING_EFFORT=low` are the faster, cheaper overrides; `off` sends no effort;
  `OPENAI_REASONING_TOKEN_ALLOWANCE` overrides the allowance (cap 16,000). If `OPENAI_REASONING_EFFORT=low` is set as
  a function secret, remove it to get `medium`. Higher cost and latency per message; no migration.
- Reminder push copy is unchanged (`gpt-5-mini`, `minimal`, 512).
- Tone smoke scorer: curly apostrophes (`Don’t push through…`) now count as negation.
- Dashboard bundles regenerated: `ai-coach.ts` and `push-send.ts`. Deploys on merge.
- Details: docs/AI_COACH.md §1, §4c, §4h.

## 27 Nov 2026: Coach voice v1 — GPT-5 default and an upbeat, emoji-friendly persona

- The training assistant's OpenAI default is now `gpt-5` at `low` reasoning (2,000 reasoning tokens), was `gpt-5-mini`
  (since raised to `medium`, see above).
  If `OPENAI_MODEL` is set as a function secret it still wins: to actually get the upgrade, remove it or set it to
  `gpt-5`; to go back, set `OPENAI_MODEL=gpt-5-mini`. Costs more per message than gpt-5-mini; no migration.
- New prompt (`PROMPT_VERSION` `2026-11-27.coach-voice-v1`): upbeat, warm and fun voice with 0–2 optional emojis,
  natural Icelandic register, a **calm safety voice** (no emojis, jokes, hype or pressure) for pain, exhaustion,
  distress, medical concerns and crisis in every style, and rewritten styles (Supportive stays the default; Strict is
  firm without scolding and never questions pain or tiredness).
- Reminder push copy keeps its own model (`gpt-5-mini`, `minimal` reasoning, 512 tokens; overrides such as gpt-5.1 get `low`, never `minimal`; `PUSH_COPY_MODEL` /
  `PUSH_COPY_REASONING_EFFORT` / `PUSH_COPY_REASONING_TOKEN_ALLOWANCE` override). Only the workout reminder may end with
  one 💪 or 🙌; missed-workout and food nudges stay emoji-free. Still off unless `PUSH_AI_COPY=on`.
- Dashboard bundles regenerated: `supabase/functions-bundled/ai-coach.ts` and `push-send.ts`. Deploys on merge.
- Owner tasks: run `node tests/live/coach-tone-live.mjs` (EN/IS tone smoke set) and, before turning on push copy,
  `node tests/live/push-copy-live.mjs`, with real keys; have a native speaker review the Icelandic. Optionally compare
  `gpt-5-low-structured` with the `gpt-5-mini` baseline in `tests/live/coach-eval.mjs`. None could run in the sandbox.
- Details: docs/AI_COACH.md §4h, docs/AI_PROMPT_RULES.md.

## 30 Nov 2026: Eval set, streaming status line and six-part prompt (roadmap item 10)

- One additive migration: `supabase/migrations/20261130000001_ai_cancellation.sql` (acknowledged Stop: request states,
  refunds, idempotent usage reports, a publication guard). Deploy Supabase applies it on merge, then deploys `ai-coach`.
  Until it is applied the app streams but shows no Stop button.
- Dashboard bundles regenerated: `supabase/functions-bundled/ai-coach.ts` and `push-send.ts`.
- Structured Outputs switch on automatically for supported models on the official endpoints (`AI_STRUCTURED_OUTPUT`,
  default `auto`; set `off` to keep plain-text replies). The production model is unchanged.
- Owner tasks: (1) run `node tests/live/ai-sse-smoke.mjs` against the deployed project with a synthetic test account;
  (2) run the eval with real keys (`node tests/live/coach-eval.mjs --repeat 3 --max-cost-usd 10 …`) and have a native
  speaker fill in the blind `review.csv` before choosing any model change. Neither could run in the build sandbox.
- Details: docs/AI_COACH.md §4g, docs/BACKEND.md §9b, docs/AI_PROMPT_RULES.md.

## 29 Nov 2026: Coach-initiated push notifications, phase 1 (roadmap item 9)

- One additive migration: `supabase/migrations/20261129000001_coach_push.sql` (daily limit, pause, revision and the
  off-by-default food-log reminder in `push_prefs`; dispatch state, claim tokens, expiry and a quota ledger for
  `push_jobs`; a sync-completed receipt). Deploy Supabase applies it on merge and then deploys `push-send`
  (migrations run first, so the new worker never meets the old schema). Until the migration is applied, the app shows
  "Coach notification settings aren’t available right now" and everything else keeps working.
- Dashboard bundles regenerated: `supabase/functions-bundled/push-send.ts` and `ai-coach.ts` (consent helpers moved
  to `_shared/ai/consent.ts`; behaviour unchanged).
- Generated reminder wording is OFF until you set the function secret `PUSH_AI_COPY=on`. Before that, run
  `node tests/live/push-copy-live.mjs` with the production provider key and have a native speaker review the
  Icelandic output. Without it every reminder uses the approved fallback text.
- Rollout is safe in either order: until the new `push-send` is live, the old one only receives rest/test/coaching/
  social pushes (legacy `push_claim_due`); coach reminders wait for the new worker (`push_claim_due_v2`).
- Details: docs/BACKEND.md §9a.

## 28 Nov 2026: State-aware training assistant (roadmap item 7)

- One additive migration: `supabase/migrations/20261128000001_ai_session_adjustment.sql`. It stores the new
  `session_adjustment` action, adds it to the analytics allowlist, and makes a NULL coach style read as Supportive.
- Deploy Supabase applies it on merge, then deploys the `ai-coach` function (migrations run first). The dashboard bundle
  `supabase/functions-bundled/ai-coach.ts` is regenerated for manual deploys. If the function goes out before the
  migration, the workout card still shows for that reply but isn't stored.
- Details: docs/AI_COACH.md §4f.

## 1 Nov 2026: Icelandic replies from the training assistant (v1.0.1)

- The assistant's prompt now says to reply in the user's language and to write natural Icelandic (docs/AI_COACH.md §4c).
- Deploys with Deploy Supabase on merge; no migration.
- Owner choice: the default model was `gpt-5-mini` at `low` reasoning, which is weak at Icelandic. Superseded by coach
  voice v1 (27 Nov 2026): the default became `gpt-5` at `low`, and is now `gpt-5` at `medium` (`low` is the cheaper override).

## 31 Oct 2026: Hard Earned rebrand (v1.0.0), PR waiting for your review

- What changed:
  - name, colours, icons, fonts, copy tone and "Training assistant" naming;
  - one additive migration (`supabase/migrations/20261105000001_hard_earned_brand_text.sql`) that renames
    server-generated push titles and two fallback names.
- Reports: docs/BRAND_AUDIT.md (counts, kept references, owner tasks) and docs/VERIFICATION_REPORT.md (commands,
  results, limits). Screenshots: docs/screenshots/hard-earned/.
- On merge: Deploy Supabase applies the migration and Netlify deploys the site. Installed apps pick up the new name and
  icon with the next update, but iOS keeps the old Home Screen icon until the app is removed and added again.
- Owner tasks (not changed here):
  - Supabase Auth email templates and sender name;
  - Netlify site name/domain;
  - GitHub repo name (optional);
  - Supabase project display name (optional).

## Done
- [x] All 11 migrations applied via the SQL editor (44 tables, RLS on all, buckets `post-media`, `avatars`,
      `coach-public`, `coach-docs`, `coach-media`), history recorded in `supabase_migrations.schema_migrations`.
- [x] Reference catalogs seeded: 105 exercises, 74 ingredients, 24 recipes.
- [x] Edge Functions deployed from `supabase/functions-bundled/` (29 Oct): finalize-post, delete-account,
      cleanup-media, geocode, finalize-coach-media, ai-coach. Each answers 401 without a sign-in.
- [x] Live build (Supabase URL + publishable key baked in) at `Claude outputs/liftcircle-site/` on the laptop,
      with `_redirects` (SPA routing) and `_headers` (geolocation allowed for "Use my location").

- [x] Function JWT switches off, secrets set (OPENAI_API_KEY, CLEANUP_SECRET, GEOCODER, GEOCODER_CONTACT_EMAIL).
- [x] Live at https://liftcircle.netlify.app; Supabase Site URL + redirect URLs set.
- [x] First account is admin.

## v0.3.0 repair release — waiting for you (production deploys need the owner)
Full report: docs/AUDIT_2026-10-29.md. Live schema was verified identical to the repo before the release.
1. SQL editor → paste `deploy/2026-10-30_migrations.sql` → Run (one transaction, 4 additive migrations, no data changes).
2. Edge Functions → `ai-coach` → paste `supabase/functions-bundled/ai-coach.ts` → Deploy (keep Verify JWT off).
3. Netlify Deploys → drag the new `liftcircle-site` folder (built with the two VITE_SUPABASE_* values).
4. Check: rerun `tests/live/schema-fingerprint.sql` (fn row 170 / b8b7412d…), AI chat "I can only train twice this
   week" → "Apply to this week" card, DevTools console has no "Refused to…" CSP errors.

## Still to do
1. Phone test: install, log a workout offline, feed post with photo, training assistant message (check platform.openai.com usage).
2. Optional: hourly cron for cleanup-media (docs/BACKEND.md §5) — needs the CLEANUP_SECRET in Vault.
3. Redeploys: rebuild with the two VITE_SUPABASE_* values and drag the new dist onto the site's Deploys page.
