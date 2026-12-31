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
  const open = async (direct=false) => {
    if (direct) await page.click('[data-action=start-loop-dump]')
    else {
      await page.click('.new-loop[data-action=open-capture]')
      await page.click('#overlay-root [data-action=open-loop-dump]')
    }
    await field.waitFor()
    await page.waitForFunction(() => document.activeElement.id === 'loop-dump-input')
    assert.doesNotMatch(await page.locator('#overlay-root').innerText(), /Jev|TypeSafe/i)
  }
  const fit = async (locator,visible=height) => {
    const box = await locator.boundingBox()
    assert(box && box.x >= -1 && box.x + box.width <= width+1 && box.y >= -1 &&
      box.y + box.height <= visible+1, 'Clipped control: ' + JSON.stringify(box))
  }
  let count = 0
  const send = async (shortcut=false) => {
    if (shortcut) await field.press('Control+Enter')
    else await submit.click()
    await page.waitForFunction(n => requests.length >= n, ++count)
    assert(await submit.isDisabled())
    await submit.dispatchEvent('click')
    assert.deepEqual(await sent(page),Array(count).fill({name:'intelligence',body:{loopDump:true,text:draft}}))
  }
  await open()
  assert(await submit.isDisabled())
  await field.fill('  ')
  assert(await submit.isDisabled())
  await field.fill('x'.repeat(6001))
  assert.equal((await field.inputValue()).length,6001)
  assert(await submit.isDisabled())
  await field.fill('x'.repeat(6000))
  assert.equal((await field.inputValue()).length,6000)
  assert(await submit.isEnabled())
  await fit(field)
  await fit(submit)
  await field.fill('Pay rent')
  await field.press('Enter')
  assert.equal(await field.inputValue(),'Pay rent\n')
  await field.fill(draft)
  // A long dump must never leak into the automatic single-draft classifier.
  await page.click('#overlay-root [data-action=single-capture]')
  assert.equal(await page.inputValue('#capture-input'),'')
  await page.fill('#capture-input','Call the office')
  await page.click('#overlay-root [data-action=open-loop-dump]')
  assert.equal(await field.inputValue(),draft)
  await page.waitForTimeout(1000) // longer than the regular Smart Capture debounce
  assert.deepEqual(await sent(page),[])
  assert(!await page.evaluate(() => [localStorage,sessionStorage]
    .some(storage => Object.values(storage).some(value => value.includes('A little background.')))))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width)
  if (mobile) {
    // A virtual keyboard shrinks the visual viewport independently of CSS vh.
    const keyboard = visible => page.evaluate(value => {
      Object.defineProperty(visualViewport,'height',{configurable:true,value})
      visualViewport.dispatchEvent(new Event('resize'))
      return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))
    },visible)
    await keyboard(keyboardHeight)
    await fit(field,keyboardHeight)
    await fit(submit,keyboardHeight)
    await field.fill('x'.repeat(6001))
    await fit(submit,keyboardHeight)
    await field.fill(draft)
    await keyboard(height)
  }
  await page.context().setOffline(true)
  await submit.dispatchEvent('click')
  assert.deepEqual(await sent(page),[])
  assert.equal(await field.inputValue(),draft)
  await page.context().setOffline(false)
  await send(true)
  await page.keyboard.press('Escape')
  await field.waitFor({state:'hidden'})
  assert(await page.evaluate(() => requests.at(-1).signal.aborted))
  await reply(page,saved)
  await open(!mobile)
  assert.deepEqual(await local(page),original)
  assert.equal(await field.inputValue(),draft)

  // A bad final item must not leave even the first valid item behind.
  for (const response of [
    {error:{context:{status:503}}},
    {error:{context:{status:422}}},
    {data:{loops:[]}},
    {data:{loops:[results[0],{...results[1],kind:'bogus'}]}},
    {data:{loops:[results[0],{rawText:'Invented task',kind:'do'}]}},
    {data:{loops:[results[0],results[0]]}},
    {data:{loops:[results[1],results[0]]}},
    {data:{loops:[results[0],{rawText:'x'.repeat(501),kind:'ask'}]}}
  ]) {
    await send()
    await reply(page,response)
    await page.locator('[data-action=submit-loop-dump]:enabled').waitFor()
    assert.equal(await field.inputValue(),draft)
    assert.deepEqual(await local(page),original)
    await fit(submit)
  }
  await send()
  await reply(page,saved)
  await field.waitFor({state:'hidden'})
  const undo = page.locator('#toast.visible .toast-action').filter({hasText:/Undo/i})
  await undo.waitFor()
  const all = await local(page)
  const fresh = all.filter(l => !original.some(old => old.id === l.id))
  assert.deepEqual(all.filter(l => !fresh.includes(l)),original)
  assert.equal(new Set(fresh.map(l => l.id)).size,results.length)
  assert.deepEqual(fresh.map(({rawText,kind}) => ({rawText,kind})),results)
  assert(fresh.every(l => l.status === 'inbox' && !l.wakeAt && !l.completedAt && !l.promptAnswer))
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
    await open(true)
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
  if (!mobile) {
    await open(true)
    await field.fill(draft)
    await send()
    await page.evaluate(() => {
      localStorage.setItem('ol_mock_onboarded:another','1')
      window.changeAuth('SIGNED_IN',{user:{id:'another',email:'another@example.invalid'}})
    })
    await field.waitFor({state:'hidden'})
    await reply(page,saved)
    await open(true)
    assert.equal(await field.inputValue(),'')
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('ol_mock_v2:another'))?.loops ?? []),[])
    assert.deepEqual(await page.evaluate(async () => (await window.supabase.createClient().from('loops')
      .select('*').eq('user_id','another')).data),[])
  }
  assert.deepEqual(errors,[])
  await page.close()
  console.log('PASS Loop Dump',width,height,'draft privacy, cancellation, retries, order, kinds, sync and Undo')
}

;(async () => {
  const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH})
  try {
    await exercise(browser,320,568,258)
    await exercise(browser,844,390,182)
    await exercise(browser,1200,800)
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
