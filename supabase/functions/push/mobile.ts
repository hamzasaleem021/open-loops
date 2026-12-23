export function deviceToken(endpoint:string) {
  if (!/^fcm:[a-zA-Z0-9_:-]{20,4092}$/.test(endpoint)) throw Error('Invalid FCM address')
  return endpoint.slice(4)
}
export function message(endpoint:string,nudge:{title:string;body:string;query:string;tag?:string},ttl=3600) {
  return {message:{
    token:deviceToken(endpoint),
    notification:{title:nudge.title,body:nudge.body},
    data:{query:nudge.query||''},
    android:{priority:'HIGH',ttl:Math.max(0,Math.min(2419200,Math.floor(ttl)))+'s',
      notification:{tag:nudge.tag||'open-loops-nudge'}}
  }}
}
export function wakeWindow(windows:{checked_from:string;checked_to:string}[]) {
  const start=Math.min(...windows.map(w=>Date.parse(w.checked_from)))
  const end=Math.max(...windows.map(w=>Date.parse(w.checked_to)))
  if (!Number.isFinite(start)||!Number.isFinite(end)||start>=end) return null
  return {from:new Date(start).toISOString(),to:new Date(end).toISOString()}
}
