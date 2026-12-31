import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../supabase/functions/intelligence/handler.ts';

// Synthetic judgments exercise real segmentation, validation and merging. They
// test the wire contract and our decisions, not the accuracy of the live model.
const config = { url: 'https://project.invalid', publicKey: 'fixture-public', apiKey: 'fixture-private' };
const auth = 'Bearer fixture-session';
const dump = text => ({ loopDump: true, text });
const noul = noul => ({ type: 'noul', noul });
function classification(criteria, choice, p) {
  const options = Object.keys(criteria);
  return { type: 'choice', choice, confidence: 1,
    probabilities: Object.fromEntries(options.map(k => [k, k === choice ? p : (1 - p) / (options.length - 1)])) };
}

function fixture({ join = [], kinds = [], weak = [], mutate, user = { id: 'fixture-user', role: 'authenticated' } } = {}) {
  const requests = [];
  const handle = createHandler(config, async (url, init) => {
    if (url === config.url + '/auth/v1/user') return Response.json(user);
    const request = JSON.parse(init.body);
    requests.push({ url, init, ...request });
    const answers = {};
    // Return out-of-order answers to exercise the name-based mapping.
    for (const [name, q] of Object.entries(request.questions).reverse()) {
      const [type, index] = name.split('_'), i = Number(index);
      if (type === 'join') answers[name] = noul(join.includes(i) ? 0.99 : 0.01);
      else if (type === 'kind') answers[name] = classification(q.criteria, kinds[i] ?? 'do', weak.includes(i) ? 0.84 : 0.99);
      else answers[name] = noul(kinds[i] === null ? 0.84 : 0.99);
    }
    const response = { model: 'jev-1.16.0', answers };
    mutate?.(response, requests.length);
    return Response.json(response);
  });
  const submit = (body, authorization = auth) => handle(new Request('https://function.invalid', {
    method: 'POST', headers: { authorization, 'content-type': 'application/json' }, body: JSON.stringify(body),
  }));
  return { submit, requests };
}

test('two contextual passes on a paragraph produce only raw Inbox material in source order', async () => {
  const text = "I need to get my car serviced, also Ali hasn't sent the quotation yet. " +
    "I'm still confused about whether I should upgrade my laptop or repair it. Oh and there's that meeting Friday at 3. " +
    "Need to pay the electricity bill too. I keep thinking about that argument but honestly I've decided to let it go.";
  const kinds = ['do', 'ask', 'decide', 'schedule', 'do', 'let_go'];
  const { submit, requests } = fixture({ join: [6], kinds });
  const response = await submit(dump(text));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(requests.length, 2);
  for (const { url, init, state, model } of requests) {
    assert.equal(url, 'https://api.typesafe.ai/v1/systemone');
    assert.equal(init.headers.Authorization, 'Bearer ' + config.apiKey);
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal(model, 'jev-1.16.0');
    assert.doesNotMatch(init.body, /fixture-/);
    assert.match(state.context, /Roman Urdu/);
    assert.equal(Object.values(state).slice(1).join(''), text);
  }
  assert.match(requests[0].questions.join_6.instructions, /part_5 and part_6/);
  assert.match(requests[1].questions.keep_1.instructions, /thought_1/);
  assert.match(requests[1].questions.kind_1.instructions, /thought_1/);
  const expected = ['get my car serviced', "Ali hasn't sent the quotation yet.",
    "I'm still confused about whether I should upgrade my laptop or repair it.", "there's that meeting Friday at 3.",
    'pay the electricity bill too.', "I keep thinking about that argument but honestly I've decided to let it go."];
  assert.deepEqual(await response.json(), { loops: expected.map((rawText, i) => ({ rawText, kind: kinds[i] })) });
});

test('join related context, honor corrections, exclude noise, deduplicate and keep uncertain kinds blank', async () => {
  const { submit, requests } = fixture({ join: [1], kinds: ['do', null, null, null, 'ask', 'ask', 'decide'], weak: [6] });
  const text = "Sarah needs the report. I promised I'd send it tomorrow.\nCall Ahmed. Actually I already called him.\n" +
    "I'm tired.\nAsk Bilal for the file.\nASK BILAL FOR THE FILE!\nMove house?";
  const response = await submit(dump(text));
  assert.equal(requests[1].state.thought_0.trim(), "Sarah needs the report. I promised I'd send it tomorrow.");
  assert.deepEqual(await response.json(), { loops: [
    { rawText: "Sarah needs the report. I promised I'd send it tomorrow.", kind: 'do' },
    { rawText: 'Ask Bilal for the file.', kind: 'ask' },
    { rawText: 'Move house?', kind: null },
  ] });
});

