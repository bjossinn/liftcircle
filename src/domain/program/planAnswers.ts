import type { OnboardingAnswers } from '@/domain/types';
import { WEEK_ORDER, circDist, consecutivePairs, orderKey, subsets } from './weekdays';

/**
 * Lose fat (product owner, Workshop PR 4): the six-question onboarding makes every picked day a lifting day, which left
 * no room for the "lifting plus easy activity" the goal promises. With 3+ picked days, 1 of them (2 from 5 picked days)
 * becomes an easy activity day; lifting stays the core. Applies only when nothing else decided the split of days (every
 * picked day is a lifting day and no lifting weekdays were preferred). Returns the easy days, or [] when it doesn't apply.
 */
export function fatLossEasyDays(a: Pick<OnboardingAnswers, 'goal' | 'liftingDaysPerWeek' | 'totalDaysPerWeek' | 'preferredLiftingWeekdays'>, avail: number[]): number[] {
  if (a.goal !== 'lose_fat' || a.preferredLiftingWeekdays.length) return [];
  const total = Math.min(Math.round(a.totalDaysPerWeek), avail.length);
  if (total < 3 || total !== avail.length || Math.round(a.liftingDaysPerWeek) < Math.min(total, 6)) return [];
  const k = total >= 5 ? 2 : 1;
  const days = orderKey(avail);
  let best: number[] = [];
  let bestScore = -Infinity;
  let bestKey = '';
  for (const easy of subsets(days, k)) {
    const lift = days.filter((d) => !easy.includes(d));
    // Easy days apart from each other, lifting days with as few back-to-back pairs and as wide a gap as possible.
    let score = -100 * consecutivePairs(easy).length - 10 * consecutivePairs(lift).length;
    let minGap = 7;
    for (const x of lift) for (const y of lift) if (x !== y) minGap = Math.min(minGap, circDist(x, y));
    score += minGap;
    const key = easy.map((d) => WEEK_ORDER.indexOf(d)).join(',');
    if (score > bestScore || (score === bestScore && key < bestKey)) {
      best = easy;
      bestScore = score;
      bestKey = key;
    }
  }
  return orderKey(best);
}

/**
 * The answers the plan is built from: the stored answers, except that for lose fat (see fatLossEasyDays) the easy days
 * are no longer lifting days. Anything that resolves the split from answers (the result screen, the split picker) uses
 * this too, so it agrees with the generated plan.
 */
export function planAnswers(a: OnboardingAnswers): OnboardingAnswers {
  const avail = orderKey([...new Set((a.availableWeekdays.length ? a.availableWeekdays : [0, 1, 2, 3, 4, 5, 6]).filter((d) => d >= 0 && d <= 6))]);
  const easy = fatLossEasyDays(a, avail);
  if (!easy.length) return a;
  const liftOn = avail.filter((d) => !easy.includes(d));
  return { ...a, liftingDaysPerWeek: liftOn.length, preferredLiftingWeekdays: liftOn };
}
