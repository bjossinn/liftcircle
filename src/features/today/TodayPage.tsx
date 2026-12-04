import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import clsx from 'clsx';
import { Activity, Apple, CalendarClock, Check, Flame, Play, Plus, Timer } from 'lucide-react';
import { useApp } from '@/state/app';
import { ACTION_LINK, Badge, Button, Card, ConfirmDialog, Page, ProgressBar, SectionTitle, Spinner, cx } from '@/components/ui';
import { TopActions } from '@/app/TopActions';
import { addDays, formatDate, formatMinutes, startOfWeek, todayISO, weekday, weekdayShort } from '@/lib/dates';
import { t as translate, useT } from '@/i18n';
import { useActiveProgram, useAllActivities, useAllSessions, useStarters } from '@/features/train/hooks';
import { nextPlannedSession, plannedSessionsInRange, rescheduleMissed, skipPlanned, type PlannedSession } from '@/domain/program/schedule';
import { saveRecord } from '@/db/repo';
import { NutritionTodayCard } from '@/features/nutrition/NutritionTodayCard';
import { useToast } from '@/components/toast';
import { BRAND } from '@/config/brand';
import { BrandMoment } from '@/components/BrandMark';
import { PlanOwnerBadge } from '@/features/program/PlanOwner';
import { displaySessionName, SessionMarkTile, workoutDisplayName } from '@/features/program/parts';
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

  return (
    <Page title={name ? t('today.greetingName', { greeting: greeting(), name }) : greeting()} actions={<TopActions />}>
      <div className="-mt-1 mb-4 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">{formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <p className="text-[15px] font-medium mt-0.5">
            {active
              ? t('today.midWorkout')
              : next?.date === today
                ? t('today.focus', { name: displaySessionName(next.template) })
                : program
                  ? t('today.restDay')
                  : isNew
                    ? t('today.letsStart')
                    : t('today.ready')}
          </p>
        </div>
        {streak > 0 && (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-streak-soft text-streak px-2.5 min-h-8 text-sm font-semibold" title={t('today.streakHint')}>
            <Flame className="size-4 flame" aria-hidden />
            {tp('today.streak', streak)}
          </span>
        )}
      </div>

      {isNew && !active && (
        <Card className="p-5 space-y-3" tint="accent">
          <BrandMoment title={t('today.welcome', { brand: BRAND.name })} />
          <p className="text-[15px]">{t('today.setupBody')}</p>
          <div className="flex flex-col gap-2">
            <Button variant="primary" size="lg" onClick={() => nav('/onboarding')}>
              {t('today.setup')}
            </Button>
            <Button onClick={() => void empty()}>{t('today.emptyWorkout')}</Button>
            <Button variant="ghost" onClick={() => nav('/train/activity/new')}>
              {t('today.logOther')}
            </Button>
          </div>
        </Card>
      )}

      {active && (
        // The workout in progress is the hero: its name large, then one full-width Continue.
        <Card variant="hero" tint="accent" className="mt-2" data-testid="today-hero">
          <div className="flex items-start gap-3">
            <span className="size-11 shrink-0 rounded-xl bg-accent-soft text-accent flex items-center justify-center" aria-hidden>
              <Play className="size-5" />
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-accent">{t('today.inProgress')}</div>
              <h2 className="type-hero-title mt-0.5">{workoutDisplayName(active)}</h2>
            </div>
          </div>
          <Button variant="primary" size="lg" block className="mt-4" icon={<Play className="size-5" />} onClick={() => nav(`/train/session/${active.id}`)}>
            {t('today.continue')}
          </Button>
        </Card>
      )}

      {!active && program && (
        <>
          <SectionTitle>{next?.date === today ? t('today.todaysSession') : t('today.nextSession')}</SectionTitle>
          {next ? (
            // The hero: the next workout is the one obvious action on Today (26 px name, concise duration and count).
            <Card variant="hero" tint="accent" data-testid="today-hero">
              <div className="flex items-start gap-3">
                <SessionMarkTile template={next.template} />
                <div className="flex-1 min-w-0">
                  <h2 className="type-hero-title">{displaySessionName(next.template)}</h2>
                  <div className="type-meta mt-1">
                    {t('today.sessionMeta', {
                      date: next.date === today ? t('format.relative.today') : next.date === addDays(today, 1) ? t('today.tomorrow') : formatDate(next.date),
                      minutes: next.template.estimatedMinutes,
                    })}
                    {next.template.exercises.length > 0 && ` · ${tp('today.exerciseCount', next.template.exercises.length)}`}
                  </div>
                  {next.movedFrom && <Badge className="mt-1">{t('today.movedFrom', { date: formatDate(next.movedFrom) })}</Badge>}
                  <PlanOwnerBadge program={program} className="mt-1" />
                </div>
              </div>
              {next.template.exercises.length > 0 && (
                <p className="text-xs text-muted mt-3 line-clamp-2">{next.template.exercises.map((e) => (byId.get(e.exerciseId) ? exerciseDisplayName(byId.get(e.exerciseId)) : t('today.exerciseFallback'))).join(' · ')}</p>
              )}
              <Button
                variant="primary"
                size="lg"
                block
                className="mt-4"
                icon={<Play className="size-5" />}
                onClick={() => void startTemplate(next.template, { program, plannedDate: next.date })}
              >
                {next.template.kind === 'lifting' || next.template.exercises.length > 0 ? t('today.startWorkout') : t('today.logThisActivity')}
              </Button>
              {next.date !== today && (
                <p className="text-xs text-muted mt-2 text-center">{t('today.startEarly')}</p>
              )}
            </Card>
          ) : (
            <Card className="p-4 text-sm text-muted">
              <p>{t('today.nothingPlanned')}</p>
              {/* A separate 44 px action below the explanation (it used to be a bare inline link). */}
              <Link className={cx(ACTION_LINK, 'text-accent mt-1')} to="/train/program">
                {t('today.reviewProgram')}
              </Link>
            </Card>
          )}
        </>
      )}

      {!active && !program && !isNew && (
        <>
          <SectionTitle>{t('common.start')}</SectionTitle>
          <Card className="p-4 space-y-2">
            <Button variant="primary" size="lg" block icon={<Play className="size-5" />} onClick={() => void empty()}>
              {t('today.startWorkoutAlt')}
            </Button>
            <Button block onClick={() => nav('/onboarding')}>
              {t('today.suggestProgram')}
            </Button>
          </Card>
        </>
      )}

      {plan && plan.missed.length > 0 && (
        <Card className="p-4 mt-3 border-warn/40">
          <div className="flex items-center gap-2 text-sm font-medium">
            <CalendarClock className="size-4 text-warn" aria-hidden />
            {tp('today.missed', plan.missed.length)}
          </div>
          <ul className="mt-2 space-y-2">
            {plan.missed.map((m) => (
              <li key={`${m.date}-${m.template.id}`} className="flex items-center gap-2 text-sm">
                <span className="flex-1 min-w-0 truncate">
                  {displaySessionName(m.template)} · {formatDate(m.date)}
                </span>
                <Button size="sm" onClick={() => setMissedAction(m)}>
                  {t('today.options')}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Order on a phone: today's workout, quick actions, nutrition, then the week. */}
      <SectionTitle>{t('today.quickActions')}</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <QuickLink to="/nutrition" icon={<Apple className="size-5" />} label={nutritionOn ? t('today.nutrition') : t('today.protein')} />
        <QuickLink to="/train/activity/new" icon={<Plus className="size-5" />} label={t('today.logActivity')} />
        <QuickLink to="/train/intervals" icon={<Timer className="size-5" />} label={t('today.intervalTimer')} />
        {/* Opens the bodyweight editor once (Progress consumes ?record=bodyweight with REPLACE; nothing is saved until Save). */}
        <QuickLink to="/progress?record=bodyweight" icon={<Activity className="size-5" />} label={t('today.logBodyweight')} />
      </div>

      {/* Nutrition isn't a tab: with it on, today's protein/macros card; either way a quick action into /nutrition. */}
      <div className="mt-3">
        <NutritionTodayCard />
      </div>

      <SectionTitle>{t('today.thisWeek')}</SectionTitle>
      {/* A utility summary: quiet (no wash); the hero above carries the colour. */}
      <Card className="p-4">
        <div className="grid grid-cols-7 gap-1" role="list" aria-label={t('today.weekDays')}>
          {Array.from({ length: 7 }, (_, i) => addDays(weekFrom, i)).map((d) => {
            const done = activeDays.has(d);
            const planned = plan?.week.some((p) => p.date === d && p.status !== 'skipped' && p.status !== 'moved');
            return (
              <div key={d} role="listitem" className="flex flex-col items-center gap-1" aria-label={t(done ? 'today.dayActive' : planned ? 'today.dayPlanned' : 'today.dayRest', { date: formatDate(d, { weekday: 'long' }) })}>
                <span className={clsx('text-[11px]', d === today ? 'text-accent font-semibold' : 'text-muted')}>{weekdayShort(weekday(d)).slice(0, 2)}</span>
                <span
                  className={clsx(
                    'size-9 rounded-full flex items-center justify-center text-xs',
                    done ? 'bg-success text-bg' : planned ? 'border-2 border-dashed border-accent/60' : 'bg-surface-2',
                    d === today && !done && 'ring-2 ring-accent/50',
                  )}
                >
                  {done ? <Check className="size-4" strokeWidth={3} /> : Number(d.slice(8))}
                </span>
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-3 gap-3 mt-4">
          <Mini label={t('today.workouts')} value={String(weekSessions.length)} />
          <Mini label={t('today.activities')} value={String(weekActs.length)} />
          <Mini label={t('today.activeTime')} value={formatMinutes(weekMinutes * 60)} />
        </div>
        {plannedThisWeek.length > 0 && (
          <div className="mt-4 space-y-1.5">
            <p className="text-sm">
              {t('today.weekCompleted', { done: doneThisWeek, planned: plannedThisWeek.length })}
            </p>
            <ProgressBar value={doneThisWeek} max={plannedThisWeek.length} label={t('today.weekCompletedAria')} />
          </div>
        )}
      </Card>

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
    <div>
      <div className="text-xs text-muted">{label}</div>
      <div className="text-lg font-semibold tabular">{value}</div>
    </div>
  );
}

function QuickLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  // Flat utility rows: no individual border or shadow, so they stay quieter than the hero above them.
  return (
    // No chevron: the whole row is the link, and the label keeps the width so long Icelandic words wrap whole.
    <Link to={to} className="pressable flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 min-h-14 hover:bg-surface-3">
      <span className="size-6 shrink-0 flex items-center justify-center text-accent">{icon}</span>
      <span className="font-medium flex-1 min-w-0 text-sm leading-tight break-words">{label}</span>
    </Link>
  );
}
