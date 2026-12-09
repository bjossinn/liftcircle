import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Drumstick, History, Minus, Pencil, Plus, RefreshCw, Scale, Settings2, ShoppingCart, Shuffle, Trash2 } from 'lucide-react';
import {
  Button, ChipGroup, ConfirmDialog, EmptyState, IconButton, ListRow, Notice, NumberInput, Page, SectionTitle, Segmented, Select, Sheet, Spinner,
} from '@/components/ui';
import { useToast } from '@/components/toast';
import { useApp } from '@/state/app';
import { useLiveQuery } from 'dexie-react-hooks';
import { alive, kvGet, kvSet, newRecord, saveRecord } from '@/db/repo';
import { addDays, formatDate, startOfWeek, todayISO } from '@/lib/dates';
import type { Allergen, BudgetPref, DietPrefs, DietTag, ID, MealPlan, MealPlanExtra, MealPlanItem, MealSlot } from '@/domain/types';
import { INGREDIENTS } from '@/data/ingredients';
import { RECIPES, RECIPES_BY_ID } from '@/data/recipes';
import {
  ALLERGEN_LABELS, MEAL_ORDER, allergenLabel, allowedSubstitutes, dietTagLabel, displayMacro, mealLabel, recipeMatches, recipeMinutes, LEFT_OUT,
} from '@/domain/nutrition/recipes';
import { ingredientDisplayName, recipeDisplayName } from '@/data/catalogText';
import { useT } from '@/i18n';
import {
  addPlanItem, allowedAddOns, balancePlan, extraText, generateMealPlan, planItemNutrition, planStatus, planTextContext, planWarnings, PORTION_STEP, PROTEIN_ADDONS,
  rankedCandidates, removePlanItem, replacePlanDay, swapMeal, updatePlanItem, type PlanDayStatus, type PlanPrefs,
} from '@/domain/nutrition/mealplan';
import { AllergenNote, prefsFromAccount, useWeekPlan } from './shared';
import { recipeLink } from './recipeLink';
import { NoMealPlanArt } from '@/components/illustrations';
import { ProteinPicker, ProteinsForm, proteinPrefsSummary } from './ProteinPicker';

const VARIANT_KEY = 'nutrition:planVariant';

/** `template` (with "\u0000" where the bold part goes) rendered with `value` in bold. */
function withBold(template: string, value: string) {
  const [before, after = ''] = template.split('\u0000');
  return (
    <>
      {before}
      <span className="font-semibold">{value}</span>
      {after}
    </>
  );
}

