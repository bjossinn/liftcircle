/** Harness: one active coach with two unread messages, so the channel selector shows; everything else is empty. */
export * from '../../../src/backend/coaching';

const rel = {
  id: 'rel-1', coachId: 'coach-1', clientId: 'harness-user', status: 'active', unread: 2, scopes: { training: true, nutrition: false, measurements: false, profile: true },
  coach: { id: 'coach-1', name: 'Anna Coach' }, coachName: 'Anna Coach', otherName: 'Anna Coach', createdAt: '2026-11-01T10:00:00Z',
};
const known: Record<string, (...a: unknown[]) => Promise<unknown>> = {
  myRelationships: async () => [rel],
  getMyCoachProfile: async () => null,
  myRoles: async () => ({ admin: false }),
};
export const coachingApi = new Proxy(known, {
  get: (o, k: string) => o[k] ?? (async () => []),
}) as unknown as typeof import('../../../src/backend/coaching').coachingApi;
