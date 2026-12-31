// node --experimental-strip-types tests/loop-dump-replay.mjs ../Open-Loops-Loop-Dump-Results.json
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {extractLoops} from '../supabase/functions/intelligence/loop-dump.ts';
import {corpus} from './loop-dump-audit.mjs';

const cases = [
  ['Um, call Sara. |Actually she already called me. |Pay rent!', 'closed closed do'],
  ['Call Ali |actually forget that |send the deck to Noor', 'closed closed do'],
  ['Book a cab for 7. Actually make it 8. |Pick up Sam.', 'do do'],
  ['Ali ko phone karna hai. |Rehne do, baat ho gayi. |Doodh lana hai', 'closed closed do'],
  ['کل بل بھرنا ہے۔ |نہیں، بل ادا ہو گیا۔ |امی کو فون کرنا ہے', 'closed closed do'],
  ['Send Ali 1,500 if he confirms. |Send Ali 1,600 if he confirms.', 'do do'],
  ['Ask Sara for a quote. |Buy tea. |Sara ne quote bhej diya.', 'closed do closed'],
  ['Decide whether to call Ali or email Noor. |Pay rent.', 'decide do'],
  ['Buy milk. |BUY MILK! |Buy milk tomorrow.', 'do duplicate do'],
  ['کل دوا لینی ہے |aur send the slides to Sara |phir call Mum', 'do do do'],
  ['I was thinking about work. |Maybe someday. |Check the meter.', 'context context do'],
  ['I sent the file. |Send the file again tomorrow.', 'closed do'],
].map(([marked,labels])=>({parts:marked.split('|'),text:marked.replaceAll('|',''),expected:labels.split(' ')}));

const skip = new Set(['closed','duplicate','context']);
const key = s=>s.replace(/[^\p{L}\p{N}]/gu,'');
const edges = parts=>parts.map((_,i)=>key(parts.slice(0,i+1).join('')).length);
async function scripted({text,parts,expected}) {
  let calls=0;
  return extractLoops(text,'fixture',async (_,init)=>{
    assert.ok(++calls<=2);
    const {model,state,questions}=JSON.parse(init.body);
    const ends=edges(Object.keys(state).filter(k=>k.startsWith('part_')).map(k=>state[k]));
    // Score the actual spans, since a correction can intentionally stay
    // attached to a superseded plan. Do not shift every subsequent label.
    const spans=edges(Object.keys(state).filter(k=>k.startsWith('thought_')).map(k=>state[k]));
    const targets=edges(parts);
    const labels=spans.map((end,i)=>{
      const labels=expected.filter((_,k)=>targets[k]>(spans[i-1]||0)&&(targets[k-1]||0)<end);
      return labels.find(l=>!skip.has(l))??labels[0];
    });
    const answers={};
    for(const [name,q] of Object.entries(questions)){
      const [mode,n]=name.split('_'), label=labels[n];
      if(q.type==='choice'){
        const choice=skip.has(label)||!label?'do':label;
        answers[name]={type:'choice',choice,confidence:1,probabilities:Object.fromEntries(Object.keys(q.criteria).map(k=>[k,Number(k===choice)]))};
      }else{
        const yes=mode==='join'?!edges(parts).includes(ends[n-1]):mode==='open'?label!=='context':mode===label;
        answers[name]={type:'noul',noul:Number(yes)};
      }
    }
    return Response.json({model,answers});
  });
}

async function measure(rows, historical){
  const m={inputs:rows.length,expected:0,saved:0,falseAdds:0,misses:0,duplicates:0,extraSplits:0,mergedBoundaries:0,sourceMismatch:0,blankKinds:0,wrongKinds:0};
  for(const row of rows){
    const {text,parts,expected}=row;
    const {review,loops}=historical?row.after:await scripted(row);
    const ends=edges(parts), actual=edges(review.map(r=>text.slice(r.start,r.end)));
    m.extraSplits+=actual.filter(x=>!ends.includes(x)).length;
    m.mergedBoundaries+=ends.filter(x=>!actual.includes(x)).length;
    if(ends.some(x=>!actual.includes(x))) console.log('Merged',text);
    const found=new Set();
    let j=0;
    for(const [i,r] of review.entries()){
      if(r.reason!=='open') continue;
      const l=loops[j++], source=text.slice(r.start,r.end);
      const covered=expected.map((_,k)=>k).filter(k=>ends[k]>(actual[i-1]||0)&&(ends[k-1]||0)<actual[i]);
      const active=covered.filter(k=>!skip.has(expected[k]));
      if(!active.length) m.falseAdds++;
      if(covered.some(k=>expected[k]==='duplicate')||active.some(k=>found.has(k)))m.duplicates++;
      for(const k of active)found.add(k);
      if(!source.includes(l.rawText)||active.some(k=>!key(l.rawText).includes(key(parts[k].trim().replace(/^(?:(?:(?:oh )?and|then|plus|also|aur|phir|اور|پھر|اس کے علاوہ|(?:i )?need to|\d+[.)])\s+)+/iu,''))))){m.sourceMismatch++;console.log("Check",source,l.rawText)}
      if(!l.kind)m.blankKinds++;
      else if(active.length===1&&l.kind!==expected[active[0]])m.wrongKinds++;
    }
    assert.equal(j,loops.length);
    const count=expected.filter(x=>!skip.has(x)).length;
    m.expected+=count;m.saved+=j;m.misses+=count-found.size;
  }
  console.log(historical?'Archived responses':'Scripted judgments',m);
  if(!historical)assert.equal(m.falseAdds+m.misses+m.duplicates+m.extraSplits+m.sourceMismatch,0);
}
if(process.argv[2])await measure(JSON.parse(readFileSync(process.argv[2],'utf8')),true);
await measure([...(process.argv[2]?JSON.parse(readFileSync(process.argv[2],"utf8")):corpus),...cases],false);
