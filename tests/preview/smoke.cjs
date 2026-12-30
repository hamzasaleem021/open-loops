// Requires Playwright, Chromium and the file from build.mjs. No hosted services.
const {chromium} = require('playwright')
const {pathToFileURL} = require('node:url')
const path = require('node:path')
const assert = require('node:assert/strict')

const url = pathToFileURL(path.resolve(__dirname,'../../../Open-Loops-Smart-Sort-Preview.html')).href

// Hold responses to exercise real edits in flight. All traffic stays in the fixture.
function observePreview() {
  const trace = window.previewTrace = {sent:[],hold:false}
  let client
  Object.defineProperty(window,'supabase',{
    get:() => client,
    set(api) {
      client = {createClient(...args) {
        const db = api.createClient(...args)
        const invoke = db.functions.invoke.bind(db.functions)
        db.functions.invoke = async (name,options) => {
          if (name !== 'intelligence') return invoke(name,options)
          trace.sent.push(structuredClone(options.body))
          if (trace.hold) await new Promise(resolve => {trace.hold=false; trace.release=resolve})
          if (trace.legacy) return options.body.titles
            ? {error:{context:{status:400}}} : {data:{kind:'let_go'}}
          return trace.reply || invoke(name,options)
        }
        return db
      }}
    }
  })
}

const calls = page => page.evaluate(() => window.previewTrace.sent)
const loops = page => page.evaluate(() => JSON.parse(localStorage.getItem('ol_mock_v2:demo')).loops)
const stored = (page,id) => page.evaluate(async id =>
  (await window.supabase.createClient().from('loops').select('*').eq('id',id).maybeSingle()).data,id)
const release = page => page.evaluate(() => {window.previewTrace.hold=false; window.previewTrace.release()})
const noBrand = async page => assert.doesNotMatch(await page.locator('body').innerText(),/Jev|TypeSafe/i)
async function manualOnly(page) {
  await noBrand(page)
  assert.doesNotMatch(await page.locator('#overlay-root').innerText(),/Smart Sort/i)
}
const classifyButton = page => page.locator('#app-main .page-head [data-action=ct-classify]')
const ready = page => page.locator('#app-main .page-head [data-action=ct-classify]:enabled').waitFor()

async function capture(page,title,typed=false) {
  await page.click('.new-loop')
  await page.fill('#capture-input',title)
  if (typed) {
    await page.click('#overlay-root .capture-kinds summary')
    await page.click('#overlay-root .kind-pick.do')
  }
  await manualOnly(page)
  await page.click('#overlay-root [data-action=save-raw-loop]')
  const card = page.locator('#tab-inbox article').filter({hasText:title})
  await card.locator(typed ? '.kind-chip.do' : '.kind-chip.inbox').waitFor()
  return card
}

