import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import clsx from 'clsx';
import { Activity, ChevronLeft, ChevronRight, Dumbbell, Search } from 'lucide-react';
import { IconTile } from '@/components/Icon';
import { SessionMarkTile } from '@/features/program/parts';
import { workoutHistoryRow, type WorkoutHistoryRow } from './historyItems';
import { useApp } from '@/state/app';
import { EmptyState, IconButton, Input, ListRow, Page, Segmented, Spinner, Button } from '@/components/ui';
import { useAllActivities, useAllPrograms, useAllSessions } from './hooks';
import { useExercises } from '@/data/catalog';
import { addDays, formatDate, formatMinutes, startOfWeek, todayISO, weekdayShort } from '@/lib/dates';
import { useT } from '@/i18n';
import { activityLabel } from '@/domain/activities';
import { formatDistance } from '@/domain/units';
import { exercisesDone, sessionDurationSec } from '@/domain/stats';
import { NoWorkoutsArt } from '@/components/illustrations';
import { exerciseDisplayName } from '@/data/catalogText';

type Kind = 'all' | 'workouts' | 'activities';
interface Item {
  id: string;
  kind: 'workout' | 'activity';
  date: string;
  sort: number;
  title: string;
  subtitle: string;
  search: string;
  href: string;
  /** Session mark of the program template the workout was started from. */
  mark?: WorkoutHistoryRow['mark'];
}

