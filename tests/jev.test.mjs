import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateJev } from '../supabase/functions/intelligence/jev.ts';

// These fixtures exercise the wire contract and the policy, not model accuracy.
const model = 'jev-1.16.0';
const capture = { titles: ['Ahmed se price list maangni hai.'] };
const kinds = ['do', 'decide', 'ask', 'schedule', 'let_go'];
const noul = value => ({ type: 'noul', noul: value });
const kind = (choice, p = 1) => ({
  type: 'choice', choice, confidence: 1,
  probabilities: Object.fromEntries(kinds.map(k => [k, k === choice ? p : (1 - p) / (kinds.length - 1)])),
});
const answers = { standalone_0: noul(0.99), kind_0: kind('ask') };
const run = overrides => evaluateJev(capture, 'test-only', async () =>
  Response.json({ model, answers: { ...answers, ...overrides } }));

test('one pinned request for up to eight titles with indexed questions and no unrelated data', async () => {
  let recorded, calls = 0;
  const titles = [capture.titles[0], 'Pack shoes', 'Saturday?', 'Choose a laptop',
    'Lunch at noon', 'Drop the idea', 'Pack shoes', 'x'.repeat(500)];
  const expected = ['ask', 'do', null, 'decide', 'schedule', 'let_go', 'do', null];
  const input = { titles, email: 'omit', note: 'omit', details: { sentText: 'omit' } };
  const result = await evaluateJev(input, 'test-only', async (url, init) => {
    calls++;
    recorded = { url, ...init, body: JSON.parse(init.body) };
    const reversed = {};
    for (let i = titles.length - 1; i >= 0; i--) {
      reversed['kind_' + i] = kind(expected[i] ?? 'do');
      reversed['standalone_' + i] = noul(expected[i] ? 1 : 0);
    }
    return Response.json({ model, answers: reversed });
  });
  assert.equal(calls, 1);
  assert.equal(recorded.url, 'https://api.typesafe.ai/v1/systemone');
  assert.equal(recorded.headers.Authorization, 'Bearer test-only');
  assert.equal(recorded.method, 'POST');
  assert.equal(recorded.redirect, 'error');
  assert.ok(recorded.signal instanceof AbortSignal);
  const { state, questions, model: pinned } = recorded.body;
  assert.equal(pinned, model);
  assert.equal(Object.keys(state).length, titles.length + 1);
  assert.match(state.context, /English, Roman Urdu/);
  assert.doesNotMatch(JSON.stringify(recorded.body), /"omit"|test-only/);
  assert.equal(Object.keys(questions).length, 2 * titles.length);
  titles.forEach((title, i) => {
    assert.equal(state['title_' + i], title);
    const standalone = questions['standalone_' + i], intent = questions['kind_' + i];
    assert.equal(standalone.type, 'noul');
    assert.equal(intent.type, 'choice');
    assert.ok(standalone.instructions.includes('title_' + i));
    assert.ok(intent.instructions.includes('title_' + i));
    assert.deepEqual(Object.keys(intent.criteria).sort(), [...kinds].sort());
  });
  assert.deepEqual(result, { kinds: expected });
});

test('every kind requires a strong standalone signal and a strong option probability', async () => {
  for (const k of kinds) {
    assert.deepEqual(await run({ standalone_0: noul(0.85), kind_0: kind(k, 0.85) }), { kinds: [k] });
    assert.deepEqual(await run({ standalone_0: noul(0.84), kind_0: kind(k) }), { kinds: [null] });
    assert.deepEqual(await run({ standalone_0: noul(1), kind_0: kind(k, 0.84) }), { kinds: [null] });
  }
});

test('missing, extra or misindexed answers cannot shift a kind to a different title', async () => {
  for (const invalid of [
    { ...answers, standalone_1: noul(1) },
    { ...answers, standalone_1: noul(1), kind_2: kind('do') },
    { ...answers, standalone_1: noul(1), kind_1: kind('do'), kind_2: kind('ask') },
    { ...answers, standalone_1: kind('do'), kind_1: noul(1) },
  ]) await assert.rejects(evaluateJev({ titles: ['Ask for prices', 'Pack shoes'] }, 'test-only',
    async () => Response.json({ model, answers: invalid })), { message: 'Jev unavailable' });
});

test('reject missing or invalid probabilities, unsupported options, and model drift', async () => {
  for (const invalid of [
    { standalone_0: noul('0.9') }, { standalone_0: noul(1.1) }, { standalone_0: null }, { kind_0: null },
    { kind_0: { ...kind('ask'), choice: 'close' } },
    { kind_0: { ...kind('ask'), choice: 'do' } },
    { kind_0: { ...kind('ask'), probabilities: { ask: 1 } } },
    { kind_0: { ...kind('ask'), probabilities: { ...kind('ask').probabilities, do: 0.6 } } },
    { kind_0: { ...kind('ask'), confidence: -1 } },
  ]) await assert.rejects(run(invalid), { message: 'Jev unavailable' });
  await assert.rejects(evaluateJev(capture, 'test-only', async () => Response.json({ model: 'jev-latest', answers })));
});

test('credential, timeout, upstream and decoding errors stay generic and never retry', async () => {
  let attempts = 0;
  const fetcher = async () => { attempts++; throw new Error('sensitive'); };
  await assert.rejects(evaluateJev(capture, '', fetcher));
  for (const titles of [[], ['   '], ['x'.repeat(501)], Array(9).fill('task')]) {
    await assert.rejects(evaluateJev({ titles }, 'test-only', fetcher));
  }
  assert.equal(attempts, 0);
  for (const failed of [
    fetcher, async () => { throw new DOMException('sensitive', 'TimeoutError'); },
    async () => new Response('sensitive'), async () => new Response('sensitive', { status: 402 }),
    async () => new Response('sensitive', { status: 429 }), async () => new Response('sensitive', { status: 529 }),
  ]) await assert.rejects(evaluateJev(capture, 'test-only', failed), { message: 'Jev unavailable' });
  assert.equal(attempts, 1);
});
