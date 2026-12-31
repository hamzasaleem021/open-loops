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
  const review = page.locator('#dump-review')
  const checks = review.locator('.dump-row input[type=checkbox]')
  const rowTitles = review.locator('.dump-title')
  const chosen = () => checks.evaluateAll(items => items.map(item => item.checked))
  const add = page.locator('[data-action=dump-save]')
  const back = page.locator('[data-action=dump-back]')
  const last = page.locator('[data-action=dump-last]')
  const open = async (direct=false, resume=false) => {
    if (direct) await page.click('[data-action=start-loop-dump]')
    else {
      await page.click('.new-loop[data-action=open-capture]')
      await page.click('#overlay-root [data-action=open-loop-dump]')
    }
    if (resume) await review.waitFor()
    else {
      await field.waitFor()
      await page.waitForFunction(() => document.activeElement.id === 'loop-dump-input')
    }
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
  const reviewSaved = async () => {
    await reply(page,saved)
    await review.waitFor()
    const titles = await rowTitles.allTextContents()
    assert.deepEqual(titles.slice(0,results.length),results.map(item => item.rawText))
    assert(titles.slice(results.length).join(' ').includes('A little background.'))
    assert.deepEqual(await chosen(),titles.map((_,i) => i<results.length))
    assert.deepEqual(await local(page),original)
    await fit(add)
    await add.click()
    await review.waitFor({state:'hidden'})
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
  await review.waitFor()
  assert.deepEqual(await sent(page),[])
  assert.deepEqual(await local(page),original)
  await back.click()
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

  // A sign-in failure does not offer to save to a possibly expired account.
  await send()
  await reply(page,{error:{context:{status:401}}})
  await page.locator('[data-action=submit-loop-dump]:enabled').waitFor()
  assert.equal(await field.inputValue(),draft)
  assert.equal(await review.count(),0)

  // A bad final item must not leave even the first valid item behind.
  // All source text remains available for manual review, even on errors.
  for (const response of [
    {error:{context:{status:503}}},
    {error:{context:{status:422}}},
    {error:{context:{status:429}}},
    {data:{loops:[]}},
    {data:{loops:[results[0],{...results[1],kind:'bogus'}]}},
    {data:{loops:[results[0],{rawText:'Invented task',kind:'do'}]}},
    {data:{loops:[results[0],results[0]]}},
    {data:{loops:[results[1],results[0]]}},
    {data:{loops:[results[0],{rawText:'x'.repeat(501),kind:'ask'}]}},
    {data:{loops:[results[0]],review:[{start:0,end:results[0].rawText.length,kind:'do',reason:'open'}]}},
    {data:{loops:[results[0]],review:[{start:0,end:draft.length,kind:'do',reason:'open'}]}}
  ]) {
    await send()
    await reply(page,response)
    await review.waitFor()
    const source = (await rowTitles.allTextContents()).join(' ')
    assert.doesNotMatch(source,/Invented task/)
    for (const {rawText} of results) assert(source.includes(rawText), 'Missing source text: ' + rawText)
    assert(source.includes('A little background.'))
    assert.deepEqual(await local(page),original)
    await back.click()
    await page.locator('[data-action=submit-loop-dump]:enabled').waitFor()
    assert.equal(await field.inputValue(),draft)
    assert.deepEqual(await local(page),original)
    await fit(submit)
  }
  await send()
  await reviewSaved()
  await field.waitFor({state:'hidden'})
  const undo = page.locator('#toast.visible .toast-action').filter({hasText:/Undo/i})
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
    await open(true)
    await send()
    await page.context().setOffline(true)
    await reviewSaved()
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
  await reviewSaved()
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

  // A combined suggestion can become separate loops without another AI call.
  await open(!mobile)
  const beforeReview = await local(page)
  const lines = ['Return the library books','Ask Rida for her quote','Plan the trip']
  const merged = 'Library books, Rida’s quote, trip plans'
  const three = lines.join('\n')
  await field.fill(merged)
  await send(false,merged)
  await reply(page,{data:{loops:[{rawText:merged,kind:null}]}})
  await review.waitFor()
  await page.locator('[data-action=dump-edit]').first().click()
  await page.fill('#dump-edit-input',three)
  await page.click('[data-action=dump-apply]')
  assert.deepEqual(await rowTitles.allTextContents(),lines)
  assert.deepEqual(await sent(page),expectedRequests)
  assert.deepEqual(await local(page),beforeReview)
  await page.locator('[data-action=dump-edit]').nth(1).click()
  await page.click('[data-action=dump-join]')
  assert.deepEqual(await rowTitles.allTextContents(),[lines.slice(0,2).join(' '),lines[2]])
  await back.click()

  // Offline, keep dictation editable and avoid splitting names, times and prices.
  await page.context().setOffline(true)
  for (const sample of [
    ['Need to get the car fixed need to follow up with Noor for the quote need to pick up the parcel',
      ['get the car fixed','follow up with Noor for the quote','pick up the parcel']],
    ['دودھ لانا کپڑے دھونا احمد کو فون کرنا',['دودھ لانا','کپڑے دھونا','احمد کو فون کرنا']],
    ['dawa lana kapray dhona asim se jawab lena',['dawa lana','kapray dhona','asim se jawab lena']],
    ['I have to call Dr. Khan at 2:30 and pay 1,200.50 for repairs then return the books',
      ['I have to call Dr. Khan at 2:30','pay 1,200.50 for repairs','return the books']]
  ]) {
    await field.fill(sample[0])
    await submit.click()
    await review.waitFor()
    assert.deepEqual(await rowTitles.allTextContents(),sample[1])
    await back.click()
    assert.equal(await field.inputValue(),sample[0])
  }
  await page.context().setOffline(false)
  assert.deepEqual(await sent(page),expectedRequests)

  // An older server may combine multiple commands into one confident result.
  const spoken = 'bijli ka bill bharna hai ali se quote lena hai friday ko dentist hai'
  await field.fill(spoken)
  await send(false,spoken)
  await reply(page,{data:{loops:[{rawText:spoken,kind:'do'}]}})
  await review.waitFor()
  assert.deepEqual(await rowTitles.allTextContents(),['bijli ka bill bharna hai','ali se quote lena hai','friday ko dentist hai'])
  assert.deepEqual(await chosen(),[true,true,true])
  assert.deepEqual(await review.locator('select').evaluateAll(els=>els.map(el=>el.value)),['','',''])
  await back.click()

  // With one suggestion in the middle, neither of the other two can disappear.
  // Old servers send excerpts. Updated servers also account for every character.
  const middle = {rawText:lines[1],kind:'ask'}
  const ranges = lines.map((line,i) => ({
    start:three.indexOf(line),end:i===2 ? three.length : three.indexOf(lines[i+1]),
    kind:i===1 ? 'ask' : null,reason:i===1 ? 'open' : 'uncertain'
  }))
  await field.fill(three)
  for (const data of [{loops:[middle]},{loops:[middle],review:ranges}]) {
    await send(false,three)
    await reply(page,{data})
    await review.waitFor()
    assert.deepEqual(await rowTitles.allTextContents(),lines)
    assert.deepEqual(await chosen(),[false,true,false])
    assert.equal(await review.locator('.dump-reason:visible').count(),2)
    assert.deepEqual(await local(page),beforeReview)
    if (!data.review) {
      await back.click()
      assert.equal(await field.inputValue(),three)
    }
  }
  await page.click('[data-action=dump-all]')
  assert.deepEqual(await chosen(),[true,true,true])
  const kinds = review.locator('.dump-row select')
  await kinds.nth(0).selectOption('do')
  await page.keyboard.press('Escape')
  await review.waitFor({state:'hidden'})
  await open(!mobile,true)
  assert.deepEqual(await chosen(),[true,true,true])
  assert.equal(await kinds.nth(0).inputValue(),'do')
  assert.deepEqual(await local(page),beforeReview)
  await add.click()
  await undo.waitFor()
  const recent = (await local(page)).filter(l => !beforeReview.some(old => old.id === l.id))
  assert.deepEqual(recent.map(l => l.rawText),lines)
  assert.deepEqual(recent.map(l => l.kind),['do','ask',null])
  await synced(recent.map(l => l.id),false)

  // Last dump works after the toast is gone and prevents accidental duplicates.
  await open(!mobile)
  assert.equal(await field.inputValue(),'')
  await last.click()
  await review.waitFor()
  assert.deepEqual(await rowTitles.allTextContents(),lines)
  assert.equal(await checks.count(),3)
  assert(await checks.evaluateAll(items => items.every(item => item.disabled)))
  assert.equal(await review.locator('.dump-reason:visible').count(),3)
  assert(await add.isDisabled())
  await page.click('#dump-review summary')
  assert.equal(await review.locator('details p').first().textContent(),three)
  await page.click('[data-action=dump-forget]')
  assert(await last.isHidden())
  assert.equal(await field.inputValue(),'')
  assert.deepEqual((await local(page)).filter(l => recent.some(r => r.id === l.id)),recent)
  assert.deepEqual(await sent(page),expectedRequests)
  if (!mobile) {
    // Never truncate raw text or let more than 32 loops slip into a save.
    const many = Array.from({length:33}, (_,i)=>'Task ' + i)
    await field.fill(many.join('\n'))
    await page.click('[data-action=dump-lines]')
    assert.deepEqual(await rowTitles.allTextContents(),many)
    assert.equal((await chosen()).filter(Boolean).length,32)
    await checks.last().check()
    assert(await add.isDisabled())
    await back.click()
    const long = 'a'.repeat(501)
    await field.fill(long + '\nCall Mum')
    await page.click('[data-action=dump-lines]')
    assert.deepEqual(await rowTitles.allTextContents(),[long,'Call Mum'])
    await checks.first().check()
    assert(await add.isDisabled())
    await review.locator('[data-action=dump-edit]').first().click()
    await page.click('[data-action=dump-apply]')
    assert.equal(await page.inputValue('#dump-edit-input'),long)
    await page.fill('#dump-edit-input',long.slice(0,300)+'\n'+long.slice(300))
    await page.click('[data-action=dump-apply]')
    assert.deepEqual(await rowTitles.allTextContents(),[long.slice(0,300),long.slice(300),'Call Mum'])
    assert(await add.isEnabled())
    await back.click()
    // Save just the middle line locally. Later add the others without sending
    // anything for classification or duplicating the previously saved row.
    const privateLines = ['Call my sister','Collect the keys','Book the train']
    const beforeLines = await local(page)
    const newLines = async () => (await local(page)).filter(l => !beforeLines.some(old => old.id === l.id))
    await field.fill(privateLines.join('\n'))
    await page.click('[data-action=dump-lines]')
    assert.deepEqual(await rowTitles.allTextContents(),privateLines)
    await checks.nth(0).uncheck()
    await checks.nth(2).uncheck()
    await add.click()
    await undo.waitFor()
    const captured = await newLines()
    assert.deepEqual(captured.map(l => l.rawText),[privateLines[1]])
    await synced(captured.map(l => l.id),false)
    assert(!await page.evaluate(lines => [localStorage,sessionStorage].some(storage =>
      Object.values(storage).some(value => lines.some(line => value.includes(line)))),
      [privateLines[0],privateLines[2]]))
    await open(true)
    await last.click()
    assert.deepEqual(await checks.evaluateAll(items => items.map(item => item.disabled)),[false,true,false])
    await page.click('[data-action=dump-all]')
    await add.click()
    await undo.waitFor()
    const recovered = await newLines()
    assert.deepEqual(recovered.map(l => l.rawText),[privateLines[0],privateLines[2],privateLines[1]])
    await synced(recovered.map(l => l.id),false)
    await undo.click()
    await synced(recovered.slice(0,2).map(l => l.id),true)
    assert.deepEqual((await newLines()).map(l => l.rawText),[privateLines[1]])
    assert.deepEqual(await sent(page),expectedRequests)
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
    assert(await last.isHidden())
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('ol_mock_v2:another'))?.loops ?? []),[])
    assert.deepEqual(await page.evaluate(async () => (await window.supabase.createClient().from('loops')
      .select('*').eq('user_id','another')).data),[])
  }
  assert.deepEqual(errors,[])
  await page.close()
  console.log('PASS Loop Dump',width,height,'review, partial results, recovery, privacy, order, kinds, sync and Undo')
}

;(async () => {
  const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH})
  try {
    await exercise(browser,320,568,258)
    await exercise(browser,844,390,182)
    await exercise(browser,1200,800)
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
