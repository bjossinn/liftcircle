# Hard Earned — Workshop

Status: adopted 8 Dec 2026 (PR 1 of 4, v1.0.17). This is the design contract for the Workshop construction system,
committed verbatim from the design review (tables converted to Markdown). Implementation notes for PR 1 and PR 2 are at the end.

Precedence: the 4 Dec token CSS (`brand/hard-earned/hard-earned-tokens.css`) and `contrast-matrix.json` win over the prose
guide's October neutrals; the **Workshop geometry amendment** (0 px sections, 2 px controls, no shadows) deliberately
supersedes the guide's 8/12/16/24 px radii. The original guide did not specify it.

The first Workshop palette was off-brand. Keep its precise construction, but make it unmistakably Hard Earned: charcoal and chalk, restrained ember, Inter readouts and Barlow Semi Condensed headings.

The new mockup above shows Today, the live logger and the summary, all in dark mode with Icelandic UI. Treat it as the visual reference; the measurements and token mappings below are the implementation contract. Do not shrink controls to fit everything shown into one viewport.

I reviewed main ec8dd4e, including the brand guide, token CSS, contrast matrix, approved icon and relevant components. GitHub was read-only.

### Resolve these two specification differences explicitly

Neutral palette: the prose guide lists the original October neutrals. The token CSS was refreshed on 4 December, and the contrast matrix matches it. Use that newer, coherent CSS/matrix palette below. Core Charcoal #17191B and Chalk #F3EFE7 remain the identity anchors, including button labels, text and approved artwork.
Geometry: the guide specifies 8/12/16/24px radii. Your requested 0–2px corners and no shadows deliberately supersede those geometry rules. Document this as the Workshop amendment, rather than claiming the original guide already specified it.

No new font is necessary. Inter with lining, tabular numerals replaces the proposed mono font. No yellow record styling, petrol timers or cyan decorative accents. Semantic warning, focus and chart colours remain available strictly for their defined purposes.

## 1. Visual construction

Workshop should resemble a well-designed training instrument, not a distressed workshop or technical dashboard.

Open sections and ruled lists replace stacks of floating cards.
Typography, alignment and spacing establish hierarchy before colour.
Ember identifies the next action, selected navigation and occasional meaningful emphasis.
Keep approximately 80–90% neutral composition. This is a design judgment, not a pixel-counting requirement.
Major headings use Barlow Semi Condensed 700; exercise names, explanations, fields and numbers use Inter.
Preserve the approved icon as an asset. Do not redraw it, add screws, create a new monogram or repeat its folded corner on every panel.
Use sentence case. The wordmark remains HARD EARNED; ordinary labels should not become an all-caps control panel.

### The three flagship screens

| Screen | Composition |
|---|---|
| Today | Compact header; large “Í dag”; next workout presented as an open section; ruled exercise preview; one full-width Start/Continue action; compact weekly evidence and existing utilities below. Preserve Today’s existing data and Nutrition access. |
| Live logger | Compact existing header; clear exercise heading; aligned set table; one current-set marker; separate readable inputs; neutral rest strip and full-width Finish in the existing measured dock. No surrounding exercise-card shadow or decorative timer ring. |
| Summary | “Æfingu lokið”; three factual metrics separated by rules; a flat record band only when a real record exists; engine-derived next targets; existing Share/Done actions. No gold wash, invented trend or celebratory claim unsupported by the data. |


## 2. Exact colour mapping

The table uses the canonical --he-* names. Keep the existing application aliases compatible in src/styles.css.

| Canonical token | Existing app alias | Dark | Light |
|---|---|---|---|
| --he-canvas | --c-bg | #141719 | #F7F5F0 |
| --he-surface | --c-surface | #1E2326 | #FFFFFF |
| --he-raised | --c-surface-2 | #2A3035 | #EEECE6 |
| --he-field | --c-field | #141719 | #FFFFFF |
| --he-text | --c-text | #F3EFE7 | #17191B |
| --he-text-secondary | --c-muted | #B7BABB | #50595E |
| --he-text-muted | --c-faint | #939A9D | #59636A |
| --he-border-subtle | --c-border | #394249 | #DEDAD2 |
| --he-border-control | --c-input-border | #7E888D | #6C767C |
| --he-accent | --c-ember | #FF694F | #FF694F |
| --he-accent-hover | --c-ember-hover | #FF806B | #FF806B |
| --he-accent-pressed | --c-ember-pressed | #E9563D | #E9563D |
| --he-on-accent | --c-accent-ink | #17191B | #17191B |
| --he-primary-border | --c-edge | #17191B | #17191B |
| --he-accent-ink | --c-accent | #FF806B | #A93623 |
| --he-selected-surface | --c-accent-soft | #392B29 | #F8DBD4 |
| --he-disabled-surface | --c-disabled | #303438 | #E1DDD6 |
| --he-disabled-text | --c-disabled-ink | #9DA4A8 | #555E64 |
| --he-focus | --c-focus | #AEE9DD | #086966 |


Important naming trap: kit --he-accent-ink means accent-coloured text. Existing app --c-accent-ink means charcoal text on ember. Do not map these by matching their names.

| Semantic role | Canonical token → app alias | Dark | Light |
|---|---|---|---|
| Success | --he-success → --c-success | #7FD4AB | #1E704F |
| Warning | --he-warning → --c-warn | #E9C16C | #79520A |
| Error | --he-error → --c-danger | #FF9C91 | #B32F2F |
| Information | --he-info → --c-info | #9CCCF5 | #185D91 |
| Destructive fill | --he-danger-fill → --c-danger-fill | #FF9C91 | #B32F2F |
| Destructive hover | --he-danger-hover → --c-danger-fill-hover | #FFB5AC | #982727 |
| Destructive pressed | --he-danger-pressed → --c-danger-fill-pressed | #EB8175 | #7E2020 |
| Destructive label | --he-on-danger → --c-on-danger | #17191B | #FFFFFF |


