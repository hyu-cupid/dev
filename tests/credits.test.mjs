import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {openLocalDB} from '../scripts/local-db.mjs';
import {createHandler} from '../worker/api.mjs';
import {mockSupabase,secret} from './helpers/supabase.mjs';

const {seed}=createRequire(import.meta.url)('../web/model.js');

for(const provider of ['d1','supabase']){
  test(provider+' keeps demo credit purchases atomic and shares promoted meetings',async t=>{
    const DB=provider==='d1'?openLocalDB():null;
    if(DB)t.after(()=>DB.close());
    const env=DB?{DB}:{DATABASE_PROVIDER:'supabase',SUPABASE_URL:'https://test.supabase.co',SUPABASE_SECRET_KEY:secret};
    const api=createHandler({},seed,{supabaseFetch:mockSupabase().fetch});
    function client(){
      let cookie='';
      return async(path,body)=>{
        const response=await api(new Request('https://eight.test/api/'+path,{
          method:body===undefined?'GET':'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},
          ...(body===undefined?{}:{body:JSON.stringify(body)})
        }),env);
        if(response.headers.has('Set-Cookie'))cookie=response.headers.get('Set-Cookie').split(';')[0];
        return {status:response.status,...await response.json()};
      };
    }
    const owner=client(),visitor=client(),anonymous=client();
    const initial=(await owner('guest',{name:'개설자'})).state.credits;
    assert.deepEqual(initial,{balance:0,revision:0,topUpAmount:30,promotionCost:10,promotionMinutes:60,unlockedProfileStyles:[],profilePreviewCost:5});
    await visitor('guest',{name:'방문자'});
    assert.equal((await anonymous('credits/top-up',{revision:0})).status,401);
    assert.equal((await owner('credits/preview-style',{styleId:'gold-spoon',revision:0})).status,409);
    const start=Date.now()+20*60000;
    const input={title:'시연 모임',description:'함께 식사해요',place:'학생식당',capacity:3,start:new Date(start).toISOString()};
    const first=(await owner('meetings',input)).meeting.id;
    const second=(await owner('meetings',{...input,title:'다른 모임'})).meeting.id;
    assert.equal((await owner('meetings/'+first+'/promote',{revision:0})).status,409);
    assert.equal((await visitor('meetings/'+first+'/promote',{revision:0})).status,403);

    const charged=await owner('credits/top-up',{revision:0,amount:5000});
    assert.equal(charged.state.credits.balance,30);
    assert.equal((await owner('credits/top-up',{revision:0})).status,409);
    const operations=await Promise.all([first,second].map(id=>owner('meetings/'+id+'/promote',{revision:1})));
    assert.deepEqual(operations.map(result=>result.status).sort(),[200,409]);
    assert.equal((await owner('state')).credits.balance,20);
    assert.equal((await visitor('state')).credits.balance,0);
    const publicState=await anonymous('state');
    assert.equal(publicState.credits,undefined);
    const promoted=publicState.meetings.filter(meeting=>meeting.promotedUntil);
    assert.equal(promoted.length,1);
    assert.equal(promoted[0].promotedUntil,start);
    assert.equal((await owner('meetings/'+promoted[0].id+'/promote',{revision:2})).status,409);
    await owner('meetings/'+promoted[0].id+'/close',{});
    assert.equal((await owner('meetings/'+promoted[0].id+'/promote',{revision:2})).status,409);
    assert.equal((await owner('state')).credits.balance,20);

    assert.equal((await owner('credits/preview-style',{styleId:'missing',revision:2})).status,400);
    const preview={styleId:'gold-spoon',revision:2};
    const unlocks=await Promise.all([owner('credits/preview-style',preview),owner('credits/preview-style',preview)]);
    assert.deepEqual(unlocks.map(result=>result.status).sort(),[200,409]);
    assert.equal((await owner('credits/preview-style',{...preview,revision:3})).status,409);
    const reopened=(await owner('state')).credits;
    assert.equal(reopened.balance,15);
    assert.deepEqual(reopened.unlockedProfileStyles,['gold-spoon']);
    assert.deepEqual((await visitor('state')).credits.unlockedProfileStyles,[]);
    assert.deepEqual((await owner('credits/top-up',{revision:3})).state.credits.unlockedProfileStyles,['gold-spoon']);
  });
}