async function classifyAndShape(page) {
  const weekend = page.locator('#tab-inbox article[data-loop-id=weekend]')
  const classify = classifyButton(page)
  await capture(page,'Call the office',true)
  const ask = await capture(page,'Ask Bilal for a quote')
  assert.equal(await page.locator('#app-main [data-action=ct-classify]').count(),1)
  assert.match(await classify.innerText(),/Smart Sort/)
  const original = await loops(page)
  const eligible = l=>l.status==='inbox' && !l.kind
  const inbox = original.filter(eligible)
  assert.equal(inbox.length,4)
  assert.equal(await classify.locator('.ct-sort-count').innerText(), String(inbox.length))
  assert.equal(await classify.getAttribute('aria-label'), 'Smart Sort, 4 loops')
  assert.deepEqual(await calls(page),[])

  await page.evaluate(() => {window.previewTrace.hold=true})
  await classify.click()
  assert(await classify.isDisabled())
  assert.equal(await classify.getAttribute('aria-busy'), 'true')
  assert.equal(await classify.getAttribute('aria-label'), 'Sorting…, 4 loops')
  await classify.dispatchEvent('click')
  await page.waitForFunction(() => !!window.previewTrace.release)
  await release(page)
  await weekend.locator('.kind-chip.decide').waitFor()
  await ask.locator('.kind-chip.ask').waitFor()
  await page.locator('#tab-inbox article[data-loop-id=dentist] .kind-chip.schedule').waitFor()
  await page.locator('#tab-inbox article[data-loop-id=design] .kind-chip.ask').waitFor()
  const sent = await calls(page)
  sent[0].titles.sort()
  assert.deepEqual(sent,[{reviewed:true,titles:inbox.map(l=>l.rawText).sort()}])
  assert(await classify.isHidden())
  assert.equal(await page.locator('#overlay-root [role=dialog]').count(),0)
  await noBrand(page)
  const saved = await loops(page)
  for (const item of original) {
    const changed = saved.find(l=>l.id===item.id)
    if (!eligible(item)) {
      assert.deepEqual(changed,item)
      continue
    }
    for (const key of ['status','rawText','promptAnswer','details','wakeAt','completedAt','position']) {
      assert.deepEqual(changed[key],item[key],key)
    }
    assert.equal((await stored(page,item.id)).kind,changed.kind)
  }
  await page.locator('#toast.visible .toast-action').filter({hasText:/Undo/i}).click()
  await weekend.locator('.kind-chip.inbox').waitFor()
  await ask.locator('.kind-chip.inbox').waitFor()
  assert.equal(await classify.locator('.ct-sort-count').innerText(), String(inbox.length))
  for (const item of inbox) assert.equal((await stored(page,item.id)).kind,null)
  await classify.click()
  await weekend.locator('.kind-chip.decide').waitFor()
  await ask.locator('.kind-chip.ask').waitFor()

  // A manual choice still wins, and only Shape it moves this item.
  await weekend.locator('[data-action=define-raw]').click()
  await page.click('#overlay-root .define-kind-chip.decide')
  await manualOnly(page)
  await page.click('#overlay-root .kind-tile.do')
  await page.click('#overlay-root [data-action=define-next][data-skip]')
  await page.click('#overlay-root [data-action=finish-define-raw][data-status=active]')
  await page.locator('#tab-now article[data-loop-id=weekend] .kind-chip.do').waitFor()
  assert.equal((await loops(page)).find(l=>l.id==='weekend').kind,'do')
  assert.equal((await calls(page)).length,2)
}

async function manualUpdates(page) {
  const before = await calls(page)
  const click = action => page.locator('#overlay-root [data-action="ct-'+action+'"]').click()
  const menu = page.locator('#tab-now [data-action=open-menu][data-loop-id=ride]')
  const ride = (await loops(page)).find(l=>l.id==='ride')
  const sample = 'Bilal says he can confirm tomorrow'
  assert.equal(await page.locator('#app-main [data-action=ct-classify]').count(),0)
  await page.click('#settings-btn')
  await page.locator('#settings-title').waitFor()
  await manualOnly(page)
  await page.keyboard.press('Escape')
  await menu.click()
  await click('note')
  await page.fill('#ct-text',sample)
  await manualOnly(page)
  await click('save-note')
  await menu.click()
  await click('history')
  assert((await page.locator('#overlay-root .ct-history').innerText()).includes(sample))
  await click('take')
  assert.match(await page.locator('#overlay-root').innerText(),/Call Metro Vans/)
  await click('do')
  await page.locator('#tab-now article[data-loop-id=ride] .kind-chip.do').waitFor()
  const after = (await loops(page)).find(l=>l.id==='ride')
  assert.equal(after.status,'active')
  assert.equal(after.promptAnswer,'Call Metro Vans')
  assert.equal(after.rawText,ride.rawText)
  assert(!after.continuity.backup)
  assert(!after.details.sentAt)
  const history = after.continuity.events
  assert(history.some(e => e.label==='Update' && e.text===sample))
  assert(history.some(e => e.label==='Previous request' && e.text===ride.details.sentText))
  assert(history.some(e => e.id===ride.continuity.events[0].id))
  assert.deepEqual((await stored(page,'ride')).continuity.events,history)
  assert.deepEqual(await calls(page),before)
}