Use semantic colour on an icon, label or short edge, with a neutral surface beneath it. Warning gold is not an achievement colour; focus mint is not a secondary brand accent.

| Chart series | Dark | Light | Required distinguishing cue |
|---|---|---|---|
| 1 | #FF694F | #A93623 | Circle, solid line |
| 2 | #AEE9DD | #1D6A63 | Square, dashed |
| 3 | #89BFFF | #245C99 | Triangle, dotted |
| 4 | #C5A7F2 | #78409A | Diamond, dash-dot |
| 5 | #E9C16C | #79520A | Plus, long dash |


Map --he-chart-1…5 to --c-chart-1…5. Axis labels use secondary text; decorative grids use subtle borders; neutral reference lines use muted text.

### Remove the extra decorative system carefully

Replace surface-3 usage with the appropriate canonical surface or raised surface.
Remove radial tint-* backgrounds and card/hero shadows.
Remove decorative blue accent-2 and gold celebrate usage. Migrate chart consumers before removing their compatibility aliases.
Replace translucent status washes with opaque neutral surfaces and semantic foregrounds.
Preserve existing aliases until their consumers have migrated; do not leave charts reading undefined CSS variables.
Keep exact token-parity tests. Tailwind configuration is in src/styles.css’s @theme inline, not a separate Tailwind config file.

## 3. Typography, dimensions and rules

Use the existing self-hosted Inter and Barlow Semi Condensed assets. No new font dependency.

| Role | Typeface / weight | Size / line height |
|---|---|---|
| Major Today/Summary heading | Barlow Semi Condensed 700 | 40 / 44px |
| Standard page heading | Barlow Semi Condensed 700 | 28 / 32px |
| Sheet title | Barlow Semi Condensed 700 | 24 / 28px |
| Section/exercise heading | Inter 600 | 18 / 24px |
| Primary statistic/rest readout | Inter 700, tabular | 40 / 44px |
| Set-field value | Inter 600, tabular | 20 / 24px |
| Body/chat/exercise-list name | Inter 400–500 | 16 / 24px |
| Button/field label | Inter 600 | 16 / 24px |
| Supporting text/section label | Inter 400–600 | 14 / 20px |
| Tab label/compact chart axis | Inter 500 | 12 / 16px minimum |


Implement in rem; allow wrapping and text enlargement. Use font-variant-numeric: lining-nums tabular-nums. Units remain visible; values use existing locale/unit formatters.

### Spacing

Existing 4px scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64px.
Page gutters: 16px on narrow phones; 20px when width permits.
Section separation: 24px; heading-to-content: 12px.
Panel padding: 16px; control gaps: 8px.
Interactive targets: 48×48px minimum in the new system.
Primary buttons: 56px minimum height, growing for wrapped labels.
Set rows: 56px minimum height, normally 64px with comfortable padding.
List rows: 64px minimum when showing title and metadata.

### Geometry amendment

Sections, tables and bands: 0px radius.
Buttons, inputs, badges and chat containers: 2px radius.
Sheets/dialogs: 2px radius; full-width phone sheets may have square lower corners.
No surface shadows, inset bevels or decorative glow.
1px subtle rule: grouping that is already understandable from spacing.
2px functional border: inputs and controls whose boundary identifies the target.
2px accent-ink rail: current/selected item, accompanied by a non-colour state cue.
Standard radio dots and chart markers retain their meaningful shapes; this is not a global rule turning every circle into a square.

The only additional compositing treatment needed is a modal scrim: Charcoal at 60% opacity, behind an opaque modal. Document this as a derived overlay treatment, not a new identity colour.

## 4. Core component contract

| Component | Workshop treatment and preserved behaviour |
|---|---|
| Primary button | Ember fill, Charcoal label, 2px Charcoal border, 2px corners. Existing hover/pressed tokens. Keep loading, disabled, button type and click guards unchanged. |
| Secondary/outline/ghost buttons | Neutral fill, primary text. Functional boundaries where needed. Ghost actions remain visibly identifiable, with full targets. No coloured icon wells. |
| Icon buttons | Existing 16/20/24px glyph system inside real 48px targets. Retain labels and currentColor; do not redraw the exercise glyph collection. |
| Inputs/selects/textareas | Opaque field surface, 2px control border, persistent label and visible unit. Error border plus error text. Preserve decimal-comma drafts, focus behaviour and commit timing. |
| Set rows | Ruled table with separate load/reps/completion targets. Current row has an accent-ink rail and an explicit current-set cue. Completed rows lose emphasis but remain fully opaque and editable. Keep completion check visible. |
| RIR/warm-up/other tracking types | Same structure, with readable labels. At narrow widths or enlarged text, allow an additional row rather than shrinking inputs below target size. Preserve time/distance/bodyweight configurations and warm-up semantics. |
| Lists | Open rows separated by rules. Names wrap; secondary details sit below. Chevrons only indicate navigation. Avoid nested button targets. |
| Section bands | Neutral surface, short sentence-case label, optional count/action. Useful for “Næsta æfing”, rest controls and grouped settings. No decorative serial numbers unless they represent an actual position. |
| Cards | Keep Card APIs during migration. plain: flat surface; grouped: ruled rows; hero: open composition with stronger heading; achievement: flat evidence band with small ember emphasis. No automatic gold styling. |
| Tab bar | Neutral opaque background, top rule, existing four destinations and optional Feed. Selected item uses accent ink, indicator and aria-current. No pill behind the icon. Labels remain readable and can wrap. |
| Sheets/dialogs | Flat raised surface, clear title, divided footer, 48px Close. Retain native dialog semantics, focus return, Escape, state-specific close guards and keyboard handling. Footerless sheets still clear the home indicator. |
| Chat bubbles | Quiet transcript: assistant text on canvas; user messages in a flat surface block, aligned to the opposite side. 2px corners, no speech tails or orange message fills. Keep readable 16/24 text and the existing message-details controls. |
| Composer | Neutral field with visible boundary, separate 48px + and Send/Stop targets. Ember only for the available primary send action. Preserve measured keyboard offsets and scroll-follow behaviour. |
| AI action cards | Flat proposal sections with title, scope, concise change preview and a local Apply/Accept action. Keep warnings, substitutions, conflicts, applied state and Undo. Longer details remain in existing review sheets. |
| Charts | Flat plot, 2px series lines, canonical markers/dashes, visible metric/unit/time range. Keep an accessible exact-values table. No gradient areas or “up is good” colouring for body weight. |
| Badges/records | Compact rectangular labels. Records use a factual label and restrained ember detail; the value stays primary text. Semantic saved/error/warning labels retain their defined colours. |
| Choices/switches | Flat rectangular selections, selected surface plus check/position cue. Preserve radio/checkbox/switch semantics and keyboard operation. Never rely only on orange to indicate selection. |
| Notices/errors/empty states | Left-aligned, neutral surface, semantic icon/edge and actionable text. Do not remove offline, sync, privacy or failure information to make the layout cleaner. |


