import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import clsx from 'clsx';
import { Activity, Apple, ArrowRight, CalendarClock, Check, ChevronRight, Flame, History, Play, Plus, Timer } from 'lucide-react';
import { useApp } from '@/state/app';
import { ACTION_LINK, Badge, Button, ConfirmDialog, Page, ProgressBar, SectionTitle, Spinner, cx } from '@/components/ui';
import { TopActions } from '@/app/TopActions';
import { addDays, formatDate, formatMinutes, startOfWeek, todayISO, weekday, weekdayShort } from '@/lib/dates';
import { t as translate, useT } from '@/i18n';
import { useActiveProgram, useAllActivities, useAllSessions, useStarters } from '@/features/train/hooks';
import { nextPlannedSession, plannedSessionsInRange, rescheduleMissed, skipPlanned, type PlannedSession } from '@/domain/program/schedule';
import { saveRecord } from '@/db/repo';
import { NutritionTodayCard } from '@/features/nutrition/NutritionTodayCard';
import { useToast } from '@/components/toast';
import { BRAND } from '@/config/brand';
import { BrandMark, BrandMoment } from '@/components/BrandMark';
import { PlanOwnerBadge } from '@/features/program/PlanOwner';
import { displaySessionName, workoutDisplayName } from '@/features/program/parts';
import { useExercises } from '@/data/catalog';
import { plannedWeekStreak } from '@/domain/program/streak';
import { exerciseDisplayName } from '@/data/catalogText';

/** A friendly greeting for the time of day (device clock). */
export function greeting(hour = new Date().getHours()): string {
  if (hour >= 5 && hour < 12) return translate('today.morning');
  if (hour >= 12 && hour < 18) return translate('today.afternoon');
  return translate('today.evening');
}

