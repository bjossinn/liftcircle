import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Award, Check, CheckCircle2, ChevronRight, Clock, Layers, Repeat } from 'lucide-react';
import { useApp } from '@/state/app';
import { alive } from '@/db/repo';
import { Badge, Button, Card, EmptyState, Page, SectionTitle, Spinner, Stat } from '@/components/ui';
import { useExercises } from '@/data/catalog';
import { detectRecords, recordKindLabel, summarizeSession, volumeConventionShort } from '@/domain/stats';
import { nextTargetsFor } from '@/domain/nextTargets';
import { isValidCompletedSet } from '@/domain/setValidation';
import { formatDistance, round, fromKg } from '@/domain/units';
import { formatDate, formatDuration, formatMinutes } from '@/lib/dates';
import { activityLabel, paceOrSpeed } from '@/domain/activities';
import { SharePreview } from '@/features/social/SharePreview';
import { formatLoggedSet } from '@/features/exercises/useExerciseData';
import { celebrateOnce, reducedMotion } from '@/components/celebrate';
import { openCoachWith } from '@/features/coaching/ai/workoutContext';
import { numberText, useT } from '@/i18n';
import { exerciseDisplayName } from '@/data/catalogText';
import { workoutDisplayName } from '@/features/program/parts';

/** Only a workout finished in the last few minutes gets the brief celebration; reopening an old summary stays calm. */
const JUST_FINISHED_MS = 5 * 60 * 1000;
/** True the first time `key` is seen in this tab (sessionStorage); true when storage is unavailable. */
function firstTime(key: string): boolean {
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, '1');
  } catch {
    /* no storage: show it */
  }
  return true;
}
const isJustFinished = (endedAt: number | undefined) => endedAt != null && Date.now() - endedAt <= JUST_FINISHED_MS;

export default function SummaryPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  return params.get('kind') === 'activity' ? <ActivitySummary id={id} /> : <WorkoutSummary id={id} />;
}

