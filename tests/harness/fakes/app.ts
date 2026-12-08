/** Harness: the real AppProvider/db, seen as a signed-in account on a configured backend. */
import { useMemo } from 'react';
import { useApp as realUseApp } from '../../../src/state/app';
import { LiftDb } from '../../../src/db/db';
export * from '../../../src/state/app';

const USER = 'harness-user';
let accountDb: LiftDb | null = null;
/**
 * The human-coach thread keeps drafts and queued messages in the signed-in account's database (a guest database
 * refuses them). On that route only, screens get a real account database of their own ('liftcircle:harness-user');
 * everywhere else they share the seeded one, so sync and the AI flow behave as before.
 */
const threadDb = () => (accountDb ??= new LiftDb(USER));

export function useApp() {
  const c = realUseApp();
  const thread = typeof location !== 'undefined' && location.pathname.startsWith('/coaching/messages/');
  const db = useMemo(() => (thread ? threadDb() : c.db), [thread, c.db]);
  return { ...c, db, auth: { status: 'signed_in' as const, userId: USER }, backendConfigured: true };
}