Colour priority in the logger: the current set is the immediate action, so its completion control receives local ember emphasis. Finish remains the bottom primary session action. Other controls stay neutral; do not turn every Add, Ask, Pause and completed check orange.

Existing logic stays intact: progression comes from the engine; records come from record detection; “saved” reflects actual persistence; adjustments affect the same scope as today. This work changes presentation, not these decisions.

## 5. Motion, texture and accessibility

### Motion

State colours: 120ms.
Set acknowledgement: 160ms, once per successful completion action.
Sheets/messages: 160–200ms.
Newly completed summary: 200ms maximum; no animation when casually reopening old history.
Shared easing: cubic-bezier(0.2, 0, 0, 1).
Replace whole-card scale(0.97) effects with colour/border feedback. Tables and typed numbers should feel stable.
No bouncing totals, rolling digits, timer blinking, loading shimmer or repeating celebration.
Reduced motion removes translation, scale and animated reveals. Persistent state still communicates the result.
Keep existing celebration preferences and once-only guards; change the visual effect, not the event that triggers it.

### Texture

No new grain, distressed edges, carbon fibre, fake screws or brushed-metal assets. The tactile quality comes from proportions, rules and feedback. Keep the approved icon artwork unchanged, including any appearance already baked into that asset.

### Accessibility and mobile acceptance

Normal functional text: target 4.5:1; required control/state graphics: 3:1.
Preserve the guide’s 3px focus outline with 3px offset. Mint/teal here is a functional focus colour.
The matrix explicitly rejects Chalk on Ember: 2.48:1. Charcoal on Ember is 6.20:1.
Subtle dividers are not sufficiently contrasting to identify inputs. Use the functional border for those.
No parent opacity on completed rows, disabled controls or metadata.
Preserve existing safe-area ownership, --chrome-* measurements, keyboard hiding and scroll restoration.
Test 360/390/430px, light/dark, EN/IS, larger text and landscape. Inputs and sheet controls must remain reachable.
Preserve screen-reader labels, form associations, live status announcements and focus order.
Keep existing Icelandic strings wherever possible. New labels require EN/IS keys; no hardcoded mockup copy.
Reuse displaySessionName/`workoutDisplayName` and existing number/date formatters. Never translate user-authored names.
Do not change the saved theme preference. Dark is the showcase, not a forced migration.

## 6. Four independently shippable PRs

### PR 1 — Foundation and the complete training loop

### Files

src/styles.css
src/components/ui.tsx
src/components/Icon.tsx, BrandMark.tsx where container styling changes
src/app/Shell.tsx, TopActions.tsx
src/features/today/TodayPage.tsx
src/features/train/TrainPage.tsx, SessionPage.tsx, SummaryPage.tsx, DraftNumberField.tsx
src/components/celebrate.ts only for the agreed visual treatment
New docs/specs/workshop.md documenting palette precedence and geometry amendment

### Deliver

Canonical palette adapter, Workshop geometry/type roles, flat primitives, tab bar and the four central screens. Remove decorative washes/shadows through shared roles. Keep old component props working so untouched screens remain usable.

### Acceptance

Start/Resume, edit fields, complete/undo sets, RIR, warm-ups, discomfort, notes, incomplete Finish and double-tap protection unchanged.
onFinishTap, serialized writes and persistence contracts unchanged.
Ask coach → each submenu and other dialog handoffs still work.
Safe insets, measured dock, keyboard hiding and draft preservation pass.
Every affected workout control meets 48px targets; larger text wraps.
Both themes and languages pass screenshots and contrast checks.
Smoke-test every consumer of changed primitives, not only the flagship screens.

### PR 2 — Coach conversation and actionable proposals

### Files

src/features/coaching/AiChatPage.tsx, CoachTabPage.tsx, AiSettingsPage.tsx, MessagesPage.tsx
src/features/coaching/coachChannels.tsx
src/features/coaching/ai/AiConsent.tsx, parts.tsx
SessionAdjustmentCard.tsx, WeekPlanCard.tsx, MealPlanCard.tsx, RecipeCards.tsx

### Deliver

Neutral transcript, square composer and proposal sections, matching Details/`+`/channel/review sheets. Preserve the ordinary messaging-thread layout.

### Acceptance

