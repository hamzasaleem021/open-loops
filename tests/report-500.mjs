// Reconstructed from the November 13, 2026 PDF. 468 text inputs are
// transcribed; 32 described tests use explicit representative fixtures.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
process.env.TZ='Asia/Karachi';
const fixtures=JSON.parse(fs.readFileSync(new URL('./report-500.json',import.meta.url)));
const source=fs.readFileSync(process.argv[2] || new URL('../open-loops.html',import.meta.url),'utf8');
const section=(start,end)=>{const a=source.indexOf(start),b=source.indexOf(end,a+start.length);assert(a>=0&&b>a, start);return source.slice(a,b);};
const context=vm.createContext({Date,Intl,TextEncoder,URL,URLSearchParams,window:{crypto:globalThis.crypto},console});
vm.runInContext([
 section('  const VALID_KINDS =','  const kindMeta ='),
 'const MAX_LOOP_TEXT_LEN=500, MAX_SENT_TEXT_LEN=1000;',
 section('  function nowIso()','  // ── SCHEDULE ──'),
 section('  const LEGACY_EARLY_MIN =','  // Where a series starts'),
 section('  function parseRepeat(','  function ordinal('),
 section('  function atTime(','  function formatWake('),
 section('  const WEEKDAY_NAMES =','  // ── ASKS ──'),
 section('  const ASK_OPENERS =','  // Telling a friend.'),
 section('  const PER_UNIT =','  function downloadIcs('),
 section('  function shortText(','  // ── MASCOT ──'),
 section('  function esc(','  // ── KIND CHIP HTML'),
].join('\n'),context);
const fn=(name,...args)=>{context.args=args;return vm.runInContext(`${name}(...args)`,context)};
const d=(y,m,day,h=9,min=0)=>new Date(y,m-1,day,h,min);
const now=d(2026,11,13,10,30);
const fmt=x=>x==null?'NULL':`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')} ${String(x.getHours()).padStart(2,'0')}:${String(x.getMinutes()).padStart(2,'0')}`;
const norm=s=>String(s).replace(/\s+/g,' ').trim();
const repeat=(unit,anchor,after,wake=anchor)=>fmt(fn('nextOccurrence',{details:{repeat:unit,repeatFrom:anchor?.toISOString()},wakeAt:wake?.toISOString()},after));
const clean=s=>!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);
const cal=(title,details='')=>({uidValue:'sample',title,details,start:now,end:new Date(+now+3600000)});
const representative={
 440:()=>repeat('month',d(2026,1,31),d(2026,1,31,10)),
 441:()=>repeat('month',d(2026,1,31),d(2026,2,28,10),d(2026,2,28)),
 442:()=>repeat('month',d(2028,1,30),d(2028,1,30,10)),
 443:()=>repeat('day',d(2026,11,10),now),
 444:()=>repeat('week',d(2026,11,9),now),
 445:()=>repeat('week',d(2026,11,9),now,d(2026,11,16)),
 446:()=>repeat('day',d(2025,11,13),now),
 447:()=>repeat('month',d(2021,11,13),now),
 448:()=>repeat('day',d(2022,11,13),now),
 449:()=>repeat('day',null,now,null),
 450:()=>repeat('bad',now,now),
 451:()=>String(fn('sanitize',{rawText:'a'.repeat(600)}).rawText.length),
 452:()=>clean(fn('sanitize',{rawText:'😀'.repeat(260)}).rawText)?'clean':'broken',
 453:()=>clean(fn('sanitize',{rawText:'a'.repeat(499)+'😀'}).rawText)?'clean':'broken',
 454:()=>fn('sanitize',{rawText:'اردو '.repeat(200)}).rawText.length<=500?'<=500':'too long',
 455:()=>fn('sanitize',{rawText:'   '}).rawText===''?'(blank rejected)':'not blank', // checks stored text only; UI rejection tested separately
 456:()=>clean(fn('shortText','a'.repeat(46)+'😀xx',48))?'clean':'broken',
 457:()=>fn('shortText','line1\nline2'),
 458:()=>{const title='a'.repeat(65)+'😀'.repeat(80); const t=fn('icsText',cal(title));return clean(t)&&t.replace(/\r\n /g,'').includes('SUMMARY:'+title)?'clean':'broken'},
 459:()=>fn('icsText',cal('اردو '.repeat(50))).split('\r\n').every(l=>new TextEncoder().encode(l).length<=75)?'0 long lines':'long lines',
 460:()=>fn('icsEscape','a,b;c\nline')==='a\\,b\\;c\\nline'?'escaped':'wrong',
 461:()=>new URL(fn('googleCalendarUrl',cal('A & B #1'))).searchParams.get('text')==='A & B #1'?'kept':'lost',
 462:()=>fn('googleCalendarUrl',cal('Long','x'.repeat(3000))).length<8000?'<8000':'too long',
 463:()=>String(fn('cleanDetails',{nudges:1000}).nudges),
 464:()=>String(fn('sanitize',{wakeAt:'bad'}).wakeAt),
 465:()=>String(fn('sanitize',{kind:'bad'}).kind),
 466:()=>String(fn('sanitize',{status:'bad'}).status),
 467:()=>fn('esc','<img src=x onerror=alert(1)>')==='&lt;img src=x onerror=alert(1)&gt;'?'escaped':'wrong',
 468:()=>fn('esc','"\' onmouseover=alert(1)')==='&quot;&#39; onmouseover=alert(1)'?'escaped':'wrong',
 498:()=>repeat('week',d(2026,10,25),d(2026,10,31,10)),
 499:()=>repeat('day',d(2027,3,7),d(2027,3,8,10)),
 500:()=>repeat('month',d(2027,2,14,2,30),d(2027,2,14,10))
};
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const results=[];
for(const row of fixtures){
 let actual, err=null;
 try {
 if(row.id<=209) actual=fmt(fn('parseWhen',row.input,now)?.date);
 else if(row.id<=328){const [rawText,promptAnswer='']=row.input.split(/\s+\| note:\s*/);actual=fn('askDraft',{rawText,promptAnswer},false);}
 else if(row.id<=407){const options=fn('decisionOptions',row.input);actual=options.length?options.join(' | '):'(none)';}
 else if(row.id<=439) actual=fn('parseRepeat',row.input)||'none';
 else if(row.id>=469&&row.id<=497){const m=/^"(.*)" typed \w+ (\w+) (\d+) (\d+):(\d+)$/.exec(row.input);assert(m,row.input);actual=fmt(fn('parseWhen',m[1],d(2026,months.indexOf(m[2])+1,+m[3],+m[4],+m[5]))?.date);}
 else {if(row.id>=498)process.env.TZ='America/New_York';actual=representative[row.id]();}
 } catch(e){err=String(e);actual='ERROR';} finally {process.env.TZ='Asia/Karachi'}
 const same=norm(actual)===norm(row.expected) || (row.id>=329&&row.id<=407&&norm(actual).replace(/\s*\|\s*/g,'|')===norm(row.expected).replace(/\s*\|\s*/g,'|'));
 let outcome=same?'Pass':(['NULL','(none)','none'].includes(actual)||(row.id>=210&&row.id<=328&&!/^Hi(?:\s|,)/.test(actual)))?'Gap':'Bug';
 results.push({...row,actual,outcome,fixture:representative[row.id]?'representative':'transcribed',...(err?{error:err}:{})});
}
const totals={Pass:0,Bug:0,Gap:0};results.forEach(r=>totals[r.outcome]++);
const ranges=[[1,209],[210,328],[329,407],[408,439],[440,450],[451,457],[458,462],[463,468],[469,497],[498,500]];
console.log(totals);for(const [lo,hi] of ranges){const rows=results.filter(r=>r.id>=lo&&r.id<=hi);console.log(lo,hi, Object.fromEntries(['Pass','Bug','Gap'].map(k=>[k,rows.filter(r=>r.outcome===k).length])))}
for(const r of results.filter(r=>r.outcome!=='Pass'))console.log(`${r.id} ${r.outcome} ${r.input} | expected ${r.expected} | got ${r.actual}`);
if(process.env.REPORT_OUT)fs.writeFileSync(process.env.REPORT_OUT,JSON.stringify({totals,results},null,2));

if(process.env.REPORT_CHECK === '1') {
 const baseline=JSON.parse(fs.readFileSync(new URL('./report-500-results.json',import.meta.url)));
 assert.equal(results.length,500);
 const byId=new Map(results.map(r=>[r.id,r]));
 for(const old of baseline.results) {
  const next=byId.get(old.id);
  if(old.outcome==='Pass')assert.equal(next.outcome,'Pass',`Previously matched case ${old.id} regressed`);
  if(old.outcome==='Gap')assert.notEqual(next.outcome,'Bug',`Case ${old.id} now gives a mismatched output`);
 }
 assert(totals.Pass>=baseline.totals.Pass,'Overall replay matches declined');
 assert(totals.Bug<=baseline.totals.Bug,'Overall mismatches increased');
}
