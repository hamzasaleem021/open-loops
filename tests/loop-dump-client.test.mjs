import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { extractLoops } from '../supabase/functions/intelligence/loop-dump.ts';
import { corpus } from './loop-dump-audit.mjs';

// Connect the actual service and client validators, including source cleanup.
const app = readFileSync(new URL('../open-loops.html', import.meta.url), 'utf8');
function section(from, until) {
  const start = app.indexOf(from), end = app.indexOf(until, start);
  assert.ok(start >= 0 && end > start, from);
  return app.slice(start, end);
}
const {dumpRows, dumpPieces, dumpTitle} = runInNewContext([
  'const MAX_LOOP_TEXT_LEN = 500;',
  section('  const VALID_KINDS =', '  const kindMeta ='),
  section('  function wellFormedText(', '  function truncateText('),
  section('  const MAX_DUMP_LEN =', '  function renderLoopDump('),
  '({dumpRows, dumpPieces, dumpTitle})',
].join('\n'));

function judgments(join, open) {
  return async (_, init) => {
    const { model, questions } = JSON.parse(init.body);
    const answers = {};
    for (const [name, question] of Object.entries(questions)) {
      if (question.type === 'choice') {
        answers[name] = { type:'choice', choice:'ask', confidence:1,
          probabilities:{do:0, ask:1, decide:0, schedule:0, let_go:0} };
      } else {
        const yes = (join && name.startsWith('join_')) || (open && name.startsWith('open_'));
        answers[name] = {type:'noul', noul:Number(yes)};
      }
    }
    return Response.json({model, answers});
  };
}

test('client retains every returned block, even under extreme grouping and rejection', async () => {
  for (const {text} of corpus) for (const join of [true, false]) for (const open of [true, false]) {
    const result = await extractLoops(text, 'fixture', judgments(join, open));
    const rows = dumpRows(text, result);
    assert.equal(rows.length, result.review.length, text);
    assert.deepEqual(Array.from(rows.filter(r => r.selected), r => r.rawText),
      result.loops.map(l => l.rawText), text);
    rows.forEach(({rawText}, i) => {
      const {start, end} = result.review[i];
      assert.ok(rawText && text.slice(start,end).includes(rawText), text);
    });
  }
});

test('local recovery preserves the expected thoughts and their order without model answers', () => {
  for (const {text, parts} of corpus) {
    assert.deepEqual(Array.from(dumpPieces(text), dumpTitle), parts.map(dumpTitle), text);
  }
});

test('partial, inconsistent or Unicode-breaking spans cannot pass as a valid review', () => {
  const text = '📞 Call Mum\nPay rent';
  const row = { start:0, end:text.length, reason:'open', kind:'do' };
  const loops = [{ rawText:'Pay rent', kind:'do' }];
  for (const review of [
    [row], [{...row, start:1}], [{...row, reason:'saved'}],
    [{...row, reason:'context', end:1}, {...row, start:1}],
    [{...row, reason:'context', end:12}, {...row, start:11}],
  ]) assert.throws(() => dumpRows(text, { loops, review }));
  assert.throws(() => dumpRows(text, {loops:[], review:[{...row, reason:'context', end:1},
    {...row, reason:'uncertain', start:1}]}));
});

test('legacy excerpts cannot invert negations or fragment the returned commitment', () => {
  for (const prefix of ["Don't ", 'Never ', 'mat ', 'مت ']) {
    assert.throws(() => dumpRows(prefix+'call Ali', {loops:[{rawText:'call Ali',kind:null}]}));
  }
  const rawText='Call Sara. Only if she confirms.';
  assert.equal(dumpRows(rawText, {loops:[{rawText,kind:null}]}).length,1);
});

const {finalDumpItems, dumpKey}=runInNewContext([
  'const MAX_LOOP_TEXT_LEN=500;',
  section('  function dumpTitle(', '  function dumpRows('),
  section('  function spokenTitle(', '  // A fresh insert'),
  '({finalDumpItems,dumpKey})',
].join('\n'));

test('unique time edit uses later evidence, never guesses across two bookings or drops PM',()=>{
  const open=rawText=>({rawText,kind:'schedule',selected:true,reason:'open'});
  const edit={rawText:'Change the van booking to 9.',reason:'context'};
  const first=open('Book a van at 6.');
  const unrelated=open('Check the spare tire');
  assert.deepEqual(Array.from(finalDumpItems([first,unrelated,edit]).items,i=>i.rawText),
      ['Book a van at 9','Check the spare tire']);
  for(const rows of [[first,open('Book a van at 8'),edit],[open('Book a van at 6 PM'),edit],
      [first,{...edit,reason:'uncertain'}]]) {
    const result=finalDumpItems(rows);
    assert.equal(result.unresolved,true);
    assert.equal(result.items.length,0);
  }
});

test('protect identifiers and meaningful details during local deduplication',()=>{
  for(const [left,right] of [['Read /Reports/May','Read /reports/may'],['Use code aB9','Use code AB9'],
    ['Call Pia at 7:20','Call Pia at 7:21'],['Visit unit 05','Visit unit 5']])
    assert.notEqual(dumpKey(left),dumpKey(right));
  assert.equal(dumpKey('Pay Uma 2,500'),dumpKey('pay Uma ۲۵۰۰'));
  assert.equal(dumpKey('Buy چائے'),dumpKey('چائے خریدنی ہے'));
});

test('legacy snippets cannot drop a trailing correction or a leading condition',()=>{
  const loops=[{rawText:'book a van',kind:null}];
  for(const text of ['If they confirm, book a van','book a van. Never mind.','book a van\nActually cancel it'])
    assert.throws(()=>dumpRows(text,{loops}));
});
