import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateJev } from '../supabase/functions/intelligence/jev.ts';

// These fixtures exercise the wire contract and the policy, not model accuracy.
const model = 'jev-1.16.0';
const quote = { kind: 'ask', title: 'Get pricing', note: 'Ahmed', sent: 'Can you send the price list?' };
const other = { ...quote, title: 'Get delivery dates', sent: 'Which days work?' };
const capture = { text: 'Ahmed ne kaha kal pricing bhej dega.', candidates: [other, quote] };
const uncertain = { kind: null, match: null, progress: 'unclear', owner: 'unknown' };
const noul = value => ({ type: 'noul', noul: value });
const choice = (choice, keys, p = 1) => ({
  type: 'choice', choice, confidence: 1,
  probabilities: Object.fromEntries(keys.map(k => [k, k === choice ? p : (1 - p) / (keys.length - 1)])),
});
const kind = (k, p) => choice(k, ['do', 'decide', 'ask', 'schedule', 'let_go'], p);
const update = (u, p) => choice(u, ['waiting', 'fulfilled', 'partial', 'declined', 'unclear'], p);
const owner = (o, p) => choice(o, ['me', 'other', 'unknown'], p);
const answers = {
  standalone: noul(0.01), kind: kind('ask'), owner: owner('other'),
  match_0: noul(0.07), progress_0: update('unclear'), delivered_0: noul(0.1),
  match_1: noul(0.99), progress_1: update('waiting'), delivered_1: noul(0.02),
};
const run = (overrides, input = capture) => evaluateJev(input, 'test-only', async () =>
  Response.json({ model, answers: { ...answers, ...overrides } }));

test('one pinned, bounded request, with no account metadata or extra fields in state', async () => {
  let recorded;
  const input = { ...capture, email: 'omit', candidates: [{ ...other, id: 'omit' }, quote] };
  const result = await evaluateJev(input, 'test-only', async (url, init) => {
    recorded = { url, ...init, body: JSON.parse(init.body) };
    return Response.json({ model, answers });
  });
  assert.equal(recorded.url, 'https://api.typesafe.ai/v1/systemone');
  assert.equal(recorded.headers.Authorization, 'Bearer test-only');
  assert.equal(recorded.method, 'POST');
  assert.equal(recorded.redirect, 'error');
  assert.ok(recorded.signal instanceof AbortSignal);
  const { state, questions, model: pinned } = recorded.body;
  assert.equal(pinned, model);
  assert.equal(state.capture, capture.text);
  assert.deepEqual(state.loops, [{ ...other, label: 'loop_0' }, { ...quote, label: 'loop_1' }]);
  assert.doesNotMatch(JSON.stringify(recorded.body), /"omit"|test-only/);
  assert.equal(questions.match_1.type, 'noul');
  assert.match(questions.match_1.instructions, /loop_1/);
  assert.equal(questions.progress_1.type, 'choice');
  assert.deepEqual(result, { kind: null, match: 1, progress: 'waiting', owner: 'other' });
});

test('new commitments require a strong standalone signal and a strong option probability', async () => {
  const input = { text: 'Pick a printer for the menus', candidates: [] };
  const evidence = { standalone: noul(0.97), kind: kind('decide', 0.93), owner: owner('me') };
  assert.deepEqual(await run(evidence, input), { ...uncertain, kind: 'decide', owner: 'me' });
  assert.deepEqual(await run({ ...evidence, standalone: noul(0.67) }, input), uncertain);
  assert.deepEqual(await run({ ...evidence, kind: kind('decide', 0.74) }, input), uncertain);
  assert.equal((await run({ ...evidence, owner: owner('me', 0.75) }, input)).owner, 'unknown');
});

test('competing or weak matches do not produce an update or a misleading new task', async () => {
  for (const [a, b] of [[0.98, 0.97], [0.92, 0.4], [0.12, 0.89]]) {
    assert.deepEqual(await run({ match_0: noul(a), match_1: noul(b), standalone: noul(1) }), uncertain);
  }
});

test('zero is a valid candidate and a matched reply is distinct from fulfillment', async () => {
  const matched = { match_0: noul(1), match_1: noul(0.01) };
  for (const stage of ['waiting', 'declined', 'partial']) {
    const result = await run({ ...matched, progress_0: update(stage) });
    assert.equal(result.match, 0);
    assert.equal(result.progress, stage);
  }
  for (const [p, expected] of [[0.2, 'unclear'], [0.96, 'unclear'], [0.99, 'fulfilled']]) {
    const result = await run({ ...matched, progress_0: update('fulfilled'), delivered_0: noul(p) });
    assert.equal(result.progress, expected);
  }
  assert.equal((await run({ delivered_1: noul(1) })).progress, 'unclear');
  assert.equal((await run({ progress_1: update('waiting', 0.7) })).progress, 'unclear');
});

test('reject missing or invalid probabilities, unsupported options, and model drift', async () => {
  for (const invalid of [
    { match_0: noul('0.9') }, { match_0: noul(1.1) }, { match_1: null },
    { progress_1: { ...update('waiting'), choice: 'close' } },
    { progress_1: { ...update('waiting'), choice: 'fulfilled' } },
    { progress_1: { ...update('waiting'), probabilities: { waiting: 1 } } },
    { progress_1: { ...update('waiting'), probabilities: { ...update('waiting').probabilities, partial: 0.6 } } },
    { owner: { ...owner('other'), confidence: -1 } }, { delivered_1: noul(null) },
  ]) await assert.rejects(run(invalid), { message: 'Jev unavailable' });
  await assert.rejects(evaluateJev(capture, 'test-only', async () => Response.json({ model: 'jev-latest', answers })));
});

test('credential, timeout, upstream and decoding errors stay generic and never retry', async () => {
  let attempts = 0;
  const fetcher = async () => { attempts++; throw new Error('sensitive'); };
  await assert.rejects(evaluateJev(capture, '', fetcher));
  await assert.rejects(evaluateJev({ ...capture, candidates: Array(6).fill(quote) }, 'test-only', fetcher));
  assert.equal(attempts, 0);
  for (const failed of [
    fetcher, async () => { throw new DOMException('sensitive', 'TimeoutError'); },
    async () => new Response('sensitive'), async () => new Response('sensitive', { status: 402 }),
    async () => new Response('sensitive', { status: 429 }), async () => new Response('sensitive', { status: 529 }),
  ]) await assert.rejects(evaluateJev(capture, 'test-only', failed), { message: 'Jev unavailable' });
  assert.equal(attempts, 1);
});