export default function HistoryPage() {
  const nav = useNavigate();
  const { account } = useApp();
  const settings = account.settings;
  const sessions = useAllSessions();
  const activities = useAllActivities();
  const { byId } = useExercises();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const today = todayISO(settings.timeZone);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState<string | null>(null);
  const { t, tp, language } = useT();
  const programs = useAllPrograms();

  const items: Item[] = useMemo(() => {
    const out: Item[] = [];
    for (const s of sessions ?? []) {
      if (s.status !== 'completed') continue;
      const names = s.exercises.map((e) => (byId.get(e.exerciseId) ? exerciseDisplayName(byId.get(e.exerciseId)) : '')).filter(Boolean);
      const row = workoutHistoryRow(s, names, programs ?? []);
      out.push({
        id: s.id,
        kind: 'workout',
        date: s.date,
        sort: s.startedAt,
        title: row.title,
        mark: row.mark,
        subtitle: tp('train.historyMeta', exercisesDone(s), { duration: formatMinutes(sessionDurationSec(s)) }),
        search: row.search,
        href: `/train/history/${s.id}`,
      });
    }
    for (const a of activities ?? []) {
      out.push({
        id: a.id,
        kind: 'activity',
        date: a.date,
        sort: a.startedAt ?? a.createdAt,
        title: activityLabel(a),
        subtitle: [formatMinutes(a.durationSec), a.distanceM != null ? formatDistance(a.distanceM, settings.units.distance) : null].filter(Boolean).join(' · '),
        search: [activityLabel(a), a.notes, a.type].join(' ').toLowerCase(),
        href: `/train/activity/${a.id}`,
      });
    }
    return out.sort((a, b) => (a.date === b.date ? b.sort - a.sort : b.date.localeCompare(a.date)));
  }, [sessions, activities, programs, byId, settings.units.distance, tp, language]);

  if (!sessions || !activities) return <Spinner />;

  const filtered = items.filter(
    (i) => (kind === 'all' || (kind === 'workouts' ? i.kind === 'workout' : i.kind === 'activity')) && (!q.trim() || i.search.includes(q.trim().toLocaleLowerCase())) && (!day || i.date === day),
  );
  const byDate = new Map<string, Item[]>();
  for (const i of items) byDate.set(i.date, [...(byDate.get(i.date) ?? []), i]);

  // Month grid
  const first = `${month}-01`;
  const gridStart = startOfWeek(first, settings.weekStart);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const shiftMonth = (n: number) => {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setMonth(d.toISOString().slice(0, 7));
    setDay(null);
  };
  const weekdays = Array.from({ length: 7 }, (_, i) => weekdayShort((settings.weekStart + i) % 7));

  return (
    <Page
      title={t('train.historyTitle')}
      back={
        <IconButton label={t('common.back')} onClick={() => nav(-1)} iconSize="lg">
          <ChevronLeft />
        </IconButton>
      }
    >
      {/* Month calendar: an open, edge-to-edge band (cells are 1/7 of the width, so each stays a 48 px target at 360 px). */}
      <section className="-mx-4 border-y border-line py-2" data-testid="history-calendar">
        <div className="flex items-center justify-between px-2">
          <IconButton label={t('train.previousMonth')} onClick={() => shiftMonth(-1)}>
            <ChevronLeft className="size-5" />
          </IconButton>
          <h2 className="type-section text-center min-w-0 break-words">{formatDate(first, { month: 'long', year: 'numeric' })}</h2>
          <IconButton label={t('train.nextMonth')} onClick={() => shiftMonth(1)} disabled={month >= today.slice(0, 7)}>
            <ChevronRight className="size-5" />
          </IconButton>
        </div>
        <div className="grid grid-cols-7 mt-1 text-center" role="grid" aria-label={t('train.calendar')}>
          {weekdays.map((w) => (
            <div key={w} className="text-xs leading-4 text-muted py-1" role="columnheader">
              {w.slice(0, 2)}
            </div>
          ))}
          {cells.map((d) => {
            const its = byDate.get(d) ?? [];
            const inMonth = d.startsWith(month);
            const hasW = its.some((i) => i.kind === 'workout');
            const hasA = its.some((i) => i.kind === 'activity');
            return (
              <button
                key={d}
                role="gridcell"
                aria-label={tp('train.calendarEntries', its.length, { date: formatDate(d, { weekday: 'long', day: 'numeric', month: 'long' }) })}
                aria-selected={day === d}
                onClick={() => setDay(day === d ? null : d)}
                className={clsx(
                  // Selected: raised surface, 2 px ink box and semibold (not colour alone); today: a 2 px control border.
                  'min-h-12 min-w-0 rounded-sm border-2 flex flex-col items-center justify-center text-sm tabular',
                  !inMonth && 'text-faint',
                  day === d ? 'bg-surface-2 border-ink font-semibold' : d === today ? 'border-line-input' : 'border-transparent hover:bg-surface-2',
                )}
              >
                {Number(d.slice(8))}
                {/* Marks differ in shape as well as colour: a workout is a dot, an activity a small square. */}
                <span className="flex gap-0.5 h-1.5 mt-0.5">
                  {hasW && <span className="size-1.5 rounded-full bg-ember" data-mark="workout" />}
                  {hasA && <span className="size-1.5 bg-ink" data-mark="activity" />}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 justify-center text-xs leading-4 text-muted mt-2 px-4">
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-ember" aria-hidden /> {t('train.historyWorkout')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 bg-ink" aria-hidden /> {t('train.historyActivity')}
          </span>
        </div>
      </section>

      <div className="mt-4 space-y-3">
        <div className="relative">
          <Search className="size-5 absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <Input aria-label={t('train.searchHistory')} placeholder={t('train.searchHistoryPlaceholder')} className="pl-10" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Segmented
          wrap
          label={t('train.filterHistory')}
          value={kind}
          onChange={setKind}
          options={[
            { value: 'all', label: t('common.all') },
            { value: 'workouts', label: t('train.filterWorkouts') },
            { value: 'activities', label: t('train.filterActivities') },
          ]}
        />
        {day && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
            <span>{t('train.showingDate', { date: formatDate(day) })}</span>
            <Button variant="ghost" onClick={() => setDay(null)}>
              {t('train.showAll')}
            </Button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState illustration={<NoWorkoutsArt />} title={t('train.historyEmptyTitle')} body={t('train.historyEmptyHelp')} action={<Button variant="primary" onClick={() => nav('/train')}>{t('train.historyLog')}</Button>} />
      ) : filtered.length === 0 ? (
        <EmptyState title={t('train.noMatches')} body={t('train.noMatchesHelp')} />
      ) : (
        <div className="-mx-4 mt-4 border-y border-line divide-y divide-line" data-testid="history-list">
          {filtered.slice(0, 300).map((i) => (
            <ListRow
              key={`${i.kind}-${i.id}`}
              left={
                i.kind === 'workout' ? (
                  i.mark ? <SessionMarkTile template={i.mark} /> : <IconTile icon={Dumbbell} />
                ) : (
                  <IconTile icon={Activity} />
                )
              }
              title={i.title}
              subtitle={`${formatDate(i.date)} · ${i.subtitle}`}
              right={<ChevronRight className="size-5" />}
              onClick={() => nav(i.href)}
            />
          ))}
        </div>
      )}
    </Page>
  );
}
