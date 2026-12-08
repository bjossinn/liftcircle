/**
 * Harness: one active coach ("Anna Coach", relationship rel-1) with two unread messages, so the channel selector shows
 * and /coaching/messages/rel-1 is a working human thread (messages and photos are kept in memory). Anything else is empty.
 */
import type { CoachMessage, CoachingRelationship } from '../../../src/backend/coachingContract';
export * from '../../../src/backend/coaching';

const rel = {
  id: 'rel-1', coachId: 'coach-1', clientId: 'harness-user', status: 'active', unread: 2, viewerIsCoach: false,
  coach: { userId: 'coach-1', displayName: 'Anna Coach', photoUrl: null, suspended: false, approved: true },
  client: { userId: 'harness-user', displayName: 'You', avatarUrl: null },
  scopes: { training: true, nutrition: false, measurements: false, profile: true }, intake: {}, introMessage: '', requestedAt: '2026-11-01T10:00:00Z',
} as unknown as CoachingRelationship;
let seq = 0;
const messages: CoachMessage[] = [
  { id: 'm-1', relationshipId: 'rel-1', senderId: 'coach-1', body: 'Welcome! How did Monday’s session feel?', media: [], status: 'sent', seq: ++seq, createdAt: new Date(Date.now() - 3_600_000).toISOString() },
  { id: 'm-2', relationshipId: 'rel-1', senderId: 'harness-user', body: 'Heavy but good. Squats moved well.', media: [], status: 'sent', seq: ++seq, createdAt: new Date(Date.now() - 3_000_000).toISOString() },
];
const known: Record<string, (...a: never[]) => Promise<unknown>> = {
  myRelationships: async () => [rel],
  getMyCoachProfile: async () => null,
  myRoles: async () => ({ admin: false }),
  listMessages: async (_r: string, afterSeq?: number) => messages.filter((m) => afterSeq == null || (m.seq ?? 0) > afterSeq),
  sendMessage: async (input: { id: string; relationshipId: string; body: string; mediaIds?: string[] }) => {
    const found = messages.find((m) => m.id === input.id);
    if (found) return found;
    const m: CoachMessage = { id: input.id, relationshipId: input.relationshipId, senderId: 'harness-user', body: input.body, media: (input.mediaIds ?? []).map((id) => ({ id, width: 64, height: 64 })), status: 'sent', seq: ++seq, createdAt: new Date().toISOString() };
    messages.push(m);
    return m;
  },
  uploadMessageMedia: async () => undefined,
};
export const coachingApi = new Proxy(known, {
  get: (o, k: string) => o[k] ?? (async () => []),
}) as unknown as typeof import('../../../src/backend/coaching').coachingApi;
