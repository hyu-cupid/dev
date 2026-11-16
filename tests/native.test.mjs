import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {openLocalDB} from '../scripts/local-db.mjs';
import {createHandler} from '../worker/api.mjs';
const M=createRequire(import.meta.url)('../web/model.js');
test('네이티브 세션은 재실행 후 복구되고 웹 게스트와 모임을 공유한다',async()=>{
  const DB=openLocalDB(),handle=createHandler({},M.seed);
  async function call(path,body,headers={}){const r=await handle(new Request('https://demo.test/api/'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),{DB});return {status:r.status,data:await r.json(),headers:r.headers};}
  try{
    const guest=await call('guest',{name:'앱 사용자'},{'X-Eight-Client':'native'});
    assert.match(guest.data.sessionToken,/^[a-f0-9]{64}$/);
    const auth={'X-Eight-Client':'native',Authorization:'Bearer '+guest.data.sessionToken};
    assert.equal((await call('state',undefined,auth)).data.user.id,guest.data.state.user.id);
    const created=await call('meetings',{title:'앱에서 개설',place:'학생식당',description:'공유 확인',capacity:4,start:new Date(Date.now()+3600000).toISOString()},auth);
    const web=await call('guest',{name:'웹 친구'});
    assert.equal(web.data.sessionToken,undefined);
    const cookie=web.headers.get('Set-Cookie').split(';')[0],id=created.data.meeting.id;
    assert.ok((await call('state',undefined,{Cookie:cookie})).data.meetings.some(m=>m.id===id));
    assert.equal((await call(`meetings/${id}/apply`,{},{Cookie:cookie})).status,200);
    assert.equal((await call(`meetings/${id}/delete`,{},{Cookie:cookie})).status,403);
    assert.equal((await call(`meetings/${id}/delete`,{},auth)).status,200);
    await DB.prepare('UPDATE guest_sessions SET expires_at=0 WHERE user_id=?').bind(guest.data.state.user.id).run();
    assert.equal((await call('state',undefined,auth)).data.user,null);
  }finally{DB.close();}
});
test('네이티브 로그인은 사이트 신원을 승계하지 않고 허용된 미리보기에서만 CORS를 제공한다',async()=>{
  const DB=openLocalDB(),handle=createHandler({},M.seed);
  try{
    const r=await handle(new Request('https://demo.test/api/guest',{method:'POST',headers:{'Content-Type':'application/json','X-Eight-Client':'native',Origin:'http://localhost:8081','oai-authenticated-user-id':'existing-owner'},body:JSON.stringify({name:'미리보기'})}),{DB});
    const body=await r.json();assert.ok(body.state.user.id.startsWith('guest-'));
    assert.equal(r.headers.get('Access-Control-Allow-Origin'),'http://localhost:8081');
    const denied=await handle(new Request('https://demo.test/api/guest',{method:'POST',headers:{'Content-Type':'application/json','X-Eight-Client':'native',Origin:'https://evil.test'},body:JSON.stringify({name:'외부'})}),{DB});
    assert.equal(denied.status,403);assert.equal(denied.headers.get('Access-Control-Allow-Origin'),null);
    const pre=await handle(new Request('https://demo.test/api/guest',{method:'OPTIONS',headers:{Origin:'http://localhost:8081','Access-Control-Request-Headers':'authorization,x-eight-client,content-type'}}),{DB});assert.equal(pre.status,204);
  }finally{DB.close();}
});
