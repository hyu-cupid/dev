import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {openLocalDB} from '../scripts/local-db.mjs';
import {createHandler} from '../worker/api.mjs';
const M=createRequire(import.meta.url)('../web/model.js');
const input={title:'로그인 없이 같이 밥 먹어요',description:'게스트 공유 흐름 확인',place:'정문 앞',capacity:3,start:new Date(Date.now()+7200000).toISOString()};
function setup(){
  const DB=openLocalDB(),handler=createHandler({'/index.html':'Guest demo'},M.seed);
  function client(siteId){let cookie='';return {forget(){cookie='';},async call(path,data,extra={}){
    const headers={...(siteId?{'oai-authenticated-user-id':siteId}:{}),...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json','Origin':'https://demo.test'}),...extra};
    const response=await handler(new Request('https://demo.test/api/'+path,{method:data===undefined?'GET':'POST',headers,...(data===undefined?{}:{body:JSON.stringify(data)})}),{DB});
    const setCookie=response.headers.get('Set-Cookie');if(setCookie)cookie=setCookie.split(';')[0];
    return {status:response.status,body:await response.json(),setCookie};
  }};}return {DB,client};
}
test('ChatGPT 계정 없이 게스트 개설·친구 신청·개설자 승인·취소가 가능하다',async()=>{
  const {DB,client}=setup();try{const owner=client(),friend=client();
    assert.equal((await owner.call('state')).body.signedIn,false);
    const a=await owner.call('guest',{name:'에리카'}),b=await friend.call('guest',{name:'밥친구'});assert.equal(a.status,200);assert.equal(b.status,200);
    assert.ok(a.setCookie.includes('HttpOnly'));assert.ok(a.setCookie.includes('Secure'));assert.ok(a.setCookie.includes('SameSite=Lax'));
    const id=(await owner.call('meetings',input)).body.meeting.id;assert.ok((await friend.call('state')).body.meetings.some(m=>m.id===id));
    assert.equal((await friend.call(`meetings/${id}/apply`,{})).status,200);
    assert.equal((await friend.call(`meetings/${id}/decide`,{userId:b.body.state.user.id,decision:'accepted'})).status,403);
    await owner.call(`meetings/${id}/decide`,{userId:b.body.state.user.id,decision:'accepted'});
    const m=(await friend.call('state')).body.meetings.find(m=>m.id===id);assert.equal(m.applications[0].status,'accepted');assert.equal(M.count(m),2);
    await friend.call(`meetings/${id}/cancel`,{});assert.equal(M.count((await owner.call('state')).body.meetings.find(m=>m.id===id)),1);
  }finally{DB.close();}
});
test('같은 닉네임으로 시작해도 서로 다른 게스트이며 새로고침 후 내 기록이 유지된다',async()=>{
  const {DB,client}=setup();try{const one=client(),two=client(),a=await one.call('guest',{name:'같은이름'}),b=await two.call('guest',{name:'같은이름',id:a?.body?.state?.user?.id});
    assert.notEqual(a.body.state.user.id,b.body.state.user.id);assert.equal((await one.call('state')).body.user.id,a.body.state.user.id);
    const changed=await one.call('guest',{name:'변경한이름'});assert.equal(changed.body.state.user.id,a.body.state.user.id);assert.equal(changed.body.state.user.name,'변경한이름');
  }finally{DB.close();}
});
test('쿠키 없는 요청·위조된 쿠키·만료 세션은 다른 게스트의 기록을 바꿀 수 없다',async()=>{
  const {DB,client}=setup();try{const owner=client(),stranger=client();const a=await owner.call('guest',{name:'개설자'});const id=(await owner.call('meetings',input)).body.meeting.id;
    assert.equal((await stranger.call(`meetings/${id}/close`,{userId:a.body.state.user.id})).status,401);
    assert.equal((await stranger.call('meetings',input,{Cookie:'eight_guest='+'0'.repeat(64)})).status,401);
    await DB.prepare('UPDATE guest_sessions SET expires_at = ? WHERE user_id = ?').bind(0,a.body.state.user.id).run();
    assert.equal((await owner.call('state')).body.user,null);assert.equal((await owner.call(`meetings/${id}/close`,{})).status,401);
  }finally{DB.close();}
});
test('공개 요청의 세션 생성도 타 사이트 요청과 잘못된 닉네임을 검증한다',async()=>{
  const {DB,client}=setup();try{const c=client();assert.equal((await c.call('guest',{name:'이름'},{Origin:'https://evil.test'})).status,403);
    for(const data of [{name:' '},{name:'a'.repeat(13)},null,[]])assert.equal((await c.call('guest',data)).status,400);
    assert.equal((await c.call('state')).body.user,null);
  }finally{DB.close();}
});
test('기존 ChatGPT 소유자는 게스트 쿠키로 전환한 뒤에도 기존 모임을 관리한다',async()=>{
  const {DB,client}=setup();try{const old=client('existing-owner');await old.call('profile',{name:'기존개설자',email:'demo@hanyang.ac.kr',dept:'컴퓨터학부',studentStatus:'재학'});
    const id=(await old.call('meetings',input)).body.meeting.id;const saved=await old.call('state');assert.ok(saved.setCookie);
    const anonymous=new Request('https://demo.test/api/state',{headers:{Cookie:saved.setCookie.split(';')[0]}});
    const handler=createHandler({},M.seed),state=await (await handler(anonymous,{DB})).json();assert.equal(state.user.id,'existing-owner');assert.equal(state.meetings.find(m=>m.id===id).hostId,state.user.id);
  }finally{DB.close();}
});
test('개설자가 삭제하면 모든 게스트의 목록과 참여 기록에서 사라지고 내용을 보관하지 않는다',async()=>{
  const {DB,client}=setup();try{const owner=client(),friend=client();await owner.call('guest',{name:'삭제개설자'});const other=await friend.call('guest',{name:'참여자'});
    const m=(await owner.call('meetings',input)).body.meeting;await friend.call(`meetings/${m.id}/apply`,{});await owner.call(`meetings/${m.id}/decide`,{userId:other.body.state.user.id,decision:'accepted'});
    const result=await owner.call(`meetings/${m.id}/delete`,{});assert.equal(result.status,200);assert.ok(!result.body.state.meetings.some(x=>x.id===m.id));
    assert.ok(!(await friend.call('state')).body.meetings.some(x=>x.id===m.id));
    const tombstone=JSON.parse((await DB.prepare('SELECT data FROM meetings WHERE id = ?').bind(m.id).first()).data);assert.equal(tombstone.deleted,true);assert.equal(tombstone.title,undefined);assert.equal(tombstone.description,undefined);assert.deepEqual(tombstone.members,[]);assert.deepEqual(tombstone.applications,[]);
  }finally{DB.close();}
});
test('다른 게스트의 삭제와 삭제 이후 신청·승인·마감을 막는다',async()=>{
  const {DB,client}=setup();try{const owner=client(),friend=client();await owner.call('guest',{name:'개설자'});const user=(await friend.call('guest',{name:'친구'})).body.state.user;
    const m=(await owner.call('meetings',input)).body.meeting;assert.equal((await friend.call(`meetings/${m.id}/delete`,{userId:m.hostId})).status,403);
    await owner.call(`meetings/${m.id}/delete`,{});
    for(const [actor,action,body] of [[friend,'apply',{}],[owner,'close',{}],[owner,'delete',{}],[owner,'decide',{userId:user.id,decision:'accepted'}]])assert.equal((await actor.call(`meetings/${m.id}/${action}`,body)).status,404);
  }finally{DB.close();}
});
test('마감한 모임도 삭제할 수 있고 이전 브라우저 데이터로 다시 생성되지 않는다',async()=>{
  const {DB,client}=setup();try{const owner=client();await owner.call('guest',{name:'개설자'});const m=(await owner.call('meetings',input)).body.meeting;
    await owner.call(`meetings/${m.id}/close`,{});assert.equal((await owner.call(`meetings/${m.id}/delete`,{})).status,200);
    assert.equal((await owner.call('import',{meetings:[m]})).status,200);assert.ok(!(await owner.call('state')).body.meetings.some(x=>x.id===m.id));
  }finally{DB.close();}
});
test('승인과 삭제가 동시에 실행되어도 삭제한 모임이 다시 나타나지 않는다',async()=>{
  const {DB,client}=setup();try{const owner=client(),friend=client();await owner.call('guest',{name:'개설자'});const user=(await friend.call('guest',{name:'친구'})).body.state.user;
    const m=(await owner.call('meetings',input)).body.meeting;await friend.call(`meetings/${m.id}/apply`,{});
    const results=await Promise.all([owner.call(`meetings/${m.id}/decide`,{userId:user.id,decision:'accepted'}),owner.call(`meetings/${m.id}/delete`,{})]);
    assert.equal(results[1].status,200);assert.ok([200,404].includes(results[0].status));assert.ok(!(await friend.call('state')).body.meetings.some(x=>x.id===m.id));
  }finally{DB.close();}
});
