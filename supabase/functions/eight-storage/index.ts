// This Edge Function holds the Supabase service key in its runtime environment.
// Its own server-to-server credential is hashed here; the original exists only
// in the Sites secret store, never in Expo/web bundles or this source tree.
export const BACKEND_TOKEN_SHA256='5cc581c76ca873de6d625f0a1d6e4738f492f406c12ba1bca94f541a0c4ad5d5';
const allowed=new Set(['eight_profiles','eight_meetings','eight_coupons','eight_metadata','eight_guest_sessions','rpc/eight_bootstrap','rpc/eight_compare_and_swap','rpc/eight_import_legacy','rpc/eight_import_d1','rpc/eight_change_credits']);
export async function storageProxy(request:Request,env:(name:string)=>string|undefined,transport:typeof fetch=fetch,expectedHash=BACKEND_TOKEN_SHA256){
  const reject=(status:number)=>new Response(JSON.stringify({error:'Storage access denied'}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  const token=request.headers.get('X-Eight-Backend-Token')||'';
  if(!/^[a-f0-9]{64}$/.test(token))return reject(401);
  const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))].map(n=>n.toString(16).padStart(2,'0')).join('');
  let difference=0;for(let i=0;i<digest.length;i++)difference|=digest.charCodeAt(i)^expectedHash.charCodeAt(i);
  if(difference)return reject(401);
  const incoming=new URL(request.url),path=incoming.pathname.split('/eight-storage/')[1];
  if(!allowed.has(path)||!['GET','POST'].includes(request.method))return reject(404);
  const base=env('SUPABASE_URL'),key=env('SUPABASE_SERVICE_ROLE_KEY');
  if(!base||!key)return reject(503);
  const url=new URL(base+'/rest/v1/'+path);url.search=incoming.search;
  const headers=new Headers({apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'});
  for(const name of ['Prefer','Range','Range-Unit'])if(request.headers.has(name))headers.set(name,request.headers.get(name)!);
  const declared=Number(request.headers.get('Content-Length')||0);if(declared>10*1024*1024)return reject(413);
  const body=request.method==='POST'?await request.text():undefined;
  if(body&&new TextEncoder().encode(body).length>10*1024*1024)return reject(413);
  try{
    const response=await transport(url.href,{method:request.method,headers,body,signal:AbortSignal.timeout(30000)});
    const resultHeaders=new Headers({'Content-Type':'application/json','Cache-Control':'no-store'});
    for(const name of ['Content-Range','Range-Unit'])if(response.headers.has(name))resultHeaders.set(name,response.headers.get(name)!);
    return new Response(response.body,{status:response.status,headers:resultHeaders});
  }catch{return reject(503);}
}
// Node can import the handler for tests; only the deployed Deno entrypoint serves.
declare const Deno:{env:{get(name:string):string|undefined};serve(handler:(request:Request)=>Promise<Response>):void};
if(typeof Deno!=='undefined')Deno.serve(request=>storageProxy(request,name=>Deno.env.get(name)));
