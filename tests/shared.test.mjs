import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHandler} from '../worker/api.mjs';
import {openLocalDB} from '../scripts/local-db.mjs';
const require=createRequire(import.meta.url),M=require('../web/model.js');
const profile=name=>({name,email:name+'@hanyang.ac.kr',dept:'컴퓨터학부',studentStatus:'재학'});
function setup(){
  const DB=openLocalDB(),fetch=createHandler({'/index.html':'<h1>Eight</h1>'},M.seed);
  async function call(id,path,data,extra={}){
    const headers={...(id?{'oai-authenticated-user-id':id}:{}),...(data===undefined?{}:{'Content-Type':'application/json','Origin':'https://demo.test'}),...extra};
    const res=await fetch(new Request('https://demo.test/api/'+path,{method:data===undefined?'GET':'POST',headers,...(data===undefined?{}:{body:JSON.stringify(data)})}),{DB});
    return {status:res.status,body:await res.json()};
  }return {call,DB};
}
const input=(extra={})=>({title:'친구와 같이 식사해요',description:'공유 모임 테스트',place:'정문 앞',start:new Date(Date.now()+7200000).toISOString(),capacity:3,...extra});
async function people(call){for(const id of ['owner','friend','third','fourth'])assert.equal((await call(id,'profile',profile(id))).status,200);}
test('다른 계정에서 같은 모임을 보고 신청하고 개설자가 승인한다',async()=>{
  const {call,DB}=setup();try{await people(call);const created=await call('owner','meetings',input()),id=created.body.meeting.id;
    assert.equal(created.status,200);const theirs=await call('friend','state');assert.ok(theirs.body.meetings.some(m=>m.id===id));assert.equal(theirs.body.user.id,'friend');
    assert.equal((await call('friend',`meetings/${id}/apply`,{})).status,200);
    assert.equal((await call('owner','state')).body.meetings.find(m=>m.id===id).applications[0].status,'pending');
    assert.equal((await call('owner',`meetings/${id}/decide`,{userId:'friend',decision:'accepted'})).status,200);
    const m=(await call('friend','state')).body.meetings.find(m=>m.id===id);assert.equal(m.applications[0].status,'accepted');assert.equal(M.count(m),2);
  }finally{DB.close();}
});
test('친구의 모임을 스스로 승인하거나 다른 신청자의 신분을 사용할 수 없다',async()=>{
  const {call,DB}=setup();try{await people(call);const id=(await call('owner','meetings',input())).body.meeting.id;
    await call('friend',`meetings/${id}/apply`,{userId:'third'});
    assert.equal((await call('friend',`meetings/${id}/decide`,{userId:'friend',decision:'accepted',simulate:true})).status,403);
    assert.equal((await call('owner','state')).body.meetings.find(m=>m.id===id).applications[0].userId,'friend');
    assert.equal((await call('third','state')).body.meetings.find(m=>m.id===id).applications.length,0);
  }finally{DB.close();}
});
test('동시 승인 경쟁에서도 정원을 초과하지 않는다',async()=>{
  const {call,DB}=setup();try{await people(call);const id=(await call('owner','meetings',input())).body.meeting.id;
    for(const u of ['friend','third','fourth'])await call(u,`meetings/${id}/apply`,{});
    const results=await Promise.all(['friend','third','fourth'].map(userId=>call('owner',`meetings/${id}/decide`,{userId,decision:'accepted'})));
    assert.equal(results.filter(x=>x.status===200).length,2);assert.equal(results.filter(x=>x.status===409).length,1);
    assert.equal(M.count((await call('owner','state')).body.meetings.find(m=>m.id===id)),3);
  }finally{DB.close();}
});
test('중복 신청·모집 종료·과거 날짜·정원 범위를 서버에서 검증한다',async()=>{
  const {call,DB}=setup();try{await people(call);
    for(const bad of [{capacity:7},{capacity:2},{start:'bad'},{start:new Date(0).toISOString()},{title:''}])assert.equal((await call('owner','meetings',input(bad))).status,400);
    const id=(await call('owner','meetings',input())).body.meeting.id;await call('friend',`meetings/${id}/apply`,{});
    assert.equal((await call('friend',`meetings/${id}/apply`,{})).status,409);await call('owner',`meetings/${id}/close`,{});
    assert.equal((await call('third',`meetings/${id}/apply`,{})).status,409);
    assert.equal((await call('owner',`meetings/${id}/decide`,{userId:'friend',decision:'accepted'})).status,409);
  }finally{DB.close();}
});
test('인증 없는 쓰기와 타 사이트 요청을 차단한다',async()=>{
  const {call,DB}=setup();try{
    assert.equal((await call(null,'meetings',input())).status,401);
    assert.equal((await call('owner','profile',profile('owner'),{Origin:'https://evil.test'})).status,403);
    assert.equal((await call('owner','meetings',input())).status,403);
  }finally{DB.close();}
});
test('이전 모임을 중복 없이 공유하고 다른 계정이 소유권을 가져갈 수 없다',async()=>{
  const {call,DB}=setup();try{await people(call);const legacy={...input(),id:'m-legacy-12345',hostId:'me',members:[{id:'me'}]};
    await call('owner','import',{meetings:[legacy]});await call('owner','import',{meetings:[legacy]});await call('friend','import',{meetings:[legacy]});
    const ms=(await call('friend','state')).body.meetings.filter(m=>m.id===legacy.id);assert.equal(ms.length,1);assert.equal(ms[0].hostId,'owner');assert.equal(M.count(ms[0]),1);
  }finally{DB.close();}
});
test('쿠폰은 계정별이며 중복 없이 유지된다',async()=>{
  const {call,DB}=setup();try{await people(call);await call('owner','coupons',{id:'cafe'});await call('owner','coupons',{id:'cafe'});
    assert.deepEqual((await call('owner','state')).body.coupons,['cafe']);assert.deepEqual((await call('friend','state')).body.coupons,[]);
  }finally{DB.close();}
});
test('확정 신청 취소가 다른 계정의 인원에도 반영된다',async()=>{
  const {call,DB}=setup();try{await people(call);const id=(await call('owner','meetings',input())).body.meeting.id;
    await call('friend',`meetings/${id}/apply`,{});await call('owner',`meetings/${id}/decide`,{userId:'friend',decision:'accepted'});
    await call('friend',`meetings/${id}/cancel`,{});assert.equal(M.count((await call('owner','state')).body.meetings.find(m=>m.id===id)),1);
  }finally{DB.close();}
});
test('공유 클라이언트가 이전 로컬 모임을 옮기고 서버 변경을 받아온다',async()=>{
  const {call,DB}=setup();try{
    const old=M.seed();old.user={id:'me',...profile('owner')};old.meetings.push({...input(),id:'m-legacy-22222',hostId:'me'});
    const data={[M.KEY]:JSON.stringify(old)},storage={getItem:k=>data[k]||null,setItem:(k,v)=>{data[k]=v;},removeItem:k=>delete data[k]};
    const transport=async(url,opts)=>{const r=await call('owner',url.replace('/api/',''),opts.body?JSON.parse(opts.body):undefined);return {ok:r.status===200,json:async()=>r.body};};
    const client=M.createRemoteStore(storage,transport);await client.init();assert.equal(client.state.user.id,'owner');assert.ok(client.state.meetings.some(m=>m.id==='m-legacy-22222'));
    await call('friend','profile',profile('friend'));await call('friend','meetings',input({title:'친구가 만든 공유 모임'}));assert.equal(await client.refresh(),true);assert.ok(client.state.meetings.some(m=>m.title==='친구가 만든 공유 모임'));
    client.logout();await client.refresh();assert.equal(client.state.user,null);
  }finally{DB.close();}
});