Reading older messages does not jump.
Send/Stop/composer remain above the keyboard.
Apply/Undo workout, week and meal actions work identically.
“Add and edit”, required substitutions, conflicts and explicit sharing remain.
Failed Retry/Edit/Remove and Training-sharing restrictions remain intact.
Consent, transport, prompts, Edge Functions and action resolvers have no functional changes.
Real-browser tests cover sheet transitions.

### PR 3 — Library, history, progress and nutrition

### Files

src/components/ExercisePicker.tsx, ExerciseGlyph.tsx, ExerciseVisual.tsx — containers only
src/features/exercises/ExerciseLibraryPage.tsx, ExerciseDetailPage.tsx
src/features/train/HistoryPage.tsx, SessionDetailPage.tsx, TemplatesPage.tsx
src/features/progress/ProgressPage.tsx, section/editor components and charts.tsx
src/features/nutrition/NutritionTodayCard.tsx, NutritionPage.tsx, FoodLogPage.tsx, RecipesPage.tsx, RecipeDetailPage.tsx, MealPlanPage.tsx, ShoppingListPage.tsx, TargetsPage.tsx

### Deliver

Ruled browsing lists, clear exercise detail hierarchy, flat nutrition sections and canonical chart styling.

Specific correction: progress/charts.tsx currently overrides series 2 with the blue comparison colour. Make series 2 use canonical chart-2, with its square marker and dashed line. Separate information-status colour from chart-series identity.

### Acceptance

Search, filters, query state and Back scroll restoration unchanged.
Exercise glyph mappings and image assets unchanged.
Every data-bearing Progress section remains available.
Recent remains Food Log’s landing; Quick protein and batch logging remain idempotent/atomic.
Recipe exclusions, substitutions and meal-plan swaps remain visible and functional.
Chart values/aggregation unchanged; all five series remain distinguishable without colour.

### PR 4 — Onboarding, settings and complete-app consistency

### Files

src/features/onboarding/OnboardingPage.tsx, steps.tsx, result.tsx
src/features/settings/SettingsPage.tsx, PushSection.tsx, DataPage.tsx, InstallPage.tsx
src/theme/ThemeOptions.tsx
src/features/social/ProfilePage.tsx, ProfileEditPage.tsx and remaining social screens
Remaining auth, activity, programme and human-coaching presentation components
src/components/toast.tsx
Documentation, screenshots and removal of obsolete visual aliases

### Deliver

Flat onboarding choices, grouped settings rows, consistent account/social surfaces and final cleanup. Keep the six-question onboarding and five-group settings architecture.

### Acceptance

Onboarding drafts, plan generation, Accept & start and failure recovery unchanged.
Settings query sections, legacy anchors, retained drafts and save errors still work.
Theme/language/units, guest state, pending uploads, backups and privacy controls preserved.
No database migration, feature deletion or integration change.
No remaining decorative gold/blue washes, floating card shadows or accidental rounded-card islands.
Complete mobile, keyboard, contrast and reduced-motion audit.

Checks for every PR: typecheck, unit tests, production build and affected E2E flows. Extend existing themeContrast, mobileChrome, loggingUi, discomfortFinishFlow, summaryNextUi, chat-action, foodLogUi, settingsGroups and onboarding tests. Replace obsolete appearance assertions deliberately; retain behavioural assertions. Include actual EN/IS, dark/light phone screenshots with each PR.

The result should feel like the same Hard Earned brand, built with a different construction system: less decoration, stronger alignment, clearer controls and a recognisable training-instrument character.


---

## Implementation notes — PR 1 (v1.0.17)

- **Palette adapter** (`src/styles.css`): each theme block declares the canonical `--he-*` tokens (values from
  `contrast-matrix.json`, i.e. the 4 Dec token CSS) and keeps every `--c-*` alias the app uses. Mind the naming trap:
  `--c-accent` = kit `--he-accent-ink` (accent text); `--c-accent-ink` = kit `--he-on-accent` (charcoal label on ember).
  `tests/unit/themeContrast.test.ts` checks kit values, alias parity, approved pairs and the rail/graphic contrast.
- **Decorative system removed through shared roles:** `--c-surface-3` now equals the raised surface; every `*-soft`
  status/supporting fill is the opaque raised surface; `--c-card-shadow`, `--c-hero-shadow` and all `--c-tint-*` are
  `none`; the modal scrim is Charcoal at 60 %. `--c-accent-2` and `--c-celebrate` stay defined only for chart consumers
  until PR 3 migrates them (no new uses).
- **Geometry amendment** via Tailwind's radius scale (`@theme inline`): `rounded-sm…rounded-xl` = 2 px (controls),
  `rounded-2xl`/`rounded-3xl` = 0 (sections, cards). `rounded-full` is untouched (radio dots, markers, avatars), so
  untouched screens go flat and square without code changes; PR 4 cleans up remaining islands.
- **Type roles** (rem): `.type-major`/`.type-completion` 40/44 Barlow, `.type-page`/`.type-hero-title` 28/32,
  `.type-sheet` 24/28, `.type-section` 18/24 Inter 600, `.type-readout`/`.type-stat` 40/44 Inter 700 tabular,
  `.type-metric` 28/32 (three metrics across 360 px), `.type-set-value` 20/24 Inter 600 tabular, `.type-support` 14/20.
- **Primitives** (`src/components/ui.tsx`), same APIs: Button md 48 px, lg 56 px (min-height, grows when wrapped), sm
  40 px with a 48 px hit box; IconButton 48 px; 2 px functional borders on secondary/outline buttons and fields; Card
  variants flat (plain/grouped surface, hero open with a 2 px top rule, achievement a raised band with an accent-ink
  edge); SectionTitle eyebrow is sentence case; Badge rectangular; Notice opaque with a semantic edge; Toggle and
  Segmented rectangular with non-colour selection cues; Sheet 2 px corners, a 24/28 title and a 48 px Close.
