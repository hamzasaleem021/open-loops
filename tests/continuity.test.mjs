// Run the same sync contract against the PWA and the mobile build.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const root = new URL('../',import.meta.url)
const mobile = fs.existsSync(new URL('src/core/loops.js',root))
const core = mobile ? await import(new URL('src/core/loops.js',root)) : {}
const source = fs.readFileSync(new URL(mobile?'src/app.js':'open-loops.html',root),'utf8')
function block(start,end) {
  const a = source.indexOf(start), b = source.indexOf(end,a+1)
  assert(a >= 0 && b > a, start)
  return source.slice(a,b)
}
const shared = mobile ? '' : [
  block('  const VALID_KINDS =','  const kindMeta ='),
  'const MAX_LOOP_TEXT_LEN=500, MAX_SENT_TEXT_LEN=1000;',
  block('  function nowIso()','  // ── SCHEDULE ──'),
  block('  const LEGACY_EARLY_MIN =','  // Where a series starts'),
].join('\n')
const plain = value=>JSON.parse(JSON.stringify(value))
const event = i=>({id:'e-'+i,at:new Date(1700000000000+i).toISOString(),label:'Progress',text:'Update '+i})
const history = {events:[event(2),event(1)],backup:{text:'Call Metro',cutoff:null}}
function setup() {
  const row = {id:'ride',user_id:'a',kind:'ask',status:'waiting',raw_text:'Saturday ride',
    prompt_answer:'Bilal',details:{sentAt:event(0).at,sentText:'Are you available?'},wake_at:event(4).at,
    updated_at:'2026-12-28T11:28:42.482119+00:00',deleted_at:null,continuity:{events:[event(1)]}}
  const pending=[],messages=[],writes=[], snapshots=new Map()
  const context = vm.createContext({
    ...core, console:{warn(){}},window:{crypto:globalThis.crypto},currentUser:{id:'a'},pulling:true,
    data:{loops:[]},loadQueue:()=>pending,keptDeadQueue:()=>[],enqueue:e=>pending.push(e),
    markEcho(){},save(){snapshots.set('loops:a',JSON.stringify(context.data))},
    scopedKey:(base,owner)=>base+':'+owner, STORAGE_KEY_BASE:'loops',
    localStorage:{getItem:key=>snapshots.get(key)},toast:m=>messages.push(m),getLoop:id=>context.data.loops.find(l=>l.id===id),
    db:{from(table) {
      assert.equal(table,'loops')
      const filters={}
      let values
      return {
        select(){return this},eq(k,v){filters[k]=v;return this},is(k,v){filters[k]=v;return this},
        update(v){values=plain(v);return this},
        async maybeSingle() {
          assert.equal(filters.id,row.id)
          assert.equal(filters.deleted_at,null)
          if (values) {
            context.beforeWrite?.()
            if (!Object.entries(filters).every(([k,v])=>row[k]===v)) return {data:null}
            writes.push({values,filters})
            Object.assign(row,values)
            return {data:{id:row.id}}
          }
          context.beforeRead?.()
          return {data:row.deleted_at?null:plain(row)}
        }
      }
    }}
  })
  vm.runInContext([shared,block('    function loopToRow(', '    async function netDelete('),
    block('    function gone(', '    function isRetryableError('),
    block('    function applyPendingQueueOverlay(', '    // ── ')].join('\n'),context)
  const local=context.rowToLoop(row)
  const patch = {continuity:history,continuityBase:'e-1',continuityReviewed:context.continuityReview(local),status:'active'}
  local.continuity=history
  context.data.loops=[local]
  return {c:context,row,patch,local,pending,messages,writes}
}
test('Confirmed history has bounded, typed facts only, newest first',()=>{
  const {c}=setup()
  const events = Array.from({length:42},(_,i)=>event(i))
  events.push(event(41),null,{...event(50),at:'not a date'},{...event(60),id:{}})
  events[40].label='x'.repeat(500)
  events[40].text='😃'.repeat(700)
  const result = c.cleanContinuity({events,backup:{text:'b'.repeat(800),cutoff:'no'},probability:1})
  assert.equal(result.events.length,30)
  assert.equal(result.events[0].id,'e-41')
  assert.equal(result.events[1].label.length,80)
  assert.equal(result.events[1].text.length,1000)
  assert.equal(result.backup.text.length,500)
  assert.equal(result.backup.cutoff,null)
  assert(!('probability' in result))
  assert.deepEqual(plain(c.cleanContinuity(null)),{events:[]})
})
test('History and active state update together with exact server revision and retry once',async()=>{
  const {c,row,patch,writes}=setup()
  row.position=17
  await c.netUpdate('ride',patch)
  assert.equal(writes[0].filters.updated_at,row.updated_at)
  assert.deepEqual(writes[0].values,{continuity:history,status:'active'})
  assert.equal(row.details.sentText,'Are you available?')
  await c.netUpdate('ride',patch)
  assert.equal(writes.length,1)
})
for (const conflict of ['new event','note changed','deleted','concurrent write']) {
  test('Guarded update retains conflict on '+conflict,async()=>{
    const {c,row,patch,writes}=setup()
    if (conflict==='new event') row.continuity={events:[event(3)]}
    if (conflict==='note changed') row.prompt_answer='Another provider'
    if (conflict==='deleted') row.deleted_at=event(1).at
    if (conflict==='concurrent write') c.beforeWrite=()=>row.updated_at=event(5).at
    await assert.rejects(c.netUpdate('ride',patch),e=>e.permanent===true)
    assert.equal(writes.length,0)
  })
}
test('Account switch during preflight abandons update',async()=>{
  const {c,patch,writes}=setup()
  c.beforeRead=()=>c.currentUser={id:'b'}
  await c.netUpdate('ride',patch)
  assert.equal(writes.length,0)
})
test('Old schema retains local history across pulls and realtime, then promotes it on upgrade',async()=>{
  const {c,row,patch,local,pending,messages,writes}=setup()
  delete row.continuity
  await c.netUpdate('ride',patch)
  assert.deepEqual(writes[0].values,{status:'active'})
  assert.match(messages[0],/this device/)
  const fresh=c.rowToLoop(row)
  c.retainContinuity(fresh,row,local)
  assert.deepEqual(plain(fresh.continuity),history)
  const [pulled]=c.keepLocalNewFields([c.rowToLoop(row)],[row])
  assert.equal(pulled.continuityLocal,true)
  assert.deepEqual(plain(c.sanitize(pulled).continuity),history)
  row.continuity={}
  c.keepLocalNewFields([c.rowToLoop(row)],[row])
  assert.equal(pending.length,1)
  await c.netUpdate('ride',pending[0].payload)
  assert.deepEqual(row.continuity,history)
  assert(!local.continuityLocal)
})
test('Pending update overlay retains events and ignores other accounts',()=>{
  const {c,row,patch,pending}=setup()
  pending.push({id:'ride',op:'update',ownerUserId:'a',payload:patch},
    {id:'ride',op:'update',ownerUserId:'b',payload:{continuity:{events:[event(7)]}}})
  const [local]=c.applyPendingQueueOverlay([c.rowToLoop(row)])
  assert.deepEqual(plain(local.continuity),history)
  assert.equal(local.status,'active')
  assert(!('continuityBase' in local))
})
test('No silent acknowledgement if a local-only snapshot cannot be persisted',async()=>{
  const {c,row,patch}=setup()
  delete row.continuity
  c.save=()=>{}
  await assert.rejects(c.netUpdate('ride',patch),e=>e.permanent===true)
})
test('Routine edits never replace continuity or send guard metadata',async()=>{
  const {c,writes}=setup()
  c.beforeRead=()=>assert.fail('unexpected preflight')
  await c.netUpdate('ride',{position:43})
  assert.deepEqual(writes[0].values,{position:43})
})
test('Two queued history updates replay after an automatic wake and reorder',async()=>{
  const {c,row,patch,writes}=setup()
  await c.netUpdate('ride',{status:'active',position:9})
  await c.netUpdate('ride',patch)
  const next={continuityReviewed:c.continuityReview(c.rowToLoop(row)),continuityBase:'e-2',
    continuity:{events:[event(3),event(2),event(1)]}}
  await c.netUpdate('ride',{position:4})
  await c.netUpdate('ride',next)
  assert.equal(writes.length,4)
  assert.deepEqual(row.continuity,next.continuity)
})
test('A different wake time or early activation is a genuine conflict',async()=>{
  const {c,row,patch,writes}=setup()
  row.wake_at='2099-04-15T11:00:00Z'
  patch.continuityReviewed=c.continuityReview(c.rowToLoop(row))
  row.status='active'
  await assert.rejects(c.netUpdate('ride',patch),e=>e.permanent===true)
  assert.equal(writes.length,0)
})
test('New backup preserves sent facts and only the aggregate changes',async()=>{
  const {c,row,patch}=setup()
  delete patch.status
  const prior={...row}
  await c.netUpdate('ride',patch)
  assert.deepEqual(row,{...prior,continuity:history})
})
test('Seed and new column leave historical data intact on conflict',()=>{
  const sql=fs.readFileSync(new URL('open-loops-supabase.sql',root),'utf8')
  assert(sql.includes("alter table public.loops add column if not exists continuity jsonb not null default '{}'::jsonb;"))
  const seed=sql.split('function public.batch_upsert_loops(p_loops jsonb)')[1].split('on conflict (id) do update')
  assert(seed[0].includes("item->'continuity'"))
  assert(!seed[1].split('end loop;')[0].includes('continuity'))
})

