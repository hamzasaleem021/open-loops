import { evaluateJev, validTitles } from './jev.ts';

// Classify reviewed Inbox titles or one capture draft. Never read or edit loops.
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const reply = (status: number, body: unknown) => Response.json(body, { status, headers });
const problem = (status: number, code: string) => reply(status, { error: code });
const MAX_BYTES = 24 * 1024; // Eight 500-character titles, even if JSON-escaped.
type Config = { url: string; publicKey: string; apiKey: string };

async function readTitles(req: Request): Promise<string[]> {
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
  if (!validTitles(input.titles) || Object.keys(input).length !== 2) throw new Error();
  if (input.reviewed !== true && !(input.smartCapture === true && input.titles.length === 1)) throw new Error();
  return input.titles;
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
    let titles: string[];
    try { titles = await readTitles(req); } catch { return problem(400, 'input'); }
    const now = Date.now();
    for (const [uid, burst] of bursts) if (burst.until <= now) bursts.delete(uid);
    const burst = bursts.get(userId) || { count: 0, until: now + 60000 };
    if (burst.count >= 12 || bursts.size >= 5000) return problem(429, 'limit');
    burst.count++;
    bursts.set(userId, burst);
    try { return reply(200, await evaluateJev({ titles }, config.apiKey, fetcher)); }
    catch { return problem(503, 'unavailable'); }
  };
}
