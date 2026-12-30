import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../supabase/functions/intelligence/handler.ts';

// All network calls use this injected transport, including Supabase Auth.
const config = { url: 'https://project.invalid', publicKey: 'public-fixture', apiKey: 'private-fixture' };
const capture = { reviewed:true, titles: ['Ask Ahmed for pricing.', 'Ahmed replied.'] };
const request = (body = capture, headers = {}) => new Request('https://function.invalid', {
  method: 'POST',
  headers: { authorization: 'Bearer session-fixture', 'content-type': 'application/json; charset=utf-8', ...headers },
  body: body instanceof ReadableStream || typeof body === 'string' ? body : JSON.stringify(body),
  duplex: 'half',
});

function transport({ settings, auth = () => Response.json({ id: 'pilot', role:'authenticated' }), jev } = {}) {
  const calls = [];
  const handle = createHandler({ ...config, ...settings }, async (url, init) => {
    calls.push({ url, ...init });
    if (url === config.url + '/auth/v1/user') return auth(init);
    if (url === 'https://api.typesafe.ai/v1/systemone' && jev) return jev(init);
    throw new Error('Unexpected request');
  });
  return { calls, handle };
}

async function expectError(response, status, error) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { error });
}

test('preflight and malformed requests do not contact Auth or Jev', async () => {
  const { handle, calls } = transport();
  const options = await handle(new Request('https://function.invalid', { method: 'OPTIONS' }));
  assert.equal(options.status, 204);
  assert.match(options.headers.get('access-control-allow-headers'), /authorization/);
  assert.match(options.headers.get('access-control-allow-methods'), /POST/);
  await expectError(await handle(new Request('https://function.invalid')), 405, 'method');
  for (const authorization of ['', 'Basic test', 'Bearer a b']) {
    await expectError(await handle(request(capture, { authorization })), 401, 'auth');
  }
  await expectError(await handle(request(capture, { 'content-type': 'text/plain' })), 415, 'json');
  assert.equal(calls.length, 0);
  for (const key of Object.keys(config)) {
    const disabled = transport({ settings: { [key]: '' } });
    await expectError(await disabled.handle(request()), 503, 'unconfigured');
    assert.equal(disabled.calls.length, 0);
  }
});

test('rejected sessions, anonymous accounts and Auth outages never reach Jev', async () => {
  for (const [auth, status] of [
    [() => new Response('sensitive', { status: 401 }), 401],
    [() => Response.json({ id: 'pilot', role:'authenticated', is_anonymous: true }), 401],
    [() => Response.json({ user_metadata: { id: 'pilot' } }), 401],
    [() => new Response('sensitive', { status: 500 }), 503],
    [() => { throw new Error('sensitive'); }, 503],
  ]) {
    const { handle, calls } = transport({ auth });
    await expectError(await handle(request()), status, 'auth');
    assert.equal(calls.length, 1);
  }
});

test('all signed-in accounts can classify and a role supplied in the body never grants access',async()=>{
  for (const role of ['authenticated','anon',undefined]) {
    const {handle,calls}=transport({auth:()=>Response.json({id:'new-account',role}),jev:()=>new Response(null,{status:429})});
    const response=await handle(request(role==='authenticated'?capture:{...capture,role:'authenticated'}));
    assert.equal(response.status,role==='authenticated'?503:401);
    assert.equal(calls.length,role==='authenticated'?2:1);
  }
});

