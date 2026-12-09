import { useEffect } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, CloudOff, GitMerge } from 'lucide-react';
import { useApp } from '@/state/app';
import { configureSync, useSyncStatus } from './engine';
import { clearSignedUrlCache } from '@/backend/social';
import { setPendingPostsAccount } from '@/social/pendingPosts';
import { useT } from '@/i18n';
import { BANNER_TEXT, bannerClass, cx } from '@/components/ui';

/** Wires the sync engine to the current account / auth / connectivity. Mounted once in the shell. */
export function SyncRunner() {
  const { db, auth, online } = useApp();
  const validUser = auth.status === 'signed_in' ? auth.userId ?? null : null;
  useEffect(() => {
    configureSync({ db, userId: validUser, online });
  }, [db, validUser, online]);
  // Account switch: drop per-account in-memory caches (signed media URLs).
  useEffect(() => {
    clearSignedUrlCache();
    setPendingPostsAccount(validUser);
  }, [db, validUser]);
  return null;
}

export function SyncStatusBanner() {
  const { auth, db } = useApp();
  const s = useSyncStatus();
  const { t, tp } = useT();
  if (db.isGuest) return null;
  if (auth.status === 'expired' || (s.phase === 'paused_auth' && auth.status !== 'loading')) {
    return (
      <Link to="/auth?reauth=1" className={cx(bannerClass('warn'), 'pressable')}>
        <CloudOff className="size-4 text-warn shrink-0" aria-hidden />
        <span className={BANNER_TEXT}>
          {s.pending > 0 ? t('sync.pausedPending', { count: s.pending }) : t('sync.paused')}
        </span>
      </Link>
    );
  }
  if (s.conflicts > 0) {
    return (
      <Link to="/settings/data#sync" className={cx(bannerClass('warn'), 'pressable')}>
        <GitMerge className="size-4 text-warn shrink-0" aria-hidden />
        <span className={BANNER_TEXT}>
          {tp('sync.conflicts', s.conflicts)}
        </span>
      </Link>
    );
  }
  if (s.failing > 0) {
    return (
      <Link to="/settings/data#sync" className={cx(bannerClass('danger'), 'pressable')}>
        <AlertTriangle className="size-4 text-danger shrink-0" aria-hidden />
        <span className={BANNER_TEXT}>{t('sync.retryBackup')}</span>
      </Link>
    );
  }
  return null;
}