test('lists, mixed languages, unpunctuated transitions and numbers preserve the actual words', async () => {
  const { submit } = fixture({ kinds: ['do', 'ask', 'do', 'do', 'schedule', 'ask'] });
  const response = await submit(dump('1. Pay 1,200.50 and ask Sara for the quote aur kapray dhonay hain\n' +
    '2. دوا خریدنی ہے اور ملاقات کل 3:30 بجے ہے۔\n• علی سے رسید لینی ہے'));
  assert.deepEqual(await response.json(), { loops: [
    { rawText: 'Pay 1,200.50', kind: 'do' },
    { rawText: 'ask Sara for the quote', kind: 'ask' },
    { rawText: 'kapray dhonay hain', kind: 'do' },
    { rawText: 'دوا خریدنی ہے', kind: 'do' },
    { rawText: 'ملاقات کل 3:30 بجے ہے۔', kind: 'schedule' },
    { rawText: 'علی سے رسید لینی ہے', kind: 'ask' },
  ] });
});

test('run-on commands and a single shopping list can coexist in an unformatted draft', async () => {
  const { submit, requests } = fixture({ join: [1, 2] });
  const response = await submit(dump('I need to buy milk, eggs and bread pay rent call Mum'));
  assert.equal(Object.keys(requests[0].questions).length, 4);
  assert.deepEqual(await response.json(), { loops: [
    { rawText: 'buy milk, eggs and bread', kind: 'do' },
    { rawText: 'pay rent', kind: 'do' },
    { rawText: 'call Mum', kind: 'do' },
  ] });
});

test('no selection is an empty result, never a fallback loop or invented provider text', async () => {
  const { submit, requests } = fixture({ kinds: [null], mutate: response => {
    response.loops = [{ rawText: 'invented' }];
    response.answers.kind_0.rawText = 'invented';
  } });
  assert.deepEqual(await (await submit(dump('...'))).json(), { loops: [] });
  assert.equal(requests.length, 0);
  assert.deepEqual(await (await submit(dump('Feeling tired.'))).json(), { loops: [] });
  assert.equal(requests.length, 1);
});

test('reject malformed, oversized, unauthorized and cross-mode dumps before inference', async () => {
  const { submit, requests } = fixture();
  for (const invalid of [dump(null), dump(23), dump('  '), dump([]), dump('bad\u0000'), dump('\ud800'),
    dump('a'.repeat(6001)), { ...dump('text'), loopDump: false }, { ...dump('text'), role: 'authenticated' },
    { ...dump('text'), titles: ['extra'] }, { ...dump('text'), reviewed: true }, { ...dump('text'), smartCapture: true }]) {
    assert.equal((await submit(invalid)).status, 400);
  }
  assert.equal((await submit(dump('Task'), '')).status, 401);
  assert.equal(requests.length, 0);
  const anonymous = fixture({ user: { id: 'anon', role: 'authenticated', is_anonymous: true } });
  assert.equal((await anonymous.submit(dump('Task'))).status, 401);
  assert.equal(anonymous.requests.length, 0);
});

test('6000 characters and 32 loops fit, overflow never returns a partial batch', async () => {
  const numbered = count => Array.from({ length: count }, (_, i) => 'Task ' + i).join('\n');
  const { submit, requests } = fixture();
  const text = Array.from({ length: 12 }, (_, i) => ('Task ' + i).padEnd(499, 'a') + '\n').join('');
  assert.equal(text.length, 6000);
  assert.equal((await (await submit(dump(text))).json()).loops.length, 12);
  assert.equal((await (await submit(dump(numbered(32)))).json()).loops.length, 32);
  for (const tooMuch of [numbered(33), 'OK\n' + 'x'.repeat(501)]) {
    const response = await submit(dump(tooMuch));
    assert.equal(response.status, 422);
    assert.deepEqual(await response.json(), { error: 'split_dump' });
  }
  const before = requests.length;
  assert.equal((await submit(dump(numbered(65)))).status, 422);
  assert.equal(requests.length, before);
});

test('malformed or failed pass discards the entire batch and suppresses provider details', async () => {
  for (const [pass, corrupt] of [
    [1, r => { r.answers.join_1 = noul(-1); }],
    [1, r => { r.model = 'unexpected'; }],
    [1, r => { r.answers.join_3 = noul(1); }],
    [2, r => { delete r.answers.keep_1; }],
    [2, r => { r.answers.kind_1.choice = 'invented'; }],
    [2, () => { throw new Error('private'); }],
  ]) {
    const { submit, requests } = fixture({ kinds: ['do', null], mutate: (r, n) => { if (n === pass) corrupt(r); } });
    const response = await submit(dump('Buy milk and call Mum'));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'unavailable' });
    assert.equal(requests.length, pass);
  }
});

test('both passes share the existing per-account limit with Capture', async () => {
  const { submit, requests } = fixture();
  const capture = () => submit({ smartCapture: true, titles: ['Call Mum'] });
  assert.equal((await capture()).status, 200);
  const entries = await Promise.all(Array.from({ length: 6 }, () => submit(dump('Pay rent and book dentist'))));
  assert.equal(entries.filter(r => r.status === 200).length, 5);
  assert.equal(entries.filter(r => r.status === 429).length, 1);
  assert.equal((await capture()).status, 200);
  assert.equal((await capture()).status, 429);
  assert.equal(requests.length, 12);
});
