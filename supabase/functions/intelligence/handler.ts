import { evaluateJev, validTitles } from './jev.ts';
import { extractLoops, DumpLimit, validDump } from './loop-dump.ts';

// Classify titles or extract loops from one submitted draft. Never read or edit loop storage.
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const reply = (status: number, body: unknown) => Response.json(body, { status, headers });
const problem = (status: number, code: string) => reply(status, { error: code });
const MAX_BYTES = 24 * 1024; // Eight titles, or one 6,000-character UTF-8 draft.
type Config = { url: string; publicKey: string; apiKey: string };
type Input = { titles: string[] } | { text: string };

async function readInput(req: Request): Promise<Input> {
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
  if (Object.keys(input).length !== 2) throw new Error();
  if (input.loopDump === true && validDump(input.text)) return { text: input.text };
  if (!validTitles(input.titles)) throw new Error();
  if (input.reviewed !== true && !(input.smartCapture === true && input.titles.length === 1)) throw new Error();
  return { titles: input.titles };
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
    let input: Input;
    try { input = await readInput(req); } catch { return problem(400, 'input'); }
    const now = Date.now();
    for (const [uid, burst] of bursts) if (burst.until <= now) bursts.delete(uid);
    const burst = bursts.get(userId) || { count: 0, until: now + 60000 };
    // Reserve both passes before starting a dump, including concurrent requests.
    const cost = 'text' in input ? 2 : 1;
    if (burst.count + cost > 12 || bursts.size >= 5000) return problem(429, 'limit');
    burst.count += cost;
    bursts.set(userId, burst);
    try {
      const result = 'text' in input
        ? await extractLoops(input.text, config.apiKey, fetcher)
        : await evaluateJev(input, config.apiKey, fetcher);
      return reply(200, result);
    } catch (error) {
      if (error instanceof DumpLimit) return problem(422, 'split_dump');
      return problem(503, 'unavailable');
    }
  };
}
