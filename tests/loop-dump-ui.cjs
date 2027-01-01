// node tests/loop-dump-ui.cjs [path/to/built/client.html]
// Real client, in-memory auth and rows, controlled intelligence responses. No server.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {chromium} = require('playwright')

const entry = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname,'../open-loops.html')
const origin = 'http://127.0.0.1:8080'
const app = fs.readFileSync(entry,'utf8').replace(/<script\b[^>]*src="[^"]*supabase\.js"[^>]*><\/script>/,'')
const fixture = fs.readFileSync(path.join(__dirname,'preview/sandbox.js'),'utf8')
const results = [
  {rawText:'Pay rent',kind:'do'},
  {rawText:'Ali se quotation leni hai',kind:'ask'},
  {rawText:'Repair or replace the laptop?',kind:'decide'},
  {rawText:'Team meeting on Friday at 3',kind:'schedule'},
  {rawText:'Let go of the argument',kind:'let_go'},
  {rawText:'Check <draft> & notes',kind:null}
]
const draft = results.map(l => l.rawText).join('\n') + '\n' + 'A little background. '.repeat(30).trim()

function holdResponses() {
  const db = window.supabase.createClient()
  window.supabase.createClient = () => db
  db.auth.onAuthStateChange = callback => { window.changeAuth = callback }
  window.requests = []
  // Deliberately return even when aborted, to simulate a late response.
  db.functions.invoke = (name,{body,signal}) => new Promise(resolve => {
    window.requests.push({name,body,signal,resolve})
  })
}

const sent = page => page.evaluate(() => requests.map(({name,body}) => ({name,body})))
const local = page => page.evaluate(() => JSON.parse(localStorage.getItem('ol_mock_v2:demo')).loops)
const reply = (page,result) => page.evaluate(data => requests.at(-1).resolve(data),result)
const saved = {data:{loops:results},error:null}