export default function MealPlanPage() {
  const nav = useNavigate();
  const { account, db } = useApp();
  const toast = useToast();
  const { t, tp, language } = useT();
  const today = todayISO(account.settings.timeZone);
  const thisWeek = startOfWeek(today, account.settings.weekStart);
  // ?week=YYYY-MM-DD (e.g. from the training assistant's "Add and edit") opens that week.
  const [params] = useSearchParams();
  const [weekStart, setWeekStart] = useState(() => {
    const w = params.get('week');
    return w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? startOfWeek(w, account.settings.weekStart) : thisWeek;
  });
  const plan = useWeekPlan(weekStart);
  const [showEarlier, setShowEarlier] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Today first: days already past go in a collapsed "Earlier this week" section at the end. A week that is
  // entirely past (or entirely ahead) shows in date order.
  const { upcoming, earlier } = useMemo(() => {
    const idx = plan ? plan.days.map((_, i) => i) : [];
    const ahead = idx.filter((i) => plan!.days[i].date >= today);
    return ahead.length ? { upcoming: ahead, earlier: idx.filter((i) => plan!.days[i].date < today) } : { upcoming: idx, earlier: [] as number[] };
  }, [plan, today]);
  const [busy, setBusy] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [proteinsOpen, setProteinsOpen] = useState(false);
  const [editing, setEditing] = useState<{ date: string; item: MealPlanItem } | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const prefs = useMemo(() => prefsFromAccount(account), [account]);
  // Warnings, totals and gaps are derived from the saved plan and current settings, so they survive a reload
  // and update after swaps, portion changes, substitutions, edits and target changes.
  const textCtx = useMemo(() => planTextContext(language), [language]);
  const warnings = useMemo(() => (plan ? planWarnings(plan, prefs, textCtx) : []), [plan, prefs, textCtx]);
  const status = useMemo(() => (plan ? planStatus(plan, prefs, textCtx) : null), [plan, prefs, textCtx]);
  const energyTarget = prefs.kcalTarget != null;
  const canBalanceAll = !!status?.days.some((d) => d.balanced);

  async function save(next: MealPlan) {
    try {
      await saveRecord('meal_plans', next, db);
    } catch {
      toast.show(t('aiCard.mealPlan.saveError'), { tone: 'error' });
    }
  }

  /** `diet` overrides the saved preferences (used right after saving new protein choices, before the account state updates). */
  async function generate(existing: MealPlan | null, diet?: DietPrefs) {
    setBusy(true);
    try {
      const variant = ((await kvGet<number>(VARIANT_KEY, db)) ?? 0) + (existing ? 1 : 0);
      await kvSet(VARIANT_KEY, variant, db);
      const source = diet ? { ...account, profile: { ...account.profile, diet } } : account;
      const { plan: draft } = generateMealPlan(weekStart, prefsFromAccount(source, variant));
      await saveRecord('meal_plans', existing ? { ...existing, ...draft } : newRecord(draft), db);
      toast.show(existing ? t('nutrition.mealPlan.new_plan_generated') : t('nutrition.mealPlan.plan_ready'), { tone: 'success' });
    } catch {
      toast.show(t('nutrition.mealPlan.could_not_create_the_plan_please'), { tone: 'error' });
    } finally {
      setBusy(false);
      setConfirmRegen(false);
    }
  }

  const renderDay = (dayIdx: number) => {
    if (!plan || !status) return null;
    const day = plan.days[dayIdx];
    const st = status.days[dayIdx];
    const n = st.totals;
    return (
      <section key={day.date} aria-labelledby={`d-${day.date}`}>
        <SectionTitle
          id={`d-${day.date}`}
          action={
            <IconButton label={t('nutrition.mealPlan.add_a_meal_on_x', { date: formatDate(day.date) })} size="sm" onClick={() => setAdding(day.date)}>
              <Plus className="size-5" />
            </IconButton>
          }
        >
          {day.date === today ? t('nav.today') : formatDate(day.date, { weekday: 'long', day: 'numeric', month: 'short' })}
        </SectionTitle>
        <div className="-mx-4 border-y border-line" data-flat="list">
          {day.items.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted">{t('nutrition.mealPlan.no_meals_planned')}</p>
          ) : (
            <ul className="divide-y divide-line">
              {[...day.items]
                .sort((a, b) => MEAL_ORDER.indexOf(a.slot) - MEAL_ORDER.indexOf(b.slot))
                .map((it) => {
                  const r = RECIPES_BY_ID.get(it.recipeId);
                  if (!r) return null;
                  const m = planItemNutrition(it, RECIPES_BY_ID);
                  const name = recipeDisplayName(r, language);
                  return (
                    <li key={it.id} className="flex items-center gap-1 pl-4 pr-1 py-2 min-h-16">
                      <div className="min-w-0 flex-1">
                        <div className="text-[0.875rem] leading-5 text-muted break-words">{mealLabel(it.slot, language)}</div>
                        {/* The item's ingredient swaps travel with the link, so removed ingredients stay removed. */}
                        <Link to={recipeLink(r.id, it.swaps)} className="text-[1rem] leading-6 font-medium underline-offset-4 hover:underline flex items-center min-h-12 break-words" data-testid="plan-recipe-link">
                          {name}
                        </Link>
                        {it.extras?.length ? (
                          <div className="text-[0.875rem] leading-5 text-ink break-words">+ {it.extras.map((e) => extraText(e, undefined, language)).join(', ')}</div>
                        ) : null}
                        <div className="text-[0.875rem] leading-5 text-muted break-words">
                          {tp('nutrition.mealPlan.item_meta', it.servings, { protein: displayMacro(m.protein, 'protein'), kcal: displayMacro(m.kcal, 'kcal') })}
                          {it.swaps?.length ? ` · ${t('nutrition.mealPlan.with_swaps')}` : ''}
                        </div>
                      </div>
                      <IconButton label={t('nutrition.mealPlan.swap_x_for_another_recipe', { recipe: name })} size="sm" onClick={() => save(swapMeal(plan, day.date, it.id, prefs))}>
                        <Shuffle className="size-4" />
                      </IconButton>
                      <IconButton label={t('foodLog.editNamed', { name })} size="sm" onClick={() => setEditing({ date: day.date, item: it })}>
                        <Pencil className="size-4" />
                      </IconButton>
                    </li>
                  );
                })}
            </ul>
          )}
          <div className="px-4 py-2.5 border-t border-line text-[0.875rem] leading-5 text-muted tabular">
            <span className={st.state === 'on_target' ? 'text-success font-semibold' : st.state === 'short' || st.state === 'over' ? 'text-warn font-medium' : ''}>
              {st.state === 'on_target' && <CheckCircle2 className="inline size-4 mr-1 -mt-0.5" aria-hidden />}
              {st.proteinTarget != null
                ? t('nutrition.mealPlan.day_total_target', { protein: displayMacro(n.protein, 'protein'), target: st.proteinTarget })
                : t('nutrition.mealPlan.day_total', { protein: displayMacro(n.protein, 'protein') })}
            </span>
            {' · '}
            {st.kcalTarget != null
              ? t('nutrition.mealPlan.day_kcal_target', { kcal: displayMacro(n.kcal, 'kcal'), target: st.kcalTarget })
              : t('nutrition.mealPlan.day_kcal_info', { kcal: displayMacro(n.kcal, 'kcal') })}
            {' · '}
            {t('nutrition.mealPlan.day_carbs_fat', { carbs: displayMacro(n.carbs, 'carbs'), fat: displayMacro(n.fat, 'fat') })}
          </div>
          {st.message && <DayGap status={st} onBalance={st.balanced ? () => save(replacePlanDay(plan, st.balanced!)) : undefined} />}
        </div>
      </section>
    );
  };

  const back = (
    <IconButton label={t('common.back')} onClick={() => nav(-1)} iconSize="lg">
      <ChevronLeft />
    </IconButton>
  );

  return (
    <Page
      title={t('nutrition.home.meal_plan')}
      back={back}
      actions={
        <>
          <IconButton label={t('nutrition.mealPlan.past_meal_plans')} onClick={() => setHistoryOpen(true)}>
            <History className="size-5" />
          </IconButton>
          <IconButton label={t('nutrition.mealPlan.plan_preferences')} onClick={() => setPrefsOpen(true)}>
            <Settings2 className="size-5" />
          </IconButton>
        </>
      }
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <IconButton label={t('nutrition.mealPlan.previous_week')} onClick={() => setWeekStart(addDays(weekStart, -7))}>
          <ChevronLeft className="size-5" />
        </IconButton>
        <div className="text-center">
          <div className="font-semibold">{weekStart === thisWeek
              ? t('today.thisWeek')
              : weekStart === addDays(thisWeek, 7)
                ? t('format.relative.nextWeek')
                : t('nutrition.mealPlan.week_of_x', { date: formatDate(weekStart) })}</div>
          <div className="text-[0.875rem] leading-5 text-muted break-words">
            {formatDate(weekStart, { day: 'numeric', month: 'short' })} – {formatDate(addDays(weekStart, 6), { day: 'numeric', month: 'short' })}
          </div>
        </div>
        <IconButton label={t('format.relative.nextWeek')} onClick={() => setWeekStart(addDays(weekStart, 7))}>
          <ChevronRight className="size-5" />
        </IconButton>
      </div>
      {weekStart !== thisWeek && (
        <div className="flex justify-center -mt-1 mb-3">
          <Button size="sm" variant="ghost" onClick={() => setWeekStart(thisWeek)}>
            {t('nutrition.mealPlan.back_to_this_week')}
          </Button>
        </div>
      )}

      {plan === undefined ? (
        <Spinner />
      ) : plan === null ? (
        <div className="-mx-4 border-y border-line" data-flat="list">
          <EmptyState
            illustration={<NoMealPlanArt />}
            title={t('nutrition.mealPlan.no_plan_for_this_week')}
            body={<PrefsSummary diet={account.profile.diet} />}
            action={
              <div className="flex flex-col gap-2 w-full max-w-xs">
                <Button variant="primary" loading={busy} onClick={() => generate(null)}>
                  {t('nutrition.mealPlan.generate_a_week_plan')}
                </Button>
                <Button variant="ghost" icon={<Drumstick className="size-4" />} onClick={() => setProteinsOpen(true)}>
                  {t('nutrition.mealPlan.proteins')}
                </Button>
                <Button variant="ghost" onClick={() => setPrefsOpen(true)}>
                  {t('nutrition.mealPlan.adjust_preferences')}
                </Button>
              </div>
            }
          />
        </div>
      ) : (
        <>
          {status && prefs.proteinTarget != null && status.withTarget > 0 && (
            <Notice tone={status.onTarget === status.withTarget ? 'accent' : 'warn'} className="mb-2">
              <p>
                {withBold(
                  t(energyTarget ? 'nutrition.mealPlan.and_x_kcal_energy_target' : 'nutrition.mealPlan.within', {
                    days: '\u0000',
                    tolerance: status.days.find((d) => d.tolerance != null)?.tolerance ?? 0,
                    target: prefs.proteinTarget,
                    kcal: prefs.kcalTarget ?? 0,
                  }),
                  tp('nutrition.mealPlan.days_count', status.withTarget, { done: status.onTarget }),
                )}
              </p>
              {!energyTarget && <p className="type-support text-muted mt-1">{t('nutrition.mealPlan.youre_tracking_protein_only_so_calories')}</p>}
              {canBalanceAll && (
                <Button className="mt-2" icon={<Scale className="size-4" />} onClick={() => save(balancePlan(plan, prefs))}>
                  {t('nutrition.mealPlan.balance_all_days')}
                </Button>
              )}
            </Notice>
          )}
          {warnings.map((w) => (
            <Notice key={w} tone="warn" className="mb-2">
              {w}
            </Notice>
          ))}
          <div className="flex gap-2">
            <Link to={`/nutrition/shopping?week=${weekStart}`} className="flex-1 inline-flex items-center justify-center gap-2 min-h-12 rounded-sm ember-fill font-semibold px-4">
              <ShoppingCart className="size-4" aria-hidden /> {t('nutrition.mealPlan.shopping_list')}
            </Link>
            <IconButton label={t('nutrition.mealPlan.proteins')} className="border border-line" onClick={() => setProteinsOpen(true)}>
              <Drumstick className="size-5" />
            </IconButton>
            <Button icon={<RefreshCw className="size-4" />} onClick={() => setConfirmRegen(true)}>
              {t('nutrition.mealPlan.regenerate')}
            </Button>
          </div>
          {upcoming.map((dayIdx) => renderDay(dayIdx))}
          {earlier.length > 0 && (
            <button
              type="button"
              aria-expanded={showEarlier}
              onClick={() => setShowEarlier((v) => !v)}
              className="mt-4 w-full flex items-center justify-between gap-2 min-h-12 px-4 rounded-sm border-2 border-line-input text-sm font-semibold hover:bg-surface-2"
            >
              <span>{tp('nutrition.mealPlan.earlier_days', earlier.length)}</span>
              <ChevronDown className={`size-4 text-muted transition-transform${showEarlier ? ' rotate-180' : ''}`} aria-hidden />
            </button>
          )}
          {showEarlier && earlier.map((dayIdx) => renderDay(dayIdx))}
          <p className="type-support text-muted mt-4 px-1">{t('nutrition.mealPlan.plans_are_a_starting_point_built')}</p>
          <AllergenNote className="mt-2 px-1" />
        </>
      )}

      <ConfirmDialog
        open={confirmRegen}
        title={t('nutrition.mealPlan.generate_a_new_plan')}
        body={t('nutrition.mealPlan.this_replaces_this_weeks_meals_and')}
        confirmLabel={t('nutrition.mealPlan.generate')}
        busy={busy}
        onConfirm={() => generate(plan ?? null)}
        onCancel={() => setConfirmRegen(false)}
      />
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={t('nutrition.mealPlan.edit_meal')}>
        {editing && plan && (
          <ItemEditor
            key={editing.item.id}
            item={plan.days.find((d) => d.date === editing.date)?.items.find((i) => i.id === editing.item.id) ?? editing.item}
            prefs={prefs}
            onChange={(patch) => save(updatePlanItem(plan, editing.date, editing.item.id, patch))}
            onSwapMeal={() => save(swapMeal(plan, editing.date, editing.item.id, prefs))}
            onRemove={() => {
              void save(removePlanItem(plan, editing.date, editing.item.id));
              setEditing(null);
            }}
            onDone={() => setEditing(null)}
          />
        )}
      </Sheet>
      <Sheet open={!!adding} onClose={() => setAdding(null)} title={t('nutrition.mealPlan.add_a_meal')}>
        {adding && plan && (
          <AddMeal
            onAdd={(slot, recipeId) => {
              void save(addPlanItem(plan, adding, slot, recipeId));
              setAdding(null);
            }}
          />
        )}
      </Sheet>
      <PrefsSheet open={prefsOpen} onClose={() => setPrefsOpen(false)} />
      <Sheet open={proteinsOpen} onClose={() => setProteinsOpen(false)} title={t('nutrition.mealPlan.proteins')}>
        {proteinsOpen && (
          <ProteinsForm
            hasPlan={!!plan}
            busy={busy}
            onRebuild={async (diet) => {
              await generate(plan ?? null, diet);
              setProteinsOpen(false);
            }}
            onDone={() => setProteinsOpen(false)}
          />
        )}
      </Sheet>
      <Sheet open={historyOpen} onClose={() => setHistoryOpen(false)} title={t('nutrition.mealPlan.past_meal_plans')}>
        {historyOpen && (
          <PastPlans
            thisWeek={thisWeek}
            current={weekStart}
            onPick={(w) => {
              setWeekStart(w);
              setShowEarlier(false);
              setHistoryOpen(false);
            }}
          />
        )}
      </Sheet>
    </Page>
  );
}

