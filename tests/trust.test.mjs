import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { short, askWho } from '../supabase/functions/push/compose.ts';
import { allowedPushEndpoint } from '../supabase/functions/push/webpush.ts';
process.env.TZ = 'Asia/Karachi';
const source = fs.readFileSync(new URL('../open-loops.html', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../open-loops-sw.js', import.meta.url), 'utf8');
const section = (start, end) => {
  const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
  assert(a !== -1 && b > a, `Missing source section: ${start}`);
  return source.slice(a,b);
};
// Execute the actual inline functions, not separate reimplementations.
const context = vm.createContext({Date, Intl, TextEncoder, URL, URLSearchParams, window:{crypto:globalThis.crypto}, console});
vm.runInContext([
  section('  const VALID_KINDS =','  const kindMeta ='),
  'const MAX_LOOP_TEXT_LEN=500, MAX_SENT_TEXT_LEN=1000;',
  section('  function nowIso()', '  // ── SCHEDULE ──'),
  section('  const LEGACY_EARLY_MIN =','  // Where a series starts'),
  section('  function parseRepeat(', '  function ordinal('),
  section('  function atTime(', '  function formatWake('),
  section('  const WEEKDAY_NAMES =', '  // ── ASKS ──'),
  section('  const ASK_OPENERS =', '  // Telling a friend.'),
  section('  const PER_UNIT =', '  function downloadIcs('),
  section('  function shortText(', '  // ── MASCOT ──'),
  section('  function esc(', '  // ── KIND CHIP HTML'),
  section('    function isRetryableError(', '    function moveToDeadQueue('),
].join('\n'),context);
const fn=(name,...args)=>{context.args=args;return vm.runInContext(`${name}(...args)`,context);};
const plain=x=>JSON.parse(JSON.stringify(x));
const now=new Date(2026,10,13,10,30);
vm.runInContext(section('  function captureKind(ov)', '  function captureKindLabel(') +
  section('  function captureWhen(ov)', '  function captureWhenHtml('),context);
for (const phrase of ['in 15 minutes','in 2 hours','in 2 days']) {
  test('Capture holds the accepted time '+phrase,()=>{
    const sheet={rawText:'Follow up '+phrase};
    const shown=fn('captureWhen',sheet);
    sheet.wakeFor=shown.toISOString();
    assert.equal(fn('captureWhen',sheet),shown);
    assert.equal(fn('captureWakeOn',sheet),true);
    sheet.rawText='Follow up tomorrow at 4pm';
    assert.equal(fn('captureWakeOn',sheet),false);
    sheet.kind='schedule';
    assert.equal(fn('captureWhen',sheet),null);
  });
}
test('The offline worker pins the same SDK and integrity as the app',()=>{
  const [,url,integrity]=source.match(/<script src="(https:[^"]+supabase\.js)"\s+integrity="([^"]+)"/);
  assert.ok(sw.includes("const SDK_URL = '"+url+"'"));
  assert.ok(sw.includes("const SDK_INTEGRITY = '"+integrity+"'"));
});
test('A landing page cannot swallow a notification or receive a loop link',async()=>{
  const scope='https://openloops.example/';
  const windows=[{url:scope,focused:true,visibilityState:'visible',focus:()=>assert.fail('landing page')}];
  const opened=[];
  const c=vm.createContext({URL,self:{registration:{scope},navigator:{userAgent:'Chrome'},addEventListener(){},
    clients:{matchAll:async()=>windows,openWindow:async url=>opened.push(url)}}});
  vm.runInContext(sw,c);
  assert.equal(await vm.runInContext('focusedWindow()',c),null);
  await vm.runInContext("openApp('./open-loops.html?loop=a')",c);
  assert.deepEqual(opened,[scope+'open-loops.html?loop=a']);
  windows.push({url:scope+'open-loops.html?loop=b',focus:async()=>{},postMessage:m=>opened.push(m.url)});
  await vm.runInContext("openApp('./open-loops.html?loop=c')",c);
  assert.equal(opened.at(-1),scope+'open-loops.html?loop=c');
});
const fmt=x=>x===null?null:`${x.date.getFullYear()}-${String(x.date.getMonth()+1).padStart(2,'0')}-${String(x.date.getDate()).padStart(2,'0')} ${String(x.date.getHours()).padStart(2,'0')}:${String(x.date.getMinutes()).padStart(2,'0')}`;
const dateCases = [
 ['call the bank friday','2026-11-20 09:00'],['call the bank monday','2026-11-16 09:00'],['dentist tuesday','2026-11-17 09:00'],['submit expense report by wednesday','2026-11-18 09:00'],['team lunch thursday 1pm','2026-11-19 13:00'],['pay rent on saturday','2026-11-14 09:00'],['groceries sunday','2026-11-15 09:00'],['Call Ammi Sunday evening','2026-11-15 18:00'],['gym tues 7am','2026-11-17 07:00'],['weds: finish slides','2026-11-18 09:00'],['Friday 4:30pm pick up kids','2026-11-13 16:30'],['buy sun cream',null],['sat down with the team notes',null],['wed photos to print',null],['mon cheri chocolates for Ayesha',null],['Sunday school fees',null],['monday.com trial expires',null],['Fri-yay playlist',null],['call mom today 5pm','2026-11-13 17:00'],['call dad tonight','2026-11-13 20:00'],['email landlord tomorrow','2026-11-14 09:00'],['tomorrow 7:30am flight check-in','2026-11-14 07:30'],['tomorrow night packing','2026-11-14 20:00'],['tomorrow midnight deploy','2026-11-15 00:00'],['day after tomorrow call bank','2026-11-15 09:00'],['in an hour check the oven','2026-11-13 11:30'],['in 3 hours take medicine','2026-11-13 13:30'],['in 2 days follow up','2026-11-15 10:30'],['next week plan Q1','2026-11-16 09:00'],['end of month file taxes','2026-11-30 09:00'],['this weekend fix the bike','2026-11-14 09:00'],['EOD send the numbers','2026-11-13 17:00'],['Dec 5 pay credit card','2026-12-05 09:00'],['5th December pay credit card','2026-12-05 09:00'],['December 5th at 3pm visa interview','2026-12-05 15:00'],['31 Feb nonsense',null],['29 Feb 2028 leap check','2028-02-29 09:00'],['29 Feb 2027 leap check',null],['2026-12-01 server renewal','2026-12-01 09:00'],['2026-02-30 server renewal',null],['12/12 wedding',null],['3pm call with investor','2026-11-13 15:00'],['14:00 sync','2026-11-13 14:00'],['23:59 submit','2026-11-13 23:59'],['12am backup','2026-11-14 00:00'],['25:00 typo',null],['9:75 typo',null],['pay $15.00 for netflix',null],['Rs 12.50 parking fine',null],['inflation 12.50% check',null],['v2.30 release notes',null],['iOS 17.10 update phone',null],['Room 12.30 at office',null],['Python 3.12 upgrade',null],['John 3:16 verse for card',null],['scale 1:50 drawing',null],['call at 4:30',null],['tomorrow at 2',null],['meet at 5',null],['tonight 7','2026-11-13 19:00'],['tonight at 9','2026-11-13 21:00'],['Tomorrow at 3 in the afternoon','2026-11-14 15:00'],['Black Friday deals for the TV',null],['Good Friday service',null],['Sunday roast recipe',null],['Today show interview prep',null],['Saturday Night Live sketch',null],['watch Wednesday season 2',null],['morning pages',null],['good morning text to Mahnoor',null],['moved meeting from Monday to Wednesday',null],['not tomorrow, Thursday',null],['between 2 and 4pm delivery',null],['weekdays 8am standup',null],['13pm typo',null],['kal bank jana hai',null],['📞 dentist tomorrow 🦷','2026-11-14 09:00'],['Sunday 06:05','2026-11-15 06:05'],['sunday at 18:00','2026-11-15 18:00']
];
for(const [input,expected] of dateCases)test(`Date: ${input}`,()=>assert.equal(fmt(fn('parseWhen',input,now)),expected));
for(const [input,expected] of [['every month credit card bill','month'],['monthly rent','month'],['every Monday meeting','week'],['every Tuesday meeting','week'],['every Thursday meeting','week'],['every Thurs meeting','week'],['every day walk','day'],['each month','month'],['weekly sync','week'],['every morning','day'],['every 2 weeks',''],['every other day',''],['weekdays',''],['The Daily Show',''],['Weekly Planet podcast',''],['every monkey','']])test(`Repeat: ${input}`,()=>assert.equal(fn('parseRepeat',input),expected));
for(const [input,expected] of [['Ask Sara if she wants lunch','Hi Sara, do you want lunch?'],['Ask Imran if he knows a good plumber','Hi Imran, do you know a good plumber?'],['Ask Hina if she has the keys','Hi Hina, do you have the keys?'],['Ask Usman whether the invoice is paid','Hi Usman, is the invoice paid?'],['Ask Ali for a favour','Hi Ali, could you do me a favour?'],['Ask Ali for advice','Hi Ali, could you give me advice?'],['Ask Ali for help with the move','Hi Ali, could you help me with the move?'],['Ask Ali for the PTCL deck','Hi Ali, could you send me the PTCL deck?'],['Ask my manager for a raise','Hi, could you give me a raise?'],['Ask the landlord to fix the geyser','Hi, could you fix the geyser?'],['Ask Sam to review my PR','Hi Sam, could you review my PR?'],['Ask Sam if he can review my PR','Hi Sam, can you review my PR?'],['Sana: can she send it to her by noon?','Hi Sana, can you send it to her by noon?'],['Ahsan: can he give it to him?','Hi Ahsan, can you give it to him?'],['Ask Muhammad Ali Khan for the deck','Hi Muhammad Ali Khan, could you send me the deck?'],['Re: Ali — send deck','Hi Ali, send deck'],['Ask Ayesha to send her CV','Hi Ayesha, could you send her CV?']])test(`Ask: ${input}`,()=>assert.equal(fn('askDraft',{rawText:input,promptAnswer:''},false),expected));
for(const [input,expected] of [['UI/UX',[]],['CI/CD setup',[]],['24/7 support plan',[]],['and/or',[]],['n/a',[]],['iPhone vs. Pixel',['iPhone','Pixel']],['Uber or Careem decide by tomorrow',['Uber','Careem']],['Air 15 or X1',['Air 15','X1']],['Karachi / Multan',['Karachi','Multan']]])test(`Decide: ${input}`,()=>assert.deepEqual(plain(fn('decisionOptions',input)),expected));
for(const [label,input,max,expected] of [['emoji edge','x'.repeat(499)+'😀',500,'x'.repeat(499)],['complete emoji','x'.repeat(498)+'😀',500,'x'.repeat(498)+'😀'],['broken surrogate','a\ud83d',500,'a�'],['null byte','a\u0000b',500,'a�b'],['family glyph','x'.repeat(497)+'👨‍👩‍👧‍👦',500,'x'.repeat(497)],['Urdu','السلام علیکم',500,'السلام علیکم']])test(`Unicode: ${label}`,()=>assert.equal(fn('truncateText',input,max),expected));
test('Unicode: 1000-unit sent text preserved',()=>assert.equal(fn('cleanDetails',{sentAt:'2026-11-13T12:00:00Z',sentText:'a'.repeat(998)+'😀'}).sentText.length,1000));
test('Unicode: invalid text in stored loop repaired',()=>assert.equal(fn('sanitize',{id:'x',rawText:'bad\ud800',kind:'do',status:'active'}).rawText,'bad�'));
test('Unicode: toast truncation',()=>assert.equal(fn('shortText','x'.repeat(46)+'😀zz',48),'x'.repeat(46)+'…'));
test('Unicode: push truncation',()=>assert.equal(short('x'.repeat(46)+'😀zz',48),'x'.repeat(46)+'…'));
for(const [code,expected] of [['PGRST102',false],['22021',false],['22P02',false],['PGRST301',true],['PGRST000',true],['08006',true],['40001',true],['23514',false],['',true]])test(`Retry: ${code||'network error'}`,()=>assert.equal(fn('isRetryableError',{code}),expected));
test('Recurrence: Jan 31 clamps in February and returns in March',()=>{const a=new Date(2027,0,31,15);assert.equal(fn('repeatNth',a,'month',1).getDate(),28);assert.equal(fn('repeatNth',a,'month',2).getDate(),31);});
test('Recurrence: leap-year February',()=>assert.equal(fn('repeatNth',new Date(2028,0,31,15),'month',1).getDate(),29));
test('HTML is escaped',()=>assert.equal(fn('esc','<img onerror="x">'),'&lt;img onerror=&quot;x&quot;&gt;'));
for(const [url,expected] of [['https://fcm.googleapis.com/fcm/send/a',true],['https://updates.push.services.mozilla.com/wpush/v2/a',true],['https://web.push.apple.com/a',true],['https://abc.notify.windows.com/a',true],['https://fcm.googleapis.com.evil.example/a',false],['https://127.0.0.1/a',false],['http://fcm.googleapis.com/a',false],['https://user@fcm.googleapis.com/a',false],['https://fcm.googleapis.com:8080/a',false]])test(`Push endpoint: ${url}`,()=>assert.equal(allowedPushEndpoint(url),expected));
// Two independent JS contexts, shared localStorage: no whole-array overwrite.
function makeStorage(){const s={};Object.defineProperties(s,{getItem:{value:k=>Object.hasOwn(s,k)?s[k]:null},setItem:{value:(k,v)=>{s[k]=String(v)}},removeItem:{value:k=>{delete s[k]}}});return s;}
function queueContext(storage,owner='a'){
 const c=vm.createContext({localStorage:storage,console,Date,Math,JSON,Map,Set,currentUser:{id:owner},navigator:{onLine:true},uid:()=>crypto.randomUUID(),noteStorageFull:()=>{},setSyncStatus:()=>{},hideSyncErrorBanner:()=>{},showSyncErrorBanner:()=>{},OFFLINE_QUEUE_KEY_BASE:'queue',deadQueueDirty:false,memoryOps:new Map(),memoryRemoved:new Set(),lastOpTime:0});
 vm.runInContext(`function queueKey(){return 'queue:'+currentUser.id} function deadQueueKey(){return 'dead:'+currentUser.id}\n${section('    const OP_PREFIX =','    // ── Map between local loop shape')}\n${section('    function moveToDeadQueue(', '    async function processQueue(')}`,c);return c;
}
const qrun=(c,s)=>vm.runInContext(s,c);
test('Queue: two tabs enqueue independently and remove only their own op',()=>{const storage=makeStorage(),a=queueContext(storage),b=queueContext(storage);qrun(a,"enqueue({op:'update',id:'1',payload:{rawText:'first'},ts:1})");qrun(b,"enqueue({op:'update',id:'1',payload:{rawText:'second'},ts:2})");assert.equal(qrun(a,'loadQueue().length'),2);qrun(a,'removeQueue(loadQueue()[0])');assert.equal(qrun(b,'loadQueue()[0].payload.rawText'),'second');});
test('Queue: legacy v30 migration keeps operations and removes old key',()=>{const storage=makeStorage();storage.setItem('queue:a',JSON.stringify([{op:'create',id:'1',ts:1,payload:{id:'1'}},{op:'update',id:'1',ts:2,payload:{rawText:'x'}}]));const a=queueContext(storage);assert.equal(qrun(a,'loadQueue().length'),2);assert.equal(storage.getItem('queue:a'),null);assert.equal(qrun(a,'loadQueue().length'),2);});
test('Queue: account scoping',()=>{const storage=makeStorage(),a=queueContext(storage),b=queueContext(storage,'b');qrun(a,"enqueue({op:'delete',id:'1',ts:1})");assert.equal(qrun(b,'loadQueue().length'),0);});
test('Queue: rejected operation is durable before removal',()=>{const storage=makeStorage(),a=queueContext(storage);qrun(a,"enqueue({op:'create',id:'1',ts:1,payload:{id:'1'}})");assert(qrun(a,"moveToDeadQueue(loadQueue()[0],{message:'bad'})"));qrun(a,'removeQueue(loadQueue()[0])');assert.equal(qrun(a,'keptDeadQueue().length'),1);assert.equal(qrun(a,'requeueDead()'),1);assert.equal(qrun(a,'loadQueue().length'),1);});
// Test the actual service-worker fetch handler with simulated network/cache.
function worker(){const handlers={}, calls=[];const c=vm.createContext({URL,Request,Response,Headers,location:{origin:'https://openloops.example'},self:{navigator:{userAgent:'Chrome'},addEventListener:(n,fn)=>handlers[n]=fn},caches:{open:async()=>{calls.push('cache');return {match:async()=>null,put:async()=>{}}}},fetch:async()=>{calls.push('network');return new Response('OK')},console});vm.runInContext(sw,c);return {handlers,calls};}
for(const url of ['https://project.supabase.co/rest/v1/loops','https://project.supabase.co/auth/v1/user','https://supabase.co.evil.example/api','https://openloops.example/private.json'])test(`SW network only: ${url}`,async()=>{const w=worker();let promise;w.handlers.fetch({request:new Request(url),respondWith:p=>promise=p});await promise;assert.deepEqual(w.calls,['network']);});
test('SW authenticated request never reaches cache',async()=>{const w=worker();let promise;w.handlers.fetch({request:new Request('https://cdn.jsdelivr.net/a',{headers:{Authorization:'Bearer test'}}),respondWith:p=>promise=p});await promise;assert.deepEqual(w.calls,['network']);});
test('App and service-worker syntax',()=>{for(const m of source.matchAll(/<script(?:\s[^>]*?)?>([\s\S]*?)<\/script>/g))if(m[1].trim())new vm.Script(m[1]);new vm.Script(sw);});
for (const input of ['Re: Ali — send deck','10:30 Ali send deck','Ask the landlord to fix the geyser','Ask Muhammad Ali Khan for the deck','Sana: can she send it to her by noon?']) test(`Ask recipient consistency: ${input}`,()=>assert.equal(askWho('',input),fn('askOf',{rawText:input,promptAnswer:''}).who));
function pullContext(rows,failAt=Infinity,swapAt=Infinity){
 let calls=0;const c=vm.createContext({Date,console:{error:()=>{}},currentUser:{id:'a'},data:{loops:[{id:'cached',status:'active'}],lastLoopId:'cached'},view:{activeTab:'now'},bootState:'cached',pulling:false,navigator:{onLine:true},setSyncStatus:()=>{},setBoot:()=>{},save:()=>{},renderMain:()=>{},settleSyncStatus:()=>{},showSyncErrorBanner:()=>{},loadQueue:()=>[],processQueue:()=>{},rowToLoop:r=>r,keepLocalNewFields:r=>r,applyPendingQueueOverlay:r=>r});
 c.db={from:()=>{let cursor='';const q={select:()=>q,is:()=>q,eq:()=>q,order:()=>q,limit:()=>q,gt:(_,id)=>{cursor=id;return q},then:(resolve)=>{calls++;if(calls===swapAt)c.currentUser={id:'b'};resolve(calls===failAt?{error:new Error('network')}:{data:rows.filter(r=>r.id>cursor).slice(0,100),error:null})}};return q;}};
 vm.runInContext(section('    async function pullAll()', '    // ── Realtime:'),c);return c;
}
const archive=Array.from({length:2305},(_,i)=>({id:`id-${String(i).padStart(5,'0')}`,position:i,status:'released'}));
test('Pull: retrieves 2305 rows even when API returns only 100 per page',async()=>{const c=pullContext(archive);await vm.runInContext('pullAll()',c);assert.equal(c.data.loops.length,2305);assert.equal(c.data.loops[0].position,2304);});
test('Pull: mid-pagination failure retains the prior complete cache',async()=>{const c=pullContext(archive,3);await vm.runInContext('pullAll()',c);assert.equal(c.data.loops[0].id,'cached');assert.equal(c.data.loops.length,1);});
test('Pull: account switch does not publish old account rows',async()=>{const c=pullContext(archive,Infinity,2);await vm.runInContext('pullAll()',c);assert.equal(c.data.loops[0].id,'cached');});

// Further release verification, added after the 500-case replay.
test('Calendar folding: all emoji offsets round-trip without lone surrogates',()=>{
 for(let offset=0;offset<76;offset++){
  const line='SUMMARY:'+'x'.repeat(offset)+'😀'.repeat(90)+'اردو';
  const folded=fn('icsFold',line);
  assert.equal(folded.replace(/\r\n /g,''),line);
  assert.equal(folded.toWellFormed(),folded);
  assert(folded.split('\r\n').every(l=>new TextEncoder().encode(l).length<=75));
 }
});
for(const [input,expected] of [['29 Feb','2028-02-29 09:00'],['on the 15th pay salary','2026-11-15 09:00'],['due 1st','2026-12-01 09:00']])test(`Date: ${input}`,()=>assert.equal(fmt(fn('parseWhen',input,now)),expected));
test('Date: impossible explicit leap day is rejected',()=>assert.equal(fn('parseWhen','29 Feb 2027',now),null));
test('Decide: and/or is not a choice',()=>assert.deepEqual(plain(fn('decisionOptions','and/or clause in contract')),[]));
test('Decide: trailing or is removed',()=>assert.deepEqual(plain(fn('decisionOptions','tea or coffee or')),['tea','coffee']));
test('Ask: retain names in note fallback',()=>assert.equal(fn('askDraft',{rawText:'Bilal needs to sign',promptAnswer:'Ali'},false),'Hi Ali, Bilal needs to sign'));
test('Ask: labeled notes match the worker recipient',()=>assert.equal(askWho('Note: ask Ali for deck','Deck'),fn('askOf',{rawText:'Deck',promptAnswer:'Note: ask Ali for deck'}).who));
test('Ask: role note retains actual task',()=>assert.equal(fn('askDraft',{rawText:'Visa docs',promptAnswer:'the agent'},false),'Hi, Visa docs'));