- **Motion:** `.pressable` is a 120 ms colour change (no scale); one easing `cubic-bezier(0.2, 0, 0, 1)`; the record
  reveal is a 200 ms fade without gold; entrances are removed outright under reduced motion. The celebration burst keeps
  its event, guards and preference; its chips are ember and text colour only.
- **Screens:** Today (compact brand header, 40/44 "Today", open next-workout section with a ruled exercise preview,
  week evidence and one full-width Start; utilities as ruled rows; existing week data kept), Train (open start section,
  ruled lists, a 2 px rail on the next session), logger (open exercise sections, a ruled set table, a 2 px rail +
  `aria-current` + spoken "Current set" on the current row whose ✓ is the one ember action, neutral rest strip with a
  40/44 readout, 56 px Finish in the measured dock), Summary (✓ + 40/44 headline, three metrics between rules, a flat
  record band only for detected records, engine next targets as their own ruled list, existing Share/Done).

### Review round 1 (same version)

- **Targets are real boxes.** An `::after` hit extension is positioned from the padding box, so on a control with a 2 px
  border it came up 4 px short (a 40 px bordered button reached 44 px, not 48). Every bordered control is now a real
  ≥ 48 px box: Button `sm`, IconButton `sm`, chips, and the switch (a 48 px button that draws its flat track inside).
  Only borderless segmented choices inside their padded track keep an extension. The logger's illustration toggle is
  48 px. E2E checks pointer hits with `elementFromPoint` at the edges of a 48 px square, so a neighbour covering part of a
  target fails too.
- **Enlarged text.** Set-table columns share rem-based minimum widths between the header and rows (load/time 4.5rem,
  reps 3.5rem, RIR 3.5rem fixed); the value fields sit in a wrapping group, so RIR moves to a second line before
  anything is squeezed, and "102,5" never clips. The rest readout keeps 7.5rem; when the controls don't fit beside it
  they wrap onto their own line under it.
- **One current set per session.** Only the session's current exercise (the first with a pending set) marks its first
  pending set as current (rail, `aria-current`, spoken cue, ember ✓). Every other set stays editable and completable.
  "Up next" names the next exercise after it that still has pending work.
- **Today order.** Label, name, meta, then Start (in view on first paint at 360×640 with a six-exercise Icelandic plan),
  then the ruled preview and this week's evidence.
- **Reduced motion.** The rule that removes the entrances now follows their declarations (equal specificity: the last
  rule wins), and also covers `.rest-ready`.

### Review round 2 (same version)

- **Whole set row reflows.** The row itself wraps (label · value group · ✓). The value group's basis is load + reps
  (8.5rem), so up to ~125 % text at 360 px it is one line (RIR wraps inside the group first); at 175–200 % the value
  group drops below the set label and the ✓ goes to its own line at the right. The header uses the same classes, so it
  wraps identically. DOM order (label, values, ✓) stays the reading order.
- **Rest controls wrap among themselves** (2 × 2 at 200 %) inside the strip, still real 48 px targets.
- **Exercise header and footer:** the title column has a 9rem basis and takes its own line at large text (⋯ moves to the
  right below it); "Add set" and the load stepper wrap; "Add exercise" and "Workout notes" stack, and their labels may
  break inside a long Icelandic word rather than widen the page.
- E2E covers 100, 125, 175 and 200 % with RIR on and rest running (overlap, viewport containment, clipping, pointer
  hits), and real chips and small bordered buttons.

### Review round 3 (same version)

- **Compact dock on short viewports.** When the viewport is under 30rem tall (measured in rem, so text size counts:
  360×640 at 200 % is 20rem; a phone in landscape too), the rest strip is one line: label and readout, the whole line a
  48 px button that opens the timer-options sheet. The sheet then also holds −15 s, +15 s, pause/resume and skip/dismiss
  (the same handlers as the full strip) under a live readout. Finish stays in the dock. At 360×640 / 200 % the logger
  keeps more than two field rows between the sticky header and the dock (it had none).
- E2E: a real 360×640 / 200 % case with rest running (EN/IS) taps and edits a set field through a pointer hit and uses
  the sheet controls; the per-row overlap check now selects inputs and buttons together with a non-zero count.

## Implementation notes — PR 2 (v1.0.18)

- **Transcript** (`AiChatPage.tsx`): assistant text sits on the canvas (no fill, border or corners) at 16/24; the person's
  message is a `bg-surface-2` block with a 1 px rule and 2 px corners on the right (a failed one gets a 2 px danger edge,
  Retry/Edit/Remove unchanged). Proposal links are raised bands with a neutral 3 px edge. Quick replies are 48 px
  bordered chips. Markdown links are ink + underline; quotes have a neutral rule.
- **Composer:** an opaque band with a top rule; a 2 px neutral field (`focus:border-ink`, `field-sizing: content`, a
  one-line placeholder); + and Send are separate 48 px boxes; Send is `ember-fill` only while there is something to send.
  Keyboard offsets, scroll-follow, Stop, drafts and pending messages are untouched. Under a 17rem-wide composer (large
  text on a narrow phone) the field takes its own row above + and Send (container query).
