// Generate a stand-alone, ephemeral test fixture, never a production bundle.
// Run from any directory with node path/to/tests/preview/build.mjs.
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8')
const design = process.argv.includes('--clay')
const captureDemo = process.argv.includes('--capture')
const dumpDemo = process.argv.includes('--dump')
const target = new URL(dumpDemo ? '../../../Open-Loops-Loop-Dump.html' : captureDemo ? '../../../Open-Loops-Smart-Capture.html' :
  design ? '../../../Open-Loops-Clay.html' : '../../../Open-Loops-Smart-Sort-Preview.html', import.meta.url)
const embedded = (name,mime) => 'data:' + mime + ';base64,' + readFileSync(new URL('../../assets/'+name,import.meta.url)).toString('base64')
const style = read('../../clay.css')
  .replace('./assets/inter-latin.woff2',embedded('inter-latin.woff2','font/woff2'))
const threadStyle = read('../../untangle.css').replace(/\.\/assets\/(untangle-[a-z]+\.webp)/g, (_,name) => embedded(name,'image/webp'))
const source = read('../../open-loops.html')
  .replace('<link rel="stylesheet" href="untangle.css">', () => '<style>' + threadStyle + '</style>')
  .replace('return window.isSecureContext &&', 'return false && window.isSecureContext &&')
// Exercise the app's actual on-device splitting and title cleanup. Only
// categorization is simulated in this standalone, network-disabled page.
const splitHelpers = source.slice(source.indexOf('  function dumpPieces('), source.indexOf('  function dumpRows('))
assert.match(splitHelpers, /function dumpTitle\(/)
const fixture = read('./sandbox.js')
  .replace('  // Simulate the bulk endpoint', () => splitHelpers + '  // Simulate the bulk endpoint')
  .replace("id, 'inbox')",design ? "id, 'now')" : "id, 'inbox')")
  .replace("cutoff:at(1)",design ? "cutoff:evening" : "cutoff:at(1)")
  .replace("const base = {",design ? `const cutoff = new Date()
  cutoff.setHours(18,0,0,0)
  if (+cutoff <= Date.now()+3600000) cutoff.setDate(cutoff.getDate()+1)
  const evening = cutoff.toISOString()
  const base = {` : "const base = {")
const banner = dumpDemo ? '<div class="demo-strip">Untangle demo Â· Simulated results Â· Reload to reset</div>' :
  captureDemo ? '<div class="demo-strip">Smart Capture demo Â· Local simulation Â· Reload to reset</div>' :
  '<div class="demo-strip">Offline preview Â· Reload to reset</div>'
const css = `
  .demo-strip { text-align:center; padding:5px; background:#f6f4e9; color:#4c635b; font-size:11px; }
  @media(min-width:900px){.demo-strip{position:absolute;top:8px;right:24px;border-radius:8px;padding-inline:9px}}
  .overlay-header .overlay-eyebrow::after { content:' Â· Demo'; color:var(--text-3) }
  [data-action="why-voice"], [data-action="sign-out"], [data-action="open-delete-account"] { display:none!important }
`
const html = source
  .replace('<title>Open Loops</title>', '<title>Open Loops Â· Smart Sort preview</title>')
  .replace('<meta charset="UTF-8">', () => `<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; base-uri 'none'; connect-src 'none'; worker-src 'none'; form-action 'none'">
<link rel="icon" href="data:,">
<script>${fixture}</script>`)
  .replace(/<link\b[^>]+(?:manifest|open-loops-icon|fonts\.googleapis|fonts\.gstatic)[^>]*>/g,'')
  .replace(/<script\b[^>]+(?:open-loops-config\.js|cdn\.jsdelivr\.net\/npm\/@supabase)[^>]*><\/script>/g,'')
  .replace(/<script\b[^>]*src="(?:\.\/)?continuity\.js"[^>]*><\/script>/, () => '<script>' + read('../../continuity.js') + '</script>')
  .replace(/<link\b[^>]*href="(?:\.\/)?continuity\.css"[^>]*>/, () => '<style>' + read('../../continuity.css') + '</style>')
  .replace('AI reads titles only.', 'Sorts by title. You can undo.')
  .replace(/Your loops sync across devices\. Search runs here[^<]+/, 'This preview uses sample data. Sorting runs locally and reloading resets all changes.')
  .replace('<link rel="stylesheet" href="clay.css">', () => '<style>' + style + '</style>')
  .replace('Open Loops Â· Smart Sort preview',dumpDemo ? 'Open Loops Â· Untangle demo' : captureDemo ? 'Open Loops Â· Smart Capture demo' : design ? 'Open Loops Â· Interactive preview' : 'Open Loops Â· Smart Sort preview')
  .replace(/(<span id="dump-note">).*?<\/span>/, '$1Offline demo with simulated results. No text leaves this page.</span>')
  .replace(/(<p id="capture-notice">).*?<\/p>/, '$1This preview simulates suggestions locally. No text leaves this page.</p>')
  .replace("const seed = [",design ? `const seed = [
    {...base,id:'venue',position:1.9,raw_text:'Choose a workshop venue',kind:'decide',prompt_answer:'Garden studio or the library'},
    {...base,id:'dinner',position:1.8,raw_text:'Dinner with the team on Friday at 7pm',kind:'schedule',prompt_answer:''},
    {...base,id:'flowers',position:1.7,raw_text:'Order flowers for Ammi',kind:'do',status:'waiting',wake_at:at(26),prompt_answer:'Ask for white lilies'},
    {...base,id:'ticket',position:1.6,raw_text:'Book the train tickets',kind:'do',status:'released',completed_at:at(-4),details:{outcome:'done'}},` : 'const seed = [')

  .replace('<link rel="icon" href="data:,">', () => '<link rel="icon" href="' + embedded('../open-loops-icon-192-v4.png','image/png') + '">')
  .replace('</head>', '<style>' + css + '</style></head>')
  .replace('<div class="app-body">', '$&' + banner)
  .replace('</body>', captureDemo || dumpDemo ? `<script>
    window.addEventListener('load', () => {
      const open = () => {
        if (!document.querySelector('#app-main [data-action="ct-classify"]:enabled')) return requestAnimationFrame(open)
        document.querySelector('${dumpDemo ? '[data-action=start-loop-dump]' : '.new-loop'}').click()
        ${dumpDemo ? `
        document.querySelector('[data-action=dump-type]').click()
        const draft = document.getElementById('loop-dump-input')
        draft.value = 'Pay the electricity bill, ask Ali for the quote and book the dentist'
        draft.dispatchEvent(new Event('input', {bubbles:true}))` : ''}
      }
      open()
    })
  </script></body>` : '</body>')
  .replace('placeholder="Write a thoughtâ€¦"', captureDemo ? 'placeholder="Try Ask Sarah for the invoice tomorrow at 3pm"' : '$&')
  .replaceAll('href="https://', 'data-preview-disabled="https://')
  .replace("const IS_FILE = location.protocol === 'file:';", 'const IS_FILE = true;')
  .replace(/  \/\/ â”€â”€ SERVICE WORKER â”€â”€[\s\S]*?(?=\r?\n\}\)\(\);\r?\n<\/script>)/, '')
assert.match(html, /data-action="ct-classify"/)
assert.doesNotMatch(html, /\bJev\b|TypeSafe|AI reads titles only\./i)
assert.doesNotMatch(html, /<script\b[^>]*src=|<link\b[^>]*href="(?!data:)|serviceWorker\.register\(|sb_publishable_|eyJhbGci/)
writeFileSync(target, html)
console.log(fileURLToPath(target))
