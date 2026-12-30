// Run with Node, Playwright and Chromium. Mock the same API as browser-smoke.py.
// The visual viewport shrinks independently of CSS vh, as on an overlay keyboard.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const html = fs.readFileSync(path.join(__dirname, '../open-loops.html'), 'utf8');
const mock = fs.readFileSync(path.join(__dirname, 'browser-smoke.py'), 'utf8').split("MOCK=r'''")[1].split("'''")[0];
const origin = 'http://127.0.0.1:8080';

async function check(browser, width, height, visible, top) {
  const page = await browser.newPage({
    viewport:{width,height}, isMobile:true, hasTouch:true, serviceWorkers:'block', reducedMotion:'reduce'
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const app = html.replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^>]+><\/script>/,
    '<script src="/__mock.js"></script>');
  const rows = [];
  await page.route('**/*', route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    switch (url.pathname) {
      case '/continuity.js': case '/continuity.css': case '/clay.css': case '/assets/inter-latin.woff2':
        return route.fulfill({path:path.join(__dirname,'..',url.pathname.slice(1))});
      case '/open-loops.html': return route.fulfill({contentType:'text/html; charset=utf-8', body:app});
      case '/open-loops-config.js': return route.fulfill({contentType:'application/javascript', body:
        "window.OL_CONFIG={APP_NAME:'Open Loops',SUPABASE_URL:'https://mock.supabase.co',SUPABASE_KEY:'sb_publishable_local_mock_only',STORAGE_KEY:'test'}"});
      case '/__mock.js': return route.fulfill({contentType:'application/javascript',body:mock});
      case '/__mock': {
        const q = req.postDataJSON();
        if (q.table === 'loops' && q.op === 'upsert') rows.push(q.value);
        return route.fulfill({json:{data:q.op === 'select' ? rows : null, error:null}});
      }
      default: return route.abort();
    }
  });
  await page.addInitScript(() => localStorage.setItem('test_onboarded:a', '1'));
  await page.goto(origin + '/open-loops.html');
  const keyboard = (h, y) => page.evaluate(([value,offset]) => {
    Object.defineProperties(visualViewport, {
      height:{configurable:true,value}, offsetTop:{configurable:true,value:offset}
    });
    visualViewport.dispatchEvent(new Event('resize'));
    visualViewport.dispatchEvent(new Event('scroll'));
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))));
  }, [h,y]);
  const fit = async selector => {
    const box = await page.locator(selector).boundingBox();
    assert(box && box.y >= top-1 && box.y+box.height <= top+visible+1 &&
      box.x >= 0 && box.x+box.width <= width+1, selector+' clipped at '+width);
  };
  for (const [tab, mood] of Object.entries({now:'awake',later:'sleepy',inbox:'curious',done:'proud'})) {
    await page.locator('.list-link[data-tab="'+tab+'"]').tap();
    await page.locator('#tab-'+tab+' .empty-scene .mascot-'+mood).waitFor();
  }
  await page.locator('.new-loop').tap();
  const field = page.locator('#capture-input');
  const save = '[data-action="save-raw-loop"]';
  await page.waitForFunction(() => document.activeElement.id === 'capture-input');
  await keyboard(visible,top);
  await fit('#capture-input');
  await fit(save);
  assert(await page.locator(save).isDisabled());
  assert(await page.locator('.kind-pick.ask').isHidden());
  await field.fill('x'.repeat(500));
  assert(await page.locator('#capture-counter').isVisible());
  await fit('#capture-input');
  await fit(save);
  await field.fill('Ask about the proposal');
  await field.press('Enter');
  assert.equal(await field.inputValue(), 'Ask about the proposal\n');
  assert(await page.locator('#capture-counter').isHidden());
  await page.locator('.capture-kinds summary').tap();
  await page.locator('.kind-pick.ask').tap();
  await fit(save);
  await page.locator(save).tap();
  await keyboard(height,0);
  await page.locator('#tab-inbox .loop-title').waitFor();
  await page.locator('#toast.visible .toast-action').tap();
  await page.waitForFunction(() => document.activeElement.id === 'capture-input');
  assert.equal(await field.inputValue(), '');
  await keyboard(visible, top);
  await field.fill('Call the office tomorrow at 3pm');
  await page.locator('.when-chip').tap();
  await fit(save);
  await field.press('Control+Enter');
  await keyboard(height,0);
  await page.locator('#tab-later .loop-title').waitFor();
  await page.waitForFunction(() => document.querySelector('#tab-later .loop-title').textContent.includes('Call the office'));
  assert.equal(rows.length,2);
  assert.equal(rows[0].kind,'ask');
  assert.equal(rows[0].status,'inbox');
  assert.equal(rows[1].status,'waiting');
  assert(rows[1].wake_at);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS mobile capture',width,height,visible,top);
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    for (const size of [[392,850,447,0],[320,568,258,45],[844,390,182,0]]) await check(browser,...size);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
