import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Apple, Ban, Check, ChevronLeft, ChevronRight, Flag, MoreHorizontal, Pencil, Settings, Share2, ShieldCheck, UserCheck, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, IconButton, Notice, Page, SectionTitle, Sheet, Spinner } from '@/components/ui';
import { useToast } from '@/components/toast';
import { socialApi } from '@/backend/social';
import { publicAppUrl } from '@/backend/supabase';
import type { FriendStatus, ID, SocialProfile } from '@/domain/types';
import { friendlyError, usePendingPosts } from '@/social/pendingPosts';
import { AccessNotice, Avatar, ReportSheet, interestLabel, shareLink, useSocialAccess } from './common';
import { PendingPostCard, PostCard } from './PostCard';
import { PAGE_SIZE, usePostList } from './usePostList';
import { useMyProfile } from './useMyProfile';
import { useApp } from '@/state/app';
import { useT } from '@/i18n';

export default function ProfilePage() {
  const { username } = useParams();
  const nav = useNavigate();
  const { access, meId } = useSocialAccess();
  const { t } = useT();
  return (
    <Page
      title={username ? `@${username}` : t('nav.profile')}
      back={
        <IconButton label={t('common.back')} onClick={() => nav(-1)} iconSize="lg">
          <ChevronLeft />
        </IconButton>
      }
    >
      {!username && <ProfileShortcuts />}
      {!username && <PendingUploads access={access} />}
      {access !== 'ok' ? (
        <AccessNotice access={access} what="profiles" guestTitle={username ? t('social.access.connect_with_x', { username }) : undefined} />
      ) : username ? (
        <OtherProfile username={username.toLowerCase()} meId={meId!} />
      ) : (
        <MyProfile meId={meId!} />
      )}
    </Page>
  );
}

/**
 * Your own profile is also the hub for what isn't a tab: Nutrition, Friends and Settings. Shown for everyone (guests and
 * the personal version too, where Friends is left out because it needs an account).
 */
