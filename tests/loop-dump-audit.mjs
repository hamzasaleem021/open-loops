// node tests/loop-dump-audit.mjs
// "|" marks a desired review boundary, including around material that should
// stay out of Inbox. Labels are future evaluation targets, never model outputs.
import assert from 'node:assert/strict';
import { extractLoops } from '../supabase/functions/intelligence/loop-dump.ts';

export const corpus = [
  ['en', 'Pay rent\n|Ask Ali for the quote\n|Dentist Friday at 3', 'do ask schedule'],
  ['en', '• Buy tea\n|• Send the slides\n|• Book a cab', 'do do do'],
  ['en', '1. Pay rent |2. Ask Noor for approval |3. Team meeting at 5', 'do ask schedule'],
  ['en', 'message Ali for the receipt |review the budget |submit taxes', 'ask do do'],
  ['en', 'pay 1,200.50, |call Mum, |then pack for the trip', 'do do do'],
  ['en', 'Buy milk, eggs and bread |pay rent |call Mum', 'do do do'],
  ['en', 'Decide whether to repair my phone or buy a new one. |Return the library books.', 'decide do'],
  ['en', 'Ask Sam for the quote. |Buy tea. |Actually Sam already sent it.', 'closed do closed'],
  ['en', 'I’m worn out. |Pay rent. |Pay rent!', 'context do duplicate'],
  ['en', 'Pay the electricity bill. |Get groceries. |Don’t forget the electric bill.', 'do do duplicate'],
  ['en', 'Send the report by Friday. |Team sync on Friday. |I’m giving up the newsletter.', 'do schedule let_go'],
  ['en', 'Call the bank and ask for the statement', 'ask'],
  ['en', 'Book the team review meeting for Friday', 'do'],
  ['en', 'Send Sara the project update before 3', 'do'],
  ['ur-Latn', 'bijli ka bill bharna hai |ali se quote lena hai |friday ko dentist hai', 'do ask schedule'],
  ['ur-Latn', 'kapray dhonay hain |Sara se raseed leni hai |doodh lana hai', 'do ask do'],
  ['ur-Latn', 'dawa leni hai |aur Ali se poochna hai |phir bill bharna hai', 'do ask do'],
  ['ur-Latn', 'Laptop theek karwaun ya naya loon? |Ammi ko phone karna hai', 'decide do'],
  ['ur-Latn', 'Ali se poochna hai agar invoice ready hai', 'ask'],
  ['ur', 'بجلی کا بل بھرنا ہے |علی سے رسید لینی ہے |جمعہ کو میٹنگ ہے', 'do ask schedule'],
  ['ur', 'کپڑے دھونے ہیں |دوا خریدنی ہے |امی کو فون کرنا ہے', 'do do do'],
  ['ur', 'دودھ خریدنا ہے، |سارہ سے جواب لینا ہے۔ |کل تین بجے میٹنگ ہے۔', 'do ask schedule'],
  ['ur', 'علی سے پوچھنا ہے کہ رسید ملی ہے یا نہیں', 'ask'],
  ['mixed', 'Call Mum |aur Ali se quote lena hai |send the report by Friday', 'do ask do'],
  ['mixed', '💡 Pay rent\n|علی سے رسید لینی ہے\n|Friday ko meeting hai', 'do ask schedule'],
  ['mixed', 'دوا لینی ہے |review the slides |aur Sana se approval leni hai', 'do do ask'],
  ['mixed', 'Agar report ready hai to email it by Friday', 'do'],
].map(([language, marked, labels]) => {
  const parts = marked.split('|');
  const expected = labels.split(' ');
  assert.equal(parts.length, expected.length, marked);
  return { language, text: parts.join(''), parts, expected };
});

// Assignment of commas, bullets and whitespace to either neighbour is immaterial.
function boundaries(parts) {
  let prefix = '';
  return parts.slice(0, -1).map(part => {
    prefix += part;
    return prefix.replace(/[\s\p{P}\p{S}]+$/u, '').length;
  });
}

export async function audit({ text, parts }) {
  const target = boundaries(parts);
  // Give the grouping pass ideal joins at the boundaries it can actually see.
  // Reject every thought on pass two to exercise recovery through review alone.
  const { review, loops } = await extractLoops(text, 'fixture', async (_, init) => {
    const { model, questions, state } = JSON.parse(init.body);
    const fragments = [];
    for (let i = 0; Object.hasOwn(state, 'part_' + i); i++) fragments.push(state['part_' + i]);
    const available = boundaries(fragments);
    const answers = {};
    for (const [name, q] of Object.entries(questions)) {
      if (q.type === 'choice') {
        const probabilities = Object.fromEntries(Object.keys(q.criteria).map(k => [k, Number(k === 'do')]));
        answers[name] = { type: 'choice', choice: 'do', probabilities, confidence: 1 };
      } else {
        const join = /^join_(\d+)$/.exec(name);
        answers[name] = { type: 'noul', noul: join && !target.includes(available[Number(join[1]) - 1]) ? 1 : 0 };
      }
    }
    return Response.json({ model, answers });
  });
  assert.deepEqual(loops, [], text);
  let cursor = 0;
  const actual = boundaries(review.map(({ start, end }) => {
    assert.equal(start, cursor);
    assert.ok(Number.isInteger(end) && end > start && end <= text.length);
    cursor = end;
    const excerpt = text.slice(start, end);
    assert.match(excerpt, /[\p{L}\p{N}]/u, text);
    return excerpt;
  }));
  assert.equal(cursor, text.length);
  return {
    total: target.length,
    missed: target.filter(i => !actual.includes(i)),
    forced: actual.filter(i => !target.includes(i)),
  };
}

if (import.meta.main) {
  const summary = {};
  for (const row of corpus) {
    const { total, missed, forced } = await audit(row);
    for (const key of ['all', row.language]) {
      const group = summary[key] ??= { dumps: 0, boundaries: 0, missed: 0, forced: 0 };
      group.dumps++;
      group.boundaries += total;
      group.missed += missed.length;
      group.forced += forced.length;
    }
    if (missed.length || forced.length) console.log(row.text, { missed, forced });
  }
  console.log('Offline review boundaries with scripted joins. No live classification or accuracy measurement.');
  console.table(summary);
  if (summary.all.missed || summary.all.forced) process.exitCode = 1;
}