/** Weeks before this one that have a saved plan, newest first. Tapping one opens that week on this screen. */
function PastPlans({ thisWeek, current, onPick }: { thisWeek: string; current: string; onPick: (weekStart: string) => void }) {
  const { db } = useApp();
  const { t, tp } = useT();
  const weeks = useLiveQuery(async () => {
    const rows = alive(await db.mealPlans.where('weekStart').below(thisWeek).toArray());
    const latest = new Map<string, MealPlan>();
    for (const r of rows) if (!latest.has(r.weekStart) || latest.get(r.weekStart)!.updatedAt < r.updatedAt) latest.set(r.weekStart, r);
    return [...latest.values()].sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1));
  }, [db, thisWeek]);
  if (weeks === undefined) return <Spinner />;
  if (weeks.length === 0) return <p className="text-sm text-muted">{t('nutrition.mealPlan.no_earlier_meal_plans_yet_plans')}</p>;
  return (
    <ul className="-mx-4 divide-y divide-line">
      {weeks.map((p) => {
        const meals = p.days.reduce((n, d) => n + d.items.length, 0);
        const label = p.weekStart === addDays(thisWeek, -7) ? t('nutrition.mealPlan.last_week') : t('nutrition.mealPlan.week_of_x', { date: formatDate(p.weekStart, { day: 'numeric', month: 'short' }) });
        return (
          <li key={p.weekStart}>
            <ListRow
              title={label}
              subtitle={tp(p.weekStart === current ? 'nutrition.mealPlan.past_subtitle_showing' : 'nutrition.mealPlan.past_subtitle', meals, {
                from: formatDate(p.weekStart, { day: 'numeric', month: 'short' }),
                to: formatDate(addDays(p.weekStart, 6), { day: 'numeric', month: 'short' }),
              })}
              right={<ChevronRight className="size-4" />}
              onClick={() => onPick(p.weekStart)}
            />
          </li>
        );
      })}
    </ul>
  );
}

