/**
 * Harness: a scripted training assistant. History is seeded by main.tsx (older messages plus one of each action card);
 * sends stream two phases and a short reply. `?slow=1` keeps a reply running (and streaming on
 * demand, window.harnessStream) until Stop; `?fail=1` makes sends fail.
 */
import { AiError, type AiChatMessage, type SendResult, type StreamHandlers } from '../../../src/backend/ai';
import type { AiSettings } from '../../../src/backend/coachingContract';
export * from '../../../src/backend/ai';

const q = new URLSearchParams(location.search);
const USAGE = { day: '2026-12-08', requests: 3, inputTokens: 1200, outputTokens: 800, limitRequests: 40 };
export const harness = {
  history: [] as AiChatMessage[],
  settings: (q.get('s') === 'consent'
    ? null
    : { enabled: true, paused: false, consentAt: '2026-11-01T10:00:00Z', scopes: { profile: true, training: true, measurements: false, nutrition: true }, profileNotes: '', coachStyle: 'supportive' }) as AiSettings | null,
};
let n = 0;
const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      rej(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    });
  });
function reply(text: string): SendResult {
  const m: AiChatMessage = { id: `h-r-${++n}`, role: 'assistant', content: `Got it: “${text.slice(0, 40)}”. Keep today easy and log how it feels.`, createdAt: new Date().toISOString(), status: 'sent', proposalId: null, grounding: ['Profile & preferences', 'Training'] };
  return { reply: m, proposal: null, duplicate: false, usage: USAGE };
}
async function run(input: { id: string; text: string }, handlers: StreamHandlers = {}, signal?: AbortSignal): Promise<SendResult> {
  if (q.get('fail') === '1') {
    await wait(150, signal);
    throw new AiError('The training assistant is busy right now.', 'provider_down', 503, 'provider_down');
  }
  handlers.onPhase?.('preparing');
  await wait(250, signal);
  handlers.onPhase?.('writing');
  handlers.onText?.('Got it');
  // Slow mode: the reply keeps streaming whenever the test calls window.harnessStream(text) (so chunks can arrive at a
  // chosen moment, e.g. after scrolling back to older messages), and only ends with Stop.
  (window as unknown as { harnessStream?: (t: string) => void }).harnessStream = (t: string) => handlers.onText?.(t);
  await wait(q.get('slow') === '1' ? 600_000 : 400, signal);
  const r = reply(input.text);
  harness.history.push({ id: input.id, role: 'user', content: input.text, createdAt: new Date().toISOString(), status: 'sent', proposalId: null, grounding: [] }, r.reply);
  return r;
}

export const aiApi = {
  async status() {
    return { available: true as const, provider: 'openai' as const, providerName: 'OpenAI', consentCurrent: true, usage: USAGE, protocol: { stream: true, cancel: true } };
  },
  async getSettings() {
    return harness.settings;
  },
  async saveSettings(s: Partial<AiSettings>) {
    harness.settings = { ...(harness.settings ?? { enabled: false, paused: false, consentAt: null, scopes: { profile: true, training: true, measurements: false, nutrition: false }, profileNotes: '', coachStyle: 'supportive' }), ...s, ...(s.enabled ? { consentAt: new Date().toISOString() } : {}) } as AiSettings;
    return harness.settings;
  },
  async history() {
    return harness.history.slice();
  },
  async clearHistory() {
    harness.history = [];
  },
  async listProposals() {
    return [];
  },
  async respondProposal() {
    return undefined;
  },
  send(input: { id: string; text: string }, opts: { signal?: AbortSignal } = {}) {
    return run(input, {}, opts.signal);
  },
  sendStream(input: { id: string; text: string }, handlers: StreamHandlers, opts: { signal?: AbortSignal } = {}) {
    return run(input, handlers, opts.signal);
  },
  async cancel() {
    return { state: 'cancelled' as const };
  },
  async requestStatus() {
    return { state: 'none' as const };
  },
};