async function editAndRetry(page) {
  const initial = 'Choose between red and blue'
  const title = 'Let go of this project'
  await capture(page,initial)
  const card = page.locator('#tab-inbox article').filter({hasText:initial})
  const classify = classifyButton(page)
  await page.evaluate(() => {window.previewTrace.hold=true})
  await classify.click()
  await card.locator('.loop-title').click()
  await page.fill('#tab-inbox .inline-edit-input',title)
  await page.click('#tab-inbox [data-action=inline-edit-save]')
  await release(page)
  await ready(page)
  const edited = await loops(page)
  assert.equal(edited.find(l=>l.rawText===title).kind,null)

  // Errors, abstention and invalid values preserve the Inbox and allow retry.
  for (const reply of [{error:{context:{status:503}}},{data:{kinds:[null]}},{data:{kinds:['invalid']}}]) {
    await page.evaluate(result => {window.previewTrace.reply=result},reply)
    await classify.click()
    await ready(page)
    await noBrand(page)
    assert.deepEqual(await loops(page),edited)
  }
  // A legacy endpoint rejects the batch. Only the eligible title is retried.
  await page.evaluate(() => {window.previewTrace.legacy=true})
  await classify.click()
  const changed = page.locator('#tab-inbox article').filter({hasText:title})
  await changed.locator('.kind-chip.let_go').waitFor()
  assert.deepEqual((await calls(page)).slice(2),[
    ...[initial,title,title,title,title].map(text=>({reviewed:true,titles:[text]})),
    {reviewed:true,text:title,candidates:[]}
  ])
  const letGo = (await loops(page)).find(l=>l.rawText===title)
  assert.equal(letGo.status,'inbox')
  assert.equal(letGo.kind,'let_go')
  assert(!letGo.completedAt)
  await changed.locator('[data-action=define-raw]').click()
  await page.locator('#overlay-root [data-action=finish-define-raw][data-status=released]').waitFor()
  await page.keyboard.press('Escape')
}