function PrefsSummary({ diet }: { diet: DietPrefs }) {
  const { t, tp, language, locale } = useT();
  const lower = (x: string) => x.toLocaleLowerCase(locale);
  const bits = [
    tp('nutrition.mealPlan.summary.meals', diet.mealsPerDay || 3),
    t('nutrition.mealPlan.summary.up_to', { minutes: diet.maxCookMinutes || 30 }),
    diet.budget === 'low' ? t('nutrition.mealPlan.summary.budget_low') : diet.budget === 'medium' ? t('nutrition.mealPlan.summary.budget_medium') : null,
    ...diet.tags.map((tag) => lower(dietTagLabel(tag, language))),
    diet.allergens.length ? t('nutrition.mealPlan.summary.avoiding', { allergens: diet.allergens.map((a) => lower(allergenLabel(a, language))).join(', ') }) : null,
    proteinPrefsSummary(diet.proteinPrefs, language) || null,
  ].filter(Boolean);
  return <>{t('nutrition.mealPlan.well_build_seven_days_from_the', { details: bits.join(', ') })}</>;
}

/** The visible gap for one day, why it exists, and practical changes (derived from the saved plan). */
function DayGap({ status, onBalance }: { status: PlanDayStatus; onBalance?: () => void }) {
  const { t } = useT();
  return (
    <div className="px-4 py-3 border-t border-line bg-surface-2 border-l-[3px] border-l-warn text-sm" role="status">
      <p>{status.message}</p>
      {status.suggestions.length > 0 && (
        <ul className="mt-2 list-disc pl-5 type-support text-muted space-y-1">
          {status.suggestions.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
      {onBalance && (
        <Button className="mt-2" icon={<Scale className="size-4" />} onClick={onBalance}>
          {t('nutrition.mealPlan.balance_this_day')}
        </Button>
      )}
    </div>
  );
}

function ItemEditor({
  item, prefs, onChange, onSwapMeal, onRemove, onDone,
}: { item: MealPlanItem; prefs: PlanPrefs; onChange: (p: Partial<MealPlanItem>) => void; onSwapMeal: () => void; onRemove: () => void; onDone: () => void }) {
  const r = RECIPES_BY_ID.get(item.recipeId);
  const { t, language } = useT();
  const ingName = (id: ID) => ingredientDisplayName(id, language);
  const sideOptions = useMemo(
    () => allowedAddOns(item.slot, prefs).filter((a) => a.minutes === 0 || (r ? recipeMinutes(r) : 0) + a.minutes <= prefs.maxCookMinutes),
    [item.slot, prefs, r],
  );
  const [sideId, setSideId] = useState<ID>('');
  if (!r) return null;
  const swaps = item.swaps ?? [];
  const m = planItemNutrition(item, RECIPES_BY_ID);
  const subs = (id: ID) => allowedSubstitutes(r, id, prefs.proteinExcluded);
  const swappable = r.ingredients.filter((i) => subs(i.ingredientId).length > 0 || swaps.some((s) => s.from === i.ingredientId));
  const extras = item.extras ?? [];
  const setExtras = (next: MealPlanExtra[]) => onChange({ extras: next });
  const chosenSide = sideOptions.some((a) => a.ingredientId === sideId) ? sideId : sideOptions.find((a) => !extras.some((e) => e.ingredientId === a.ingredientId))?.ingredientId ?? '';
  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="font-semibold">{recipeDisplayName(r, language)}</div>
        <div className="text-sm text-muted">
          {t(extras.length ? 'nutrition.mealPlan.item_macros_sides' : 'nutrition.mealPlan.item_macros', {
            protein: displayMacro(m.protein, 'protein'),
            kcal: displayMacro(m.kcal, 'kcal'),
            carbs: displayMacro(m.carbs, 'carbs'),
            fat: displayMacro(m.fat, 'fat'),
          })}
        </div>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium" id="plan-serv">
          {t('foodLog.custom.servings')}
        </span>
        <div className="flex items-center gap-2" role="group" aria-labelledby="plan-serv">
          <IconButton label={t('nutrition.mealPlan.fewer_servings')} className="border border-line" disabled={item.servings <= 0.5} onClick={() => onChange({ servings: Math.max(0.5, item.servings - PORTION_STEP) })}>
            <Minus className="size-4" />
          </IconButton>
          <span className="w-10 text-center font-semibold tabular" aria-live="polite">
            {item.servings}
          </span>
          <IconButton label={t('nutrition.mealPlan.more_servings')} className="border border-line" disabled={item.servings >= 6} onClick={() => onChange({ servings: Math.min(6, item.servings + PORTION_STEP) })}>
            <Plus className="size-4" />
          </IconButton>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">{t('nutrition.mealPlan.protein_sides')}</h3>
        {extras.length === 0 && <p className="type-support text-muted">{t('nutrition.mealPlan.none_add_one_to_raise_this')}</p>}
        {extras.map((e, i) => {
          const amounts = PROTEIN_ADDONS.find((a) => a.ingredientId === e.ingredientId)?.amounts ?? [e.grams];
          const down = [...amounts].reverse().find((g) => g < e.grams);
          const up = amounts.find((g) => g > e.grams);
          const text = extraText(e, undefined, language);
          return (
            <div key={`${e.ingredientId}-${i}`} className="flex items-center gap-1">
              <span className="flex-1 text-sm">{text}</span>
              <IconButton label={t('nutrition.mealPlan.less_x', { item: text })} size="sm" className="border border-line" disabled={down == null} onClick={() => down != null && setExtras(extras.map((x, k) => (k === i ? { ...x, grams: down } : x)))}>
                <Minus className="size-4" />
              </IconButton>
              <IconButton label={t('nutrition.mealPlan.more_x', { item: text })} size="sm" className="border border-line" disabled={up == null} onClick={() => up != null && setExtras(extras.map((x, k) => (k === i ? { ...x, grams: up } : x)))}>
                <Plus className="size-4" />
              </IconButton>
              <IconButton label={t('nutrition.mealPlan.remove_x', { item: text })} size="sm" onClick={() => setExtras(extras.filter((_, k) => k !== i))}>
                <Trash2 className="size-4" />
              </IconButton>
            </div>
          );
        })}
        {sideOptions.length > 0 ? (
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Select label={t('nutrition.mealPlan.add_a_protein_side')} value={chosenSide} onChange={(ev) => setSideId(ev.target.value)}>
                {sideOptions.map((a) => (
                  <option key={a.ingredientId} value={a.ingredientId}>
                    {ingName(a.ingredientId)}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              disabled={!chosenSide}
              onClick={() => {
                const a = sideOptions.find((x) => x.ingredientId === chosenSide);
                if (!a) return;
                const grams = a.amounts[Math.floor((a.amounts.length - 1) / 2)];
                const existing = extras.findIndex((x) => x.ingredientId === a.ingredientId);
                setExtras(existing >= 0 ? extras : [...extras, { ingredientId: a.ingredientId, grams }]);
              }}
            >
              {t('foodLog.add')}
            </Button>
          </div>
        ) : (
          <p className="type-support text-muted">{t('nutrition.mealPlan.no_protein_sides_fit_your_allergy')}</p>
        )}
      </div>
      {swappable.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold">{t('nutrition.mealPlan.ingredient_swaps')}</h3>
          {swappable.map((ri) => {
            const cur = swaps.find((s) => s.from === ri.ingredientId)?.to ?? ri.ingredientId;
            return (
              <Select
                key={ri.ingredientId}
                label={ingName(ri.ingredientId)}
                value={cur}
                onChange={(e) => {
                  const to = e.target.value;
                  const rest = swaps.filter((s) => s.from !== ri.ingredientId);
                  onChange({ swaps: to === ri.ingredientId ? rest : [...rest, { from: ri.ingredientId, to }] });
                }}
              >
                <option value={ri.ingredientId}>{t('nutrition.mealPlan.ingredient_original', { name: ingName(ri.ingredientId) })}</option>
                {[...new Set([...subs(ri.ingredientId), ...(cur !== ri.ingredientId ? [cur] : [])])].map((a) => (
                  <option key={a} value={a}>
                    {a === LEFT_OUT ? t('nutrition.mealPlan.left_out') : ingName(a)}
                  </option>
                ))}
              </Select>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap gap-2 justify-between pt-1">
        <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={onRemove}>
          {t('common.remove')}
        </Button>
        <div className="flex gap-2">
          <Button icon={<Shuffle className="size-4" />} onClick={onSwapMeal}>
            {t('nutrition.mealPlan.different_recipe')}
          </Button>
          <Button variant="primary" onClick={onDone}>
            {t('workout.done')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function AddMeal({ onAdd }: { onAdd: (slot: MealSlot, recipeId: ID) => void }) {
  const { account } = useApp();
  const { t, language } = useT();
  const [slot, setSlot] = useState<MealSlot>('snack');
  const prefs = useMemo(() => prefsFromAccount(account), [account]);
  const options = useMemo(() => {
    const ranked = rankedCandidates(slot, { ...prefs, maxCookMinutes: 999 }).recipes;
    return ranked.length ? ranked : RECIPES.filter((r) => recipeMatches(r, { excludeAllergens: prefs.allergens, tags: prefs.tags, excludeProteinGroups: prefs.proteinExcluded }));
  }, [slot, prefs]);
  const [recipeId, setRecipeId] = useState<ID>('');
  const chosen = options.some((o) => o.id === recipeId) ? recipeId : options[0]?.id ?? '';
  return (
    <div className="flex flex-col gap-3">
      <Segmented wrap label={t('aiCard.recipe.meal')} value={slot} onChange={setSlot} options={MEAL_ORDER.map((m) => ({ value: m, label: mealLabel(m, language) }))} />
      {options.length === 0 ? (
        <p className="text-sm text-muted">{t('nutrition.mealPlan.no_recipes_match_your_diet_allergy')}</p>
      ) : (
        <Select label={t('aiCard.mealPlan.recipeFallback')} value={chosen} onChange={(e) => setRecipeId(e.target.value)}>
          {options.map((r) => (
            <option key={r.id} value={r.id}>
              {recipeDisplayName(r, language)}
            </option>
          ))}
        </Select>
      )}
      <Button variant="primary" disabled={!chosen} onClick={() => onAdd(slot, chosen)}>
        {t('nutrition.mealPlan.add_to_day')}
      </Button>
    </div>
  );
}

const DIET_OPTIONS: DietTag[] = ['vegetarian', 'vegan', 'pescatarian', 'dairy_free', 'gluten_free', 'high_protein'];

function PrefsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT();
  return (
    <Sheet open={open} onClose={onClose} title={t('nutrition.mealPlan.plan_preferences')}>
      {open && <PrefsForm onDone={onClose} />}
    </Sheet>
  );
}

function PrefsForm({ onDone }: { onDone: () => void }) {
  const { account, updateAccount } = useApp();
  const toast = useToast();
  const { t, language, locale } = useT();
  const ingName = (id: ID) => ingredientDisplayName(id, language);
  const [d, setD] = useState<DietPrefs>(account.profile.diet);
  const [dislikeQuery, setDislikeQuery] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await updateAccount((a) => ({ ...a, profile: { ...a.profile, diet: d }, nutrition: { ...a.nutrition, mealsPerDay: d.mealsPerDay } }));
      toast.show(t('nutrition.mealPlan.preferences_saved_regenerate_the_plan_to'), { tone: 'success' });
      onDone();
    } catch {
      toast.show(t('foodLog.saveError'), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }
  const dq = dislikeQuery.trim();
  const dislikeMatches = dq
    ? INGREDIENTS.filter(
        (i) =>
          (i.name.toLowerCase().includes(dq.toLowerCase()) || ingName(i.id).toLocaleLowerCase(locale).includes(dq.toLocaleLowerCase(locale))) &&
          !d.dislikedIngredientIds.includes(i.id),
      ).slice(0, 6)
    : [];
  return (
    <div className="flex flex-col gap-4">
      <NumberInput label={t('nutrition.mealPlan.meals_per_day')} value={d.mealsPerDay} decimals={false} min={1} max={6} onChange={(v) => v != null && setD({ ...d, mealsPerDay: v })} hint={t('nutrition.mealPlan.4_or_more_adds_snacks')} />
      <Select label={t('nutrition.mealPlan.maximum_cooking_time')} value={String(d.maxCookMinutes)} onChange={(e) => setD({ ...d, maxCookMinutes: Number(e.target.value) })}>
        {[15, 20, 30, 45, 60, 90].map((m) => (
          <option key={m} value={m}>
            {t('nutrition.mealPlan.minutes_option', { minutes: m })}
          </option>
        ))}
      </Select>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{t('nutrition.mealPlan.budget')}</span>
        <Segmented<BudgetPref>
          wrap
          label={t('nutrition.mealPlan.budget')}
          value={d.budget}
          onChange={(budget) => setD({ ...d, budget })}
          options={[
            { value: 'low', label: t('nutrition.mealPlan.low') },
            { value: 'medium', label: t('nutrition.mealPlan.medium') },
            { value: 'any', label: t('nutrition.mealPlan.budget_any') },
          ]}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{t('nutrition.mealPlan.diet')}</span>
        <ChipGroup label={t('nutrition.mealPlan.diet')} values={d.tags} onChange={(tags) => setD({ ...d, tags })} options={DIET_OPTIONS.map((tag) => ({ value: tag, label: dietTagLabel(tag, language) }))} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{t('nutrition.mealPlan.allergies_intolerances_to_avoid')}</span>
        <ChipGroup<Allergen>
          label={t('nutrition.mealPlan.allergens')}
          values={d.allergens}
          onChange={(allergens) => setD({ ...d, allergens })}
          options={(Object.keys(ALLERGEN_LABELS) as Allergen[]).map((a) => ({ value: a, label: allergenLabel(a, language) }))}
        />
      </div>
      <div className="flex flex-col gap-1.5" role="group" aria-labelledby="prefs-proteins">
        <span id="prefs-proteins" className="text-sm font-medium">
          {t('nutrition.mealPlan.proteins')}
        </span>
        <ProteinPicker value={d.proteinPrefs} onChange={(proteinPrefs) => setD({ ...d, proteinPrefs })} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="dislike-q" className="text-sm font-medium">
          {t('nutrition.mealPlan.ingredients_youd_rather_skip')}
        </label>
        {d.dislikedIngredientIds.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {d.dislikedIngredientIds.map((id) => (
              <button
                key={id}
                type="button"
                className="min-h-12 px-3 rounded-sm border-2 border-line-input text-sm inline-flex items-center gap-1 hover:bg-surface-2"
                onClick={() => setD({ ...d, dislikedIngredientIds: d.dislikedIngredientIds.filter((x) => x !== id) })}
                aria-label={t('nutrition.mealPlan.remove_x', { item: ingName(id) })}
              >
                {ingName(id)} ×
              </button>
            ))}
          </div>
        )}
        <input
          id="dislike-q"
          type="search"
          placeholder={t('nutrition.mealPlan.search_ingredients')}
          value={dislikeQuery}
          onChange={(e) => setDislikeQuery(e.target.value)}
          className="w-full min-h-12 rounded-sm bg-field border-2 border-line-input px-3 text-[1rem] text-ink placeholder:text-faint focus:border-ink"
        />
        {dislikeMatches.length > 0 && (
          <ul className="rounded-sm border border-line divide-y divide-line">
            {dislikeMatches.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  className="w-full text-left px-3 min-h-12 text-sm break-words hover:bg-surface-2"
                  onClick={() => {
                    setD({ ...d, dislikedIngredientIds: [...d.dislikedIngredientIds, i.id] });
                    setDislikeQuery('');
                  }}
                >
                  {ingName(i.id)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <AllergenNote />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button variant="primary" onClick={save} loading={busy}>
          {t('common.save')}
        </Button>
      </div>
    </div>
  );
}

