/**
 * /coaching/dashboard — coach home: pending requests (intake + intro only), active clients with unread
 * counts and permitted adherence, things needing attention, and reusable session templates
 * (the coach's own db.templates library) with "Duplicate for a client".
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, CopyPlus, Inbox, Plus, Users, X } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorState, ListRow, Notice, Page, SectionTitle, Sheet, Spinner, Textarea } from '@/components/ui';
import { useToast } from '@/components/toast';
import { useApp } from '@/state/app';
import { useExercises } from '@/data/catalog';
import { coachingApi } from '@/backend/coaching';
import type { ClientOverview, CoachingRelationship } from '@/backend/coachingContract';
import type { SavedTemplate } from '@/domain/types';
import { alive, deleteRecord, newRecord, saveRecord } from '@/db/repo';
import { emptyTemplate } from '@/domain/program/generator';
import { coachingError } from '@/coaching/errors';
import { SessionCard } from '@/features/program/parts';
import { Avatar } from '@/features/social/common';
import { BackButton, CoachingAccessNotice, IntakeSummary, ProposalStatusBadge, fmtDateTime, useCoachingAccess, useLoad } from './tools/common';
import { ClientCard, CoachGate, useCoachStatus } from './tools/coach';
import { useT } from '@/i18n';

type OverviewState = Record<string, { data?: ClientOverview; error?: string }>;

export default function CoachDashboardPage() {
  const nav = useNavigate();
  const { t } = useT();
  const { access } = useCoachingAccess();
  const ok = access === 'ok';
  const coach = useCoachStatus(ok);
  const approved = coach.state === 'approved';
  const rels = useLoad(async () => (await coachingApi.myRelationships()).filter((r) => r.viewerIsCoach), [], ok && approved);
  const proposals = useLoad(() => coachingApi.listProposals({ mine: true }), [], ok && approved);

  const pending = useMemo(() => (rels.data ?? []).filter((r) => r.status === 'requested').sort((a, b) => a.requestedAt.localeCompare(b.requestedAt)), [rels.data]);
  const active = useMemo(() => (rels.data ?? []).filter((r) => r.status === 'active').sort((a, b) => b.unread - a.unread || a.client.displayName.localeCompare(b.client.displayName)), [rels.data]);
  const activeKey = active.map((r) => r.id).join(',');

  const [overviews, setOverviews] = useState<OverviewState>({});
  useEffect(() => {
    if (!activeKey) return;
    let cancelled = false;
    const ids = activeKey.split(',');
    void Promise.allSettled(ids.map((id) => coachingApi.clientOverview(id))).then((res) => {
      if (cancelled) return;
      const next: OverviewState = {};
      res.forEach((r, i) => (next[ids[i]] = r.status === 'fulfilled' ? { data: r.value } : { error: coachingError(r.reason) }));
      setOverviews(next);
    });
    return () => {
      cancelled = true;
    };
  }, [activeKey]);

  const nameOf = (relId?: string | null) => rels.data?.find((r) => r.id === relId)?.client.displayName ?? t('coaching.client.client');
  const checkinsToAnswer = active.flatMap((r) => (overviews[r.id]?.data?.checkins ?? []).filter((c) => !c.coachResponse).map((c) => ({ rel: r, c })));
  const latestPerRel = useMemo(() => {
    const m = new Map<string, NonNullable<typeof proposals.data>[number]>();
    for (const p of proposals.data ?? []) {
      if (!p.relationshipId) continue;
      const cur = m.get(p.relationshipId);
      if (!cur || p.createdAt > cur.createdAt) m.set(p.relationshipId, p);
    }
    return m;
  }, [proposals.data]);
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const programAttention = [...latestPerRel.values()].filter(
    (p) => p.status === 'declined' || p.status === 'invalid' || p.status === 'draft' || (p.status === 'accepted' && (p.respondedAt ?? '') > weekAgo),
  );

  return (
    <Page title={t('coaching.dashboard.your_coaching_workspace')} back={<BackButton to="/coaching" />}>
      {!ok ? (
        <CoachingAccessNotice access={access} what={t('coaching.dashboard.what_dashboard')} />
      ) : !approved ? (
        <CoachGate state={coach.state} profile={coach.profile} error={coach.error} reload={coach.reload} />
      ) : rels.error && !rels.data ? (
        <ErrorState title={t('coaching.dashboard.couldnt_load_your_clients')} message={rels.error} onRetry={rels.reload} />
      ) : !rels.data ? (
        <Spinner label={t('coaching.dashboard.loading_your_clients')} />
      ) : (
        <>
          {coach.profile && (!coach.profile.listed || !coach.profile.acceptingClients) && (
            <Notice className="mb-3">
              {!coach.profile.listed ? t('coaching.dashboard.your_listing_is_hidden_from_the') : t('coaching.dashboard.youre_not_accepting_new_clients')}{' '}
              {t('coaching.dashboard.existing_clients_arent_affected')}
            </Notice>
          )}

          <SectionTitle>{t('coaching.dashboard.requests', { count: pending.length })}</SectionTitle>
          {pending.length === 0 ? (
            <section className="border-t-2 border-line-input pt-4 text-sm text-muted" data-flat="section">{t('coaching.dashboard.no_pending_requests')}</section>
          ) : (
            <ul className="flex flex-col gap-2">
              {pending.map((r) => (
                <RequestCard key={r.id} rel={r} onDone={rels.reload} />
              ))}
            </ul>
          )}

          <SectionTitle>{t('coaching.dashboard.needs_attention')}</SectionTitle>
          {checkinsToAnswer.length === 0 && programAttention.length === 0 ? (
            <section className="border-t-2 border-line-input pt-4 text-sm text-muted" data-flat="section">{t('coaching.dashboard.youre_all_caught_up')}</section>
          ) : (
            <section className="border-t-2 border-line-input pt-4" data-flat="section">
              <ul className="divide-y divide-line">
                {checkinsToAnswer.map(({ rel, c }) => (
                  <li key={c.id}>
                    <ListRow
                      title={t('coaching.dashboard.x_check_in', { name: rel.client.displayName })}
                      subtitle={t('coaching.dashboard.sent_x_waiting_for_your_reply', { date: fmtDateTime(c.createdAt) })}
                      right={<Badge tone="warn">{t('coaching.client.reply')}</Badge>}
                      onClick={() => nav(`/coaching/client/${rel.id}#checkins`)}
                    />
                  </li>
                ))}
                {programAttention.map((p) => (
                  <li key={p.id}>
                    <ListRow
                      title={`${nameOf(p.relationshipId)}: ${p.program.name}`}
                      subtitle={
                        p.status === 'declined'
                          ? t('coaching.dashboard.declined_x_consider_a_revision', { date: fmtDateTime(p.respondedAt) })
                          : p.status === 'draft'
                            ? t('coaching.dashboard.draft_not_sent_yet')
                            : p.status === 'invalid'
                              ? t('coaching.dashboard.didnt_pass_validation')
                              : t('coaching.dashboard.accepted_x', { date: fmtDateTime(p.respondedAt) })
                      }
                      right={<ProposalStatusBadge status={p.status} />}
                      onClick={() => nav(`/coaching/client/${p.relationshipId}/program`)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <SectionTitle>{t('coaching.dashboard.clients', { count: active.length })}</SectionTitle>
          {active.length === 0 ? (
            <EmptyState icon={<Users className="size-6" aria-hidden />} title={t('coaching.dashboard.your_clients_will_appear_here_once')}
              body={t('coaching.dashboard.when_you_accept_a_request_the')}
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {active.map((r) => (
                <ClientCard key={r.id} rel={r} overview={overviews[r.id]?.data} overviewError={overviews[r.id]?.error} />
              ))}
            </ul>
          )}

          <CoachTemplates clients={active} />
        </>
      )}
    </Page>
  );
}

/* ================================================================ requests */
function RequestCard({ rel, onDone }: { rel: CoachingRelationship; onDone: () => Promise<void> }) {
  const toast = useToast();
  const { t } = useT();
  const [mode, setMode] = useState<'accept' | 'decline' | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const name = rel.client.displayName || t('coaching.dashboard.this_person');
  const respond = async () => {
    if (!mode) return;
    setBusy(true);
    try {
      await coachingApi.respondRequest(rel.id, mode === 'accept', message.trim() || undefined);
      toast.show(mode === 'accept' ? t('coaching.dashboard.youre_now_coaching_x', { name }) : t('coaching.dashboard.request_declined'), { tone: 'success' });
      setMode(null);
      setMessage('');
      await onDone();
    } catch (e) {
      toast.show(coachingError(e, t('social.error.respond')), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="border-t border-line py-4" data-flat="row">
      <div className="flex items-center gap-3 mb-3">
        <Avatar profile={{ displayName: name, username: '', avatarUrl: rel.client.avatarUrl }} size={40} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold truncate">{name}</p>
          <p className="type-support">{t('coaching.myCoach.requested_on', { date: fmtDateTime(rel.requestedAt) })}</p>
        </div>
        <Inbox className="size-5 text-muted" aria-hidden />
      </div>
      <IntakeSummary intake={rel.intake} intro={rel.introMessage} />
      <p className="type-support mt-3">{t('coaching.dashboard.until_you_accept_you_see_only')}</p>
      <div className="flex gap-2 mt-3">
        <Button variant="ghost" icon={<X className="size-4" />} onClick={() => setMode('decline')}>
          {t('aiCard.proposal.decline')}
        </Button>
        <Button variant="primary" icon={<Check className="size-4" />} onClick={() => setMode('accept')}>
          {t('social.accept')}
        </Button>
      </div>
      <Sheet
        open={!!mode}
        onClose={() => setMode(null)}
        title={mode === 'accept' ? t('coaching.dashboard.accept_x', { name }) : t('coaching.dashboard.decline_xs_request', { name })}
        footer={
          <>
            <Button variant="ghost" onClick={() => setMode(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant={mode === 'accept' ? 'primary' : 'danger'} loading={busy} onClick={respond}>
              {mode === 'accept' ? t('coaching.dashboard.accept_and_start_coaching') : t('coaching.dashboard.decline_request')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted mb-3">
          {mode === 'accept'
            ? t('coaching.dashboard.coaching_starts_now_and_a_private', { name })
            : t('coaching.dashboard.x_will_be_told_you_declined', { name })}
        </p>
        <Textarea label={t('coaching.dashboard.message_optional')} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
      </Sheet>
    </li>
  );
}

/* ================================================================ templates */
function CoachTemplates({ clients }: { clients: CoachingRelationship[] }) {
  const nav = useNavigate();
  const toast = useToast();
  const { t } = useT();
  const { db, account } = useApp();
  const { list: catalog, byId } = useExercises();
  const rows = useLiveQuery(() => db.templates.toArray(), [db]);
  const templates = useMemo(() => alive(rows ?? []).sort((a, b) => a.template.name.localeCompare(b.template.name)), [rows]);
  const [dupFor, setDupFor] = useState<SavedTemplate | null>(null);

  const save = async (rec: SavedTemplate, template: SavedTemplate['template']) => {
    try {
      await saveRecord('templates', { ...rec, template }, db);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : t('coaching.dashboard.couldnt_save_the_template'), { tone: 'error' });
    }
  };
  const create = async () => {
    try {
      await saveRecord('templates', newRecord({ template: emptyTemplate(`lib:${Date.now().toString(36)}`, 'New session template') }), db);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : t('coaching.dashboard.couldnt_create_the_template'), { tone: 'error' });
    }
  };

  return (
    <section aria-labelledby="tpl-title">
      <SectionTitle
        id="tpl-title"
        action={
          <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={create}>
            {t('coaching.dashboard.new_template')}
          </Button>
        }
      >
        {t('coaching.dashboard.your_session_templates')}
      </SectionTitle>
      <p className="type-support px-1 mb-2">{t('coaching.dashboard.reusable_sessions_from_your_own_template')}</p>
      {rows === undefined ? (
        <Spinner label={t('coaching.dashboard.loading_templates')} />
      ) : templates.length === 0 ? (
        <section className="border-t-2 border-line-input pt-4 text-sm text-muted" data-flat="section">{t('coaching.dashboard.no_templates_yet_create_one_or')}</section>
      ) : (
        <ul className="flex flex-col gap-3">
          {templates.map((rec) => (
            <li key={rec.id} className="flex flex-col gap-1">
              <SessionCard
                template={rec.template}
                byId={byId}
                catalog={catalog}
                unit={account.settings.units.weight}
                editable
                defaultOpen={false}
                onChange={(tpl) => void save(rec, tpl)}
                onDelete={() => void deleteRecord('templates', rec.id, db)}
              />
              <div className="flex justify-end">
                <Button size="sm" variant="ghost" icon={<CopyPlus className="size-4" />} disabled={!clients.length || rec.template.exercises.length === 0} onClick={() => setDupFor(rec)}>
                  {t('coaching.dashboard.duplicate_for_a_client')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={!!dupFor} onClose={() => setDupFor(null)} title={t('coaching.dashboard.add_x_to', { name: dupFor?.template.name ?? '' })}>
        <ul className="-mx-5 divide-y divide-line">
          {clients.map((r) => (
            <li key={r.id}>
              <ListRow
                left={<Avatar profile={{ displayName: r.client.displayName, username: '', avatarUrl: r.client.avatarUrl }} size={32} />}
                title={r.client.displayName}
                subtitle={t('coaching.dashboard.opens_their_program_builder_with_this')}
                onClick={() => {
                  const id = dupFor?.id;
                  setDupFor(null);
                  if (id) nav(`/coaching/client/${r.id}/program?template=${encodeURIComponent(id)}`);
                }}
              />
            </li>
          ))}
        </ul>
      </Sheet>
    </section>
  );
}
