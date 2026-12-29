// Generate a stand-alone, ephemeral test fixture, never a production bundle.
// Run from any directory with node path/to/tests/preview/build.mjs.
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8')
const target = new URL('../../../Open-Loops-Jev-Preview.html', import.meta.url)
const banner = `<section class="demo-strip" aria-label="Offline preview">
  <div><strong>Offline Jev demo</strong><small>Reload to reset.</small></div>
  <button type="button" id="demo-update">Try Bilal’s update →</button>
</section>`
const css = `
  .demo-strip { display:flex; flex-wrap:wrap; align-items:center; justify-content:center; gap:8px clamp(8px,3vw,24px);
    padding:8px; width:100%; background:#f6e8bf; color:#352813; font-size:13px }
  .demo-strip small { display:block; margin-top:2px; font-size:12px }
  .demo-strip button { border:1px solid #c1ae75; border-radius:22px; background:#fffbf3;
    padding:8px 11px; font-size:13px; font-weight:600; min-height:44px }
  .demo-strip button:hover { background:#fff }
  .overlay-header .overlay-eyebrow::after { content:' · Demo'; color:var(--text-3) }
  [data-action="why-voice"], [data-action="sign-out"], [data-action="open-delete-account"] { display:none!important }
`
const source = read('../../open-loops.html')
const html = source
  .replace('<title>Open Loops</title>', '<title>Open Loops · Simulated Jev demo</title>')
  .replace('<meta charset="UTF-8">', () => `<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; connect-src 'none'; worker-src 'none'; form-action 'none'">
<link rel="icon" href="data:,">
<script>${read('./sandbox.js')}</script>`)
  .replace(/<link\b[^>]+(?:manifest|open-loops-icon|fonts\.googleapis|fonts\.gstatic)[^>]*>/g,'')
  .replace(/<script\b[^>]+(?:open-loops-config\.js|cdn\.jsdelivr\.net\/npm\/@supabase)[^>]*><\/script>/g,'')
  .replace(/<script\b[^>]*src="(?:\.\/)?continuity\.js"[^>]*><\/script>/, () => '<script>' + read('../../continuity.js') + '</script>')
  .replace(/<link\b[^>]*href="(?:\.\/)?continuity\.css"[^>]*>/, () => '<style>' + read('../../continuity.css') + '</style>')
  .replace('TypeSafe AI will review this text and any checked loops.', 'This offline demo replays Bilal’s example and simulates other reviews. No data leaves this page.')
  .replace('This sends one made-up example to TypeSafe AI using the project’s credits. Your own loops stay private.', 'This offline example uses a saved Jev response. No credits are used.')
  .replace('Send to Jev','Preview suggestion')
  .replace('Jev responded','Sample response')
  .replace('Checking with Jev…','Checking example…')
  .replace('</head>', '<style>' + css + '</style></head>')
  .replace('<div class="app-body">', '$&' + banner)
  .replaceAll('href="https://', 'data-preview-disabled="https://')
  .replace("const IS_FILE = location.protocol === 'file:';", 'const IS_FILE = true;')
  .replace(/  \/\/ ── SERVICE WORKER ──[\s\S]*?(?=\r?\n\}\)\(\);\r?\n<\/script>)/, '')
assert.match(html, /id="demo-update"/)
assert.doesNotMatch(html, /<script\b[^>]*src=|<link\b[^>]*href="(?!data:)|serviceWorker\.register\(|sb_publishable_|eyJhbGci/)
writeFileSync(target, html)
console.log(fileURLToPath(target))
