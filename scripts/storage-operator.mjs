// Operator-only utility. Inputs, including server credentials, arrive on hidden
// stdin. Only status/counts are written to stdout; no database records or keys.
let raw='';
const terminal=process.stdin.isTTY;
if(terminal)process.stdin.setRawMode(true);
process.stdin.setEncoding('utf8');
process.stderr.write('Ready for storage operator JSON on stdin (input is hidden).\n');
const input=await new Promise((resolve,reject)=>{
  const finish=()=>{process.stdin.removeListener('data',read);process.stdin.pause();if(terminal)process.stdin.setRawMode(false);try{resolve(JSON.parse(raw));}catch{reject(new Error('Invalid operator input'));}};
  function read(chunk){raw+=chunk;if(raw.includes('\n')||raw.includes('\r'))finish();}
  process.stdin.on('data',read);process.stdin.once('end',finish);process.stdin.resume();
});
const get=async(url,options={})=>{
  const r=await fetch(url,{...options,signal:AbortSignal.timeout(60000)});
  if(!r.ok){const error=await r.json().catch(()=>null);let message=typeof error?.error==='string'?error.error.slice(0,200):'';for(const name of ['backendToken','migrationToken','publishable'])if(input[name])message=message.split(input[name]).join('[redacted]');throw new Error('Storage verification failed: HTTP '+r.status+(message?' '+message:''));}
  return r.json();
};
try{
  if(input.action==='verify-proxy'){
    const r=await fetch(input.url+'/functions/v1/eight-storage/eight_metadata',{headers:{apikey:input.publishable},signal:AbortSignal.timeout(15000)});
    if(r.status!==401)throw new Error('Unauthenticated proxy was not rejected');
    const direct=await fetch(input.url+'/rest/v1/eight_guest_sessions?select=user_id&limit=1',{headers:{apikey:input.publishable},signal:AbortSignal.timeout(15000)});
    if(![401,403,404].includes(direct.status))throw new Error('Public database access was not rejected');
    await get(input.url+'/functions/v1/eight-storage/eight_metadata?select=value&key=eq.createdAt',{headers:{apikey:input.publishable,'X-Eight-Backend-Token':input.backendToken}});
    console.log(JSON.stringify({server_proxy:true,public_access_denied:true}));
  }else if(['migrate','status'].includes(input.action)){
    const result=await get(input.site+'/api/admin/storage-migration',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+input.migrationToken},body:JSON.stringify({action:input.action})});
    console.log(JSON.stringify(result));
  }else throw new Error('Unknown operator action');
}catch(e){console.error(e.message);process.exitCode=1;}
