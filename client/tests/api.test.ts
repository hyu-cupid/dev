import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EightApi,ApiError} from '../src/api.ts';
function storage(initial:string|null=null){let value=initial;return {get:async()=>value,set:async(v:string)=>{value=v;},remove:async()=>{value=null;}};}
const token='1'.repeat(64),newToken='2'.repeat(64);
test('앱 재시작 후 보관한 세션을 보내며 토큰을 회전하고 쿠키에는 의존하지 않는다',async()=>{
  const saved=storage(token),calls:RequestInit[]=[];
  const api=new EightApi('https://demo.test',saved,async(_url,init)=>{calls.push(init!);return Response.json({state:{user:{id:'guest-a'}},sessionToken:newToken});});
  await api.restore();await api.request('guest',{name:'앱 친구'});
  assert.equal((calls[0].headers as Record<string,string>).Authorization,'Bearer '+token);
  assert.equal(calls[0].credentials,'omit');assert.equal(await saved.get(),newToken);
  await api.request('meetings',{title:'테스트'});assert.equal((calls[1].headers as Record<string,string>).Authorization,'Bearer '+newToken);
});
test('만료된 세션은 기기에서도 제거하고 서버 권한 오류 메시지를 표시한다',async()=>{
  const saved=storage(token),api=new EightApi('https://demo.test',saved,async()=>Response.json({user:null,meetings:[],coupons:[],createdAt:'2026-11-11',signedIn:false}));
  await api.restore();await api.state();assert.equal(await saved.get(),null);
  const denied=new EightApi('https://demo.test',storage(),async()=>Response.json({error:'개설자만 모임을 삭제할 수 있어요.'},{status:403}));
  await assert.rejects(denied.request('meetings/x/delete',{}),(e:unknown)=>e instanceof ApiError&&e.status===403&&e.message.includes('개설자'));
});
test('토큰 저장에 실패하거나 구버전 서버이면 로그인 성공으로 처리하지 않는다',async()=>{
  const failed={get:async()=>null,set:async()=>{throw new Error('저장 실패');},remove:async()=>{}};
  await assert.rejects(new EightApi('https://demo.test',failed,async()=>Response.json({state:{user:{id:'guest'}},sessionToken:token})).request('guest',{name:'가'}),/저장 실패/);
  await assert.rejects(new EightApi('https://demo.test',storage(),async()=>Response.json({state:{user:{id:'guest'}}})).request('guest',{name:'나'}),/앱 연결/);
});
