"""Chromium UI smoke tests using a local, mocked Supabase API. No production requests.
Draft harness; execution here was blocked before navigation.
Run: python tests/browser-smoke.py (requires playwright + Chromium and permitted localhost navigation).
"""
import json, pathlib, re, threading, time, os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
lock=threading.Lock(); rows={}; failures=set(); calls=[]
MOCK=r'''
window.supabase={createClient(){
 let cb; const account=()=>sessionStorage.getItem('mock-account')||'a';
 const session=()=>account()==='out'?null:{user:{id:account(),email:account()+'@test.invalid'},access_token:'mock'};
 window.mockSignIn=(id)=>{sessionStorage.setItem('mock-account',id);cb?.('SIGNED_IN',session());};
 function query(table){let q={table,op:'select',filters:[]}; const b={
 select(fields,opts){q.fields=fields;q.opts=opts;return b},is(k,v){q.filters.push([k,'eq',v]);return b},eq(k,v){q.filters.push([k,'eq',v]);return b},gt(k,v){q.filters.push([k,'gt',v]);return b},order(k,v){q.order=k;q.asc=v.ascending;return b},limit(n){q.limit=n;return b},
 upsert(v){q.op='upsert';q.value=v;return b},update(v){q.op='update';q.value=v;return b},delete(){q.op='delete';return b},maybeSingle(){q.single=true;return b},then(resolve,reject){return request(q).then(resolve,reject)}};return b;}
 async function request(q){try{return await (await fetch('/__mock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...q,account:account()})})).json()}catch(e){return {data:null,error:{message:'network'}}}}
 return {auth:{getSession:async()=>({data:{session:session()},error:null}),onAuthStateChange:f=>{cb=f;return {data:{subscription:{unsubscribe(){}}}}},signOut:async()=>{sessionStorage.setItem('mock-account','out');cb?.('SIGNED_OUT',null);return {error:null}}},from:query,rpc:(name,payload)=>request({op:'rpc',name,payload}),channel(){const ch={on(){return ch},subscribe(f){setTimeout(()=>f('SUBSCRIBED'),0);return ch}};return ch},removeChannel(){},realtime:{setAuth(){}},functions:{invoke:async()=>({error:null,data:{}})}};
}};
'''
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path.split('?')[0]=='/open-loops.html':
   data=(ROOT/'open-loops.html').read_text(encoding='utf8');data=re.sub(r'<script src="https://cdn\.jsdelivr\.net/npm/@supabase[^>]+></script>', '<script src="/__mock.js"></script>', data, count=1);data=re.sub(r'<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>', '', data);return self.respond(data.encode(),'text/html; charset=utf-8')
  if self.path=='/__mock.js':return self.respond(MOCK.encode(),'application/javascript')
  if self.path=='/open-loops-config.js':return self.respond(b"window.OL_CONFIG={APP_NAME:'Open Loops',SUPABASE_URL:'https://mock.supabase.co',SUPABASE_KEY:'sb_publishable_local_mock_only',VAPID_PUBLIC_KEY:null,STORAGE_KEY:'open_loops_data'};",'application/javascript')
  super().do_GET()
 def respond(self,data,typ='application/json'):
  self.send_response(200);self.send_header('Content-Type',typ);self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
 def do_POST(self):
  assert self.path=='/__mock';q=json.loads(self.rfile.read(int(self.headers['Content-Length'])));user=q['account'];out={'data':None,'error':None}
  with lock:
   calls.append(q)
   if user in failures:out={'data':None,'error':{'message':'offline mock'}}
   elif q['op']=='rpc':
    if q['name']=='batch_upsert_loops':
     for l in q['payload']['p_loops']:rows[l['id']]={'id':l['id'],'user_id':user,'raw_text':l['rawText'],'kind':l['kind'],'status':l['status'],'prompt_answer':l['promptAnswer'],'position':l['position'],'created_at':l['createdAt'],'updated_at':l['createdAt'],'completed_at':l['completedAt'],'wake_at':l['wakeAt'],'details':l['details'],'deleted_at':None}
   elif q['table']=='loops':
    matching=[v for v in rows.values() if v['user_id']==user and all((v.get(k)==x if op=='eq' else str(v.get(k))>str(x)) for k,op,x in q['filters'])]
    if q['op']=='upsert':
     v=q['value'].copy();v.setdefault('deleted_at',None);v.setdefault('continuity',{});v['updated_at']='2026-12-15T00:00:00Z';rows[v['id']]=v
    elif q['op']=='update':
     for v in matching:v.update(q['value'])
     out['data']={'id':matching[0]['id']} if matching else None
    elif q['op']=='select':
     if q.get('opts',{}).get('head'):out['count']=len(matching)
     else:
      if q.get('order'):matching.sort(key=lambda v:v[q['order']],reverse=not q['asc'])
      out['data']=(matching[0] if matching else None) if q.get('single') else matching[:min(q.get('limit',100),100)]
  self.respond(json.dumps(out).encode())