- **Layout fix:** the embedded chat reserves `--chrome-tabbar` below the sticky composer. Before, the composer's sticky
  offset pulled it up over the last tab-bar-height of the conversation at full scroll (any text size). The header is
  static (scrolls away) below 30rem of viewport height (`useShortViewport` in `src/lib/chrome.ts`, now also used by the
  logger's compact dock).
- **Action cards:** grouped flat sections (0 px, no shadow), a neutral 24 px mark instead of the ember icon well, a 16/24
  title that wraps, neutral status badges, 48 px disclosure summaries; the primary Apply stays the one ember control per
  card, Undo and "Add and edit" neutral. Recipe cards: square sections, a 48 px bordered Open, a neutral favourite star.
- **Sheets/channels/consent/settings/messages:** sheet titles have a 12rem basis and wrap at word boundaries (the close
  button moves under a very long title); the channel title is a 48 px button with a 2 px ember unread mark; channel rows
  have a 2 px accent-ink edge when current; consent and settings use neutral marks and 48 px summaries; the human thread
  keeps its left/right layout with flat 2 px blocks, a 2 px field and a 48 px remove-photo target.
- **Primitives touched for reflow:** `Segmented wrap` (48 px options with a 5.5rem basis that wrap; used by coach style,
  recipe meal and meal-plan conflict choices), `Toggle` (text basis 10rem, the switch wraps under it), `Button` and
  `Notice` (`overflow-wrap: anywhere` so a single long Icelandic word can't overflow), the tab bar (see review round 1
  below).
- **E2E harness** (`tests/harness`): a second Vite build that aliases `@/backend/ai`, `@/backend/coaching`,
  `@/state/app` (signed-in view of the real provider), `@/sync/engine` and the PWA register to scripted fakes, and seeds a
  plan, today's workout, nutrition targets and a conversation with all four action cards (`/coach?seed=1`; `&slow=1`,
  `&fail=1`, `?s=consent`). `tests/e2e/workshop-coach.spec.ts` covers construction (EN/IS, light/dark), no-jump reading
  while a reply streams, Send/Stop above a simulated keyboard, Apply/Undo for workout/week/meal, sheet transitions and
  focus return, 175/200 % reflow including 360×640, failed messages and consent/settings. Hit tests take the sticky
  header/composer/tab bar into account (`hitFailures(..., chrome)`).

### PR 2 review round 1 (still v1.0.18)
- **Status bar on the short Coach screen (P2-1).** `/coach` and `/coaching/ai` own the top inset, so Shell renders no
  status-bar scrim there. When the header is non-sticky (short viewport) ChatShell renders its own fixed, background-only
  scrim (`pt-safe`, opaque `bg`, `pointer-events: none`, `data-testid="ai-top-scrim"`) — no second layout inset. E2E: a
  simulated 44 px inset at 360×640/200 %, header content starts at 44 px once, the scrim covers y 0–44 after scrolling
  while transcript items pass under it, and a tall screen keeps the sticky header without a scrim.
- **Human-coach composer (P2-2).** The thread's photo/field/Send row is an `@container` that wraps: below 17rem the field
  takes a full line and photo and Send sit below it (Send at the end), with the one-line placeholder. The harness gains a
  working human thread (relationship `rel-1`, in-memory messages, `sendMessage`/`uploadMessageMedia`; the thread route
  uses its own signed-in account database so the real draft → outbox path runs). E2E at 360×640/200 % (EN/IS): full-width
  field, readable measure, attach a photo (48 px remove), Send, the message joins the thread.
- **Tab labels (P2-3).** No cap: labels are 0.75rem (24 px at 200 %), `leading-4`, and wrap only between words. Tabs are
  `flex: 1 1 0` with `min-width: auto`, so they are equal when everything fits and a tab is never narrower than its
  longest word (short labels lend width; the four-tab Icelandic bar keeps every word whole at 200 %). Only if even that
  can't fit (`data-tight`: the five-tab Icelandic bar at 200 % on 360 px) do long words break, and then only at marked
  compound/syllable points (soft hyphens, `TAB_BREAKS`). `overflow-x: clip` on the bar stops a frame of overflow while
  the web font loads from widening the page. The bar's measured height (`--chrome-tabbar`) follows the wrapped labels.
  E2E: Icelandic at 100 % and 200 %, four and five tabs (the harness can turn the Feed flag on per device).
- **Streaming test (P3).** In `&slow=1` the fake reply streams on demand (`window.harnessStream`); the test scrolls back
  to an older message first, then streams six chunks and checks after each that the older message hasn't moved, and that
  the preview really grew.


## Implementation notes — PR 3 (v1.0.19)

- **Charts.** `ChartColors` carries the five canonical series (`--c-chart-1..5`) plus status colours (`info`, `warn`,
  `danger`) as separate fields; `seriesColor(i)` is `series[i]` with no override, so series 2 is `--c-chart-2` with its
  square marker and `8 4` dash, and the information blue never identifies a series. Bars get `useSeriesFills`: per-chart
  SVG patterns (series 1 solid, 2 diagonal hatch, 3 dots, 4 cross-hatch, 5 horizontal) with a 1 px surface stroke, and
  the legend's bar swatches use the same patterns, so all five series are distinguishable without colour. Grid solid
  (`--c-line`), tooltip flat on `surface-2`, cursor `surface-2`. Values and aggregation untouched.
- **Progress.** Sections are open (`mt-8 border-t-2 border-line-input`, `SectionTitle variant="heading"`); metric grids
  are ruled `auto-fit minmax(6.5rem)`; goals, body entries and records are ruled lists with wrapping text. Sections and
  their availability rules are unchanged; the Sections sheet lists exactly the rendered sections (E2E).
- **Library/picker/detail.** Ruled lists bleeding to the screen edge (`-mx-4 border-y divide-y`); names 16/24, metadata
  14/20, both wrap in full; filter chips 48 px with `border-ink` + check when on. Detail: `type-page` title, open
  sections under rules, load note as a ruled `surface-2` block with an `info` edge. `ExerciseGlyph` untouched.
- **History/session/templates.** Calendar cells 48 px with 2 px corners; workout mark a dot, activity mark a square.
  Session detail: one ruled section per exercise, set rows wrap (`basis-[6.5rem]` fields), actions auto-fit.
