import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHandler} from '../worker/api.mjs';
import {SupabaseStorage,createStorageResolver} from '../worker/storage.mjs';
import {openLocalDB} from '../scripts/local-db.mjs';
import {mockSupabase,secret} from './helpers/supabase.mjs';
const M=createRequire(import.meta.url)('../web/model.js');
const config={DATABASE_PROVIDER:'supabase',SUPABASE_URL:'https://demo-project.supabase.co',SUPABASE_SECRET_KEY:secret};
const input={title:'Supabase 공유 모임',description:'기존 기능 유지',place:'정문 앞',capacity:3,start:new Date(Date.now()+7200000).toISOString()};
function browser(handler,env){let cookie='';return {async call(path,body,headers={}){
  const res=await handler(new Request('https://demo.test/api/'+path,{method:body===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
  if(res.headers.get('Set-Cookie'))cookie=res.headers.get('Set-Cookie').split(';')[0];return {status:res.status,body:await res.json(),cookie};
}};}

test('Supabase에서 게스트 개설·신청·동시 승인 정원·취소·삭제와 쿠폰이 유지된다',async()=>{
  const remote=mockSupabase(),handler=createHandler({},M.seed,{supabaseFetch:remote.fetch}),clients=Array.from({length:4},()=>browser(handler,config));
  const users=[];for(let n=0;n<clients.length;n++)users.push((await clients[n].call('guest',{name:'손님'+n})).body.state.user);
  const id=(await clients[0].call('meetings',input)).body.meeting.id;
  for(const c of clients.slice(1))assert.equal((await c.call('meetings/'+id+'/apply',{})).status,200);
  assert.equal((await clients[1].call('state')).body.meetings.find(m=>m.id===id).applications.length,1);
  assert.equal((await clients[1].call('meetings/'+id+'/delete',{})).status,403);
  const decisions=await Promise.all(users.slice(1).map(u=>clients[0].call('meetings/'+id+'/decide',{userId:u.id,decision:'accepted'})));
  assert.equal(decisions.filter(r=>r.status===200).length,2);assert.equal(decisions.filter(r=>r.status===409).length,1);
  assert.equal((await clients[1].call('meetings/'+id+'/cancel',{})).status,200);
  assert.equal((await clients[0].call('coupons',{id:'cafe'})).status,200);
  assert.deepEqual((await clients[0].call('state')).body.coupons,['cafe']);
  assert.deepEqual((await clients[1].call('state')).body.coupons,[]);
  assert.equal((await clients[0].call('meetings/'+id+'/delete',{})).status,200);
  assert.ok(!(await clients[1].call('state')).body.meetings.some(m=>m.id===id));
  const row=remote.tables.eight_meetings.find(m=>m.id===id);assert.equal(row.data.deleted,true);assert.equal(row.data.description,undefined);
  assert.ok(!JSON.stringify((await clients[0].call('state')).body).includes(secret));
});

test('Supabase 설정 누락·잘못된 종류는 D1에 쓰지 않고 연결 오류로 처리한다',async()=>{
  const DB=openLocalDB();try{
    const resolve=createStorageResolver();assert.throws(()=>resolve({DB,DATABASE_PROVIDER:'supabase'}),/Supabase/);
    assert.throws(()=>resolve({DB,DATABASE_PROVIDER:'unknown'}),/설정/);
    assert.throws(()=>new SupabaseStorage({...config,SUPABASE_SECRET_KEY:'sb_publishable_public'}),/서버 전용/);
    const handler=createHandler({},M.seed);const r=await handler(new Request('https://demo.test/api/guest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'손님'})}),{DB,DATABASE_PROVIDER:'supabase'});
    assert.equal(r.status,503);assert.equal((await DB.prepare('SELECT count(*) AS n FROM profiles').first()).n,0);
  }finally{DB.close();}
});

test('서버 키 헤더·레거시 키·페이지 나누기와 원격 오류의 비밀값 차단',async()=>{
  const requests=[];const storage=new SupabaseStorage(config,async(url,opts)=>{requests.push({url,opts});return Response.json(requests.length===1?Array.from({length:1000},()=>({data:{id:1}})):[{data:{id:2}}]);});
  assert.equal((await storage.meetings()).length,1001);assert.equal(requests[1].opts.headers.Range,'1000-1999');assert.equal(requests[0].opts.headers.Authorization,undefined);
  const jwt='eyJheader.payload.signature';const legacy=new SupabaseStorage({...config,SUPABASE_SECRET_KEY:undefined,SUPABASE_SERVICE_ROLE_KEY:jwt},async(_,opts)=>{assert.equal(opts.headers.Authorization,'Bearer '+jwt);return Response.json([]);});await legacy.profile('x');
  const failed=new SupabaseStorage(config,async()=>new Response(secret,{status:401}));await assert.rejects(()=>failed.profile('x'),e=>e.status===503&&!e.message.includes(secret));
});

test('실제 이전 전 Supabase로 전환하거나 공개 요청으로 이전할 수 없다',async()=>{
  const DB=openLocalDB(),remote=mockSupabase(),handler=createHandler({},M.seed,{supabaseFetch:remote.fetch});try{
    const res=await handler(new Request('https://demo.test/api/state'),{...config,DB});assert.equal(res.status,503);
    assert.equal((await browser(handler,{DB}).call('admin/storage-migration',{action:'migrate'})).status,404);
    assert.equal((await browser(handler,{DB,...config,STORAGE_MIGRATION_TOKEN:'a'.repeat(64)}).call('admin/storage-migration',{action:'migrate'})).status,401);
  }finally{DB.close();}
});

test('기존 모임·삭제 표지·세션·쿠폰 기준일을 이전하고 같은 쿠키로 관리한다',async()=>{
  const DB=openLocalDB(),remote=mockSupabase(),handler=createHandler({},M.seed,{supabaseFetch:remote.fetch});
  const env={DB,SUPABASE_URL:config.SUPABASE_URL,SUPABASE_SECRET_KEY:secret,STORAGE_MIGRATION_TOKEN:'a'.repeat(64)},owner=browser(handler,env),friend=browser(handler,env);
  try{
    const u=(await owner.call('guest',{name:'기존개설자'})).body.state.user;await friend.call('guest',{name:'기존참여자'});
    const m=(await owner.call('meetings',input)).body.meeting;await friend.call('meetings/'+m.id+'/apply',{});await owner.call('coupons',{id:'cafe'});
    const gone=(await owner.call('meetings',{...input,title:'삭제할 모임'})).body.meeting;await owner.call('meetings/'+gone.id+'/delete',{});
    const before=(await owner.call('state')).body;
    const auth={Authorization:'Bearer '+env.STORAGE_MIGRATION_TOKEN};
    const moved=await owner.call('admin/storage-migration',{action:'migrate'},auth);assert.equal(moved.status,200);assert.equal(moved.body.ready_to_switch,true);
    assert.equal((await owner.call('meetings',input)).status,503);
    await assert.rejects(()=>DB.prepare('INSERT INTO profiles (user_id,data) VALUES (?,?)').bind('late','{}').run(),/migration/);
    assert.equal((await owner.call('admin/storage-migration',{action:'migrate'},auth)).body.sha256,moved.body.sha256);
    env.DATABASE_PROVIDER='supabase';
    const after=(await owner.call('state')).body;assert.equal(after.user.id,u.id);assert.equal(after.createdAt,before.createdAt);assert.deepEqual(after.coupons,['cafe']);
    assert.deepEqual(after.meetings,before.meetings);assert.ok(remote.tables.eight_meetings.some(m=>m.id===gone.id&&m.data.deleted));
    assert.equal((await owner.call('meetings/'+m.id+'/close',{})).status,200);
    assert.equal((await owner.call('admin/storage-migration',{action:'migrate'},auth)).status,409);
    const denied=await owner.call('admin/storage-migration',{action:'status'},{Authorization:'Bearer '+'b'.repeat(64)});assert.equal(denied.status,401);
  }finally{DB.close();}
});
