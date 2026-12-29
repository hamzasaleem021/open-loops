// Requires Playwright, Chromium and the file from build.mjs. No hosted services.
const {chromium} = require('playwright')
const {pathToFileURL} = require('node:url')
const path = require('node:path')
const assert = require('node:assert/strict')

const url = pathToFileURL(path.resolve(__dirname,'../../../Open-Loops-Jev-Preview.html')).href

// Observe the preview's synthetic client. Hold one response until after cancellation
// so the test exercises a real stale response without a timing-dependent race.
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
          const call = {body:structuredClone(options.body),aborted:false,returned:false}
          trace.sent.push(call)
          options.signal?.addEventListener('abort', () => {call.aborted=true},{once:true})
          if (trace.hold) await new Promise(resolve => {trace.release=resolve})
          const result = await invoke(name,options)
          call.returned = true
          return result
        }
        return db
      }}
    }
  })
}

async function reviewFlows(page,sample) {
  const click = action => page.locator('#overlay-root [data-action="ct-'+action+'"]').click()
  const calls = () => page.evaluate(() => window.previewTrace.sent)
  const loops = () => page.evaluate(() => JSON.parse(localStorage.getItem('ol_mock_v2:demo')).loops)
  const original = await loops()
  const ride = original.find(l => l.id==='ride')
  const draft = async () => assert.equal(await page.locator('#capture-input').inputValue(),sample)
  const matches = page.locator('[data-ct-index]')
  assert.equal(ride.continuity.backup.text,'Call Metro Vans')
  assert.deepEqual(await calls(),[])
  await click('review')
  assert.equal(await matches.count(),1)
  assert(await matches.first().isChecked())
  assert.deepEqual(await calls(),[])
  await click('back')
  await draft()
  assert.deepEqual(await calls(),[])

  // An unchecked loop must be completely absent from the outgoing context.
  await click('review')
  await matches.first().uncheck()
  await click('send')
  await page.getByText('No clear match',{exact:true}).waitFor()
  assert.deepEqual((await calls())[0].body,{reviewed:true,text:sample,candidates:[]})
  await click('refine')
  assert.equal(await matches.first().isChecked(),false)
  await matches.first().check()
  assert.equal((await calls()).length,1)
  await click('back')
  await draft()

  await click('review')
  await page.evaluate(() => {window.previewTrace.hold=true})
  await click('send')
  await page.getByText('Cancel and go back',{exact:true}).click()
  await draft()
  assert((await calls())[1].aborted)
  await page.evaluate(() => {window.previewTrace.hold=false; window.previewTrace.release()})
  await page.waitForFunction(() => window.previewTrace.sent[1].returned)
  await draft()
  assert.deepEqual(await loops(),original)

  await click('review')
  await click('send')
  await page.locator('[data-action=ct-take]').waitFor()
  assert.deepEqual((await calls())[2].body,{reviewed:true,text:sample,candidates:[{
    title:ride.rawText,note:ride.promptAnswer,kind:ride.kind,sent:ride.details.sentText
  }]})
  assert.match(await page.locator('#ct-title').innerText(),/still waiting/i)
  await click('back')
  await draft()
  assert.deepEqual(await loops(),original)

  await click('review')
  await click('send')
  await click('take')
  assert.deepEqual(await loops(),original)
  assert.match(await page.locator('#overlay-root').innerText(),/Call Metro Vans/)
  await click('do')
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('ol_mock_v2:demo')).loops
    .some(l => l.id==='ride' && l.kind==='do'))
  const all = await loops()
  assert.equal(all.length,original.length)
  const after = all.find(l => l.id==='ride')
  assert.equal(after.status,'active')
  assert.equal(after.promptAnswer,'Call Metro Vans')
  assert.equal(after.rawText,ride.rawText)
  assert(!after.continuity.backup)
  assert(!after.details.sentAt)
  const history = after.continuity.events
  assert(history.some(e => e.label==='Update' && e.text===sample))
  assert(history.some(e => e.label==='Previous request' && e.text===ride.details.sentText))
  assert(history.some(e => e.id===ride.continuity.events[0].id))
  const persisted = await page.evaluate(async () =>
    (await window.supabase.createClient().from('loops').select('*').eq('id','ride').maybeSingle()).data)
  assert.equal(persisted.kind,'do')
  assert.deepEqual(persisted.continuity.events,history)
  await page.locator('#tab-now [data-action=open-menu][data-loop-id=ride]').click()
  await click('history')
  assert((await page.locator('.ct-history').innerText()).includes(sample))
  await page.keyboard.press('Escape')

  // Choosing the suggested kind only changes the draft. Saving is separate.
  await page.locator('.new-loop').click()
  const title = 'Choose between red and blue'
  await page.fill('#capture-input',title)
  await page.click('.capture-kinds summary')
  await page.click('.kind-pick.do')
  await click('review')
  assert.equal((await calls()).length,4)
  await click('send')
  await click('kind')
  assert.equal(await page.locator('.kind-pick.decide').getAttribute('aria-pressed'),'true')
  assert.equal(await page.locator('#capture-input').inputValue(),title)
  assert.deepEqual(await loops(),all)
  await page.click('[data-action="save-raw-loop"]')
  await page.locator('#tab-inbox .loop-title').first().waitFor()
  const captured = (await loops()).find(l=>l.rawText===title)
  assert.equal(captured.kind,'decide')
  assert.equal(captured.status,'inbox')

  // Shape an existing Inbox item. It should keep its original id and stay
  // untouched until the user explicitly chooses its destination.
  await page.locator('[data-action=define-raw][data-loop-id=weekend]').click()
  await click('review')
  await click('send')
  await click('kind')
  await page.locator('.define-kind-chip.decide').waitFor()
  assert.equal((await loops()).find(l=>l.id==='weekend').kind,null)
  await page.locator('[data-action=define-next][data-skip]').click()
  await page.locator('[data-action=finish-define-raw][data-status=active]').click()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('ol_mock_v2:demo')).loops
    .some(l => l.id==='weekend' && l.kind==='decide' && l.status==='active'))
  assert.equal((await calls()).length,6)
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
  const active = page.locator('#tab-now .loop-title')
  await active.first().waitFor()
  assert.equal(await active.count(),2)
  assert.match(await active.first().innerText(), /airport ride/)
  assert.match(await page.locator('.demo-strip').innerText(), /Offline Jev demo/)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width)
  await page.click('#demo-update')
  const sample = 'Bilal says he can confirm tomorrow'
  assert.equal(await page.locator('#capture-input').inputValue(),sample)
  await reviewFlows(page,sample)
  await page.click('#demo-update')
  await page.click('[data-action="save-raw-loop"]')
  await page.locator('#tab-inbox .loop-title').first().waitFor()
  assert.match(await page.locator('#tab-inbox').innerText(),/Bilal says/)
  await page.reload()
  await active.first().waitFor()
  // Both account storage and the synthetic database must reset with every reload.
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ol_mock_v2:demo')).loops.length),3)
  assert.deepEqual(requests,[])
  assert.deepEqual(errors,[])
  await page.close()
  console.log('PASS isolated preview, consent, exclusion, cancel, backup history, kind, Shape and reload at',width)
}

;(async () => {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH})
  try {
    for(const width of [320,390,1200]) await exercise(browser,width)
  } finally {
    await browser.close()
  }
})().catch(error => {console.error(error);process.exitCode=1})
