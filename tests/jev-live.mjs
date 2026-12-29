// Explicit, billable smoke test. Run with node tests/jev-live.mjs and a
// server-side TYPESAFE_API_KEY. Only the synthetic fixtures below are sent.
import { evaluateJev, JEV_MODEL } from '../supabase/functions/intelligence/jev.ts';

const key = process.env.TYPESAFE_API_KEY;
if (!key?.trim()) {
  console.error('TYPESAFE_API_KEY is missing. No requests sent.');
  process.exit(1);
}
const cases = [
  ['Choose between the bus and the train', 'decide'],
  ['Ask Ahmed for his price list', 'ask'],
  ['Friday meeting with Sara at 2pm', 'schedule'],
  ['Bijli ka bill aaj pay karna hai', 'do'],
  ['I have decided to abandon the newsletter project', 'let_go'],
  ['Ahmed replied.', null],
];
try {
  const { kinds } = await evaluateJev({ titles: cases.map(([title]) => title) }, key);
  cases.forEach(([, expected], i) => {
    const ok = kinds[i] === expected;
    console.log(JEV_MODEL, i, ok ? 'PASS' : 'REVIEW', kinds[i]);
    if (!ok) process.exitCode = 1;
  });
} catch {
  console.error('Smart Sort request failed. Check the key, connectivity, account credit and model access.');
  process.exitCode = 1;
}