function conflictFixture() {
  const setupResult=setup()
  const {c,row,patch,local}=setupResult
  const store={}
  Object.defineProperties(store,{
    getItem:{value:k=>store[k]??null},
    setItem:{value:(k,v)=>{if(c.failKey?.(k))throw Error('Storage full'); store[k]=String(v)}},
    removeItem:{value:k=>{delete store[k]}}
  })
  Object.assign(c,{pulling:false,draining:false,navigator:{onLine:true},localStorage:store,
    processQueue(){},noteStorageFull(){},renderMain(){},topPosition:()=>99,setSyncStatus(){},
    queueKey:()=> 'queue:'+c.currentUser.id,deadQueueKey:()=> 'dead:'+c.currentUser.id,
    OFFLINE_QUEUE_KEY_BASE:'queue',deadQueueDirty:false,memoryOps:new Map(),memoryRemoved:new Set(),
    lastOpTime:0,crypto:globalThis.crypto})
  vm.runInContext([
    block('    const OP_PREFIX =','    // ── Map between local loop shape'),
    block('    function moveToDeadQueue(', '    async function processQueue('),
    block('    function historyReview(', '    // ── Realtime:'),
  ].join('\n'),c)
  c.enqueue({op:'update',id:'ride',payload:patch})
  const [rejected]=c.loadQueue()
  assert(c.moveToDeadQueue(rejected,c.historyConflict()))
  c.removeQueue(rejected)
  c.enqueue({op:'update',id:'ride',payload:{promptAnswer:'Call Metro',details:{...local.details,steps:4}}})
  c.enqueue({op:'update',id:'other',payload:{rawText:'Unrelated'}})
  row.raw_text='Server title'
  row.continuity={events:[event(9)]}
  const [conflict]=c.historyConflicts()
  assert.equal(conflict.title,'Saturday ride')
  return {...setupResult,conflict}
}
test('The new client drains older operations in order without exposing new writes to an old tab',()=>{
  const {c}=conflictFixture()
  const old={op:'update',id:'older',payload:{rawText:'Older edit'},opId:'v32',ownerUserId:'a',ts:1}
  c.localStorage.setItem('queue_op:v32:a',JSON.stringify(old))
  const active=c.loadQueue()
  assert.equal(active.length,3)
  assert.equal(active[0].id,'older')
  assert(active.slice(1).every(item=>c.opKey(item).startsWith('queue_v33:')))
  c.removeQueue(active[0])
  assert.equal(c.localStorage.getItem('queue_op:v32:a'),null)
  assert.equal(c.loadQueue().length,2)
})
for (const deleted of [true,false]) {
  test('Fork local history and restore a '+(deleted?'deleted':'changed')+' server original',async()=>{
    const {c,row,conflict,writes}=conflictFixture()
    if(deleted) row.deleted_at=event(3).at
    const result=await c.resolveHistoryConflict('ride',conflict.token)
    assert.equal(result.ok,true)
    assert.equal(c.historyConflicts().length,0)
    assert.equal(c.loadQueue().length,2)
    assert(c.loadQueue().some(e=>e.id==='other'))
    const copy=c.getLoop(result.copyId)
    assert.equal(copy.status,'inbox')
    assert.equal(copy.wakeAt,null)
    assert.equal(copy.promptAnswer,'Call Metro')
    assert.equal(copy.details.steps,4)
    assert.equal(copy.details.sentText,row.details.sentText)
    assert.equal(copy.rawText,'Local copy · Saturday ride')
    assert.deepEqual(plain(copy.continuity),history)
    assert.deepEqual(plain(c.loadQueue().find(e=>e.op==='create').payload),plain(copy))
    if (deleted) assert(!c.getLoop('ride'))
    else assert.equal(c.getLoop('ride').rawText,'Server title')
    assert.equal(writes.length,0)
    assert.equal((await c.resolveHistoryConflict('ride',conflict.token)).ok,false)
  })
}
for(const cause of ['account','edit','fork storage','rejection storage','offline']) {
  test('Recovery keeps original queue intact on '+cause,async()=>{
    const {c,conflict}=conflictFixture()
    const owner=c.currentUser
    if(cause==='account') c.beforeRead=()=>c.currentUser={id:'other'}
    if(cause==='edit') c.beforeRead=()=>c.enqueue({op:'update',id:'ride',payload:{rawText:'New title'}})
    if(cause==='fork storage') c.failKey=()=>true
    if(cause==='rejection storage') c.failKey=k=>k==='dead:a'
    if(cause==='offline') c.navigator.onLine=false
    const result=await c.resolveHistoryConflict('ride',conflict.token)
    c.currentUser=owner
    assert.equal(result.ok,false)
    assert.equal(c.historyConflicts().length,1)
    assert.equal(c.loadQueue().length,cause==='edit'?3:2)
    assert(c.loadQueue().every(e=>e.op==='update'))
    assert.equal(c.data.loops.length,1)
  })
}