async function exercise(browser, width, height, keyboardHeight) {
  const mobile = !!keyboardHeight
  const page = await browser.newPage({
    viewport:{width,height}, isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce', serviceWorkers:'block'
  })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/open-loops.html') return route.fulfill({contentType:'text/html; charset=utf-8',body:app})
    if (url.pathname === '/open-loops-config.js') return route.fulfill({
      contentType:'application/javascript',body:fixture + '\n;(' + holdResponses.toString() + ')()'
    })
    if (/^\/(?:assets\/[\w.-]+|[\w-]+\.(?:css|js))$/.test(url.pathname)) {
      return route.fulfill({path:path.join(path.dirname(entry),url.pathname)})
    }
    return route.abort()
  })
  await page.goto(origin + '/open-loops.html')
  await page.locator('#app-main [data-action=ct-classify]:enabled').waitFor()
  const original = await local(page)
  const field = page.locator('#loop-dump-input')
  const submit = page.locator('[data-action=submit-loop-dump]')
  const last = page.locator('[data-action=dump-last]')
  const open = async () => {
    await page.getByRole('button',{name:'Untangle',exact:true}).click()
    if (await page.locator('[data-action=dump-type]').isVisible()) await page.click('[data-action=dump-type]')
    await field.waitFor()
    await page.waitForFunction(() => document.activeElement.id === 'loop-dump-input')
    assert.equal(await submit.innerText(),'Add to Inbox')
    assert.match(await page.locator('#dump-note').innerText(),/AI.*Inbox/)
    assert.doesNotMatch(await page.locator('#overlay-root').innerText(), /Jev|TypeSafe/i)
  }
  const fit = async (locator,visible=height) => {
    const box = await locator.boundingBox()
    assert(box && box.x >= -1 && box.x + box.width <= width+1 && box.y >= -1 &&
      box.y + box.height <= visible+1, 'Clipped control: ' + JSON.stringify(box))
  }
  const expectedRequests = []
  const send = async (shortcut=false, text=draft) => {
    expectedRequests.push({name:'intelligence',body:{loopDump:true,text}})
    if (shortcut) await field.press('Control+Enter')
    else await submit.click()
    await page.waitForFunction(n => requests.length >= n, expectedRequests.length)
    assert(await submit.isDisabled())
    await submit.dispatchEvent('click')
    assert.deepEqual(await sent(page),expectedRequests)
  }
  if (!mobile) {
    // Recognizer stub, never a live microphone. Consent, cancel, retry and
    // ignoring stale audio are independent of inference and the user's locale.
    await page.evaluate(() => {
      window.speechStarts = 0
      window.SpeechRecognition = class {
        start(){ window.speechStarts++; window.recorder = this }
        stop(){ this.onend?.() }
        abort(){ window.aborted = true }
      }
    })
    await page.click('.ut-tab')
    const speak = page.locator('.ut-welcome [data-action=dump-speak]')
    if (await speak.isVisible()) {
      await speak.click()
      assert.equal(await page.evaluate(()=>speechStarts),0)
      assert(await field.evaluate(el=>el.readOnly))
      await page.click('[data-action=dump-record]')
      await page.evaluate(()=>{window.late=recorder.onresult; recorder.onresult({results:[[{transcript:'First thought'}]]})})
      assert.equal(await field.inputValue(),'First thought')
      await page.click('[data-action=dump-cancel]')
      await page.evaluate(()=>late({results:[[{transcript:'Late result'}]]}))
      assert.equal(await field.inputValue(),'')
      await page.click('.ut-webmic')
      await page.click('[data-action=dump-record]')
      await page.evaluate(()=>recorder.onresult({results:[[{transcript:'Check the lights'}]]}))
      await page.click('[data-action=dump-record]')
      assert.equal(await field.inputValue(),'Check the lights')
      assert(await field.isEditable())
      await field.fill('')
      assert.deepEqual(await sent(page),[])
    }
    await page.click('.ut .overlay-close')
  }
  // A pull below threshold must not fall through as a tap. A full pull on
  // the handle opens the welcome screen without starting speech or inference.
  if (width === 320) {
    await page.emulateMedia({reducedMotion:'no-preference'})
    const tab = page.locator('.ut-tab')
    await tab.scrollIntoViewIfNeeded()
    const r = await tab.boundingBox()
    assert(r.height >= 48 && r.x+r.width <= width+1)
    const pull = async distance => {
      const x = r.x+r.width-41, y = r.y+r.height/2
      await page.mouse.move(x,y)
      await page.mouse.down()
      await page.mouse.move(x-distance,y,{steps:6})
      await page.locator('.ut-pull').waitFor()
      await page.mouse.up()
    }
    await pull(28)
    assert.equal(await page.locator('.ut').count(),0)
    await pull(170)
    await page.locator('.ut-welcome').waitFor()
    assert.deepEqual(await sent(page),[])
    await page.click('[data-action=dump-type]')
    const text = 'Done already. Pay rent, ask Ali for ice'
    await field.fill(text)
    await send(false,text)
    await reply(page,{data:{loops:[{rawText:'Pay rent',kind:'do'},{rawText:'ask Ali for ice',kind:'ask'}],review:[
      {start:0,end:14,reason:'closed',kind:null},
      {start:14,end:24,reason:'open',kind:'do'},
      {start:24,end:text.length,reason:'open',kind:'ask'}
    ]}})
    await page.locator('.ut-stitch').waitFor()
    assert(await page.locator('.ut-stitch path').evaluateAll(paths=>paths.length>=6 && paths.every(path=>path.getTotalLength()>0)))
    assert.deepEqual(await page.locator('.ut-lift bdi').allTextContents(),['Pay rent','ask Ali for ice'])
    await page.locator('.ut-stage').click()
    await page.click('[data-action=dump-original]')
    assert.equal(await page.locator('.ut-source').textContent(),text)
    await page.click('[data-action=dump-undo]')
    await page.emulateMedia({reducedMotion:'reduce'})
    assert.deepEqual(await local(page),original)
    await open()
    assert.equal(await field.inputValue(),text)
    await page.click('.dump-card .overlay-close')
  }
  await open()
  await field.fill(draft)
  await fit(submit)
  await send()
  await reply(page,{data:{loops:results,review:[]}})
  await page.locator('#dump-status').filter({hasText:'verify'}).waitFor()
  assert.deepEqual(await local(page),original)
  assert.equal(await field.inputValue(),draft)
  await send()
  await reply(page,{error:{context:{status:401}}})
  await page.locator('#dump-status').filter({hasText:'Sign in'}).waitFor()
  assert(await page.locator('[data-action=dump-lines]').isHidden())
  await send()
  await page.click('.dump-card .overlay-close')
  await page.click('.new-loop')
  assert.equal(await page.locator('#capture-input').inputValue(), '')
  await reply(page,saved)
  await page.keyboard.press('Escape')
  await open()
  assert.equal(await field.inputValue(),draft)
  assert.deepEqual(await local(page),original)
  await send(true)
  await reply(page,saved)
  assert.equal(await page.locator('.ut-stage').count(),0)
  const undo = page.locator('[data-action=dump-undo]').filter({hasText:/Undo/i})
  await undo.waitFor()
  const all = await local(page)
  const fresh = all.filter(l => !original.some(old => old.id === l.id))
  assert.deepEqual(all.filter(l => !fresh.includes(l)),original)
  assert.equal(new Set(fresh.map(l => l.id)).size,results.length)
  assert.deepEqual(fresh.map(({rawText,kind}) => ({rawText,kind})),results)
  assert(fresh.every(l => l.status === 'inbox' && !l.wakeAt && !l.completedAt && !l.promptAnswer))
  assert(!await page.evaluate(() => [localStorage,sessionStorage]
    .some(storage => Object.values(storage).some(value => value.includes('A little background.')))))
  const titles = await page.locator('#tab-inbox .loop-title').allTextContents()
  assert.deepEqual(titles.slice(0,results.length),results.map(l => l.rawText))
  const ids = fresh.map(l => l.id)
  const synced = (ids,deleted) => page.waitForFunction(async ({ids,deleted}) => {
    const {data} = await window.supabase.createClient().from('loops').select('*')
    return ids.every(id => data.some(row => row.id === id && row.status === 'inbox' && !!row.deleted_at === deleted))
  },{ids,deleted})
  await synced(ids,false)
  await undo.click()
  await synced(ids,true)
  assert.deepEqual(await local(page),original)
  if (!mobile) {
    // A response may finish just as connectivity drops. Undo must survive behind
    // the queued inserts and reconcile on reconnect without resurrecting a card.
    await open()
    await send()
    await page.context().setOffline(true)
    await reply(page,saved)
    await undo.waitFor()
    const queued = (await local(page)).filter(l => !original.some(old => old.id === l.id)).map(l => l.id)
    assert.equal(queued.length,results.length)
    await undo.click()
    assert.deepEqual(await local(page),original)
    await page.context().setOffline(false)
    await synced(queued,true)
    assert.deepEqual(await local(page),original)
  }
  await open()
  assert.equal(await field.inputValue(),draft)
  // A second device may edit a row after capture, before this client receives the change.
  await send()
  await reply(page,saved)
  await undo.waitFor()
  const next = (await local(page)).filter(l => !original.some(old => old.id === l.id)).map(l => l.id)
  assert.equal(next.length,results.length)
  await synced(next,false)
  await page.evaluate(id => window.supabase.createClient().from('loops')
    .update({raw_text:'Edited elsewhere'}).eq('id',id).maybeSingle(),next[0])
  await undo.click()
  await synced(next.slice(1),true)
  const changed = await page.evaluate(async id => (await window.supabase.createClient().from('loops')
    .select('*').eq('id',id).maybeSingle()).data,next[0])
  assert.equal(changed.raw_text,'Edited elsewhere')
  assert.equal(changed.deleted_at,null)
  await open()
  await page.context().setOffline(true)
  await field.fill('Call Noor\nCALL NOOR!\nCall Noor Friday')
  await submit.click()
  await page.click('[data-action=dump-lines]')
  await undo.waitFor()
  assert.deepEqual((await local(page)).slice(0,2).map(l=>l.rawText),['Call Noor','Call Noor Friday'])
  await page.context().setOffline(false)
  await page.click('.ut-result .ut-primary')
  await open()
  await last.click()
  assert.equal(await field.inputValue(),'Call Noor\nCALL NOOR!\nCall Noor Friday')
  await field.fill('call Noor.')
  await send(false,'call Noor.')
  await reply(page,{data:{loops:[{rawText:'call Noor.',kind:null}],review:[{start:0,end:10,reason:'open',kind:null}]}})
  await page.locator('#dump-status').filter({hasText:'already open'}).waitFor()
  const closed = 'Call Ali. Actually I already called him. '
  const openText = 'Um, ask Sara for 1,200 by Friday.'
  const mixed = closed + openText
  await field.fill(closed)
  await send(false,closed)
  await reply(page,{data:{loops:[],review:[{start:0,end:closed.length,reason:'closed',kind:null}]}})
  await page.locator('#dump-status').filter({hasText:'No clear'}).waitFor()
  assert.equal(await field.inputValue(),closed)
  await field.fill(mixed)
  await send(false,mixed)
  await reply(page,{data:{loops:[{rawText:openText,kind:null}],review:[
    {start:0,end:closed.length,reason:'closed',kind:null},
    {start:closed.length,end:mixed.length,reason:'open',kind:null}
  ]}})
  await field.waitFor({state:'hidden'})
  await undo.waitFor()
  const first = (await local(page))[0]
  assert.equal(first.rawText,'ask Sara for 1,200 by Friday.')
  assert.equal(first.kind,null)
  await undo.click()
  await open()
  assert.equal(await field.inputValue(),mixed)
  if (!mobile) {
    await field.fill(draft)
    await send()
    await page.evaluate(() => {
      localStorage.setItem('ol_mock_onboarded:another','1')
      window.changeAuth('SIGNED_IN',{user:{id:'another',email:'another@example.invalid'}})
    })
    await field.waitFor({state:'hidden'})
    await reply(page,saved)
    await open()
    assert.equal(await field.inputValue(),'')
    assert(await last.isHidden())
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('ol_mock_v2:another'))?.loops ?? []),[])
    assert.deepEqual(await page.evaluate(async () => (await window.supabase.createClient().from('loops')
      .select('*').eq('user_id','another')).data),[])
  }
  assert.deepEqual(errors,[])
  await page.close()
  console.log('PASS Loop Dump',width,height,'automatic save, invalid results, recovery, privacy, order, kinds, sync and Undo')
}

;(async () => {
  const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH})
  try {
    await exercise(browser,320,568,258)
    await exercise(browser,844,390,182)
    await exercise(browser,1200,800)
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
