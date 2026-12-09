import { deleteRecord } from '@/db/repo';
import type { LiftDb } from '@/db/db';
import { cancelRestPush } from '@/pwa/pushScheduler';
import { clearSessionDrafts } from './setDraft';

/**
 * Discard an in-progress workout so nothing of it resumes (product owner, Workshop PR 4):
 *  - the session record is removed: deleted outright for a guest, otherwise tombstoned (`deletedAt`) with its outbox
 *    entry switched to a delete, so a pending upload of the draft becomes a server delete instead of an upsert (and the
 *    server copy, if one was already synced, is removed on the next sync, also when that happens after going offline);
 *  - the per-field local drafts (localStorage) for its sets are cleared, so a reload can't restore typed values;
 *  - a scheduled rest-over push for it is cancelled (its rest timer lives on the session record and goes with it).
 * Every "active workout" lookup (resume bar, Today, Train, the logger) ignores tombstones, so after this there is no
 * active workout. Callers flush and wait for their pending edits first, so a queued save can't land afterwards (the
 * logger's edit queue also refuses to write to a deleted session).
 */
export async function discardWorkout(db: LiftDb, sessionId: string, pushAccount: string | null): Promise<void> {
  await deleteRecord('sessions', sessionId, db);
  clearSessionDrafts(sessionId);
  cancelRestPush(pushAccount, sessionId);
}
