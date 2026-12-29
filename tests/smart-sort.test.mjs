import assert from 'node:assert/strict'
import {test} from 'node:test'
import fs from 'node:fs'
import vm from 'node:vm'

const root = new URL('../',import.meta.url)
const modulePath = fs.existsSync(new URL('src/app.js',root)) ? 'src/continuity.js' : 'continuity.js'
const source = fs.readFileSync(new URL(modulePath, root),'utf8')

function setup(count) {
  const context = vm.createContext({navigator:{onLine:true}, AbortController})
  vm.runInContext(source,context)
  const loops = Array.from({length:count}, (_,i) => ({
    id:String(i), rawText:'Task '+i, promptAnswer:'Private note', status:'inbox', kind:null
  }))
  const calls = [], messages = []
  const validKinds = new Set(['do','ask','decide','schedule','let_go'])
  let event = 0
  const h = {
    view:{activeTab:'inbox'}, account:()=> 'a', getLoop:id=>loops.find(l=>l.id===id), loops:()=>loops,
    validKinds, kindMeta:Object.fromEntries([...validKinds,'inbox'].map(k=>[k,{label:k}])),
    review:l=>JSON.stringify([l.rawText,l.promptAnswer,l.kind,l.status,l.wakeAt,l.details]),
    clean:v=>v, uid:()=>String(++event), renderMain(){},
    toast:(message,options)=>messages.push({message,options}),
    async request(body,signal) {
      calls.push(structuredClone(body))
      return h.reply(body.titles,signal)
    },
    reply:titles=>({kinds:titles.map(()=>'do')}),
    saveKinds(changes) {
      for (const {id,patch} of changes) {
        assert.deepEqual(Object.keys(patch).sort(),['continuity','continuityBase','continuityReviewed','kind'])
        Object.assign(h.getLoop(id),{kind:patch.kind,continuity:patch.continuity})
      }
    }
  }
  const api = context.OLContinuity.create(h)
  return {sort:()=>api.handle('ct-classify',{}),api,h,loops,calls,messages,context}
}

test('one click groups every eligible title, with no other loop data, and Undo protects later edits',async()=>{
  const {sort,loops,calls,messages,h} = setup(19)
  loops[3].kind = 'ask'
  loops[4].status = 'active'
  loops[8].status = 'waiting'
  loops[12].status = 'released'
  loops[18].kind = 'let_go'
  const eligible = loops.filter(l=>!l.kind && l.status==='inbox')
  const untouched = structuredClone(loops.filter(l=>!eligible.includes(l)))
  h.reply = titles=>({kinds:titles.map(t=>t==='Task 2'?null:'schedule')})
  await sort()
  assert.deepEqual(calls, [eligible.slice(0,8),eligible.slice(8)].map(group=>({
    reviewed:true, titles:group.map(l=>l.rawText)
  })))
  assert.deepEqual(loops.filter(l=>!eligible.includes(l)),untouched)
  assert.equal(loops[2].kind,null)
  assert(eligible.every(l=>l.status==='inbox' && (l.id==='2' || l.kind==='schedule')))
  loops[1].kind = 'decide'
  loops[5].status = 'active'
  loops[6].updatedAt = '2026-12-29T10:00:00Z'
  messages.at(-1).options.onAction()
  assert.equal(loops[1].kind,'decide')
  assert.equal(loops[5].kind,'schedule')
  assert(eligible.filter(l=>!['1','5'].includes(l.id)).every(l=>l.kind===null))
})

test('a move, a manual assignment or an edit in flight wins, including before a later batch',async()=>{
  const {sort,h,loops,calls} = setup(10)
  const pending = sort()
  loops[1].kind = 'ask'
  loops[2].rawText = 'New private title'
  loops[4].status = 'waiting'
  loops[8].kind = 'decide'
  loops.push({id:'late',status:'inbox',rawText:'Captured later',kind:null})
  await pending
  assert.deepEqual(calls[1].titles,['Task 9'])
  assert.deepEqual(loops.map(l=>l.kind),['do','ask',null,'do',null,'do','do','do','decide','do',null])
  assert.equal(h.view.activeTab,'inbox')
})

test('rate-limited large sorts resume once, excluding loops assigned during the wait',async()=>{
  const {sort,loops,h,calls,context} = setup(98)
  let resume
  context.setTimeout = (fn,ms)=>{assert.equal(ms,60000);resume=fn}
  context.clearTimeout = ()=>{}
  h.reply = titles=>{
    if (calls.length===13) throw Object.assign(Error(),{status:429})
    return {kinds:titles.map(()=>'do')}
  }
  const pending = sort()
  await new Promise(resolve=>setImmediate(resolve))
  loops[97].kind = 'ask'
  resume()
  await pending
  assert.equal(calls.length,14)
  assert.deepEqual(calls.at(-1).titles,['Task 96'])
  assert(loops.slice(0,97).every(l=>l.kind==='do'))
  assert.equal(loops[97].kind,'ask')
})

test('feedback waits for Inbox if a sheet opens during sorting',async()=>{
  const {sort,h,api,messages} = setup(2)
  const pending = sort()
  h.view.overlay = {type:'capture'}
  await pending
  assert.equal(messages.length,0)
  h.view.overlay = null
  api.showSortFeedback()
  api.showSortFeedback()
  assert.equal(messages.length,1)
  assert.equal(messages[0].options.action,'Undo')
})

test('a failed second batch leaves the remaining loops available to retry',async()=>{
  const {sort,loops,h,calls,messages} = setup(9)
  h.reply = titles=>{
    if (titles.length===1) throw Object.assign(Error(),{status:503})
    return {kinds:titles.map(()=>'do')}
  }
  await sort()
  assert.equal(loops[8].kind,null)
  assert.match(messages.at(-1).message,/unavailable/)
  h.reply = ()=>({kinds:['ask']})
  await sort()
  assert.deepEqual(calls.at(-1).titles,['Task 8'])
  assert.equal(loops[8].kind,'ask')
})

test('reset cancels all work and a late reply cannot write to another account',async()=>{
  const {sort,h,loops,calls,messages,api} = setup(10)
  let signal
  h.reply = (titles,s)=>{signal=s;return {kinds:titles.map(()=>'ask')}}
  const pending = sort()
  h.account = ()=>'b'
  api.cancelSort()
  await pending
  assert(signal.aborted)
  assert.equal(calls.length,1)
  assert.equal(messages.length,0)
  assert(loops.every(l=>!l.kind))
})

test('offline, other tabs, an open sheet, and a fully typed Inbox never send titles',async()=>{
  const {sort,h,loops,calls,api,context} = setup(1)
  context.navigator.onLine = false
  await sort()
  context.navigator.onLine = true
  h.view.activeTab = 'now'
  await sort()
  h.view.activeTab = 'inbox'
  h.view.overlay = {type:'capture'}
  await sort()
  h.view.overlay = null
  loops[0].kind = 'ask'
  await sort()
  assert.equal(calls.length,0)
  assert.equal(api.sortButton(loops),'')
})
