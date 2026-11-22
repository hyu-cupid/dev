import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHandler} from '../worker/api.mjs';
import {openLocalDB} from '../scripts/local-db.mjs';

const {seed}=createRequire(import.meta.url)('../web/model.js');

function setup(t, env={}, authFetch) {
  const DB=openLocalDB();
  t.after(()=>DB.close());
  const handler=createHandler({'/index.html':'<html></html>'},seed,{authFetch});
  function client() {
    let cookie='';
    return async (path,body)=>{
      const result=await handler(new Request('https://eight.test/'+path,{
        method:body===undefined?'GET':'POST',
        headers:{Cookie:cookie,'Content-Type':'application/json'},
        body:body===undefined?undefined:JSON.stringify(body)
      }),{DB,...env});
      if(result.headers.has('Set-Cookie'))cookie=result.headers.get('Set-Cookie').split(';')[0];
      return {status:result.status,body:await result.json()};
    };
  }
  return {client,handler};
}

test('a meeting pin is shared with other guests and legacy location text still works',async t=>{
  const {client}=setup(t);
  const host=client(), visitor=client();
  await host('api/guest',{name:'지도 테스트'});
  const input={title:'장소 선택',place:'학생복지관',description:'입구에서 봐요',capacity:3,start:new Date(Date.now()+3600000).toISOString()};
  const location={lat:37.29692341,lng:126.834216,zone:'학교 안'};
  const created=await host('api/meetings',{...input,location});
  assert.equal(created.status,200);
  assert.deepEqual((await visitor('api/state')).body.meetings.find(m=>m.id===created.body.meeting.id).location,
    {lat:37.296923,lng:126.834216,zone:'학교 안'});
  assert.equal((await host('api/meetings',{...input,location:{...location,zone:'기타'}})).status,400);
  assert.equal((await host('api/meetings',{...input,location:{...location,lat:12}})).status,400);
  const zoneOnly=await host('api/meetings',{...input,location:{zone:'학교 앞'}});
  assert.deepEqual(zoneOnly.body.meeting.location,{zone:'학교 앞'});
  const legacy=await host('api/meetings',input);
  assert.equal(legacy.status,200);
  assert.equal(legacy.body.meeting.location,undefined);
  assert.equal(legacy.body.meeting.place,input.place);
});

test('map runtime configuration publishes only a valid map key and allows the Kakao origin',async t=>{
  const key='c'.repeat(32);
  const {client,handler}=setup(t,{KAKAO_MAP_JS_KEY:key});
  assert.deepEqual((await client()('api/state')).body.features,{kakaoMapKey:key});
  const html=await handler(new Request('https://eight.test/'),{KAKAO_MAP_JS_KEY:key});
  assert.match(html.headers.get('Content-Security-Policy'),/script-src 'self' https:\/\/dapi\.kakao\.com/);
  assert.equal(html.headers.get('Referrer-Policy'),'strict-origin-when-cross-origin');
});
