import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ProgressBar, Stat } from '@/components/ui';
import { weeklyTotals } from '@/domain/stats';
import { adherence } from '@/domain/program/schedule';
import { startOfWeek } from '@/lib/dates';
import { round } from '@/domain/units';
import { ChartFigure, ChartTip, Legend, PeriodEmpty, axisProps, chartAnimation, gridProps, num, shortDate, useChartColors, weekLabel, cursorProps, useSeriesFills } from './charts';
import type { ProgressData } from './shared';
import { useT } from '@/i18n';

function safeAdherence(d: ProgressData, from: string): { planned: number; completed: number } | null {
  if (!d.program) return null;
  const start = from < d.program.startDate ? d.program.startDate : from;
  if (start > d.today) return { planned: 0, completed: 0 };
  try {
    return adherence(d.program, start, d.today, d.today, d.sessions);
  } catch {
    return null;
  }
}

export function ConsistencySection({ d }: { d: ProgressData }) {
  const c = useChartColors();
  const fills = useSeriesFills(c);
  const { t } = useT();
  const ws = d.settings.weekStart;
  const weeks = useMemo(() => weeklyTotals(d.rangeSessions, d.rangeActivities, ws, d.from, d.to), [d.rangeSessions, d.rangeActivities, ws, d.from, d.to]);
  const range = useMemo(() => safeAdherence(d, d.from), [d]);
  const thisWeek = useMemo(() => safeAdherence(d, startOfWeek(d.today, ws)), [d, ws]);

  const workouts = d.rangeSessions.length;
  const acts = d.rangeActivities.length;
  const avg = weeks.length ? round((workouts + acts) / weeks.length, 1) : 0;
  // Count-neutral in both languages (no ad-hoc singular branches).
  const summary = t('progress.consistencySummary', { workouts, activities: acts, weeks: weeks.length, average: avg });

  // Adherence only with a valid positive planned denominator (zero completions is valid, e.g. 0 of 3); a plan alone,
  // or no program, adds nothing. It is independent of the history/chart state: an empty period still shows 0/N.
  const adherenceBlock = d.program && range && range.planned > 0 && (
        <div>
          <h3 className="text-[1rem] leading-6 font-semibold mb-2">{t('progress.adherence')}</h3>
          <div className="flex flex-col gap-3">
            <div>
              <div className="flex flex-wrap justify-between gap-x-3 text-sm mb-1">
                <span>{t('progress.thisPeriod')}</span>
                <span className="tabular">{t('progress.plannedSessionCount', { completed: range.completed, planned: range.planned })}</span>
              </div>
              <ProgressBar value={range.completed} max={range.planned} label={t('progress.plannedCompletedPeriod')} />
            </div>
            {thisWeek && thisWeek.planned > 0 && (
              <div>
                <div className="flex flex-wrap justify-between gap-x-3 text-sm mb-1">
                  <span>{t('progress.thisWeekSoFar')}</span>
                  <span className="tabular">{t('progress.completedOfPlanned', { completed: thisWeek.completed, planned: thisWeek.planned })}</span>
                </div>
                <ProgressBar value={thisWeek.completed} max={thisWeek.planned} label={t('progress.plannedCompletedWeek')} />
              </div>
            )}
            <p className="type-support text-muted">{t('progress.adherenceExplanation', { program: d.program.name })}</p>
          </div>
        </div>
      );

  if (workouts + acts === 0)
    return (
      <div className="flex flex-col gap-6" data-progress-body>
        <PeriodEmpty onShowAll={d.onShowAll} />
        {adherenceBlock}
      </div>
    );

  return (
    <div className="flex flex-col gap-6" data-progress-body>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(6.5rem,100%),1fr))] gap-x-4 gap-y-3 border-y border-line py-3" data-testid="progress-metrics">
        <Stat label={t('progress.workouts')} value={workouts} />
        <Stat label={t('progress.activitiesLabel')} value={acts} />
        <Stat label={t('progress.perWeek')} value={num(avg)} />
      </div>

      <div>
        <ChartFigure
          title={t('progress.sessionsPerWeek')}
          legend={<Legend items={[{ label: t('progress.workouts'), color: c.series[0], series: 0, bar: true }, { label: t('progress.otherActivities'), color: c.series[1], series: 1, bar: true }]} />}
          summary={summary}
          table={{ headers: [t('progress.week'), t('progress.workouts'), t('progress.activitiesLabel')], rows: weeks.map((w) => [weekLabel(w.week), w.workouts, w.activities]) }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeks} margin={{ top: 8, right: 4, bottom: 0, left: -24 }}>
              {fills.defs}
              <CartesianGrid vertical={false} {...gridProps(c)} />
              <XAxis dataKey="week" tickFormatter={shortDate} {...axisProps(c)} interval="preserveStartEnd" minTickGap={16} />
              <YAxis allowDecimals={false} {...axisProps(c)} width={48} />
              <Tooltip cursor={cursorProps(c)} content={(p) => <ChartTip {...p} labelFmt={weekLabel} />} />
              <Bar dataKey="workouts" name={t('progress.workouts')} stackId="s" {...fills.bar(0)} isAnimationActive={chartAnimation()} />
              <Bar dataKey="activities" name={t('progress.otherActivities')} stackId="s" {...fills.bar(1)} isAnimationActive={chartAnimation()} />
            </BarChart>
          </ResponsiveContainer>
        </ChartFigure>
      </div>

      {adherenceBlock}
    </div>
  );
}
