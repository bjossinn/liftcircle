import { useEffect, useLayoutEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plus, RefreshCw, UserPlus } from 'lucide-react';
import { Button, EmptyState, ErrorState, IconButton, Notice, Page, SectionTitle, Spinner, cx } from '@/components/ui';
import { TopActions } from '@/app/TopActions';
import { socialApi } from '@/backend/social';
import { usePendingPosts, usePendingPostsRunner } from '@/social/pendingPosts';
import { AccessNotice, useSocialAccess } from './common';
import { PendingPostCard, PostCard } from './PostCard';
import { PAGE_SIZE, recalledScroll, rememberScroll, usePostList } from './usePostList';
import { useMyProfile } from './useMyProfile';
import { NoFriendsArt } from '@/components/illustrations';
import { useT } from '@/i18n';

export default function FeedPage() {
  usePendingPostsRunner();
  const nav = useNavigate();
  const { t } = useT();
  const { access, meId } = useSocialAccess();
  const pending = usePendingPosts();
  const key = access === 'ok' && meId ? `feed:${meId}` : null;
  const list = usePostList(key, (cursor) => socialApi.getFeed(cursor, PAGE_SIZE), { remember: true });
  const me = useMyProfile(access === 'ok' ? meId : undefined);

  // Stable scroll: restore where the reader left off (e.g. after opening a post), save on leave.
  const restored = useRef(false);
  useLayoutEffect(() => {
    if (restored.current || !key || list.items.length === 0) return;
    restored.current = true;
    // Also restores 0: ScrollReset leaves /feed alone on Back, so the post's scroll would otherwise carry over.
    window.scrollTo(0, recalledScroll(key));
  }, [key, list.items.length]);
  // Saved in a layout cleanup: on the way out it runs in the same commit, before Shell's ScrollReset scrolls the new page
  // to the top (a passive cleanup would run after that and remember 0).
  useLayoutEffect(() => {
    if (!key) return;
    return () => rememberScroll(key, window.scrollY);
  }, [key]);

  // When a pending post finishes publishing, pull it into the feed.
  const prevPending = useRef(pending.length);
  useEffect(() => {
    if (pending.length < prevPending.current && key) void list.refresh();
    prevPending.current = pending.length;
  }, [pending.length, key, list]);

  // Infinite scroll (with a visible "Load more" button as fallback).
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasMore, loadMore, loadingMore, moreError } = list;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || moreError || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && void loadMore(), { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadMore, moreError, list.items.length]);

  const canCompose = access === 'ok' || access === 'offline' || access === 'expired';

  return (
    <Page
      title={t('nav.feed')}
      actions={
        <>
          {canCompose && (
            <IconButton label={t('social.new_post')} onClick={() => nav('/feed/new')}>
              <Plus className="size-5" />
            </IconButton>
          )}
          <TopActions />
        </>
      }
    >
      {pending.length > 0 && canCompose && (
        <section aria-labelledby="pending-title">
          <SectionTitle id="pending-title">{t('profile.notPosted')}</SectionTitle>
          {access === 'expired' && <Notice className="mb-2">{t('profile.pendingSignIn')}</Notice>}
          <ul className="flex flex-col gap-3">
            {pending.map((p) => (
              <li key={p.id}>
                <PendingPostCard pending={p} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {access !== 'ok' ? (
        <AccessNotice access={access} what="feed" />
      ) : (
        <section aria-labelledby="feed-title" aria-busy={list.status === 'loading' || list.refreshing}>
          <div className="flex items-center justify-between mt-4 mb-2 px-1">
            <h2 id="feed-title" className="text-[0.875rem] leading-5 font-semibold uppercase tracking-wide text-muted">
              {t('social.you_and_your_friends')}
            </h2>
            <Button size="sm" variant="ghost" onClick={() => void list.refresh()} disabled={list.refreshing || list.status === 'loading'} icon={<RefreshCw className={cx('size-4', list.refreshing && 'animate-spin')} aria-hidden />}>
              {list.refreshing ? t('social.refreshing') : t('social.refresh')}
            </Button>
          </div>

          {me.known && !me.profile && (
            <Notice tone="accent" className="mb-3">
              <p>{t('social.create_a_profile_so_friends_can')}</p>
              <Link to="/profile/edit" className="inline-flex min-h-12 items-center font-semibold text-accent">
                {t('profile.create')}
              </Link>
            </Notice>
          )}

          {list.status === 'ready' && list.error && (
            <Notice tone="warn" className="mb-3">
              <span>{list.error}</span>{' '}
              <button type="button" className="font-semibold text-accent min-h-12" onClick={() => void list.refresh()}>
                {t('common.retry')}
              </button>
            </Notice>
          )}

          {list.status === 'loading' && <Spinner label={t('social.loading_the_feed')} />}
          {list.status === 'error' && <ErrorState title={t('social.couldnt_load_the_feed')} message={list.error ?? undefined} onRetry={() => void list.refresh('initial')} />}
          {list.status === 'ready' && list.items.length === 0 && (
            <EmptyState
              illustration={<NoFriendsArt />}
              title={t('social.your_feed_is_quiet')}
              body={t('social.share_a_workout_or_add_friends')}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => nav('/feed/new')}>
                    {t('social.new_post')}
                  </Button>
                  <Button icon={<UserPlus className="size-4" />} onClick={() => nav('/friends')}>
                    {t('social.find_friends')}
                  </Button>
                </div>
              }
            />
          )}

          {list.items.length > 0 && (
            <ul className="flex flex-col gap-3">
              {list.items.map((p) => (
                <li key={p.id}>
                  <PostCard post={p} meId={meId} onChange={list.update} onRemove={list.remove} onBlocked={list.removeAuthor} />
                </li>
              ))}
            </ul>
          )}

          {list.status === 'ready' && list.items.length > 0 && (
            <div className="flex flex-col items-center py-4" ref={sentinel}>
              {list.hasMore ? (
                <>
                  {list.moreError && (
                    <p role="alert" className="text-sm text-danger mb-2">
                      {list.moreError}
                    </p>
                  )}
                  <Button onClick={() => void list.loadMore()} loading={list.loadingMore}>
                    {list.moreError ? t('common.retry') : t('social.load_more')}
                  </Button>
                </>
              ) : (
                <p className="type-support">{t('social.youre_all_caught_up')}</p>
              )}
            </div>
          )}
          {loadingMore && <span className="sr-only" role="status">{t('social.loading_more_posts')}</span>}
        </section>
      )}
    </Page>
  );
}
