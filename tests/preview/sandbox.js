// Fixture only. No connection, durable storage, OS sharing, downloads or clipboard.
(() => {
  function memory() {
    const storage = Object.create(null)
    Object.defineProperties(storage, {
      length: {get: () => Object.keys(storage).length},
      key: {value: i => Object.keys(storage)[i] ?? null},
      getItem: {value: key => storage[key] ?? null},
      setItem: {value: (key, value) => {storage[key] = String(value)}},
      removeItem: {value: key => { delete storage[key] }},
      clear: {value: () => Object.keys(storage).forEach(key => delete storage[key])}
    })
    return storage
  }
  Object.defineProperties(window, {
    localStorage: {value: memory()}, sessionStorage: {value: memory()},
    open: {value: () => null}
  })
  Object.defineProperties(navigator, {
    share: {value: undefined}, clipboard: {value: undefined}, canShare: {value: undefined}
  })
  document.addEventListener('click', event => {
    if (event.target.closest('a')) event.preventDefault()
  }, true)

  const id = 'demo'
  const user = {id, email:'demo@example.invalid'}
  const key = 'ol_mock'
  window.OL_CONFIG = {
    APP_NAME:'Open Loops', STORAGE_KEY:key, SUPABASE_URL:'https://preview.supabase.co',
    SUPABASE_KEY:'nonfunctional-demo-placeholder'
  }
  localStorage.setItem(key + '_onboarded:' + id, '1')
  sessionStorage.setItem(key + '_tab:' + id, 'inbox')
  localStorage.setItem(key + '_sound', 'off')
  localStorage.setItem(key + '_sound_hinted', '1')
  const at = hours => new Date(Date.now() + hours * 3600000).toISOString()
  const base = {
    user_id:id, created_at:at(-25), updated_at:at(-2), deleted_at:null,
    completed_at:null, wake_at:null, details:{}, continuity:{}, status:'active'
  }
  const sent = 'Can you confirm six seats on Saturday?'
  const seed = [
    {...base, id:'ride', position:3, raw_text:'Saturday’s airport ride', kind:'ask',
      prompt_answer:'Bilal', details:{sentAt:at(-21),sentText:sent},
      continuity:{
        backup:{text:'Call Metro Vans',cutoff:at(1)},
        events:[{id:'ride-sent',at:at(-21),label:'Asked Bilal',text:sent}]
      }},
    {...base,id:'slides',position:2,raw_text:'Finish the pitch deck',kind:'do',
      prompt_answer:'Add the new sales figures to slide 4'},
    {...base,id:'weekend',position:1,raw_text:'Choose between the mountains and the beach',
      status:'inbox',kind:null,prompt_answer:''},
    {...base,id:'dentist',position:0,raw_text:'Dentist appointment on Friday at 3pm',
      status:'inbox',kind:null,prompt_answer:''},
    {...base,id:'design',position:-1,raw_text:'Ask Sara for the updated design',
      status:'inbox',kind:null,prompt_answer:''},
    {...base,id:'book',position:-2,raw_text:'Return the library book',
      status:'inbox',kind:'do',prompt_answer:''}
  ]
  const rows = new Map(seed.map(row => [row.id,row]))
  const success = data => ({data:structuredClone(data),error:null})
  const unavailable = () => ({data:null,error:{message:'Unavailable in this demo.'}})

  // Minimal in-memory PostgREST surface for the existing client and its offline queue.
  function from(table) {
    const filters = []
    let change, insert, opts, single, count = Infinity, orderBy
    const query = {
      eq(k,v) { filters.push(row => row[k] === v); return query },
      is(k,v) { return query.eq(k,v) },
      gt(k,v) { filters.push(row => row[k] > v); return query },
      select(fields,options) { opts = options; return query },
      order(k) { orderBy = k; return query },
      limit(n) { count = n; return query },
      maybeSingle() { single = true; return query },
      update(patch) { change = patch; return query },
      upsert(value) { insert = value; return query },
      then(resolve,reject) {
        return Promise.resolve().then(() => {
          if (table !== 'loops') return success(single ? null : [])
          if (insert) rows.set(insert.id, {...base,...rows.get(insert.id),...insert,updated_at:at(0)})
          let data = [...rows.values()].filter(row => filters.every(fn => fn(row)))
          if (change) for (const row of data) Object.assign(row, structuredClone(change), {updated_at:at(0)})
          if (orderBy) data.sort((a,b) => String(a[orderBy]).localeCompare(String(b[orderBy])))
          if (opts?.head) return {...success(null),count:data.length}
          return success(single ? data[0] ?? null : data.slice(0,count))
        }).then(resolve,reject)
      }
    }
    return query
  }
  // Simulate the bulk endpoint locally. The fixture never makes a network call.
  const sampleKind = text =>
    /^(let go of|drop|abandon)\b/i.test(text) ? 'let_go' :
    /\b(decide|choose|between)\b/i.test(text) ? 'decide' :
    /^(ask|message|ping|email|text)\b|\bse (quote|raseed)\b|سے رسید/iu.test(text) ? 'ask' :
    /^(buy|send|call|finish|write|pay|collect|add|get|book|review|submit|return)\b|\bbharna hai\b|بھرنا ہے/iu.test(text) ? 'do' :
    /\b(schedule|meeting|appointment|dentist)\b|میٹنگ/iu.test(text) ? 'schedule' : null
  async function invoke(name,{body}) {
    if (name === 'intelligence' && body.loopDump === true) {
      // Offline interaction demo only. The real function evaluates the whole passage.
      await new Promise(resolve => setTimeout(resolve, 500))
      const loops = [], review = []
      const seen = new Set()
      if (typeof dumpPieces !== 'function') return unavailable()
      const parts = dumpPieces(body.text)
      let start = 0
      for (const [i, part] of parts.entries()) {
        const after = body.text.indexOf(part, start) + part.length
        const end = i === parts.length-1 ? body.text.length : body.text.indexOf(parts[i+1], after)
        const rawText = dumpTitle(body.text.slice(start,end))
        const key = rawText.toLowerCase().replace(/[.!?]+$/,'')
        const kind = sampleKind(rawText)
        const reason = seen.has(key) ? 'duplicate' : /^(done|already|finished|cancelled)\b/i.test(rawText) ? 'closed' :
          /^(i feel|i'm tired)\b/i.test(rawText) ? 'context' : 'open'
        if (reason === 'open') loops.push({rawText,kind})
        seen.add(key)
        review.push({start,end,kind,reason})
        start = end
      }
      return success({loops,review})
    }
    if (name !== 'intelligence' || !Array.isArray(body.titles) ||
        !(body.reviewed === true || (body.smartCapture === true && body.titles.length === 1)) ||
        !body.titles.length || body.titles.length > 8) return unavailable()
    await new Promise(resolve => setTimeout(resolve, 260))
    const kinds = body.titles.map(sampleKind)
    return success({kinds})
  }
  window.supabase = {createClient: () => ({
    from, functions:{invoke},
    auth:{
      getSession:async () => success({session:{user,access_token:'demo'}}),
      onAuthStateChange:() => ({data:{subscription:{unsubscribe(){}}}}),
      signOut:async () => unavailable(),
      signInWithOtp:async () => unavailable()
    },
    channel:() => ({on(){return this},subscribe(fn){setTimeout(() => fn('SUBSCRIBED'),0);return this}}),
    removeChannel(){}, rpc:async () => unavailable()
  })}
})()
