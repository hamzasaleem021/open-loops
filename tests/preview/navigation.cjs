// Run after node tests/preview/build.mjs --clay. Use only the offline fixture.
const { chromium } = require('playwright')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const url = 'http://127.0.0.1:8129/'
const html = readFileSync(path.resolve(__dirname,'../../../Open-Loops-Clay.html'),'utf8')
  .replace('const seed = [', `const seed = [
    ...Array.from({length:100},(_,i)=>({...base,id:'row-'+i,position:-50-i,
      raw_text:'Inbox item '+i,kind:'do',status:'inbox',prompt_answer:''})),`)

async function check(browser,width,height) {
  const mobile = width<900
  const p = await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:true,
    reducedMotion:width===320?'reduce':'no-preference',serviceWorkers:'block'})
  p.setDefaultTimeout(4000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>r.request().url()===url
    ? r.fulfill({body:html,contentType:'text/html; charset=utf-8'}) : r.abort())
  await p.goto(url)
  await p.waitForSelector('.is-focus')
  await p.evaluate(()=>document.fonts.ready)
  const tab = key=>p.locator('#bottom-nav .list-link[data-tab="'+key+'"]')
  const current = p.locator('#bottom-nav [aria-current=page]')
  const scroll = ()=>p.evaluate(()=>scrollY)
  const select = async key=>{
    await tab(key).tap()
    assert.equal(await current.getAttribute('data-tab'),key)
    assert.equal(await current.locator('.nav-mark').isVisible(),mobile)
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
  }
  const cells = await p.locator('#bottom-nav button').evaluateAll(buttons=>buttons.map(el=>{
    const {width,height}=el.getBoundingClientRect()
    return [width,height]
  }))
  assert.equal(cells.length,5)
  assert(cells.every(([w,h])=>w>=48 && h>=48))
  await select('inbox')
  assert.equal(await tab('inbox').getAttribute('aria-label'),'Inbox, 104')
  assert.equal(await tab('inbox').locator('.list-count').textContent(),'99+')
  if(mobile){
    assert.equal(await tab('inbox').locator('.list-count').isVisible(),false)
    assert.equal(await p.locator('.page-title .nav-total').textContent(),'104')
    const add=await p.locator('.new-loop').boundingBox()
    const last=await tab('done').boundingBox()
    assert(last.x+last.width<add.x)
    assert.equal(await p.getByRole('button',{name:'Capture',exact:true}).count(),1)
  }
  await p.evaluate(()=>window.scrollTo({top:417,behavior:'instant'}))
  assert.equal(await scroll(),417)
  await select('later')
  assert.equal(await scroll(),0)
  await select('done')
  await select('inbox')
  const expected=mobile?417:0
  assert.equal(await scroll(),expected)
  await p.tap('#bottom-nav .new-loop')
  await p.waitForSelector('#capture-input')
  if (mobile) await p.tap('#overlay-root .overlay-backdrop',{position:{x:15,y:15}})
  else await p.tap('#overlay-root .overlay-close')
  await p.waitForSelector('#capture-input',{state:'hidden'})
  assert.equal(await current.getAttribute('data-tab'),'inbox')
  assert.equal(await scroll(),expected)
  await select('inbox')
  await p.waitForFunction(()=>window.scrollY===0)
  await select('now')
  assert.deepEqual(errors,[])
  await p.close()
  console.log('PASS navigation, count, Capture, switching and reselect at',width,height)
}
;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  try{for(const [w,h] of [[320,568],[412,915],[844,390],[1200,850]]) await check(browser,w,h)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