function WorkoutSummary({ id }: { id: string }) {
  const { db, account, auth, backendConfigured } = useApp();
  // "Explain" next to a next target opens the training assistant with this workout attached (signed-in accounts only).
  const aiEntry = backendConfigured && auth.status === 'signed_in';
  const nav = useNavigate();
  const { t, language } = useT();
  const unit = account.settings.units.weight;
  const { byId } = useExercises();
  const session = useLiveQuery(async () => (await db.sessions.get(id)) ?? null, [db, id]);
  const history = useLiveQuery(async () => alive(await db.sessions.where('status').equals('completed').toArray()), [db]);
  const data = useMemo(() => {
    if (!session || !history) return null;
    const others = history.filter((s) => s.id !== session.id && s.startedAt < session.startedAt);
    return {
      summary: summarizeSession(session, byId),
      records: detectRecords(session, others, byId, unit, language),
      // The progression engine's next target per exercise (the only place next loads come from).
      next: nextTargetsFor(session, history, byId, account.settings, account.profile.experience, language),
    };
  }, [session, history, byId, unit, account.settings, account.profile.experience, language]);
  const celebrations = account.settings.workout.celebrations !== false;
  const recordCount = data?.records.length ?? -1;
  // A workout finished just now (not a reopened old summary) gets the short hero entrance. It is CSS only: the page,
  // its buttons and Done are rendered and usable from the first frame.
  const fresh = isJustFinished(session?.endedAt);
  // The gold reveal of a record value goes with the one burst: a real PR, celebrations on, just finished, motion
  // allowed, and the first showing in this tab (its own once-guard, like the burst's: reopening or reloading is calm).
  const [celebrateNow, setCelebrateNow] = useState(false);
  useEffect(() => {
    if (!celebrations || recordCount < 0 || !session?.endedAt || !isJustFinished(session.endedAt)) return;
    celebrateOnce(`workout:${session.id}`, { intensity: recordCount > 0 ? 'big' : 'small' });
    if (recordCount > 0 && !reducedMotion() && firstTime(`lc-record-reveal:${session.id}`)) setCelebrateNow(true);
  }, [celebrations, recordCount, session?.id, session?.endedAt]);

  if (session === undefined || history === undefined) return <Spinner />;
  if (!session || session.deletedAt) return <EmptyState title={t('workout.notFound')} action={<Button onClick={() => nav('/')}>{t('summary.home')}</Button>} />;
  if (!data) return <Spinner />;
  const { summary, records, next } = data;
  const vol = summary.volume;
  const recordsForShare = records.map((r) => ({ exercise: (byId.get(r.exerciseId) ? exerciseDisplayName(byId.get(r.exerciseId)) : t('workout.exerciseFallback')), label: r.label }));

  const [spotlight, ...moreRecords] = records;
  const exName = (exerciseId: string) => {
    const ex = byId.get(exerciseId);
    return ex ? exerciseDisplayName(ex) : t('workout.exerciseFallback');
  };

  const withTargets = session.exercises.filter((se) => next.has(se.exerciseId));

  return (
    <Page>
      {/* Completion: a ✓ and "Workout complete" (Barlow 40/44), the workout's name, then three factual metrics between rules.
          Just finished: a 200 ms entrance (CSS only; nothing waits on it). */}
      <section className={clsx('pt-5', fresh && 'hero-enter')} aria-labelledby="summary-headline" data-card="hero" data-testid="summary-hero">
        <h1 id="summary-headline" className="type-completion flex items-start gap-2" data-testid="summary-headline">
          <Check className="size-9 shrink-0 mt-1" strokeWidth={2.5} aria-hidden />
          <span className="min-w-0">{t('summary.complete')}</span>
        </h1>
        <p className="type-section text-muted mt-1 break-words" data-testid="summary-workout-name">{workoutDisplayName(session)}</p>
        <p className="type-support mt-1">
          {formatDate(session.date, { weekday: 'long', day: 'numeric', month: 'long' })} · {records.length > 0 ? t('summary.savedWithRecords') : t('summary.saved')}
        </p>
        <dl className="grid grid-cols-3 mt-5 border-y border-line divide-x divide-line" data-testid="summary-metrics">
          <Metric label={t('summary.duration')} value={formatDuration(summary.durationSec)} />
          <Metric label={t('summary.workingSets')} value={summary.workingSets} sub={summary.warmupSets ? t('summary.warmupCount', { count: summary.warmupSets }) : undefined} />
          <Metric label={t('summary.exercises')} value={summary.exercisesDone} />
        </dl>
        {(vol.freeWeightKg > 0 || vol.machineKg > 0 || vol.addedBodyweightKg > 0) && (
          <div className="mt-3 text-[0.875rem] leading-5 space-y-0.5">
            {vol.freeWeightKg > 0 && <div>{withValue(t('summary.freeWeightVolume', { volume: SLOT }), fmtVol(vol.freeWeightKg, unit))}</div>}
            {vol.machineKg > 0 && <div>{withValue(t('summary.machineVolume', { volume: SLOT }), fmtVol(vol.machineKg, unit))}</div>}
            {vol.addedBodyweightKg > 0 && <div>{withValue(t('summary.addedBodyweightVolume', { volume: SLOT }), fmtVol(vol.addedBodyweightKg, unit))}</div>}
            <p className="text-[0.75rem] leading-4 text-faint">{volumeConventionShort(language)} {t('summary.volumeNotComparable')}</p>
          </div>
        )}
      </section>

      {spotlight && (
        // A flat record band, only when record detection found a real record: an accent-ink edge and label, the value in
        // primary text (no gold, no wash). The value fades in once with the (unchanged) celebration event.
        <Card as="section" variant="achievement" className="mt-5" aria-labelledby="summary-records" data-testid="record-spotlight">
          <h2 id="summary-records" className="text-[0.875rem] leading-5 font-semibold text-accent flex items-center gap-1.5">
            <Award className="size-4 shrink-0" aria-hidden />
            {records.length > 1 ? t('summary.newRecords') : recordKindLabel(spotlight.kind, language)}
          </h2>
          <p className="text-[1rem] leading-6 font-semibold mt-1 break-words">{exName(spotlight.exerciseId)}</p>
          <p className={clsx('type-readout text-ink break-words', celebrateNow && 'record-reveal')} data-testid="record-value">
            {spotlight.display}
          </p>
          {records.length > 1 && <p className="type-support">{recordKindLabel(spotlight.kind, language)}</p>}
          {moreRecords.length > 0 && (
            <ul className="mt-3 border-t border-line divide-y divide-line" data-testid="record-rows">
              {moreRecords.map((r, i) => (
                <li key={i} className="py-2">
                  <div className="text-[1rem] leading-6 font-medium break-words">{exName(r.exerciseId)}</div>
                  <div className="type-support">
                    <span className="tabular font-semibold text-ink">{r.display}</span> · {recordKindLabel(r.kind, language)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {withTargets.length > 0 && (
        <>
          {/* Engine-derived next targets (the progression engine is the only source of next loads). */}
          <SectionTitle>{t('summary.nextTargets')}</SectionTitle>
          <ul className="-mx-4 border-y border-line divide-y divide-line">
            {withTargets.map((se) => {
              const ex = byId.get(se.exerciseId);
              const target = next.get(se.exerciseId)!;
              return (
                <li key={se.id} className="px-4 py-3" data-testid="next-target">
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="type-section break-words">{ex ? exerciseDisplayName(ex) : t('workout.exerciseFallback')}</p>
                      <p className="text-[1rem] leading-6">
                        <span className="tabular font-semibold">{target.text}</span>
                        <span className="text-muted"> · {target.label}</span>
                      </p>
                    </div>
                    {aiEntry && (
                      <button
                        type="button"
                        className="shrink-0 inline-flex items-center gap-1 min-h-12 min-w-12 px-2 rounded-sm text-[0.875rem] font-semibold text-ink hover:bg-surface-2"
                        aria-label={t('summary.explainTarget', { exercise: ex ? exerciseDisplayName(ex) : t('summary.thisExercise') })}
                        onClick={() =>
                          void openCoachWith(db, nav, { intent: 'explain', sessionId: session.id, focusId: se.id, shownTarget: `${target.text} (${target.label})`, userId: auth.userId })
                        }
                      >
                        {t('summary.explain')} <ChevronRight className="size-4" aria-hidden />
                      </button>
                    )}
                  </div>
                  {target.caveat && <p className="type-support mt-0.5">{target.caveat}</p>}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <SectionTitle>{t('summary.whatYouDid')}</SectionTitle>
      <ul className="-mx-4 border-y border-line divide-y divide-line">
        {session.exercises.map((se) => {
          const ex = byId.get(se.exerciseId);
          return (
            <li key={se.id} className="px-4 py-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-[1rem] leading-6 min-w-0 break-words">{ex ? exerciseDisplayName(ex) : t('workout.exerciseFallback')}</span>
                {se.discomfort && <Badge tone="warn">{t('summary.discomfort')}</Badge>}
              </div>
              <p className="type-support mt-0.5 tabular">
                {se.sets.length === 0
                  ? t('summary.noCompletedSets')
                  : ex
                    ? se.sets.map((s) => `${s.type === 'warmup' ? `${t('workout.warmupMarker')} ` : ''}${formatLoggedSet(s, ex, unit, account.settings.units.distance, language)}${isValidCompletedSet(s, ex) ? '' : ` ${t('summary.notCounted')}`}`).join(' · ')
                    : t('summary.setCount', { count: se.sets.length })}
              </p>
            </li>
          );
        })}
      </ul>

      <SectionTitle>{t('summary.share')}</SectionTitle>
      <SharePreview session={session} records={recordsForShare} />

      <div className="flex flex-col gap-2 mt-6">
        <Button variant="primary" size="lg" onClick={() => nav('/', { replace: true })}>
          {t('summary.done')}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button icon={<Clock className="size-4" />} onClick={() => nav(`/train/history/${session.id}`)}>
            {t('summary.editWorkout')}
          </Button>
          <Button icon={<Layers className="size-4" />} onClick={() => nav(`/train/history/${session.id}?saveTemplate=1`)}>
            {t('summary.saveTemplate')}
          </Button>
        </div>
      </div>
    </Page>
  );
}

/** One of three metrics between rules: the value (28/32 Inter 700, tabular) over its label; wraps rather than shrinks. */
function Metric({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="flex flex-col min-w-0 px-2 py-3 text-center">
      <dt className="order-2 text-[0.875rem] leading-5 text-muted break-words">{label}</dt>
      <dd className="order-1 type-metric tabular break-words">{value}</dd>
      {sub && <dd className="order-3 text-[0.75rem] leading-4 text-muted">{sub}</dd>}
    </div>
  );
}

const SLOT = '\u0000';
/** A sentence with its value emphasized (the sentence is translated whole; the value goes where its slot is). */
function withValue(sentence: string, value: string) {
  const [before, after = ''] = sentence.split(SLOT);
  return (
    <>
      {before}
      <span className="tabular font-medium">{value}</span>
      {after}
    </>
  );
}

/** Whole-unit volume with digit grouping ("12,345 kg" / "12.345 kg"); the unit never changes with the language. */
function fmtVol(kg: number, unit: 'kg' | 'lb') {
  return `${numberText(round(fromKg(kg, unit), 0), 0, true)} ${unit}`;
}

function ActivitySummary({ id }: { id: string }) {
  const { db, account } = useApp();
  const nav = useNavigate();
  const { t } = useT();
  const units = account.settings.units;
  const a = useLiveQuery(async () => (await db.activities.get(id)) ?? null, [db, id]);
  if (a === undefined) return <Spinner />;
  if (!a || a.deletedAt) return <EmptyState title={t('summary.activityNotFound')} action={<Button onClick={() => nav('/')}>{t('summary.home')}</Button>} />;
  const pace = paceOrSpeed(a, units.distance);
  return (
    <Page title={t('summary.activitySaved')}>
      <Card className="p-5">
        <div className="flex items-center gap-2 text-accent">
          <CheckCircle2 className="size-5" aria-hidden />
          <span className="font-semibold">{activityLabel(a)}</span>
        </div>
        <p className="text-sm text-muted mt-0.5">{formatDate(a.date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <div className="grid grid-cols-3 gap-3 mt-4">
          <Stat label={t('summary.time')} value={formatMinutes(a.durationSec)} />
          {a.distanceM != null && <Stat label={t('summary.distance')} value={formatDistance(a.distanceM, units.distance)} />}
          {pace && <Stat label={pace.kind === 'pace' ? t('summary.pace') : t('summary.speed')} value={pace.text} />}
        </div>
        {a.energyKcal != null && (
          <p className="text-xs text-muted mt-3">
            {t(a.energySource === 'device' ? 'summary.energyFromDevice' : a.energySource === 'user' ? 'summary.energyFromUser' : 'summary.energyCalculated', { kcal: Math.round(a.energyKcal) })}
          </p>
        )}
      </Card>
      <SectionTitle>{t('summary.share')}</SectionTitle>
      <SharePreview activity={a} />
      <div className="flex flex-col gap-2 mt-6">
        <Button variant="primary" size="lg" onClick={() => nav('/', { replace: true })}>
          {t('summary.done')}
        </Button>
        <Button icon={<Repeat className="size-4" />} onClick={() => nav(`/train/activity/${a.id}`)}>
          {t('summary.editActivity')}
        </Button>
      </div>
    </Page>
  );
}