- **Nutrition.** `Card` removed from every nutrition screen: padded cards became open sections (`border-t-2
  border-line-input pt-4`, `data-flat="section"`), list cards became ruled lists (`-mx-4 border-y`, `data-flat="list"`).
  Chips, inputs and links are 48 px with 2 px corners; accent-soft icon wells and `rounded-xl/2xl` removed; checked
  items in the ingredient and shopping checklists use `surface-2 + border-ink + check` instead of ember. Two/three/four
  column grids became `auto-fit` so they reflow at 200 %.
- **Follow-up (a), cold-load overflow.** Root cause: Today's week stats were `grid-cols-3`; at 175–200 % the third
  column (~85 px) was narrower than the Icelandic word "hreyfingu" ("Tími í hreyfingu"), whose text overflowed its
  `dt`. With mobile emulation Chrome widens the layout viewport to contain overflow (`innerWidth` 379 vs visual 360), so
  every full-width fixed element (tab bar, toasts, header scrim) grew with it. It reproduced when the text scale applied
  to a fresh load while the web fonts were still loading (a frame-by-frame probe caught the spilled text at that moment
  and the viewport stayed wide afterwards); the exact interplay with font swap was not pinned down further. Fix: `auto-fit minmax(min(100%,6rem),1fr)` with `break-words` as a last resort. The regression test opens Today
  in a fresh context, scales while fonts load and asserts `innerWidth` = 360 and no spilled `dt`/`dd`.
- **Reflow fixes from the new specs.** `Segmented wrap` (PR 2) now gives equal-width 48 px options on one row while their
  labels fit (`flex-1 basis-12 min-w-fit`) and wraps at large text; PR 3 screens use it instead of the default 40 px
  control (whose invisible hit extension can't wrap) or `scroll`. Food Log's tabs wrap; recipe filter chips wrap their
  label; the storage health banner's dismiss button no longer has `-mr-2` (it pushed past the edge at 200 % and widened
  the layout viewport); Progress's range bar and the recipe action stack are sticky only when `useShortViewport()` is
  false, so at 175–200 % on 360×640 they don't cover the content.
- **Page header.** `Page`'s header wraps (`flex-wrap`, title `flex-1 basis-[9rem]`): one row at 100 %, the title on its
  own line at large text rather than broken mid-word (asserted with `brokenWords` on the library title at 175/200 %).
  Today's header does the same (wordmark basis 6rem; asserted with `overlaps` in the cold-load test).
- **Known, left for PR 4.** The local-storage health banner (`src/pwa/HealthBanner.tsx`, not a PR 3 file) keeps its
  icon and 48 px dismiss beside the text at 200 %, so the message wraps into a ~136 px column and fills a 360×640 screen
  until dismissed. Only its dismiss button's overflow (`-mr-2`) is fixed here.
- **Follow-up (b).** `src/app/tabLabels.ts` holds the soft-hyphenated labels per language and translation key; an entry
  is used only while its text (minus U+00AD) equals the current translation.
- **Follow-up (c).** The composer test clicks "Remove photo 1", expects the preview and button gone, re-attaches, then sends.

### PR 3 review round 1 (still v1.0.19)

- **P2-1, exercise picker at large text.** `PickerBody` pins its search/filter/fit panel (`sticky top-0`) only when
  `useShortViewport()` is false; at 360×640 and 175–200 % the panel was taller than the sheet's scroll area and covered
  every result, so there it scrolls away with the list. E2E opens the real Add and Swap pickers from the logger at
  175/200 % in EN and IS, hit-tests the first result and selects it with a real pointer click (the sheet closes and the
  picked exercise is in the workout).
- **P2-2, form sheets at 200 %.** Every `repeat(auto-fit,minmax(Xrem,1fr))` grid is now
  `minmax(min(Xrem,100%),1fr)` (Progress, session detail, Food Log, Targets, Nutrition, recipe detail), and `Field` is
  `min-w-0`, so a field shrinks to the ~278 px a 360 px sheet leaves instead of needing 288 px. E2E opens Log this meal,
  the new-custom-food form and the entry editor at 200 % (EN/IS) and asserts every control inside the sheet, no
  sideways scroll, 48 px targets and pointer hits.
- **P2-3, Body controls.** The selector + Add row wraps (`flex-wrap`); `Select` takes `fieldClassName` for its outer
  `Field` (the old `className` went to the native control), here `flex-1 basis-[12rem]`; Add is `shrink-0`. The Progress
  test seeds two bodyweight entries through the real editor, sweeps `select` too, and asserts the row's controls stay
  inside it at every scale and that Add wraps under the field at 200 %.
- **P2-4, real 48 px targets.** The recipe checklist's `label` (not the `li`) carries `min-h-12`; meal-plan recipe links
  are `flex min-h-12` (`data-testid="plan-recipe-link"`). New E2E generates a plan, then checks plan links and checkbox
  labels for 48 px and pointer hits at 100–200 % (EN/IS), and that a tap in a label's padding toggles only that item.
  That test found a further bug: an ingredient's Swap button squeezed the label to a few letters wide at 200 % (the
  row didn't wrap); the row now wraps (`flex-wrap`, label `basis-[12rem]`, action `shrink-0`), asserted per label.
- **Targets Save.** Running the sweep again showed Targets' sticky Save covering the form at 360×640 / 200 %; like the
  other pinned bars it is sticky only when `useShortViewport()` is false.
- **P3, cold-font test.** The cold-load test now routes every `.woff2` request from context creation and holds it, so
  onboarding never warms the fonts; it asserts that font requests are held and no `FontFace` is loaded, runs the width,
  spill and header-overlap checks, then releases the fonts, waits for them to load and runs the same checks again.
- **P3, tooltip swatches.** `ChartTip` rendered `url(#he-series-…)` (an SVG paint server) as a CSS background, which
  paints nothing. `TipSwatch` turns pattern paints into the same SVG `BarSwatch` the legend uses (unit-tested in
  `tests/unit/chartSwatch.test.tsx`); plain colours stay a CSS swatch.

