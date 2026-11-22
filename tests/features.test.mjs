import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHandler} from '../worker/api.mjs';
import {openLocalDB} from '../scripts/local-db.mjs';

const {seed}=createRequire(import.meta.url)('../web/model.js');
const otpEnv={
  SCHOOL_OTP_ENABLED:'true',
  SUPABASE_URL:'https://eight-test.supabase.co',
  SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',
  SUPABASE_BACKEND_TOKEN:'a'.repeat(64)
};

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
  assert.deepEqual((await client()('api/state')).body.features,{kakaoMapKey:key,schoolOtp:false});
  const html=await handler(new Request('https://eight.test/'),{KAKAO_MAP_JS_KEY:key});
  assert.match(html.headers.get('Content-Security-Policy'),/script-src 'self' https:\/\/dapi\.kakao\.com/);
  assert.equal(html.headers.get('Referrer-Policy'),'strict-origin-when-cross-origin');
});

test('a real result requires a school email, the originating guest and an accepted OTP',async t=>{
  const calls=[];
  let used=false;
  const address='student-test@hanyang.ac.kr';
  const transport=async (url,options)=>{
    assert.equal(new URL(url).origin,otpEnv.SUPABASE_URL);
    assert.equal(options.headers.apikey,otpEnv.SUPABASE_PUBLISHABLE_KEY);
    assert.equal(options.headers.Authorization,undefined);
    const body=JSON.parse(options.body);
    calls.push(body);
    if(url.endsWith('/otp'))return Response.json({});
    if(body.token!=='07362918'||used)return Response.json({error_code:'otp_expired'},{status:403});
    used=true;
    return Response.json({access_token:'internal-only',user:{email:address,email_confirmed_at:new Date().toISOString()}});
  };
  const {client}=setup(t,otpEnv,transport);
  const owner=client(), friend=client();
  assert.equal((await owner('api/school/otp/send',{email:address})).status,401);
  const original=(await owner('api/guest',{name:'학교인증 테스트'})).body.state.user;
  await friend('api/guest',{name:'다른 사람'});
  for(const email of ['anyone@example.com','student@hanyang.ac.kr.example.com']){
    assert.equal((await owner('api/school/otp/send',{email})).status,400);
  }
  assert.equal(calls.length,0);
  const sent=await owner('api/school/otp/send',{email:address.toUpperCase()});
  assert.equal(sent.status,200);
  assert.deepEqual(calls[0],{email:address,create_user:true});
  const input={email:address,code:'07362918',challenge:sent.body.challenge};
  assert.equal((await friend('api/school/otp/verify',input)).status,400);
  assert.equal((await owner('api/school/otp/verify',{...input,email:'different@hanyang.ac.kr'})).status,400);
  assert.equal((await owner('api/school/otp/verify',{...input,challenge:'1000000000000.'+'a'.repeat(64)})).status,400);
  assert.equal(calls.length,1);
  assert.equal((await owner('api/school/otp/verify',{...input,code:'123456'})).status,400);
  assert.equal(calls.length,1);
  assert.equal((await owner('api/school/otp/verify',{...input,code:'12345678'})).status,400);
  const verified=await owner('api/school/otp/verify',input);
  assert.equal(verified.status,200);
  const profile=verified.body.state.user;
  assert.equal(profile.id,original.id);
  assert.ok(Date.parse(profile.schoolEmailVerifiedAt));
  assert.ok(!JSON.stringify(verified.body).includes('internal-only'));
  assert.ok(!JSON.stringify(verified.body).includes(address));
  assert.equal((await friend('api/state')).body.user.schoolEmailVerifiedAt,undefined);
  const retry=await owner('api/guest',{name:'바꾼 닉네임',schoolEmailVerifiedAt:'forged'});
  assert.equal(retry.body.state.user.schoolEmailVerifiedAt,profile.schoolEmailVerifiedAt);
});

test('the public demo stays usable when email delivery has not been configured',async t=>{
  const {client}=setup(t);
  const call=client();
  const guest=await call('api/guest',{name:'시연 게스트',schoolEmailVerifiedAt:'fake'});
  assert.equal(guest.body.state.features.schoolOtp,false);
  assert.equal(guest.body.state.user.schoolEmailVerifiedAt,undefined);
  const response=await call('api/school/otp/send',{email:'student-test@hanyang.ac.kr'});
  assert.equal(response.status,503);
});

test('profile customization is preview-only until explicitly enabled',async t=>{
  const preview=setup(t,{PROFILE_CUSTOMIZATION_ENABLED:'false'});
  const enabled=setup(t,{PROFILE_CUSTOMIZATION_ENABLED:'true'});
  assert.equal((await preview.client()('api/state')).body.features.profileCustomization,undefined);
  assert.equal((await enabled.client()('api/state')).body.features.profileCustomization,true);
});
