import {JWT} from 'npm:google-auth-library@9.15.1'
import {message} from './mobile.ts'
import type {Nudge} from './compose.ts'
import type {PushResult} from './webpush.ts'

let auth:JWT|undefined
export async function sendFCM(endpoint:string,nudge:Nudge,credential:string,ttl?:number):Promise<PushResult>{
  return deliver(credential,message(endpoint,nudge,ttl))
}

// A fixed FCM validation request. No user rows, device tokens or delivery.
export function validateFCM(credential:string):Promise<PushResult>{
  return deliver(credential,{
    validate_only:true,
    message:{topic:'open-loops-validation-only',notification:{title:'Open Loops',body:'Validation'}}
  })
}

async function deliver(credential:string,payload:object):Promise<PushResult>{
  const cfg=JSON.parse(credential || '{}')
  if(cfg.client_email!=='open-loops-push@open-loops-auxila-121296.iam.gserviceaccount.com'||!cfg.private_key||cfg.project_id!=='open-loops-auxila-121296') throw Error('FCM not configured')
  auth??=new JWT({email:cfg.client_email,key:cfg.private_key,scopes:['https://www.googleapis.com/auth/firebase.messaging']})
  const token=await auth.getAccessToken()
  if(!token.token) throw Error('No FCM access token')
  const result=await fetch('https://fcm.googleapis.com/v1/projects/'+encodeURIComponent(cfg.project_id)+'/messages:send',{
    method:'POST',headers:{Authorization:'Bearer '+token.token,'Content-Type':'application/json'},
    body:JSON.stringify(payload),signal:AbortSignal.timeout(8000)
  })
  const body=await result.json().catch(()=>null)
  const gone=result.status===404 && !!body?.error?.details?.some((e:{errorCode?:string})=>e.errorCode==='UNREGISTERED')
  return {ok:result.ok,status:[401,403].includes(result.status)?503:result.status,gone,detail:''}
}
