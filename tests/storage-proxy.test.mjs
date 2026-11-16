import {test} from 'node:test';
import assert from 'node:assert/strict';
import {storageProxy} from '../supabase/functions/eight-storage/index.ts';
import {SupabaseStorage} from '../worker/storage.mjs';
const token='a'.repeat(64),testHash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))].map(n=>n.toString(16).padStart(2,'0')).join('');
const env=n=>({SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'private-jwt'})[n];
test('서버 함수는 공개 키만으로 호출할 수 없으며 테이블·메서드와 경로를 제한한다',async()=>{
  let touched=0;const fetch=async()=>{touched++;return Response.json([]);};
  for(const value of ['', 'b'.repeat(64)]){
    const r=await storageProxy(new Request('https://project.supabase.co/functions/v1/eight-storage/eight_profiles',{headers:{'X-Eight-Backend-Token':value}}),env,fetch,testHash);assert.equal(r.status,401);
  }
  for(const [path,method] of [['auth/users','GET'],['other_table','GET'],['eight_profiles','DELETE']]){
    const r=await storageProxy(new Request('https://project.supabase.co/functions/v1/eight-storage/'+path,{method,headers:{'X-Eight-Backend-Token':token}}),env,fetch,testHash);assert.equal(r.status,404);
  }
  assert.equal(touched,0);
});
test('서버 함수는 서비스 키로만 DB를 호출하고 서버 연결 키·요청 헤더를 전달하지 않는다',async()=>{
  const body={p_id:'m1',p_revision:0,p_data:{id:'m1'}},request=new Request('https://project.supabase.co/functions/v1/eight-storage/rpc/eight_compare_and_swap',{method:'POST',headers:{'X-Eight-Backend-Token':token,apikey:'public-key',Prefer:'return=representation'},body:JSON.stringify(body)});
  const r=await storageProxy(request,env,async(url,options)=>{assert.equal(url,'https://project.supabase.co/rest/v1/rpc/eight_compare_and_swap');assert.equal(options.headers.get('Authorization'),'Bearer private-jwt');assert.equal(options.headers.get('X-Eight-Backend-Token'),null);assert.equal(options.headers.get('apikey'),'private-jwt');assert.deepEqual(JSON.parse(options.body),body);return Response.json(true);},testHash);
  assert.equal(await r.json(),true);assert.equal(r.headers.get('apikey'),null);assert.equal(r.headers.get('Cache-Control'),'no-store');
});
test('Sites 서버의 프록시 설정에는 공개 키 외에 서버 전용 토큰이 필수다',async()=>{
  const config={SUPABASE_URL:'https://project.supabase.co',SUPABASE_PROXY_URL:'https://project.supabase.co/functions/v1/eight-storage',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_example',SUPABASE_BACKEND_TOKEN:token};
  assert.throws(()=>new SupabaseStorage({...config,SUPABASE_BACKEND_TOKEN:''}),/설정/);
  const storage=new SupabaseStorage(config,async(url,options)=>{assert.equal(new URL(url).pathname,'/functions/v1/eight-storage/eight_profiles');assert.equal(options.headers.apikey,config.SUPABASE_PUBLISHABLE_KEY);assert.equal(options.headers['X-Eight-Backend-Token'],token);assert.equal(options.headers.Authorization,undefined);return Response.json([{data:{id:'u1'}}]);});
  assert.deepEqual(await storage.profile('u1'),{id:'u1'});
});
