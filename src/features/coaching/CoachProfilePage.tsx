import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Award, ChevronLeft, Flag, Globe, MapPin, MessageSquare, UserX } from 'lucide-react';
import { coachingApi } from '@/backend/coaching';
import { EmptyState, ErrorState, IconButton, Notice, Page, SectionTitle, Spinner } from '@/components/ui';
import { ReportSheet } from '@/features/social/common';
import { areaWithRadius, dateText, formatsText, locationText } from '@/domain/coaching/display';
import { REQUEST_BLOCK_TEXT, requestBlock } from '@/domain/coaching/eligibility';
import { coachGoalLabel, languageName, specialtyLabel } from '@/domain/coaching/options';
import { distanceText } from '@/domain/coaching/search';
import { ApprovedBadge, CoachPhoto, CoachingAccessNotice, FactRow, TagList, useCoachingAccess, useLoad } from './directory/common';
import { PublicCoachProfile } from './directory/PublicDirectory';
import { useT } from '@/i18n';

export default function CoachProfilePage() {
  const nav = useNavigate();
  const { id } = useParams();
  const { access, meId } = useCoachingAccess();
  const { t } = useT();
  return (
    <Page
      title={t('nav.coach')}
      back={
        <IconButton label={t('common.back')} onClick={() => nav(-1)} iconSize="lg">
          <ChevronLeft />
        </IconButton>
      }
    >
      {access === 'guest' && id ? (
        <PublicCoachProfile coachId={id} />
      ) : access !== 'ok' ? (
        <CoachingAccessNotice access={access} />
      ) : id ? (
        <CoachProfile coachId={id} meId={meId} />
      ) : (
        <EmptyState title={t('coaching.profile.coach_not_found')} />
      )}
    </Page>
  );
}

