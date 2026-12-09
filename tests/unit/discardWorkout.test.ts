// @vitest-environment jsdom
/**
 * Discard workout (product owner, Workshop PR 4): start → discard → "reload" (a fresh lookup on a new connection) finds
 * no active workout; the local set drafts are gone; for a signed-in account the outbox holds a delete (not an upsert),
 * so a pending upload of the draft becomes a server delete; for a guest the record is removed outright.
 */
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiftDb } from '@/db/db';
import { saveRecord } from '@/db/repo';
import { defaultAccountState } from '@/state/defaults';
import { activeSession, startEmpty } from '@/features/train/start';
import { discardWorkout } from '@/features/train/discard';
import { saveLocalDraft, draftKey, readLocalDraft } from '@/features/train/setDraft';

vi.mock('@/pwa/pushScheduler', () => ({ cancelRestPush: vi.fn() }));
import { cancelRestPush } from '@/pwa/pushScheduler';

let n = 0;
const dbs: LiftDb[] = [];
const open = (key: string) => {
  const db = new LiftDb(key);
  dbs.push(db);
  return db;
};
afterEach(async () => {
  for (const db of dbs.splice(0)) await db.delete();
  localStorage.clear();
});

async function startWithSet(db: LiftDb) {
  const settings = defaultAccountState().settings;
  const s = await startEmpty({ db, settings, catalog: [] });
  const withSet = { ...s, exercises: [{ id: 'se1', exerciseId: 'bench', sets: [{ id: 'set1', type: 'working' as const, weight: 60, reps: 8, completed: true }] }] };
  await saveRecord('sessions', withSet as never, db);
  saveLocalDraft(draftKey(s.id, 'set1', 'reps'), '9');
  return s;
}

describe('discardWorkout', () => {
  it('signed in: start → discard → reload shows no active workout; drafts cleared; the outbox sends a delete; rest push cancelled', async () => {
    const key = `user-discard-${++n}`;
    const db = open(key);
    const s = await startWithSet(db);
    expect((await activeSession(db))?.id).toBe(s.id);
    expect(readLocalDraft(draftKey(s.id, 'set1', 'reps'))).not.toBeNull();
    const queued = await db.outbox.where('[entity+recordId]').equals(['sessions', s.id]).first();
    expect(queued?.op).toBe('upsert'); // the pending upload of the in-progress draft

    await discardWorkout(db, s.id, 'user-1');

    db.close();
    const reloaded = open(key); // a reload: a new connection to the same account database
    expect(await activeSession(reloaded)).toBeUndefined();
    expect((await reloaded.sessions.get(s.id))?.deletedAt).toBeTypeOf('number');
    const outbox = await reloaded.outbox.where('[entity+recordId]').equals(['sessions', s.id]).toArray();
    expect(outbox.map((o) => o.op)).toEqual(['delete']);
    expect(readLocalDraft(draftKey(s.id, 'set1', 'reps'))).toBeNull();
    expect(cancelRestPush).toHaveBeenCalledWith('user-1', s.id);
  });

  it('guest: the record is removed outright and nothing is queued', async () => {
    const db = open('guest');
    const s = await startWithSet(db);
    await discardWorkout(db, s.id, null);
    expect(await db.sessions.get(s.id)).toBeUndefined();
    expect(await activeSession(db)).toBeUndefined();
    expect(await db.outbox.count()).toBe(0);
  });

  it('a new workout can be started straight after a discard', async () => {
    const db = open(`user-discard-${++n}`);
    const s = await startWithSet(db);
    await discardWorkout(db, s.id, null);
    const next = await startEmpty({ db, settings: defaultAccountState().settings, catalog: [] });
    expect(next.id).not.toBe(s.id);
    expect((await activeSession(db))?.id).toBe(next.id);
  });
});