async function smartCapture(page) {
  const field = page.locator('#capture-input')
  const summary = page.locator('.capture-kinds summary')
  const save = page.locator('[data-action=save-raw-loop]')
  const open = () => page.click('.new-loop')
  const close = () => page.click('.capture-card .overlay-close')
  const pause = () => page.waitForTimeout(950)
  const hold = () => page.evaluate(() => {window.previewTrace.hold=true})
  const pending = () => page.waitForFunction(() => window.previewTrace.release && !window.previewTrace.hold)
  const suggested = () => page.locator('summary.suggested').waitFor()
  const text = 'Ask Sarah about the invoice tomorrow at 3pm'
  await page.click('#settings-btn')
  assert.equal(await page.locator('[data-action=set-smart-capture]').count(),0)
  await page.keyboard.press('Escape')
  await page.context().setOffline(true)
  await open()
  await field.fill('Call the bank tomorrow')
  await pause()
  assert.deepEqual(await calls(page),[])
  assert.doesNotMatch(await summary.innerText(),/Do/)
  assert(await page.locator('.when-chip').isVisible())
  await close()
  await page.context().setOffline(false)
  await open()
  await field.fill('Ask Sarah')
  await page.waitForTimeout(300)
  await field.fill(text)
  await page.waitForSelector('.when-chip')
  const initial = await save.boundingBox()
  await suggested()
  assert.deepEqual(await calls(page),[{smartCapture:true,titles:[text]}])
  assert.match(await summary.innerText(),/Ask/)
  assert.deepEqual(await save.boundingBox(),initial)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'capture-input')
  await field.fill('Ask')
  assert.doesNotMatch(await summary.innerText(),/Ask/)
  await field.fill(text)
  await suggested()
  assert.equal((await calls(page)).length,1)
  await summary.click()
  await page.click('.capture-clear')
  await field.fill('Buy milk')
  await pause()
  assert.equal((await calls(page)).length,1)
  await save.click()
  assert.equal((await loops(page)).find(l=>l.rawText==='Buy milk').kind,null)

  await open()
  await hold()
  await field.fill('Ask for a quote')
  await pending()
  await summary.click()
  await page.click('.kind-pick.decide')
  await release(page)
  await field.fill('Ask for two quotes')
  await pause()
  assert.match(await summary.innerText(),/Decide/)
  assert.equal((await calls(page)).length,2)
  await close()

  await open()
  await hold()
  await field.fill('Meeting tomorrow at 3pm')
  await pending()
  await page.click('.when-chip')
  await release(page)
  await page.waitForTimeout(400)
  assert.match(await save.innerText(),/Park until/)
  assert.doesNotMatch(await summary.innerText(),/Schedule/)
  await close()

  await open()
  await hold()
  await field.fill('Buy apples')
  await pending()
  await field.fill('Drop that course')
  await release(page)
  await page.waitForTimeout(400)
  assert.doesNotMatch(await summary.innerText(),/Do/)
  await suggested()
  await save.click()
  const saved = (await loops(page)).find(l=>l.rawText==='Drop that course')
  assert.equal(saved.kind,'let_go')
  assert.equal(saved.status,'inbox')

  await open()
  await hold()
  await field.fill('Pay rent')
  await pending()
  await field.press('Control+Enter')
  await release(page)
  await page.waitForTimeout(400)
  assert.equal((await loops(page)).find(l=>l.rawText==='Pay rent').kind,null)
  assert.equal((await calls(page)).length,6)
  await open()
  await page.evaluate(() => {window.previewTrace.reply={data:{kinds:[null]}}})
  await field.fill('Laundry')
  await pause()
  assert.deepEqual((await calls(page)).at(-1),{smartCapture:true,titles:['Laundry']})
  assert.equal(await page.locator('summary.suggested').count(),0)
  await page.evaluate(() => {window.previewTrace.reply={error:{context:{status:429}}}})
  await field.fill('Buy milk')
  await pause()
  assert.equal((await calls(page)).length,8)
  assert.equal(await page.locator('summary.suggested').count(),0)
  await page.evaluate(() => {window.previewTrace.reply={data:{kinds:['ask']}}})
  await field.fill('Call Ali tomorrow\nNeed his approval for the budget')
  await suggested()
  assert.match(await summary.innerText(),/Ask/)
  assert.deepEqual((await calls(page)).at(-1),{smartCapture:true,titles:['Call Ali tomorrow\nNeed his approval for the budget']})
  assert(await save.isEnabled())
  await close()
}

async function exercise(browser,width) {
  const page = await browser.newPage({
    viewport:{width,height:780}, isMobile:width<600, hasTouch:width<600, reducedMotion:'reduce'
  })
  const errors=[], requests=[]
  page.on('pageerror',error => errors.push(error.message))
  page.on('request',request => { if (request.url()!==url) requests.push(request.url()) })
  await page.route('**/*', route => route.request().url()===url ? route.continue() : route.abort())
  page.setDefaultTimeout(4000)
  await page.addInitScript(observePreview)
  await page.goto(url)
  await ready(page)
  assert.doesNotMatch(await page.title(),/Jev|TypeSafe/i)
  await noBrand(page)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width)
  await classifyAndShape(page)
  await manualUpdates(page)
  await editAndRetry(page)
  await page.reload()
  // Both account storage and the synthetic database must reset with every reload.
  await ready(page)
  assert.equal((await loops(page)).length,6)
  assert.equal((await stored(page,'weekend')).kind,null)
  await smartCapture(page)
  assert.deepEqual(requests,[])
  assert.deepEqual(errors,[])
  await page.close()
  console.log('PASS isolated preview, Smart Capture, Smart Sort, manual flows, stale replies and reload at',width)
}

;(async () => {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH})
  try {
    for(const width of [320,390,1200]) await exercise(browser,width)
  } finally {
    await browser.close()
  }
})().catch(error => {console.error(error);process.exitCode=1})
