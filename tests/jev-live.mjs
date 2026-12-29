// Explicit, billable smoke test. Run with node tests/jev-live.mjs and a
// server-side TYPESAFE_API_KEY. Only the synthetic fixtures below are sent.
import { evaluateJev, JEV_MODEL } from '../supabase/functions/intelligence/jev.ts';

const key = process.env.TYPESAFE_API_KEY;
if (!key?.trim()) {
  console.error('TYPESAFE_API_KEY is missing. No requests sent.');
  process.exit(1);
}
const quote = { title: 'Get printer pricing', kind: 'ask', note: 'Ahmed', sent: 'Please send your price list.' };
const proof = { title: 'Get print proof', kind: 'ask', note: 'Ahmed', sent: 'Please send the proof.' };
const cases = [
  ['decision', 'Choose between the bus and the train', [], { kind: 'decide', match: null }],
  ['promise', 'Ahmed ne kaha price list kal bhej dega.', [proof, quote], { match: 1, progress: 'waiting' }],
  ['delivery', 'I received the price list from Ahmed.', [quote, proof], { match: 0, progress: 'fulfilled' }],
  ['ambiguous', 'Ahmed replied.', [quote, proof], { match: null }],
];
for (const [name, text, candidates, expected] of cases) {
  try {
    const result = await evaluateJev({ text, candidates }, key);
    const ok = Object.entries(expected).every(([k, v]) => result[k] === v);
    console.log(JEV_MODEL, name, ok ? 'PASS' : 'REVIEW', result);
    if (!ok) process.exitCode = 1;
  } catch {
    console.error('Jev request failed. Check the key, connectivity, account credit and model access.');
    process.exitCode = 1;
    break;
  }
}
