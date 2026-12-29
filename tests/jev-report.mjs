// Re-score the recorded synthetic run offline, without spending API credits.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {cases} from './jev-cases.mjs'
const rows = cases()
const observed = JSON.parse(readFileSync(new URL('./jev-observations.json',import.meta.url)))
assert.equal(rows.length,500)
assert.equal(new Set(rows.map(r=>r.input.text)).size,500)
assert.equal(observed.length,rows.length)
const results = rows.map(({language,label,match,input},i)=>{
  const [tokens,kind,index,progress] = observed[i]
  assert(tokens>0 && (index===null || !!input.candidates[index]))
  const expectNone = label==='ambiguous' || label==='unrelated'
  const offered = kind!==null || index!==null
  const exact = expectNone ? !offered : index===match && (kind??progress)===label
  return {language,tokens,exact,expectNone,offered,wrongLoop:index!==null && index!==match,
    falseFulfillment:progress==='fulfilled' && !exact}
})
for (const language of ['en','ur-Latn','all']) {
  const group=results.filter(r=>language==='all'||r.language===language)
  const count=key=>group.filter(r=>r[key]).length
  console.log(language,{cases:group.length, exact:count('exact'), expectedAbstentions:count('expectNone'),
    offered:count('offered'), wrongLoop:count('wrongLoop'),falseFulfillment:count('falseFulfillment'),
    tokens:group.reduce((sum,r)=>sum+r.tokens,0)})
}