test('one authorized request for multiple titles returns ordered kinds only and separates credentials', async () => {
  const { handle, calls } = transport({
    jev: () => Response.json({
      model: 'jev-1.16.0',
      answers: {
        standalone_1: { type: 'noul', noul: 0.01 },
        kind_1: { type: 'choice', choice: 'do', confidence: 1,
          probabilities: { do: 1, ask: 0, decide: 0, schedule: 0, let_go: 0 } },
        standalone_0: { type: 'noul', noul: 0.99 },
        kind_0: { type: 'choice', choice: 'ask', confidence: 1,
          probabilities: { do: 0, ask: 1, decide: 0, schedule: 0, let_go: 0 } },
      },
      usage: { input_tokens: 150, output_tokens: 40 },
    }),
  });
  const response = await handle(request({ ...capture, titles: capture.titles.map(t => '  ' + t) }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { kinds: ['ask', null] });
  assert.equal(calls.length, 2);
  const [auth, jev] = calls;
  assert.deepEqual(auth.headers, { apikey: config.publicKey, authorization: 'Bearer session-fixture' });
  assert.equal(auth.body, undefined);
  assert.equal(auth.redirect, 'error');
  assert.ok(auth.signal instanceof AbortSignal);
  assert.equal(jev.headers.Authorization, 'Bearer ' + config.apiKey);
  assert.doesNotMatch(jev.body, /session-fixture|public-fixture|private-fixture|pilot/);
  const { state } = JSON.parse(jev.body);
  assert.deepEqual(state, { context: state.context, title_0: capture.titles[0], title_1: capture.titles[1] });
});

test('Capture accepts one draft and no extra fields', async () => {
  const { handle, calls } = transport({ jev: () => new Response('', { status: 503 }) });
  const draft = { smartCapture:true, titles:['Buy milk'] };
  for (const body of [{...draft, smartCapture:false}, {...draft, titles:capture.titles},
    {...draft, reviewed:true}, {...draft, notes:'private'}]) {
    await expectError(await handle(request(body)), 400, 'input');
  }
  await expectError(await handle(request(draft)), 503, 'unavailable');
  assert.equal(JSON.parse(calls.at(-1).body).state.title_0, 'Buy milk');
});

test('rejects malformed JSON, invalid fields and payloads over either declared or actual byte limits', async () => {
  const { handle, calls } = transport();
  for (const body of [
    null, 'bad JSON', { text: 'alone' }, { ...capture, reviewed:undefined }, { ...capture, reviewed:false },
    { reviewed:true, text:'Legacy submission', candidates:[] }, { ...capture, candidates:[] },
    { ...capture, ids:['omit'] }, { ...capture, user_id:'omit' }, { ...capture, questions:'omit' },
    ...[null, 'task', [], ['  '], ['ok', 'x'.repeat(501)], [1], [{ text:'task' }], Array(9).fill('ok')]
      .map(titles => ({ ...capture, titles })),
    ' '.repeat(24576) + JSON.stringify(capture),
  ]) await expectError(await handle(request(body)), 400, 'input');
  await expectError(await handle(request(capture, { 'content-length': '24577' })), 400, 'input');
  assert.ok(calls.every(c => c.url === config.url + '/auth/v1/user'));
});

test('streamed input supports split UTF-8 and rejects invalid bytes', async () => {
  const { handle, calls } = transport({ jev: () => new Response('private', { status: 429 }) });
  const chunks = bytes => new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  const text = 'صبح 8 بجے';
  const bytes = new TextEncoder().encode(JSON.stringify({ reviewed:true, titles: [text] }));
  await expectError(await handle(request(chunks(bytes))), 503, 'unavailable');
  assert.equal(JSON.parse(calls[1].body).state.title_0, text);
  bytes[bytes.findIndex(b => b > 127)] = 255;
  await expectError(await handle(request(chunks(bytes))), 400, 'input');
  assert.equal(calls.length, 3);
});

test('burst guard counts provider attempts per verified account and expires after a minute', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  let id = 'pilot', attempts = 0;
  const { handle } = transport({
    auth: () => Response.json({ id, role:'authenticated' }),
    jev: () => { attempts++; throw new Error('private detail'); },
  });
  for (let i = 0; i < 12; i++) await expectError(await handle(request()), 503, 'unavailable');
  await expectError(await handle(request()), 429, 'limit');
  assert.equal(attempts, 12);
  id = 'other';
  await expectError(await handle(request()), 503, 'unavailable');
  id = 'pilot';
  t.mock.timers.tick(60000);
  await expectError(await handle(request()), 503, 'unavailable');
  assert.equal(attempts, 14);
});