export function ProfileShortcuts() {
  const { account, backendConfigured } = useApp();
  const nutritionOn = !!account?.settings?.nutritionEnabled && account.nutrition?.mode !== 'none';
  const { t } = useT();
  const items = [
    { to: '/nutrition', icon: Apple, title: t('profile.nutrition'), subtitle: nutritionOn ? t('profile.nutritionEnabledHelp') : t('profile.nutritionDisabledHelp') },
    ...(backendConfigured ? [{ to: '/friends', icon: Users, title: t('profile.friends'), subtitle: t('profile.friendsHelp') }] : []),
    { to: '/settings', icon: Settings, title: t('profile.settings'), subtitle: t('profile.settingsHelp') },
  ];
  return (
    // Grouped card (flat), quiet neutral icon chips: these are navigation rows, not primary actions.
    <nav aria-label={t('profile.shortcuts')} className="mb-4 rounded-2xl border border-line bg-surface overflow-hidden" data-card="grouped">
      <ul className="divide-y divide-line">
        {items.map((it) => (
          <li key={it.to}>
            <Link to={it.to} className="flex items-center gap-3 px-4 min-h-16 py-2.5 hover:bg-surface-2 ease-ui">
              <span className="size-9 rounded-xl bg-surface-2 text-muted flex items-center justify-center shrink-0">
                <it.icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] leading-[22px] font-medium">{it.title}</span>
                <span className="block text-[13px] leading-[18px] text-muted truncate">{it.subtitle}</span>
              </span>
              <ChevronRight className="size-4 text-faint" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Shares that haven't been published yet (queued offline, uploading or failed), with Retry and Cancel. Always on your
 * own profile, so they can be recovered even when the Feed tab is switched off (socialFeed flag): the profile is the
 * screen a share lands on in that case.
 */
export function PendingUploads({ access }: { access: string }) {
  const pending = usePendingPosts();
  const { t } = useT();
  if (pending.length === 0 || access === 'guest' || access === 'personal' || access === 'loading') return null;
  const failed = pending.some((p) => p.status === 'error');
  return (
    <section aria-labelledby="pending-uploads-title" className="mb-4">
      <SectionTitle id="pending-uploads-title">{failed ? t('profile.pendingTitle') : t('profile.notPosted')}</SectionTitle>
      {access === 'expired' && <Notice className="mb-2">{t('profile.pendingSignIn')}</Notice>}
      {access === 'offline' && <Notice className="mb-2">{t('profile.pendingOffline')}</Notice>}
      <ul className="flex flex-col gap-3">
        {pending.map((p) => (
          <li key={p.id}>
            <PendingPostCard pending={p} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ================================================================ header */
function ProfileHeader({ profile, children }: { profile: SocialProfile; children?: ReactNode }) {
  const { t, language } = useT();
  return (
    <section className="flex flex-col items-center text-center pt-2" aria-label={t('nav.profile')}>
      <Avatar profile={profile} size={88} />
      <h2 className="text-xl font-bold mt-3 break-words max-w-full">{profile.displayName}</h2>
      <p className="text-sm text-muted">@{profile.username}</p>
      {profile.bio && <p className="text-[15px] mt-3 whitespace-pre-wrap break-words max-w-md">{profile.bio}</p>}
      {profile.interests.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-1.5 mt-3" aria-label={t('social.training_interests')}>
          {profile.interests.map((i) => (
            <li key={i}>
              <Badge tone="accent">{interestLabel(i, language)}</Badge>
            </li>
          ))}
        </ul>
      )}
      {children}
    </section>
  );
}

function UserPosts({ userId, meId, empty, onBlocked, reloadOn }: { userId: ID; meId: string; empty: string; onBlocked?: () => void; reloadOn?: number }) {
  const list = usePostList(`user:${meId}:${userId}`, (c) => socialApi.getUserPosts(userId, c, PAGE_SIZE));
  // When a queued share finishes publishing (fewer pending), pull it into the list.
  const prevReload = useRef(reloadOn);
  const { refresh } = list;
  const { t } = useT();
  useEffect(() => {
    if (reloadOn != null && prevReload.current != null && reloadOn < prevReload.current) void refresh();
    prevReload.current = reloadOn;
  }, [reloadOn, refresh]);
  return (
    <section aria-labelledby="posts-title">
      <SectionTitle id="posts-title">{t('social.posts')}</SectionTitle>
      {list.status === 'loading' ? (
        <Spinner label={t('social.loading_posts')} />
      ) : list.status === 'error' ? (
        <ErrorState title={t('social.couldnt_load_posts')} message={list.error ?? undefined} onRetry={() => void list.refresh('initial')} />
      ) : list.items.length === 0 ? (
        <EmptyState title={t('social.no_posts_to_show')} body={empty} />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {list.items.map((p) => (
              <li key={p.id}>
                <PostCard post={p} meId={meId} onChange={list.update} onRemove={list.remove} onBlocked={onBlocked ?? list.removeAuthor} />
              </li>
            ))}
          </ul>
          {list.hasMore && (
            <div className="flex flex-col items-center py-4">
              {list.moreError && (
                <p role="alert" className="text-sm text-danger mb-2">
                  {list.moreError}
                </p>
              )}
              <Button onClick={() => void list.loadMore()} loading={list.loadingMore}>
                {list.moreError ? t('common.retry') : t('social.load_more')}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

const profileUrl = (username: string) => `${publicAppUrl.replace(/\/$/, '')}/u/${encodeURIComponent(username)}`;

/* ================================================================ me */
function MyProfile({ meId }: { meId: string }) {
  const nav = useNavigate();
  const toast = useToast();
  const { profile, loading, error, reload } = useMyProfile(meId);
  const pendingCount = usePendingPosts().length;
  const [moderator, setModerator] = useState(false);
  const { t } = useT();
  useEffect(() => {
    let off = false;
    socialApi
      .amModerator()
      .then((v) => !off && setModerator(v))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, []);

  if (loading) return <Spinner label={t('profile.loading')} />;
  if (error && !profile) return <ErrorState title={t('profile.loadFailed')} message={error} onRetry={reload} />;
  if (!profile)
    return (
      <EmptyState
        icon={<Users className="size-6" aria-hidden />}
        title={t('profile.createTitle')}
        body={t('profile.createHelp')}
        action={
          <Button variant="primary" onClick={() => nav('/profile/edit')}>
            {t('profile.create')}
          </Button>
        }
      />
    );
  return (
    <>
      <ProfileHeader profile={profile}>
        <div className="flex flex-wrap justify-center gap-2 mt-4">
          <Button icon={<Pencil className="size-4" />} onClick={() => nav('/profile/edit')}>
            {t('profile.edit')}
          </Button>
          <Button icon={<Share2 className="size-4" />} onClick={() => void shareLink(profileUrl(profile.username), t('social.share_title', { name: profile.displayName }), toast)}>
            {t('profile.shareLink')}
          </Button>
          {/* No Friends button here: the Friends shortcut row above is the one way in. */}
        </div>
        {!profile.discoverable && <p className="text-xs text-muted mt-3">{t('profile.hidden')}</p>}
        {moderator && (
          <Link to="/moderation" className="inline-flex items-center gap-1.5 min-h-11 mt-2 text-sm text-accent font-medium">
            <ShieldCheck className="size-4" aria-hidden /> {t('profile.moderationQueue')}
          </Link>
        )}
      </ProfileHeader>
      <UserPosts userId={profile.id} meId={meId} empty={t('profile.postsEmpty')} reloadOn={pendingCount} />
    </>
  );
}

/* ================================================================ others */
type Loaded = { profile: SocialProfile; relation: FriendStatus; requestId?: ID };

function OtherProfile({ username, meId }: { username: string; meId: string }) {
  const nav = useNavigate();
  const toast = useToast();
  const { t } = useT();
  const [data, setData] = useState<Loaded | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<null | 'menu' | 'report' | 'block' | 'remove'>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await socialApi.getProfileByUsername(username);
      if (r && r.profile.id === meId) {
        nav('/profile', { replace: true });
        return;
      }
      setData(r && r.relation !== 'blocked_by' ? r : null);
    } catch (e) {
      setError(friendlyError(e, t('social.couldnt_load_this_profile')));
    }
  }, [username, meId, nav, t]);

  useEffect(() => {
    setData(undefined);
    void load();
  }, [load]);

  const act = async (fn: () => Promise<void>, ok: string, fallback: string) => {
    setBusy(true);
    try {
      await fn();
      setDialog(null);
      toast.show(ok, { tone: 'success' });
      await load();
    } catch (e) {
      toast.show(friendlyError(e, fallback), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  if (error) return <ErrorState title={t('social.couldnt_load_this_profile')} message={error} onRetry={load} />;
  if (data === undefined) return <Spinner label={t('social.loading_profile')} />;
  if (data === null)
    return (
      <EmptyState
        title={t('social.profile_not_found')}
        body={t('social.theres_no_one_we_can_show', { username })}
        action={<Button onClick={() => nav('/friends')}>{t('social.find_friends')}</Button>}
      />
    );

  const { profile, relation, requestId } = data;
  const name = profile.displayName || `@${profile.username}`;

  const actions = (() => {
    switch (relation) {
      case 'none':
        return (
          <Button variant="primary" loading={busy} icon={<UserPlus className="size-4" />} onClick={() => act(() => socialApi.sendFriendRequest(profile.id), t('social.friend_request_sent'), t('social.error.send_request'))}>
            {t('social.add_friend')}
          </Button>
        );
      case 'outgoing':
        return (
          <>
            <Badge className="min-h-9 px-3">{t('social.requested')}</Badge>
            <Button
              loading={busy}
              icon={<X className="size-4" />}
              disabled={!requestId}
              onClick={() => requestId && act(() => socialApi.cancelFriendRequest(requestId), t('social.request_cancelled'), t('social.error.cancel_request'))}
            >
              {t('coaching.myCoach.cancel_request')}
            </Button>
          </>
        );
      case 'incoming':
        return (
          <>
            <Button
              variant="primary"
              loading={busy}
              icon={<Check className="size-4" />}
              disabled={!requestId}
              onClick={() => requestId && act(() => socialApi.respondFriendRequest(requestId, true), t('social.now_friends_with', { name }), t('social.error.accept'))}
            >
              {t('social.accept')}
            </Button>
            <Button
              loading={busy}
              icon={<X className="size-4" />}
              disabled={!requestId}
              onClick={() => requestId && act(() => socialApi.respondFriendRequest(requestId, false), t('social.request_declined'), t('social.error.decline'))}
            >
              {t('aiCard.proposal.decline')}
            </Button>
          </>
        );
      case 'friends':
        return (
          <>
            <Badge tone="accent" className="min-h-9 px-3">
              <UserCheck className="size-4" aria-hidden /> {t('profile.friends')}
            </Badge>
            <Button icon={<UserMinus className="size-4" />} onClick={() => setDialog('remove')}>
              {t('social.remove_friend')}
            </Button>
          </>
        );
      case 'blocked':
        return (
          <>
            <Badge tone="danger" className="min-h-9 px-3">
              <Ban className="size-4" aria-hidden /> {t('social.blocked')}
            </Badge>
            <Button loading={busy} onClick={() => act(() => socialApi.unblockUser(profile.id), t('social.x_unblocked', { name }), t('social.error.unblock'))}>
              {t('social.unblock')}
            </Button>
          </>
        );
      default:
        return null;
    }
  })();

  return (
    <>
      <ProfileHeader profile={profile}>
        <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
          {actions}
          <IconButton label={t('social.more_options')} onClick={() => setDialog('menu')}>
            <MoreHorizontal className="size-5" />
          </IconButton>
        </div>
      </ProfileHeader>

      {relation === 'blocked' ? (
        <EmptyState title={t('social.you_blocked_this_person')} body={t('social.unblock_them_to_see_their_profile')} />
      ) : (
        <UserPosts
          key={relation}
          userId={profile.id}
          meId={meId}
          empty={relation === 'friends' ? t('social.x_hasnt_shared', { name }) : t('social.posts_shared_with_friends', { name })}
          onBlocked={() => void load()}
        />
      )}

      <Sheet open={dialog === 'menu'} onClose={() => setDialog(null)} title={name}>
        <ul className="flex flex-col">
          <li>
            <button type="button" className="flex items-center gap-3 w-full min-h-12 px-2 rounded-xl hover:bg-surface-2" onClick={() => void shareLink(profileUrl(profile.username), t('social.share_title', { name }), toast).then(() => setDialog(null))}
            >
              <Share2 className="size-5" aria-hidden /> {t('profile.shareLink')}
            </button>
          </li>
          <li>
            <button type="button" className="flex items-center gap-3 w-full min-h-12 px-2 rounded-xl hover:bg-surface-2" onClick={() => setDialog('report')}>
              <Flag className="size-5" aria-hidden /> {t('social.report_profile')}
            </button>
          </li>
          {relation !== 'blocked' && (
            <li>
              <button type="button" className="flex items-center gap-3 w-full min-h-12 px-2 rounded-xl hover:bg-surface-2 text-danger" onClick={() => setDialog('block')}>
                <Ban className="size-5" aria-hidden /> {t('social.block_name', { name })}
              </button>
            </li>
          )}
        </ul>
      </Sheet>
      <ReportSheet open={dialog === 'report'} onClose={() => setDialog(null)} target={{ userId: profile.id }} what="profile" />
      <ConfirmDialog
        open={dialog === 'block'}
        title={t('social.block_x', { name })}
        body={t('social.you_wont_see_each_others_posts')}
        confirmLabel={t('social.block')}
        danger
        busy={busy}
        onConfirm={() => act(() => socialApi.blockUser(profile.id), t('social.x_is_blocked', { name }), t('social.error.block'))}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === 'remove'}
        title={t('social.remove_x_as_a_friend_2', { name })}
        body={t('social.youll_stop_seeing_each_others_friends')}
        confirmLabel={t('social.remove_friend')}
        danger
        busy={busy}
        onConfirm={() => act(() => socialApi.removeFriend(profile.id), t('social.x_removed_from_friends', { name }), t('social.error.remove_friend'))}
        onCancel={() => setDialog(null)}
      />
    </>
  );
}
