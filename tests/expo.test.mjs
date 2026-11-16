import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {openLocalDB} from '../scripts/local-db.mjs';
import {createHandler} from '../worker/api.mjs';
import {EightApi} from '../client/src/api.ts';
const M=createRequire(import.meta.url)('../web/model.js');
test('기존 웹 쿠키를 가진 Expo 웹은 이전 모임과 쿠폰·개설 권한을 유지한다',async()=>{
  const DB=openLocalDB(),handler=createHandler({},M.seed);let cookie='';
  async function transport(path,options={}){
    const response=await handler(new Request(new URL(path,'https://demo.test'),{...options,headers:{...options.headers,...(cookie?{Cookie:cookie}:{})}}),{DB});
    const value=response.headers.get('Set-Cookie');if(value)cookie=value.split(';')[0];return response;
  }
  try{
    const old=await transport('/api/guest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'기존 사용자'})});const uid=(await old.json()).state.user.id;
    const created=await transport('/api/meetings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:'기존 모임',description:'그대로 보존',place:'정문 앞',capacity:4,start:new Date(Date.now()+3600000).toISOString()})});const id=(await created.json()).meeting.id;
    await transport('/api/coupons',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:'cafe'})});
    const unused={get:async()=>null,set:async()=>{},remove:async()=>{}},expo=new EightApi('',unused,transport,'cookie');await expo.restore();
    const state=await expo.state();assert.equal(state.user.id,uid);assert.ok(state.coupons.includes('cafe'));assert.equal(state.meetings.find(m=>m.id===id).hostId,uid);
    const closed=await expo.request('meetings/'+id+'/close',{});assert.equal(closed.state.meetings.find(m=>m.id===id).closed,true);
  }finally{DB.close();}
});
test('Expo 코드와 바이너리 폰트를 정확한 형식으로 제공하고 HTML은 캐시하지 않는다',async()=>{
  const bytes=Uint8Array.from([0,1,128,255]),handler=createHandler({'/index.html':{body:btoa('<div id="root"></div>'),encoding:'base64',type:'text/html; charset=utf-8'},'/font.ttf':{body:btoa(String.fromCharCode(...bytes)),encoding:'base64',type:'font/ttf'}},M.seed);
  const html=await handler(new Request('https://demo.test/'),{});assert.equal(await html.text(),'<div id="root"></div>');assert.equal(html.headers.get('Cache-Control'),'no-store');
  assert.ok(html.headers.get('Content-Security-Policy').includes("font-src 'self'"));
  const font=await handler(new Request('https://demo.test/font.ttf'),{});assert.deepEqual(new Uint8Array(await font.arrayBuffer()),bytes);assert.equal(font.headers.get('Content-Type'),'font/ttf');
  const head=await handler(new Request('https://demo.test/font.ttf',{method:'HEAD'}),{});assert.equal((await head.arrayBuffer()).byteLength,0);
});