def wait(test, timeout=8):
 end=time.monotonic()+timeout
 while time.monotonic()<end:
  if test():return
  time.sleep(.05)
 raise AssertionError('timed out')
def seed(user,n):
 for i in range(n):
  id=f'{user}-{i:05d}';rows[id]={'id':id,'user_id':user,'raw_text':f'private {user} {i}','kind':'do','status':'released','prompt_answer':'','position':i,'created_at':'2026-01-01T00:00:00Z','updated_at':'2026-01-01T00:00:00Z','completed_at':'2026-01-02T00:00:00Z','wake_at':None,'details':{},'deleted_at':None}
seed('a',2305);seed('b',1)
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}';url=origin+'/open-loops.html'
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
 ctx=browser.new_context(service_workers='block',accept_downloads=True,viewport={'width':1200,'height':850},timezone_id='Asia/Karachi')
 ctx.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin+'/') else route.abort())
 ctx.add_init_script("localStorage.setItem('open_loops_data_onboarded:a','1');localStorage.setItem('open_loops_data_onboarded:b','1');")
 errs=[]
 def newpage():
  p=ctx.new_page();p.on('pageerror',lambda e:errs.append(str(e)));p.goto(url,timeout=10000);p.locator('[data-action=open-capture]:visible').first.wait_for();return p
 def capture(p,text):
  p.locator('[data-action=open-capture]:visible').first.click();p.locator('#capture-input').fill(text);p.locator('[data-action=save-raw-loop]').click();
 p=newpage();p.wait_for_function("JSON.parse(localStorage.getItem('open_loops_data_v2:a')||'{}').loops?.length===2305")
 print('PASS: actual browser boot, 2,305 archived loops paginated',flush=True)
 p.locator('#settings-btn').click();
 with p.expect_download() as dl:p.locator('[data-action=export-loops]').click()
 payload=json.load(open(dl.value.path()));assert len(payload['loops'])==2305
 print('PASS: actual browser downloads all 2,305 loops',flush=True)
 p.locator('[data-action=close-overlay]:visible').first.click();q=newpage();
 # Both tabs share localStorage and a mock server, with writes made offline.
 ctx.set_offline(True);capture(p,'Offline from tab one');capture(q,'Offline from tab two');
 assert p.evaluate("Object.keys(localStorage).filter(k=>k.includes('op')&&k.endsWith(':a')).length")>=2
 ctx.set_offline(False)
 p.bring_to_front();q.bring_to_front();
 for _ in range(100):
  if all(any(v['raw_text']==t for v in rows.values()) for t in ['Offline from tab one','Offline from tab two']):break
  p.wait_for_timeout(100)
 else:raise AssertionError('offline operations did not drain')
 print('PASS: two Chromium tabs, offline capture and reconnect drain',flush=True)
 # Simulate sign-in as another account, verify cache and exported view isolated.
 p.evaluate("window.mockSignIn('b')");p.wait_for_function("JSON.parse(localStorage.getItem('open_loops_data_v2:b')||'{}').loops?.length===1")
 p.locator('#settings-btn').click();
 with p.expect_download() as dl:p.locator('[data-action=export-loops]').click()
 payload=json.load(open(dl.value.path()));assert len(payload['loops'])==1 and payload['loops'][0]['text']=='private b 0'
 print('PASS: account switch and isolated export in browser',flush=True)
 assert not errs,errs
 browser.close()
server.shutdown()
