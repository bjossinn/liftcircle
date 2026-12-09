import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, CloudUpload, Send } from 'lucide-react';
import { Button, Notice, ProgressBar, SectionTitle, Segmented, Textarea, Toggle } from '@/components/ui';
import { useToast } from '@/components/toast';
import type { ActivityLog, Audience, ID, PostKind, ShareFields, WorkoutSession, WorkoutSnapshot } from '@/domain/types';
import { useApp } from '@/state/app';
import { useExercises } from '@/data/catalog';
import { uuid } from '@/lib/id';
import { buildActivitySnapshot, buildWorkoutSnapshot } from '@/social/snapshot';
import { cancelPendingPost, friendlyError, processPendingPosts, queuePost, retryPendingPost, usePendingProgress } from '@/social/pendingPosts';
import { AccessNotice, SnapshotView, useSocialAccess } from './common';
import { CAPTION_MAX, useAudienceOptions } from './PostCard';
import { PhotoPicker, usePhotoPicker } from './PhotoPicker';
import { isFeatureEnabled } from '@/config/featureFlags';
import { useT } from '@/i18n';

type Phase = 'edit' | 'publishing' | 'failed' | 'posted' | 'queued';

export function SharePreview(props: { session?: WorkoutSession; activity?: ActivityLog; records?: { exercise: string; label: string }[]; onDone?: (postId: ID | null) => void }) {
  const { session, activity, records, onDone } = props;
  const { db, auth, account, online } = useApp();
  const settings = account.settings;
  const { access } = useSocialAccess();
  const toast = useToast();
  const { byId } = useExercises();
  const { t } = useT();
  const audienceOptions = useAudienceOptions();

  const [postId, setPostId] = useState<ID>(() => uuid());
  const [fields, setFields] = useState<ShareFields>(() => ({ ...settings.social.autoShare.fields }));
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<Audience>(settings.social.defaultAudience);
  const [touchedAudience, setTouchedAudience] = useState(false);
  const [phase, setPhase] = useState<Phase>('edit');
  const [failure, setFailure] = useState<string | null>(null);
  const picker = usePhotoPicker();
  const cancelled = useRef(false);
  const progress = usePendingProgress(postId);
  const row = useLiveQuery(() => db.pendingPosts.get(postId), [db, postId]);

  // Settings may arrive after first render: follow the default audience until the user picks one.
  useEffect(() => {
    if (!touchedAudience) setAudience(settings.social.defaultAudience);
  }, [settings.social.defaultAudience, touchedAudience]);

  const kind: PostKind = session ? 'workout' : activity ? 'activity' : 'text';
  const hasRecords = !!records?.length;
  const snapshot: WorkoutSnapshot | null = useMemo(() => {
    if (session) return buildWorkoutSnapshot(session, fields, { byId, unit: settings.units.weight, records });
    if (activity) return buildActivitySnapshot(activity, fields, { distanceUnit: settings.units.distance, records });
    return null;
  }, [session, activity, fields, byId, settings.units.weight, settings.units.distance, records]);

  if (access === 'personal' || access === 'guest' || access === 'loading') {
    return <AccessNotice access={access} guestTitle={t('workout.share.friends')} />;
  }

  const setField = (k: keyof ShareFields) => (v: boolean) => setFields((f) => ({ ...f, [k]: v, ...(k === 'exerciseNames' && !v ? { weightsReps: false } : {}) }));
  const busy = phase !== 'edit' && phase !== 'failed';
  const canUploadNow = auth.status === 'signed_in' && auth.userId === db.accountKey && online;
  const empty = kind === 'text' && !caption.trim() && picker.photos.length === 0;
  const blockedReason = picker.processing
    ? t('workout.share.preparingPhotos')
    : picker.hasErrors
      ? t('workout.share.removeFailedPhotos')
      : empty
        ? t('workout.share.emptyPost')
        : null;

  const finishCheck = async () => {
    const r = await db.pendingPosts.get(postId);
    if (cancelled.current) return;
    if (!r) {
      toast.show(audience === 'friends' ? t('workout.share.postedFriends') : t('workout.share.postedPrivate'), { tone: 'success' });
      setPhase('posted');
      onDone?.(postId);
    } else if (r.status === 'error') {
      setFailure(r.error ?? t('workout.share.uploadIncomplete'));
      setPhase('failed');
    } else {
      toast.show(t('workout.share.queuedAuto'), { tone: 'info' });
      setPhase('queued');
      onDone?.(null);
    }
  };

  const publish = async () => {
    if (busy || blockedReason) return;
    cancelled.current = false;
    setPhase('publishing');
    setFailure(null);
    try {
      await queuePost(
        {
          id: postId,
          kind,
          audience,
          caption: caption.trim(),
          snapshot,
          sourceRecordId: session?.id ?? activity?.id,
          photos: picker.ready.map((p) => ({
            id: p.id,
            blob: p.processed.blob,
            thumb: p.processed.thumb,
            width: p.processed.width,
            height: p.processed.height,
            description: p.description.trim() || undefined,
          })),
        },
        db,
      );
    } catch (e) {
      setPhase('edit');
      toast.show(friendlyError(e, t('workout.share.saveFailed')), { tone: 'error' });
      return;
    }
    if (!canUploadNow) {
      toast.show(
        online ? t('workout.share.queuedSignIn') : t('workout.share.queuedOnline'),
        { tone: 'info' },
      );
      setPhase('queued');
      onDone?.(null);
      return;
    }
    await processPendingPosts(db, { accountId: auth.userId });
    await finishCheck();
  };

  const retry = async () => {
    cancelled.current = false;
    setPhase('publishing');
    setFailure(null);
    await retryPendingPost(postId, db);
    await finishCheck();
  };

  const cancelUpload = async () => {
    cancelled.current = true;
    await cancelPendingPost(postId, db);
    setPostId(uuid()); // a fresh id for any new attempt
    setPhase('edit');
    toast.show(t('workout.share.cancelled'));
  };

  const toggles =
    kind === 'workout' ? (
      <>
        <Toggle label={t('workout.share.duration')} checked={fields.duration} onChange={setField('duration')} disabled={busy} />
        <Toggle label={t('workout.share.exerciseNames')} checked={fields.exerciseNames} onChange={setField('exerciseNames')} disabled={busy} />
        <Toggle
          label={t('workout.share.weightsReps')}
          description={fields.exerciseNames ? undefined : t('workout.share.needsExerciseNames')}
          checked={fields.weightsReps && fields.exerciseNames}
          onChange={setField('weightsReps')}
          disabled={busy || !fields.exerciseNames}
        />
        <Toggle label={t('workout.share.volume')} description={t('workout.share.volumeDescription')} checked={fields.volume} onChange={setField('volume')} disabled={busy} />
        {hasRecords && <Toggle label={t('workout.share.records')} checked={fields.records} onChange={setField('records')} disabled={busy} />}
      </>
    ) : kind === 'activity' ? (
      <>
        <Toggle label={t('workout.share.duration')} checked={fields.duration} onChange={setField('duration')} disabled={busy} />
        <Toggle label={t('workout.share.distance')} description={t('workout.share.distanceDescription')} checked={fields.volume} onChange={setField('volume')} disabled={busy} />
        {hasRecords && <Toggle label={t('workout.share.records')} checked={fields.records} onChange={setField('records')} disabled={busy} />}
      </>
    ) : null;

  return (
    <div className="flex flex-col">
      {access === 'offline' && <Notice className="mb-3">{t('workout.share.offline')}</Notice>}
      {access === 'expired' && <Notice className="mb-3">{t('workout.share.expired')}</Notice>}

      {snapshot && (
        <>
          <SectionTitle>{t('workout.share.include')}</SectionTitle>
          <section className="border-t-2 border-line-input pt-4" data-flat="section">{toggles}</section>
          <p className="type-support mt-2 px-1">{t('workout.share.privacy')}</p>
        </>
      )}

      <SectionTitle>{t('workout.share.caption')}</SectionTitle>
      <Textarea
        aria-label={t('workout.share.caption')}
        value={caption}
        maxLength={CAPTION_MAX}
        onChange={(e) => setCaption(e.target.value)}
        placeholder={kind === 'text' ? t('workout.share.captionPlaceholder') : t('workout.share.workoutCaptionPlaceholder')}
        disabled={busy}
        hint={caption.length > CAPTION_MAX - 200 ? `${caption.length}/${CAPTION_MAX}` : undefined}
      />

      <SectionTitle>{t('workout.share.photos')}</SectionTitle>
      <PhotoPicker picker={picker} disabled={busy} />

      <SectionTitle>{t('workout.share.visibility')}</SectionTitle>
      <Segmented
        label={t('workout.share.audience')}
        value={audience}
        onChange={(v) => {
          setTouchedAudience(true);
          setAudience(v);
        }}
        options={audienceOptions}
      />
      <p className="type-support mt-2 px-1">{audience === 'friends' ? t('workout.share.friendsHint') : t('workout.share.privateHint')}</p>

      {snapshot && (
        <>
          <SectionTitle>{t('workout.share.preview')}</SectionTitle>
          <SnapshotView snapshot={snapshot} />
        </>
      )}

      <div className="mt-6 flex flex-col gap-3" aria-live="polite">
        {phase === 'publishing' && (
          <section className="border-t-2 border-line-input pt-4" data-flat="section">
            <div className="flex items-center gap-2 text-sm font-medium">
              <CloudUpload className="size-4 text-accent animate-pulse" aria-hidden />
              {row?.status === 'uploading' ? t('workout.share.uploading') : t('workout.share.waitingUpload')}
            </div>
            <div className="mt-2">
              <ProgressBar value={Math.round((progress ?? 0) * 100)} max={100} label={t('workout.share.uploadProgress')} />
            </div>
            <p className="type-support mt-2">{t('workout.share.notPostedYet')}</p>
            <Button className="mt-3" variant="ghost" size="sm" onClick={cancelUpload}>
              {t('workout.share.cancelUpload')}
            </Button>
          </section>
        )}

        {phase === 'failed' && (
          <Notice tone="danger">
            <p className="flex items-center gap-2 font-medium">
              <AlertTriangle className="size-4 text-danger" aria-hidden /> {t('workout.share.uploadFailed')}
            </p>
            {failure && <p className="mt-1 text-muted">{failure}</p>}
            <p className="mt-1 text-muted">{t('workout.share.workoutSafe')}</p>
            <div className="flex flex-wrap gap-2 mt-3">
              <Button variant="primary" size="sm" onClick={retry}>
                {t('workout.share.retry')}
              </Button>
              <Button size="sm" onClick={() => onDone?.(null)}>
                {t('workout.share.keepLater')}
              </Button>
              <Button variant="ghost" size="sm" onClick={cancelUpload}>
                {t('workout.share.discardPost')}
              </Button>
            </div>
          </Notice>
        )}

        {phase === 'edit' && (
          <>
            {blockedReason && picker.photos.length > 0 && <p className="type-support text-center">{blockedReason}</p>}
            <Button variant="primary" size="lg" block onClick={publish} disabled={!!blockedReason} icon={<Send className="size-5" />}>
              {canUploadNow ? t('workout.share.share') : t('workout.share.saveUploadLater')}
            </Button>
            {onDone && (
              <Button variant="ghost" block onClick={() => onDone(null)}>
                {t('workout.share.notNow')}
              </Button>
            )}
          </>
        )}
        {phase === 'posted' && <Notice tone="accent">{isFeatureEnabled('socialFeed') ? t('workout.share.postedFeed') : t('workout.share.postedProfile')}</Notice>}
        {phase === 'queued' && <Notice>{t('workout.share.queuedPrivate')}</Notice>}
      </div>
    </div>
  );
}