## Implementation notes — PR 4 (v1.0.20)

Presentation and layout only. Onboarding drafts, plan generation, Accept & start and failure recovery; Settings
`?section=` groups, legacy hash anchors, retained drafts and save errors; theme/language/units, guest state, pending
uploads, backups and privacy controls; the data layer, Edge Functions and integrations are unchanged. No migration.

- **Onboarding.** `OptionCard` is a flat choice: 2 px control border and corners, 16/24 title and 14/20 body that wrap;
  selected = ink edge + `bg-accent-soft` + accent-ink rail + a filled check mark (radio round, checkbox square), never
  colour alone. Header and footer are opaque (no blur/wash); the header's status text wraps at 200 %. The equipment
  disclosure and the plan summary are open sections under rules. The week strip is ruled day cells (training day =
  raised surface with an ink top edge; highlighted day = rail + `aria-current`); a session name ending in a letter
  ("Full body A") shows that letter in the narrow cell and keeps the full name for screen readers, so 12 px text never
  breaks inside an Icelandic word. Session sections and "Why this plan?" are flat, warnings use `Notice`.
- **Settings.** `RowGroup` (new in `ui.tsx`) is the grouped construction: a full-bleed band with 1 px rules between
  rows (`data-flat="group"`), replacing `Card variant="grouped"` in Settings, Push, Data and Install. Two-column grids
  are auto-fit so they stack at large text. Theme options: 2 px radio boxes, selected = ink edge, soft fill and a check;
  the mini preview is flat (no streak flame, no washes).
- **Account/social.** Profile shortcuts are a row band; posts are ruled `<article>`s (pending posts get a dashed edge);
  the snapshot is a raised band with an edge; notifications are a ruled list with a rail on unread rows; avatar and icon
  wells are neutral. Auth, activity, programme and human-coaching screens: plain cards became open sections (2 px top
  rule) or row bands, `Card as="li"` lists became ruled rows, admin tabs use the selected construction, coach notes are
  an edge band.
- **Toasts and banners.** Toasts are opaque raised bands with a 2 px border, a 4 px semantic left edge, a 48 px dismiss
  and wrapping text; the coach cheer has no shadow. Health, update, sync and guest-import banners share `bannerClass`.
- **Shared controls.** `Segmented` labels wrap inside their segment (`min-w-0 break-words`) and the selected segment
  has an ink boundary; `ChipGroup` chips cap at the row width, wrap long compounds and use the ink-edge selected state.
- **Obsolete aliases removed** from `styles.css` (both themes and `@theme`): `surface-3`, `accent-strong`, `accent-2(-soft)`,
  `celebrate(-soft)`, `streak(-soft)`, `danger/warn/success-soft`, the `card-shadow`/`hero-shadow`/`tint-*` roles and
  their utility classes, and the `--radius-md…3xl` overrides (all corner classes now say `rounded-sm` or `rounded-none`
  explicitly). Card's `tint` prop is gone; illustrations use neutral tokens. `tests/unit/workshopSourceScan.test.ts`
  keeps `src` free of rounded-card radii, floating shadows, translucent washes, removed aliases and sub-12 px text (the
  theme picker's aria-hidden miniature is exempt).
- **Audit.** `tests/e2e/workshop-settings.spec.ts`: every onboarding question (plus the opened equipment disclosure) and
  the plan, the Settings index, all five groups, Data, Install and Profile at 175 % and 200 % on 360×640, EN/IS and
  light/dark: no side scroll, nothing cut off, real 48 px targets that pointer hits land on, no rounded/shadowed/washed
  boxes; keyboard focus ring and Space selection on onboarding; theme selection construction; toast construction and
  wrap at 200 %; reduced motion. The audit found and fixed three 200 % overflows (onboarding header text, `Segmented`
  labels, long Icelandic chips). The shared e2e helpers now treat content hidden by a closed `<details>` as invisible,
  and `minTarget`/`hitFailures` fail when nothing visible matches (the PR 3 P3: nutrition and library sheet helpers
  now select `dialog[open]` and assert a nonzero count).
- Remaining `Card` uses (Progress, Summary, Train, Coach proposal cards) are the flat 0 px variants from PRs 1–3.

### PR 4 — product-owner additions (v1.0.20)

- **Discard workout** (logger header). A bordered danger button with an icon and the visible word "Discard"
  (accessible name "Discard workout"), `min-h-12 min-w-12`, in the sticky header, so it is on screen at any scroll
  position; at narrow/large-text widths the header becomes two rows (container query) instead of overflowing. The
  confirmation is the shared `ConfirmDialog` with `danger`: the safe action (Keep training) is focused on open and
  marked `data-safe-default`; the destructive action is the danger fill. Body copy says how many logged sets won't be
  saved and that the workout won't resume.
- **Suggested values.** A pre-filled set value is a suggestion until the person types, commits or ticks it:
  `text-faint` at normal weight (placeholder-like), then `text-ink` semibold. Contrast is unit-tested (faint on the
  field ≥ 3:1 in both themes, and clearly below ink). Completed rows are ink, not muted.
- **Logo.** "02 Added Load": the H (uprights + bar) in theme ink, outer plates in Ember `#FF694F`; 0–2 px corners;
  launcher files on opaque full-bleed charcoal `#17191B`. Favicons have their own pixel grid (32) and a simplified
  drawing (16). The lockup sets HARD EARNED in Barlow Semi Condensed 700 as outlined paths at half the mark height.
  Sources and generator: `brand/hard-earned/assets/svg/`, `scripts/brand/`.
- **Review round 1.** A confirmation whose action is running (`ConfirmDialog busy`) can't be dismissed: Cancel and
  the close button are disabled, and Escape and backdrop taps are ignored (`Sheet dismissible={false}`).

