import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, Award, CheckCircle2, CircleHelp, Clock, Dumbbell, Layers, Repeat } from 'lucide-react';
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

  return (
    <Page>
      <Card as="section" variant="hero" tint="accent" className={clsx('mt-3', fresh && 'hero-enter')} aria-labelledby="summary-headline" data-testid="summary-hero">
        <div className="flex items-center gap-2 text-accent min-w-0">
          <CheckCircle2 className="size-5 shrink-0" aria-hidden />
          <span className="font-semibold min-w-0 break-words">{workoutDisplayName(session)}</span>
        </div>
        <h1 id="summary-headline" className="type-completion mt-2" data-testid="summary-headline">
          {t('summary.complete')}
        </h1>
        <p className="type-meta mt-1">{formatDate(session.date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <p className="text-[15px] leading-[22px] mt-2">{records.length > 0 ? t('summary.savedWithRecords') : t('summary.saved')}</p>
        <dl className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-line" data-testid="summary-metrics">
          <Metric label={t('summary.duration')} value={formatDuration(summary.durationSec)} />
          <Metric label={t('summary.workingSets')} value={summary.workingSets} sub={summary.warmupSets ? t('summary.warmupCount', { count: summary.warmupSets }) : undefined} />
          <Metric label={t('summary.exercises')} value={summary.exercisesDone} />
        </dl>
        {(vol.freeWeightKg > 0 || vol.machineKg > 0 || vol.addedBodyweightKg > 0) && (
          <div className="mt-4 text-sm space-y-0.5">
            {vol.freeWeightKg > 0 && <div>{withValue(t('summary.freeWeightVolume', { volume: SLOT }), fmtVol(vol.freeWeightKg, unit))}</div>}
            {vol.machineKg > 0 && <div>{withValue(t('summary.machineVolume', { volume: SLOT }), fmtVol(vol.machineKg, unit))}</div>}
            {vol.addedBodyweightKg > 0 && <div>{withValue(t('summary.addedBodyweightVolume', { volume: SLOT }), fmtVol(vol.addedBodyweightKg, unit))}</div>}
            <p className="text-xs text-faint">{volumeConventionShort(language)} {t('summary.volumeNotComparable')}</p>
          </div>
        )}
      </Card>

      {spotlight && (
        <Card as="section" variant="achievement" className="mt-4" aria-labelledby="summary-records" data-testid="record-spotlight">
          <div className="flex items-center gap-2 text-celebrate">
            <Award className="size-5 shrink-0" aria-hidden />
            <h2 id="summary-records" className="text-[13px] font-semibold uppercase tracking-wide">
              {t('summary.newRecords')}
            </h2>
          </div>
          {/* One record promoted: exercise, then its value in record gold (revealed briefly when a real PR was just set). */}
          <p className="text-[17px] font-semibold leading-6 mt-3 break-words">{exName(spotlight.exerciseId)}</p>
          <p className={clsx('type-stat text-celebrate mt-1 break-words', celebrateNow && 'record-reveal')} data-testid="record-value">
            {spotlight.display}
          </p>
          <p className="type-meta mt-0.5">{recordKindLabel(spotlight.kind, language)}</p>
          {moreRecords.length > 0 && (
            <ul className="mt-4 pt-3 border-t border-line space-y-2.5" data-testid="record-rows">
              {moreRecords.map((r, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="size-8 rounded-full bg-celebrate-soft text-celebrate flex items-center justify-center shrink-0">
                    <Award className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-medium break-words">{exName(r.exerciseId)}</div>
                    <div className="text-sm text-muted">
                      <span className="tabular font-semibold text-ink">{r.display}</span> · {recordKindLabel(r.kind, language)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <SectionTitle>{t('summary.whatYouDid')}</SectionTitle>
      <Card className="divide-y divide-line">
        {session.exercises.map((se) => {
          const ex = byId.get(se.exerciseId);
          const target = next.get(se.exerciseId);
          return (
            <div key={se.id} className="px-4 py-3">
              <div className="flex items-center gap-2">
                <Dumbbell className="size-4 text-muted" aria-hidden />
                <span className="font-medium text-[15px] min-w-0 break-words">{(ex ? exerciseDisplayName(ex) : t('workout.exerciseFallback'))}</span>
                {se.discomfort && <Badge tone="warn">{t('summary.discomfort')}</Badge>}
              </div>
              <p className="text-[13px] text-muted mt-1">
                {se.sets.length === 0
                  ? t('summary.noCompletedSets')
                  : ex
                    ? se.sets.map((s) => `${s.type === 'warmup' ? `${t('workout.warmupMarker')} ` : ''}${formatLoggedSet(s, ex, unit, account.settings.units.distance, language)}${isValidCompletedSet(s, ex) ? '' : ` ${t('summary.notCounted')}`}`).join(' · ')
                    : t('summary.setCount', { count: se.sets.length })}
              </p>
              {target && (
                <div className="text-[14px] leading-5 mt-1.5" data-testid="next-target">
                  <p className="flex items-center gap-1 flex-wrap">
                    <ArrowRight className="size-4 text-accent shrink-0" aria-hidden />
                    <span className="text-[15px] font-semibold tabular">{target.text}</span>
                    <span className="text-muted">· {target.label}</span>
                    {aiEntry && (
                      <button
                        type="button"
                        className="ml-auto inline-flex items-center gap-1 min-h-11 min-w-11 px-2 rounded-lg text-accent font-medium hover:bg-surface-2"
                        aria-label={t('summary.explainTarget', { exercise: ex ? exerciseDisplayName(ex) : t('summary.thisExercise') })}
                        onClick={() =>
                          void openCoachWith(db, nav, { intent: 'explain', sessionId: session.id, focusId: se.id, shownTarget: `${target.text} (${target.label})`, userId: auth.userId })
                        }
                      >
                        <CircleHelp className="size-4" aria-hidden /> {t('summary.explain')}
                      </button>
                    )}
                  </p>
                  {target.caveat && <p className="text-muted mt-0.5 pl-[18px]">{target.caveat}</p>}
                </div>
              )}
            </div>
          );
        })}
      </Card>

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

/** One of the hero's three metrics: label above, the value large and tabular (wraps rather than shrinks). */
function Metric({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="flex flex-col min-w-0">
      <dt className="text-[13px] leading-[18px] text-muted break-words">{label}</dt>
      <dd className="text-[22px] leading-7 font-semibold tabular">{value}</dd>
      {sub && <dd className="text-xs text-muted">{sub}</dd>}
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

