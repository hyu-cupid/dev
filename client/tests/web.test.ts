import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EightApi} from '../src/api.ts';
import {parseRoute,routeHash} from '../src/routing.ts';
test('공개 Expo 웹은 기존 쿠키를 보내고 새 토큰·브라우저 저장소를 요구하지 않는다',async()=>{
  const forbidden={get:async()=>{throw new Error('must not read token');},set:async()=>{throw new Error('must not save token');},remove:async()=>{throw new Error('must not delete token');}};
  let request:RequestInit|undefined;
  const api=new EightApi('',forbidden,async(url,init)=>{assert.equal(url,'/api/guest');request=init;return Response.json({state:{user:{id:'existing-guest'}}});},'cookie');
  await api.restore();const result=await api.request<{state:{user:{id:string}}}>('guest',{name:'원래 사용자'});
  assert.equal(result.state.user.id,'existing-guest');assert.equal(request?.credentials,'same-origin');
  assert.equal((request?.headers as Record<string,string>)['X-Eight-Client'],undefined);
  assert.equal((request?.headers as Record<string,string>).Authorization,undefined);
});
test('기존 상세 링크·쿠폰 링크와 잘못된 URL 처리가 유지된다',()=>{
  assert.deepEqual(parseRoute('#/meeting/m-1794362895894-5lc2n'),{name:'meeting',id:'m-1794362895894-5lc2n'});
  assert.deepEqual(parseRoute('#/wallet'),{name:'wallet'});
  assert.deepEqual(parseRoute('#/meeting/%zz'),{name:'home'});
  assert.equal(routeHash({name:'meeting',id:'테스트 모임'}),'#/meeting/'+encodeURIComponent('테스트 모임'));
  assert.deepEqual(parseRoute(''),{name:'home'});
});
test('예전 학교 인증 링크도 실제 학교 이메일 인증 화면으로 연결한다',()=>{
  const school={name:'school-email'} as const;
  assert.deepEqual(parseRoute('#/school'),school);
  assert.deepEqual(parseRoute(routeHash(school)),school);
});
