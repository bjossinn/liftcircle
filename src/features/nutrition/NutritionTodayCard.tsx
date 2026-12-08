import { useMemo } from 'react';
import { Link } from 'react-router';
import { ChevronRight, Plus, Utensils } from 'lucide-react';
import { useApp } from '@/state/app';
import { todayISO } from '@/lib/dates';
import { dayTotals } from '@/domain/nutrition/log';
import { MacroProgress, useDayEntries } from './shared';
import { displayMacro } from '@/domain/nutrition/recipes';
import { useT } from '@/i18n';

/** Compact nutrition summary for the Today screen. Renders nothing when nutrition is off. */
export function NutritionTodayCard() {
  const { account } = useApp();
  const { t: tr } = useT();
  const enabled = account.settings.nutritionEnabled && account.nutrition.mode !== 'none';
  const today = todayISO(account.settings.timeZone);
  const entries = useDayEntries(today);
  const totals = useMemo(() => dayTotals(entries ?? []), [entries]);
  if (!enabled) return null;
  const t = account.nutrition;
  const hasTargets = t.proteinG != null || (t.mode !== 'protein_only' && t.calories != null);
  return (
    <section className="border-t-2 border-line-input pt-4" aria-labelledby="today-nutrition" data-testid="today-nutrition">
      <div className="flex flex-wrap items-center justify-between gap-x-2 mb-3">
        <h2 id="today-nutrition" className="flex items-center gap-2 type-section">
          <Utensils className="size-4 text-muted" aria-hidden /> {tr('today.nutrition')}
        </h2>
        <Link to="/nutrition" className="inline-flex items-center gap-1 text-[0.875rem] leading-5 text-ink underline underline-offset-4 decoration-line-input min-h-12 min-w-12">
          {tr('today.nutritionDetails')} <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      {entries === undefined ? (
        <div className="h-12" aria-hidden />
      ) : hasTargets ? (
        <MacroProgress totals={totals} targets={t} compact />
      ) : (
        <p className="text-[1rem] leading-6 text-muted">
          {totals.entries
            ? tr(totals.missing.kcal ? 'today.nutritionLoggedMinimum' : 'today.nutritionLogged', { kcal: totals.kcal, protein: displayMacro(totals.protein, 'protein') })
            : tr('today.nutritionEmpty')}
        </p>
      )}
      <Link
        to={`/nutrition/log?date=${today}`}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 min-h-12 px-4 rounded-sm border-2 border-line-input text-[1rem] leading-6 font-semibold hover:bg-surface-2 pressable"
      >
        <Plus className="size-5" aria-hidden /> {tr('today.logFood')}
      </Link>
    </section>
  );
}
