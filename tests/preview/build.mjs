// Generate a stand-alone, ephemeral test fixture, never a production bundle.
// Run from any directory with node path/to/tests/preview/build.mjs.
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8')
const target = new URL('../../../Open-Loops-Smart-Sort-Preview.html', import.meta.url)
const banner = '<div class="demo-strip">Offline preview · Reload to reset</div>'
const css = `
  .demo-strip { padding:8px; width:100%; text-align:center; background:#f6e8bf; color:#352813; font-size:13px }
  .overlay-header .overlay-eyebrow::after { content:' · Demo'; color:var(--text-3) }
  [data-action="why-voice"], [data-action="sign-out"], [data-action="open-delete-account"] { display:none!important }
`
const source = read('../../open-loops.html')
const html = source
  .replace('<title>Open Loops</title>', '<title>Open Loops · Smart Sort preview</title>')
  .replace('<meta charset="UTF-8">', () => `<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; connect-src 'none'; worker-src 'none'; form-action 'none'">
<link rel="icon" href="data:,">
<script>${read('./sandbox.js')}</script>`)
  .replace(/<link\b[^>]+(?:manifest|open-loops-icon|fonts\.googleapis|fonts\.gstatic)[^>]*>/g,'')
  .replace(/<script\b[^>]+(?:open-loops-config\.js|cdn\.jsdelivr\.net\/npm\/@supabase)[^>]*><\/script>/g,'')
  .replace(/<script\b[^>]*src="(?:\.\/)?continuity\.js"[^>]*><\/script>/, () => '<script>' + read('../../continuity.js') + '</script>')
  .replace(/<link\b[^>]*href="(?:\.\/)?continuity\.css"[^>]*>/, () => '<style>' + read('../../continuity.css') + '</style>')
  .replace('AI reads titles only.', 'Simulated offline.')
  .replace('</head>', '<style>' + css + '</style></head>')
  .replace('<div class="app-body">', '$&' + banner)
  .replaceAll('href="https://', 'data-preview-disabled="https://')
  .replace("const IS_FILE = location.protocol === 'file:';", 'const IS_FILE = true;')
  .replace(/  \/\/ ── SERVICE WORKER ──[\s\S]*?(?=\r?\n\}\)\(\);\r?\n<\/script>)/, '')
assert.match(html, /data-action="ct-classify"/)
assert.doesNotMatch(html, /\bJev\b|TypeSafe|AI reads titles only\./i)
assert.doesNotMatch(html, /<script\b[^>]*src=|<link\b[^>]*href="(?!data:)|serviceWorker\.register\(|sb_publishable_|eyJhbGci/)
writeFileSync(target, html)
console.log(fileURLToPath(target))
