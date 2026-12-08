/** Harness: the real AppProvider/db, seen as a signed-in account on a configured backend. */
import { useApp as realUseApp } from '../../../src/state/app';
export * from '../../../src/state/app';

export function useApp() {
  const c = realUseApp();
  return { ...c, auth: { status: 'signed_in' as const, userId: 'harness-user' }, backendConfigured: true };
}