function CoachProfile({ coachId, meId }: { coachId: string; meId: string | undefined }) {
  const { t, tp, language } = useT();
  const coach = useLoad(() => coachingApi.getCoach(coachId), [coachId], { fallback: t('coaching.profile.couldnt_load_this_coach') });
  const rels = useLoad(() => coachingApi.myRelationships(), []);
  const [reportOpen, setReportOpen] = useState(false);

  if (coach.loading && coach.data === undefined) return <Spinner label={t('coaching.profile.loading_coach')} />;
  if (coach.error) return <ErrorState title={t('coaching.profile.couldnt_load_this_coach')} message={coach.error} onRetry={coach.reload} />;
  const c = coach.data;
  if (!c) {
    return (
      <EmptyState
        icon={<UserX className="size-6" aria-hidden />}
        title={t('coaching.profile.this_coach_isnt_listed')}
        body={t('coaching.profile.the_profile_may_have_been_unpublished')}
        action={
          <Link to="/coaching/find" className="inline-flex min-h-12 items-center px-4 rounded-sm border border-line hover:bg-surface-2">
            {t('nav.findCoach')}
          </Link>
        }
      />
    );
  }

  // When relationships fail to load we still allow the request; the server re-checks every rule.
  const block = requestBlock({ coachId: c.userId, acceptingClients: c.acceptingClients, meId, relationships: rels.data });
  const dist = c.match === 'local' ? distanceText(c.distanceKm) : null;
  const location = locationText(c);

  return (
    <>
      <div className="flex items-start gap-4 pt-2">
        <CoachPhoto name={c.displayName} url={c.photoUrl} size={88} />
        <div className="min-w-0 flex-1 flex flex-col gap-1.5">
          <h2 className="text-xl font-bold leading-tight break-words">{c.displayName}</h2>
          <ApprovedBadge />
          {c.approvedSince && <p className="type-support">{t('coaching.profile.approved_since_x', { date: dateText(c.approvedSince, false, language) })}</p>}
          {location && (
            <p className="text-sm text-muted inline-flex items-center gap-1.5">
              <MapPin className="size-4 shrink-0" aria-hidden />
              {location}
              {dist ? ` · ${dist}` : ''}
            </p>
          )}
        </div>
      </div>

      <p className={`mt-3 text-sm font-medium ${c.acceptingClients ? 'text-accent' : 'text-warn'}`}>{c.acceptingClients ? t('coaching.apply.accepting_new_clients') : t('coaching.directory.not_taking_new_clients_right_now')}</p>

      <div className="mt-4 flex flex-col gap-2">
        {block ? (
          <>
            <button type="button" disabled aria-describedby="request-blocked" className="w-full min-h-14 rounded-sm bg-disabled text-disabled-ink font-semibold cursor-not-allowed">
              {t('coaching.profile.request_coaching')}
            </button>
            <p id="request-blocked" className="text-sm text-muted">
              {REQUEST_BLOCK_TEXT[block]}
              {(block === 'already_coach' || block === 'pending' || block === 'too_many_pending') && (
                <>
                  {' '}
                  <Link to="/coaching/my" className="text-accent font-medium">
                    {t('coaching.profile.go_to_my_coach')}
                  </Link>
                </>
              )}
            </p>
          </>
        ) : (
          <Link
            to={`/coaching/request/${encodeURIComponent(c.userId)}`}
            className="w-full min-h-14 rounded-sm ember-fill font-semibold inline-flex items-center justify-center"
          >
            {t('coaching.profile.request_coaching')}
          </Link>
        )}
      </div>

      {c.bio && (
        <>
          <SectionTitle>{t('coaching.profile.about')}</SectionTitle>
          <section className="border-t-2 border-line-input pt-4" data-flat="section">
            <p className="text-[1rem] leading-6 whitespace-pre-line break-words">{c.bio}</p>
          </section>
        </>
      )}

      <SectionTitle>{t('ai.channels.human')}</SectionTitle>
      <section className="border-t-2 border-line-input pt-4" data-flat="section">
        <dl className="divide-y divide-line">
          <FactRow label={t('coaching.directory.format')}>
            <span className="inline-flex items-center gap-1.5">
              <Globe className="size-4 text-muted" aria-hidden />
              {formatsText(c.formats, language)}
            </span>
          </FactRow>
          {c.languages.length > 0 && (
            <FactRow label={t('coaching.directory.languages')}>
              <span className="inline-flex items-center gap-1.5">
                <MessageSquare className="size-4 text-muted" aria-hidden />
                {c.languages.map((l) => languageName(l, language)).join(', ')}
              </span>
            </FactRow>
          )}
          {c.specialties.length > 0 && (
            <FactRow label={t('coaching.directory.specialties')}>
              <div className="pt-1">
                <TagList label={t('coaching.directory.specialties')} items={c.specialties.map(specialtyLabel)} />
              </div>
            </FactRow>
          )}
          {c.goals.length > 0 && (
            <FactRow label={t('coaching.profile.helps_clients_with')}>
              <div className="pt-1">
                <TagList label={t('progress.goals')} items={c.goals.map(coachGoalLabel)} />
              </div>
            </FactRow>
          )}
          {c.serviceAreas.length > 0 && (
            <FactRow label={t('coaching.admin.service_areas')}>
              <ul className="flex flex-col gap-0.5">
                {c.serviceAreas.map((a) => (
                  <li key={a.id}>{areaWithRadius(a)}</li>
                ))}
              </ul>
            </FactRow>
          )}
        </dl>
      </section>

      {(c.experience || c.experienceYears != null) && (
        <>
          <SectionTitle>{t('onboarding.experience.group')}</SectionTitle>
          <section className="border-t-2 border-line-input pt-4 flex flex-col gap-2" data-flat="section">
            {c.experienceYears != null && (
              <p className="font-medium">
                {tp('coaching.profile.years_coaching', c.experienceYears)}
              </p>
            )}
            {c.experience && <p className="text-[1rem] leading-6 whitespace-pre-line break-words text-ink">{c.experience}</p>}
          </section>
        </>
      )}

      {c.approvedQualifications.length > 0 && (
        <>
          <SectionTitle>{t('coaching.admin.qualifications')}</SectionTitle>
          <section className="-mx-4 bg-surface border-y border-line divide-y divide-line" data-flat="group">
            <ul className="divide-y divide-line">
              {c.approvedQualifications.map((q) => (
                <li key={q.id} className="flex items-start gap-3 px-4 py-3">
                  <Award className="size-5 text-accent shrink-0 mt-0.5" aria-hidden />
                  <div className="min-w-0">
                    <p className="font-medium break-words">{q.title}</p>
                    <p className="type-support">{[q.issuer, q.year].filter(Boolean).join(' · ')}</p>
                    <p className="text-[0.875rem] leading-5 text-accent mt-0.5">{t('coaching.profile.qualification_reviewed')}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <p className="type-support px-1 mt-2">{t('coaching.profile.qualification_reviewed_means_our_team_looked')}</p>
        </>
      )}

      <Notice className="mt-6">{t('coaching.profile.coaching_is_separate_from_friendship_a')}</Notice>

      {meId !== c.userId && (
        <button type="button" onClick={() => setReportOpen(true)} className="mt-4 inline-flex items-center gap-2 min-h-12 px-1 text-sm text-muted hover:text-danger">
          <Flag className="size-4" aria-hidden />
          {t('coaching.profile.report_this_profile')}
        </button>
      )}
      <ReportSheet open={reportOpen} onClose={() => setReportOpen(false)} target={{ userId: c.userId }} what="coach profile" />
    </>
  );
}