export default function TodayPage() {
  const { account, db } = useApp();
  const settings = account.settings;
  const tz = settings.timeZone;
  const today = todayISO(tz);
  const program = useActiveProgram();
  const sessions = useAllSessions();
  const activities = useAllActivities();
  const { startTemplate, empty } = useStarters();
  const nav = useNavigate();
  const toast = useToast();
  const [missedAction, setMissedAction] = useState<PlannedSession | null>(null);
  const { byId } = useExercises();
  const { t, tp } = useT();

  const weekFrom = startOfWeek(today, settings.weekStart);
  const weekTo = addDays(weekFrom, 6);
  const plan = useMemo(() => {
    if (!program || !sessions) return null;
    try {
      return {
        next: nextPlannedSession(program, today, sessions),
        week: plannedSessionsInRange(program, weekFrom, weekTo, today, sessions, activities ?? []),
        missed: plannedSessionsInRange(program, addDays(today, -6), addDays(today, -1), today, sessions, activities ?? []).filter((p) => p.status === 'missed'),
      };
    } catch {
      return null;
    }
  }, [program, sessions, activities, today, weekFrom, weekTo]);
  const celebrations = settings.workout.celebrations !== false;
  const streak = useMemo(
    () => (celebrations && program && sessions ? plannedWeekStreak(program, sessions, activities ?? [], today, settings.weekStart) : 0),
    [celebrations, program, sessions, activities, today, settings.weekStart],
  );

  if (sessions === undefined || program === undefined || activities === undefined) return <Spinner />;

  const active = sessions.find((s) => s.status === 'active');
  const completed = sessions.filter((s) => s.status === 'completed');
  const weekSessions = completed.filter((s) => s.date >= weekFrom && s.date <= weekTo);
  const weekActs = activities.filter((a) => a.date >= weekFrom && a.date <= weekTo);
  const weekMinutes =
    weekSessions.reduce((m, s) => m + ((s.endedAt ?? s.startedAt) - s.startedAt - s.pausedTotalMs) / 60000, 0) + weekActs.reduce((m, a) => m + a.durationSec / 60, 0);
  const activeDays = new Set([...weekSessions.map((s) => s.date), ...weekActs.map((a) => a.date)]);
  const plannedThisWeek = plan?.week.filter((p) => p.template.kind === 'lifting') ?? [];
  const doneThisWeek = plannedThisWeek.filter((p) => p.status === 'done').length;
  const isNew = !program && completed.length === 0 && activities.length === 0 && !account.profile.onboardedAt;
  const next = plan?.next;
  const name = account.profile.displayName;
  const nutritionOn = settings.nutritionEnabled && account.nutrition.mode !== 'none';

  const nextExercises = next?.template.exercises ?? [];
  const greetingLine = name ? t('today.greetingName', { greeting: greeting(), name }) : greeting();
  const statusLine = active
    ? t('today.midWorkout')
    : next?.date === today
      ? t('today.focus', { name: displaySessionName(next.template) })
      : program
        ? t('today.restDay')
        : isNew
          ? t('today.letsStart')
          : t('today.ready');

  return (
    <Page>
      {/* Compact header: the approved mark and the wordmark, Profile/Notifications on the right. */}
      {/* Wraps at large text: the wordmark keeps a 6rem basis, so at 175–200 % the actions move to a second line
          instead of the wordmark running under the bell (Workshop PR 3). */}
      <header className="flex flex-wrap items-center gap-x-2 min-h-14 pt-1 border-b border-line" data-testid="today-header">
        <BrandMark size={28} className="-ml-1.5" />
        <span className="wordmark text-[1.125rem] leading-6 text-ink flex-1 basis-[6rem] min-w-0" data-testid="today-wordmark">{BRAND.wordmark}</span>
        <div className="flex items-center gap-1 -mr-2 ml-auto">
          <TopActions />
        </div>
      </header>

      <div className="pt-4">
        <p className="type-support flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          {streak > 0 && (
            <span className="inline-flex items-center gap-1 font-semibold text-accent" title={t('today.streakHint')} data-testid="today-streak">
              <Flame className="size-4 flame" aria-hidden />
              {tp('today.streak', streak)}
            </span>
          )}
        </p>
        <h1 className="type-major mt-1">{t('nav.today')}</h1>
        <p className="text-[1rem] leading-6 mt-1">
          <span className="font-semibold">{greetingLine}.</span> <span className="text-muted">{statusLine}</span>
        </p>
      </div>

      {isNew && !active && (
        <section className="mt-6 border-t-2 border-line-input pt-5 space-y-4" data-card="hero">
          <BrandMoment title={t('today.welcome', { brand: BRAND.name })} />
          <p className="text-[1rem] leading-6">{t('today.setupBody')}</p>
          <div className="flex flex-col gap-2">
            <Button variant="primary" size="lg" onClick={() => nav('/onboarding')}>
              {t('today.setup')}
            </Button>
            <Button onClick={() => void empty()}>{t('today.emptyWorkout')}</Button>
            <Button variant="ghost" onClick={() => nav('/train/activity/new')}>
              {t('today.logOther')}
            </Button>
          </div>
        </section>
      )}

      {active && (
        // The workout in progress leads: a labelled open section, its name large, then one full-width Continue.
        <section className="mt-6 border-t-2 border-line-input pt-4" data-card="hero" data-testid="today-hero" aria-labelledby="today-active">
          <p className="type-support font-semibold text-accent inline-flex items-center gap-1.5">
            <Play className="size-4" aria-hidden /> {t('today.inProgress')}
          </p>
          <h2 id="today-active" className="type-page mt-1">{workoutDisplayName(active)}</h2>
          <Button variant="primary" size="lg" block className="mt-5" onClick={() => nav(`/train/session/${active.id}`)}>
            <span>{t('today.continue')}</span>
            <ArrowRight aria-hidden />
          </Button>
        </section>
      )}

      {!active && program && (
        next ? (
          // The next workout as an open section: label, name (Barlow 28/32), duration and count, then the one full-width
          // Start, then a ruled preview of its exercises and this week's evidence.
          <section className="mt-6 border-t-2 border-line-input pt-4" data-card="hero" data-testid="today-hero" aria-labelledby="today-next">
            <p className="type-support font-semibold">{next.date === today ? t('today.todaysSession') : t('today.nextSession')}</p>
            <h2 id="today-next" className="type-page mt-1">{displaySessionName(next.template)}</h2>
            <p className="type-support mt-1">
              {t('today.sessionMeta', {
                date: next.date === today ? t('format.relative.today') : next.date === addDays(today, 1) ? t('today.tomorrow') : formatDate(next.date),
                minutes: next.template.estimatedMinutes,
              })}
              {nextExercises.length > 0 && ` · ${tp('today.exerciseCount', nextExercises.length)}`}
            </p>
            {(next.movedFrom || program.managedBy) && (
              <div className="flex flex-wrap gap-2 mt-2">
                {next.movedFrom && <Badge>{t('today.movedFrom', { date: formatDate(next.movedFrom) })}</Badge>}
                <PlanOwnerBadge program={program} />
              </div>
            )}
            <Button variant="primary" size="lg" block className="mt-4" onClick={() => void startTemplate(next.template, { program, plannedDate: next.date })}>
              <span>{next.template.kind === 'lifting' || nextExercises.length > 0 ? t('today.startWorkout') : t('today.logThisActivity')}</span>
              <ArrowRight aria-hidden />
            </Button>
            {next.date !== today && <p className="type-support mt-2">{t('today.startEarly')}</p>}
            {/* The ruled preview and this week's evidence follow the action, so Start is in view on first paint. */}
            {nextExercises.length > 0 && (
              <ol className="mt-5 border-t border-line" data-testid="today-exercises">
                {nextExercises.map((e, idx) => {
                  const ex = byId.get(e.exerciseId);
                  return (
                    <li key={e.id} className="flex items-baseline gap-3 py-2.5 border-b border-line">
                      <span className="w-6 shrink-0 text-[0.875rem] leading-5 text-muted tabular" aria-hidden>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="flex-1 min-w-0 text-[1rem] leading-6 font-semibold break-words">{ex ? exerciseDisplayName(ex) : t('today.exerciseFallback')}</span>
                      <span className="shrink-0 text-[0.875rem] leading-5 tabular text-muted">
                        {e.durationSec ? t('today.rxTimed', { sets: e.sets, seconds: e.durationSec }) : t('today.rxReps', { sets: e.sets, reps: e.repMin === e.repMax ? e.repMin : `${e.repMin}–${e.repMax}` })}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
            {plannedThisWeek.length > 0 && (
              <div className="mt-4" data-testid="today-week-evidence">
                <p className="text-[1rem] leading-6 font-semibold">{t('today.thisWeek')}</p>
                <p className="type-support">{t('today.weekSessionsDone', { done: doneThisWeek, planned: plannedThisWeek.length })}</p>
                {/* One segment per planned lifting session: done = solid, the next one = an accent-ink outline. */}
                <div role="img" aria-label={t('today.weekCompleted', { done: doneThisWeek, planned: plannedThisWeek.length })} className="flex gap-1.5 mt-2">
                  {plannedThisWeek.map((p) => (
                    <span
                      key={`${p.date}-${p.template.id}`}
                      className={clsx('h-2.5 flex-1', p.status === 'done' ? 'bg-ink' : p.date === next.date && p.template.id === next.template.id ? 'border-2 border-accent' : 'bg-surface-2 border border-line')}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : (
          <section className="mt-6 border-t-2 border-line-input pt-4">
            <p className="text-[1rem] leading-6 text-muted">{t('today.nothingPlanned')}</p>
            {/* A separate 48 px action below the explanation. */}
            <Link className={cx(ACTION_LINK, 'text-accent')} to="/train/program">
              {t('today.reviewProgram')}
            </Link>
          </section>
        )
      )}

      {!active && !program && !isNew && (
        <section className="mt-6 border-t-2 border-line-input pt-4 space-y-2">
          <p className="type-support font-semibold">{t('common.start')}</p>
          <Button variant="primary" size="lg" block onClick={() => void empty()}>
            <span>{t('today.startWorkoutAlt')}</span>
            <ArrowRight aria-hidden />
          </Button>
          <Button block onClick={() => nav('/onboarding')}>
            {t('today.suggestProgram')}
          </Button>
        </section>
      )}

      {plan && plan.missed.length > 0 && (
        // A notice band: neutral surface, warning icon and a short warning edge.
        <section className="mt-6 bg-surface-2 border-l-[3px] border-warn px-4 py-3" aria-labelledby="today-missed">
          <h2 id="today-missed" className="flex items-center gap-2 text-[1rem] leading-6 font-semibold">
            <CalendarClock className="size-4 text-warn" aria-hidden />
            {tp('today.missed', plan.missed.length)}
          </h2>
          <ul className="mt-1 divide-y divide-line">
            {plan.missed.map((m) => (
              <li key={`${m.date}-${m.template.id}`} className="flex items-center gap-2 py-1.5 text-[0.875rem]">
                <span className="flex-1 min-w-0 break-words">
                  {displaySessionName(m.template)} · {formatDate(m.date)}
                </span>
                <Button size="sm" onClick={() => setMissedAction(m)}>
                  {t('today.options')}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Existing utilities as ruled rows: nutrition first (it isn't a tab), then logging shortcuts and history. */}
      <SectionTitle>{t('today.quickActions')}</SectionTitle>
      <ul className="border-t border-line" data-testid="today-utilities">
        <UtilityRow to="/nutrition" icon={<Apple />} label={nutritionOn ? t('today.nutrition') : t('today.protein')} />
        <UtilityRow to="/train/activity/new" icon={<Plus />} label={t('today.logActivity')} />
        <UtilityRow to="/train/intervals" icon={<Timer />} label={t('today.intervalTimer')} />
        {/* Opens the bodyweight editor once (Progress consumes ?record=bodyweight with REPLACE; nothing is saved until Save). */}
        <UtilityRow to="/progress?record=bodyweight" icon={<Activity />} label={t('today.logBodyweight')} />
        <UtilityRow to="/train/history" icon={<History />} label={t('train.history')} />
      </ul>

      {/* Nutrition isn't a tab: with it on, today's protein/macros. */}
      <div className="mt-6">
        <NutritionTodayCard />
      </div>

      <SectionTitle>{t('today.thisWeek')}</SectionTitle>
      <section className="border-t border-line pt-3" aria-label={t('today.thisWeek')}>
        <div className="grid grid-cols-7 gap-1" role="list" aria-label={t('today.weekDays')}>
          {Array.from({ length: 7 }, (_, i) => addDays(weekFrom, i)).map((d) => {
            const done = activeDays.has(d);
            const planned = plan?.week.some((p) => p.date === d && p.status !== 'skipped' && p.status !== 'moved');
            return (
              <div key={d} role="listitem" className="flex flex-col items-center gap-1" aria-label={t(done ? 'today.dayActive' : planned ? 'today.dayPlanned' : 'today.dayRest', { date: formatDate(d, { weekday: 'long' }) })}>
                <span className={clsx('text-[0.75rem] leading-4', d === today ? 'text-accent font-semibold' : 'text-muted')}>{weekdayShort(weekday(d)).slice(0, 2)}</span>
                <span
                  className={clsx(
                    'size-9 rounded-sm flex items-center justify-center text-[0.75rem] tabular',
                    done ? 'bg-success text-bg' : planned ? 'border-2 border-dashed border-line-input' : 'bg-surface-2',
                    d === today && !done && 'outline-2 outline-accent outline-offset-1',
                  )}
                >
                  {done ? <Check className="size-4" strokeWidth={3} /> : Number(d.slice(8))}
                </span>
              </div>
            );
          })}
        </div>
        {/* Auto-fit, not three fixed columns: at 175–200 % text a 3-up row leaves ~85 px a column, and an unbreakable label
            word ("hreyfingu") overflowed its track and widened the mobile layout viewport (Workshop PR 3, follow-up a). */}
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] gap-x-3 mt-4 border-t border-line" data-testid="today-week-stats">
          <Mini label={t('today.workouts')} value={String(weekSessions.length)} />
          <Mini label={t('today.activities')} value={String(weekActs.length)} />
          <Mini label={t('today.activeTime')} value={formatMinutes(weekMinutes * 60)} />
        </dl>
        {plannedThisWeek.length > 0 && (
          <div className="mt-3 space-y-1.5">
            <p className="type-support">{t('today.weekCompleted', { done: doneThisWeek, planned: plannedThisWeek.length })}</p>
            <ProgressBar value={doneThisWeek} max={plannedThisWeek.length} label={t('today.weekCompletedAria')} />
          </div>
        )}
      </section>

      <ConfirmDialog
        open={!!missedAction}
        title={missedAction ? t('today.missedTitle', { name: displaySessionName(missedAction.template) }) : ''}
        body={t('today.missedBody')}
        confirmLabel={t('today.reschedule')}
        onCancel={() => setMissedAction(null)}
        onConfirm={async () => {
          if (!missedAction || !program || !sessions) return;
          const r = rescheduleMissed(program, missedAction.date, missedAction.template.id, today, sessions);
          await saveRecord('programs', r.program, db);
          toast.show(r.message, { tone: r.movedTo ? 'success' : 'info' });
          setMissedAction(null);
        }}
      >
        <Button
          variant="ghost"
          className="mt-3"
          onClick={async () => {
            if (!missedAction || !program) return;
            await saveRecord('programs', skipPlanned(program, missedAction.date, missedAction.template.id), db);
            toast.show(t('today.skipped'));
            setMissedAction(null);
          }}
        >
          {t('today.skipInstead')}
        </Button>
      </ConfirmDialog>
    </Page>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="pt-3 min-w-0">
      <dt className="type-support break-words">{label}</dt>
      <dd className="text-[1.25rem] leading-6 font-semibold tabular break-words">{value}</dd>
    </div>
  );
}

/** An existing utility as an open, ruled row: icon, label (wraps whole), chevron for navigation. 48 px minimum. */
function UtilityRow({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <li className="border-b border-line">
      <Link to={to} className="pressable flex items-center gap-3 min-h-12 py-2 hover:bg-surface-2 [&>svg]:size-5 [&>svg]:shrink-0">
        <span className="text-muted [&>svg]:size-5 flex shrink-0" aria-hidden>
          {icon}
        </span>
        <span className="flex-1 min-w-0 text-[1rem] leading-6 font-medium break-words">{label}</span>
        <ChevronRight className="text-muted" aria-hidden />
      </Link>
    </li>
  );
}
