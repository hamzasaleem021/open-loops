import { evaluateJev } from './jev.ts';

// Every request is an explicit review. The function never reads or edits loops.
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const reply = (status: number, body: unknown) => Response.json(body, { status, headers });
const problem = (status: number, code: string) => reply(status, { error: code });
const MAX_BYTES = 49152;
const kinds = new Set(['do', 'ask', 'decide', 'schedule', 'let_go', '']);
type Review = Parameters<typeof evaluateJev>[0];
type Config = { url: string; publicKey: string; apiKey: string };

function field(value: unknown, length: number, required = false): string {
  if (typeof value !== 'string' || value.length > length || (required && !value.trim())) throw new Error();
  return value.trim();
}

async function readReview(req: Request): Promise<Review> {
  if (!req.body || Number(req.headers.get('content-length')) > MAX_BYTES) throw new Error();
  const reader = req.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, raw = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_BYTES) { await reader.cancel(); throw new Error(); }
    raw += decoder.decode(value, { stream: true });
  }
  const input = JSON.parse(raw + decoder.decode());
  if (input.reviewed !== true || !Array.isArray(input.candidates) || input.candidates.length > 5) throw new Error();
  return {
    text: field(input.text, 500, true),
    candidates: input.candidates.map((c: Record<string, unknown>) => {
      const kind = field(c.kind, 10);
      if (!kinds.has(kind)) throw new Error();
      return { title: field(c.title, 500, true), kind, note: field(c.note, 500), sent: field(c.sent, 1000) };
    }),
  };
}

export function createHandler(config: Config, fetcher: typeof fetch = fetch) {
  // Every verified, non-anonymous account has its own per-worker limit.
  const bursts = new Map<string, { count: number; until: number }>();
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (req.method !== 'POST') return problem(405, 'method');
    const authorization = req.headers.get('authorization') || '';
    if (!/^Bearer [^\s]+$/i.test(authorization)) return problem(401, 'auth');
    if (!config.apiKey || !config.url || !config.publicKey) return problem(503, 'unconfigured');
    if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return problem(415, 'json');
    let userId: string;
    try {
      const auth = await fetcher(config.url + '/auth/v1/user', {
        headers: { apikey: config.publicKey, authorization },
        signal: AbortSignal.timeout(4000), redirect: 'error',
      });
      if (!auth.ok) return problem(auth.status >= 500 ? 503 : 401, 'auth');
      const user = await auth.json();
      if (!user?.id || typeof user.id !== 'string' || user.is_anonymous || user.role !== 'authenticated') return problem(401, 'auth');
      userId = user.id;
    } catch { return problem(503, 'auth'); }
    let input: Review;
    try { input = await readReview(req); } catch { return problem(400, 'input'); }
    const now = Date.now();
    for (const [uid, burst] of bursts) if (burst.until <= now) bursts.delete(uid);
    const burst = bursts.get(userId) || { count: 0, until: now + 60000 };
    if (burst.count >= 12 || bursts.size >= 5000) return problem(429, 'limit');
    burst.count++;
    bursts.set(userId, burst);
    try { return reply(200, await evaluateJev(input, config.apiKey, fetcher)); }
    catch { return problem(503, 'unavailable'); }
  };
}
