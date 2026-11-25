import {createStorageResolver,StorageError} from './storage.mjs';
import {handleStorageMigration} from './storage-migration.mjs';
import {handleSchoolOtp,schoolOtpEnabled,SchoolOtpError} from './school-otp.mjs';
// Shared API. Guest capabilities are random, HttpOnly cookies; nicknames are not identities.
const COUPONS=new Set(['cafe','sodam','pasta','bakery']);
const SESSION_COOKIE='eight_guest';
const SESSION_SECONDS=90*24*60*60;
const creditTerms={topUpAmount:30,promotionCost:10,promotionMinutes:60,profilePreviewCost:5};
const creditPreviewStyles=new Set(['gold-spoon','night-campus']);
const creditKey=userId=>'demoCredits:'+userId;
const walletFrom=value=>value===null?{balance:0,revision:0}:JSON.parse(value);
async function tokenHash(token){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))].map(x=>x.toString(16).padStart(2,'0')).join('');}
async function guestIdentity(request,db){
  const bearer=request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  const value=bearer||(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(SESSION_COOKIE+'='))?.slice(SESSION_COOKIE.length+1);
  if(!value||!/^[a-f0-9]{64}$/.test(value))return null;
  return db.session(await tokenHash(value),Date.now());
}
async function issueGuestCookie(db,userId,url){
  const token=[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');
  await db.saveSession(await tokenHash(token),userId,Date.now()+SESSION_SECONDS*1000);
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_SECONDS}${url.protocol==='https:'?'; Secure':''}`;
}
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new HttpError(status,message);};
const clean=(v,max,label)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail(400,`${label}을(를) 확인해 주세요.`);return v.trim();};
const total=m=>1+m.members.length;
const isOpen=m=>!m.closed&&Date.parse(m.start)>Date.now();
const requireOpen=m=>{if(!isOpen(m))fail(409,'모집이 종료되었어요.');};
const requireRoom=m=>{requireOpen(m);if(total(m)>=m.capacity)fail(409,'정원이 가득 찼어요.');};
const getApplication=(m,id)=>m.applications.find(a=>a.userId===id);
const commonHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};
function json(data,status=200,headers={}){return new Response(JSON.stringify(data),{status,headers:{...commonHeaders,'Content-Type':'application/json; charset=utf-8',...headers}});}
async function bodyOf(req){if(!req.headers.get('Content-Type')?.includes('application/json'))fail(415,'JSON 요청이 필요해요.');const text=await req.text();if(text.length>150000)fail(413,'요청이 너무 커요.');let result;try{result=JSON.parse(text);}catch{fail(400,'올바른 요청을 보내 주세요.');}if(!result||typeof result!=='object'||Array.isArray(result))fail(400,'올바른 요청을 보내 주세요.');return result;}
function meetingLocation(input){
  if(input===undefined)return {};
  const {lat,lng,zone}=input||{};
  if(!['학교 안','학교 앞'].includes(zone))fail(400,'학교 안 또는 학교 앞 구역을 선택해 주세요.');
  if(lat===undefined&&lng===undefined)return {location:{zone}};
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<37.27||lat>37.33||lng<126.80||lng>126.87)fail(400,'ERICA 주변에서 만날 장소를 선택해 주세요.');
  return {location:{zone,lat:Number(lat.toFixed(6)),lng:Number(lng.toFixed(6))}};
}
function kakaoKey(env){return /^[a-f0-9]{32}$/i.test(env.KAKAO_MAP_JS_KEY||'')?env.KAKAO_MAP_JS_KEY:null;}
function validateMeeting(b,allowPast=false){const title=clean(b.title,60,'모임 제목'),description=clean(b.description,1000,'모임 소개'),place=clean(b.place,60,'장소');const capacity=Number(b.capacity);if(!Number.isInteger(capacity)||capacity<3||capacity>6)fail(400,'정원은 개설자를 포함해 3~6명이에요.');if(!Number.isFinite(Date.parse(b.start))||(!allowPast&&Date.parse(b.start)<=Date.now()))fail(400,'현재 이후의 시작 일시를 선택해 주세요.');return {title,description,place,...meetingLocation(b.location),capacity,start:new Date(b.start).toISOString(),tag:typeof b.tag==='string'?b.tag.slice(0,30):'새 친구 환영'};}
function publicMeeting(m,userId){return {...m,applications:m.hostId===userId?m.applications:m.applications.filter(a=>a.userId===userId)};}
async function applyCreditAction(db,userId,revision,{meetingId,styleId}){
  const key=creditKey(userId),raw=await db.metadata(key),wallet=walletFrom(raw);
  const stale='크레딧이나 모임 정보가 바뀌었어요. 잠시 후 다시 시도해 주세요.';
  if(revision!==wallet.revision)fail(409,stale);
  let amount=creditTerms.topUpAmount;
  let unlockedProfileStyles=wallet.unlockedProfileStyles??[];
  let meeting=null;
  if(meetingId!==undefined){
    meeting=await db.meeting(meetingId);
    if(!meeting||meeting.data.deleted)fail(404,'모임을 찾을 수 없어요.');
    const {data}=meeting;
    if(data.hostId!==userId)fail(403,'내가 개설한 모임만 상단에 올릴 수 있어요.');
    requireRoom(data);
    const now=Date.now();
    if(data.promotedUntil>now)fail(409,'이미 상단에 노출 중인 모임이에요.');
    amount=-creditTerms.promotionCost;
    meeting.data={...data,promotedUntil:Math.min(now+creditTerms.promotionMinutes*60000,Date.parse(data.start))};
  }else if(styleId!==undefined){
    if(unlockedProfileStyles.includes(styleId))fail(409,'이미 열어 본 스타일이에요.');
    amount=-creditTerms.profilePreviewCost;
    unlockedProfileStyles=[...unlockedProfileStyles,styleId];
  }
  const balance=wallet.balance+amount;
  if(balance<0)fail(409,'크레딧이 부족해요. 마이페이지에서 체험 충전해 주세요.');
  const next=JSON.stringify({balance,revision:wallet.revision+1,unlockedProfileStyles,operation:crypto.randomUUID()});
  if(!await db.changeCredits(key,raw,next,meeting))fail(409,stale);
}
export function createHandler(assets,makeSeed,{supabaseFetch,authFetch}={}){
  const resolveStorage=createStorageResolver(supabaseFetch);
  const initialized=new WeakMap();
  async function bootstrap(db){
    if(initialized.has(db))return initialized.get(db);
    const p=db.bootstrap(makeSeed);
    initialized.set(db,p);try{return await p;}catch(e){initialized.delete(db);throw e;}
  }
  async function state(db,userId,createdAt,env){const [meetings,profile,coupons,walletRaw]=await Promise.all([
    db.meetings(),userId?db.profile(userId):null,userId?db.coupons(userId):[],userId?db.metadata(creditKey(userId)):null
  ]);const {balance,revision,unlockedProfileStyles=[]}=walletFrom(walletRaw);
  return {version:3,shared:true,guestEnabled:true,signedIn:!!userId,user:profile,meetings:meetings.filter(m=>!m.deleted).map(m=>publicMeeting(m,userId)),coupons,createdAt,...(profile?{credits:{balance,revision,unlockedProfileStyles,...creditTerms}}:{}),features:{kakaoMapKey:kakaoKey(env),schoolOtp:schoolOtpEnabled(env),...(env.PROFILE_CUSTOMIZATION_ENABLED==='true'?{profileCustomization:true}:{})}};}
  async function update(db,id,change){
    // Compare-and-swap ensures two simultaneous approvals cannot overfill a meeting.
    for(let n=0;n<8;n++){
      const row=await db.meeting(id);
      if(!row)fail(404,'모임을 찾을 수 없어요.');const m=row.data;if(m.deleted)fail(404,'삭제된 모임이에요.');const next=change(m)||m;
      if(await db.compareAndSwap(id,row.revision,next))return;
    }fail(409,'다른 사용자가 모임을 변경했어요. 새로고침 후 다시 시도해 주세요.');
  }
  const handle=async function fetch(request,env){
    const url=new URL(request.url),p=url.pathname;
    try{
      if(!p.startsWith('/api/')){
        if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
        const name=p==='/'?'/index.html':p;
        if(!Object.hasOwn(assets,name))return new Response('Not found',{status:404});
        const asset=assets[name],structured=typeof asset==='object';
        const type=structured?asset.type:(name.endsWith('.js')?'application/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':'text/html')+'; charset=utf-8';
        const body=structured&&asset.encoding==='base64'?Uint8Array.from(atob(asset.body),c=>c.charCodeAt(0)):structured?asset.body:asset;
        const embeddedMap=kakaoKey(env);
        const kakaoScripts=embeddedMap?' https://dapi.kakao.com https://t1.daumcdn.net https://t1.kakaocdn.net':'';
        const kakaoTiles=embeddedMap?' https://*.daumcdn.net https://*.kakaocdn.net':'';
        return new Response(request.method==='HEAD'?null:body,{headers:{...commonHeaders,...(kakaoScripts?{'Referrer-Policy':'strict-origin-when-cross-origin'}:{}),'Content-Type':type,...(structured&&name!=='/index.html'?{'Cache-Control':'public, max-age=31536000, immutable'}:{}),'Content-Security-Policy':"default-src 'self'; script-src 'self'"+kakaoScripts+"; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:"+kakaoTiles+"; font-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'"}});
      }
      if(p==='/api/admin/storage-migration')return await handleStorageMigration(request,env,{supabaseFetch});
      const db=resolveStorage(env),createdAt=await bootstrap(db);
      const currentState=id=>state(db,id,createdAt,env);
      if(request.method!=='GET')await db.assertWritable();
      const guestId=await guestIdentity(request,db);
      // Preserve existing owners' records when they still have a valid Sites identity.
      const native=request.headers.get('X-Eight-Client')==='native';
      const userId=guestId||(native?null:request.headers.get('oai-authenticated-user-id'));
      if(p==='/api/state'&&request.method==='GET'){
        const current=await currentState(userId);
        const locked=db.provider==='d1'&&await db.metadata('storage_migration_lock');
        const cookie=!locked&&!guestId&&userId&&current.user?await issueGuestCookie(db,userId,url):null;
        return json(current,200,cookie?{'Set-Cookie':cookie}:{});
      }
      if(request.method!=='POST')fail(405,'지원하지 않는 요청이에요.');
      const origin=request.headers.get('Origin');if(origin&&origin!==url.origin&&!(native&&/^http:\/\/(localhost|127\.0\.0\.1):8081$/.test(origin)))fail(403,'다른 사이트에서 보낸 요청은 허용하지 않아요.');
      const b=await bodyOf(request);
      if(p==='/api/guest'){
        const id=userId||'guest-'+crypto.randomUUID();
        const previous=await db.profile(id)||{};
        const profile={...previous,id,name:clean(b.name,12,'닉네임'),dept:typeof b.dept==='string'&&b.dept.trim()?clean(b.dept,40,'소속'):'ERICA 캠퍼스',email:previous.email||'',studentStatus:previous.studentStatus||'게스트',guest:true,verified:false};
        await db.saveProfile(profile);
        const cookie=await issueGuestCookie(db,id,url);
        return json({state:await currentState(id),...(native?{sessionToken:cookie.slice(SESSION_COOKIE.length+1).split(';')[0]}:{})},200,{'Set-Cookie':cookie});
      }
      if(!userId)fail(401,'닉네임을 입력하고 게스트로 시작해 주세요.');
      if(p==='/api/profile'){
        const previous=await db.profile(userId);
        const profile={...previous,id:userId,name:clean(b.name,12,'이름'),email:clean(b.email,100,'시연용 이메일'),dept:clean(b.dept,40,'소속'),studentStatus:['재학','휴학'].includes(b.studentStatus)?b.studentStatus:'재학',verified:false,demoVerified:true,guest:true};
        await db.saveProfile(profile);
        return json({state:await currentState(userId)});
      }
      const user=await db.profile(userId);
      if(!user)fail(403,'학교 인증 체험을 먼저 완료해 주세요.');
      const promotion=/^\/api\/meetings\/([^/]+)\/promote$/.exec(p);
      if(p==='/api/credits/top-up'||promotion){
        await applyCreditAction(db,userId,b.revision,{meetingId:promotion?.[1]});
        return json({state:await currentState(userId)});
      }
      if(p==='/api/credits/preview-style'){
        if(!creditPreviewStyles.has(b.styleId))fail(400,'체험할 스타일을 선택해 주세요.');
        await applyCreditAction(db,userId,b.revision,{styleId:b.styleId});
        return json({state:await currentState(userId)});
      }
      if(p==='/api/school/otp/send'||p==='/api/school/otp/verify'){
        if(!guestId)fail(401,'게스트로 다시 연결한 후 인증해 주세요.');
        if(user.schoolEmailVerifiedAt)return json({state:await currentState(userId)});
        const action=p.endsWith('/send')?'send':'verify';
        const result=await handleSchoolOtp(action,b,user,env,authFetch);
        if(action==='verify'){
          const latest=await db.profile(userId);
          await db.saveProfile({...latest,...result});
          return json({state:await currentState(userId)});
        }
        return json({...result,state:await currentState(userId)});
      }
      if(p==='/api/meetings'){
        const fields=validateMeeting(b),id='m-'+crypto.randomUUID();
        const m={...fields,id,hostId:userId,hostName:user.name,hostDept:user.dept,members:[],applications:[],closed:false};
        await db.createMeeting(m);
        return json({meeting:m,state:await currentState(userId)});
      }
      if(p==='/api/import'){
        // Idempotently preserve old device-local authored meetings; never overwrite shared rows.
        const old=Array.isArray(b.meetings)?b.meetings:[];if(old.length>100)fail(400,'한 번에 100개까지 옮길 수 있어요.');
        const meetings=[];for(const item of old){if(typeof item.id!=='string'||!/^m-[a-zA-Z0-9-]{4,100}$/.test(item.id))continue;const fields=validateMeeting(item,true);meetings.push({...fields,id:item.id,hostId:userId,hostName:user.name,hostDept:user.dept,members:[],applications:[],closed:!!item.closed});}
        const coupons=(Array.isArray(b.coupons)?b.coupons:[]).filter(id=>COUPONS.has(id));
        await db.importLegacy(meetings,coupons,userId);return json({state:await currentState(userId)});
      }
      if(p==='/api/coupons'){
        if(!COUPONS.has(b.id))fail(404,'쿠폰을 찾을 수 없어요.');const expiry=new Date(createdAt);expiry.setDate(expiry.getDate()+30);expiry.setUTCHours(14,59,59,999);if(Date.now()>expiry.getTime())fail(409,'유효 기간이 지난 쿠폰이에요.');
        await db.saveCoupon(userId,b.id);return json({state:await currentState(userId)});
      }
      const match=p.match(/^\/api\/meetings\/([^/]+)\/(apply|cancel|decide|sample|close|delete)$/);
      if(!match)fail(404,'요청을 찾을 수 없어요.');const [,id,action]=match;
      await update(db,id,m=>{
        if(action==='delete'){
          if(m.hostId!==userId)fail(403,'개설자만 모임을 삭제할 수 있어요.');
          // Keep only a tombstone so old browser imports cannot recreate a deleted meeting.
          return {id:m.id,hostId:m.hostId,deleted:true,deletedAt:new Date().toISOString(),members:[],applications:[]};
        }
        if(action==='apply'){
          if(m.hostId===userId)fail(403,'내가 개설한 모임이에요.');requireRoom(m);if(getApplication(m,userId)||m.members.some(x=>x.id===userId))fail(409,'이미 신청한 모임이에요.');
          m.applications.push({userId,name:user.name,dept:user.dept,status:'pending'});return;
        }
        if(action==='cancel'){requireOpen(m);m.applications=m.applications.filter(a=>a.userId!==userId);m.members=m.members.filter(a=>a.id!==userId);return;}
        if(action==='decide'){
          const simulation=m.hostId.startsWith('host-')&&b.userId===userId;
          if(m.hostId!==userId&&!simulation)fail(403,'개설자만 신청을 승인하거나 거절할 수 있어요.');
          if(!['accepted','rejected'].includes(b.decision))fail(400,'잘못된 처리예요.');requireOpen(m);
          const a=getApplication(m,b.userId);if(!a||a.status!=='pending')fail(409,'대기 중인 신청이 없어요.');
          if(b.decision==='accepted'){requireRoom(m);m.members.push({id:a.userId,name:a.name});}a.status=b.decision;return;
        }
        if(m.hostId!==userId)fail(403,'개설자만 모임을 관리할 수 있어요.');
        if(action==='close'){m.closed=true;return;}
        if(action==='sample'){requireRoom(m);if(m.applications.filter(a=>a.status==='pending').length>=3)fail(409,'먼저 대기 중인 신청을 처리해 주세요.');const n=m.applications.length;m.applications.push({userId:'sample-'+crypto.randomUUID(),name:['김민서','이하준','박지우'][n%3],dept:'컴퓨터학부',status:'pending'});}
      });
      return json({state:await currentState(userId)});
    }catch(e){const known=e instanceof HttpError||e instanceof StorageError||e instanceof SchoolOtpError;if(!known)console.error('Eight API error',e.message);return json({error:known?e.message:'공유 저장소 처리에 실패했어요. 잠시 후 다시 시도해 주세요.'},e.status||500);}
  };
  // Only the local Expo web preview needs CORS. Native apps do not use browser CORS.
  return async function(request,env){
    const origin=request.headers.get('Origin');
    const preview=request.headers.get('X-Eight-Client')==='native'&&/^http:\/\/(localhost|127\.0\.0\.1):8081$/.test(origin||'');
    const preflight=request.method==='OPTIONS'&&/^http:\/\/(localhost|127\.0\.0\.1):8081$/.test(origin||'');
    if(preflight||preview){
      const response=preflight?new Response(null,{status:204}):await handle(request,env);
      const headers=new Headers(response.headers);
      headers.set('Access-Control-Allow-Origin',origin);
      headers.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers','Content-Type, Authorization, X-Eight-Client');
      headers.set('Vary','Origin');
      return new Response(response.body,{status:response.status,headers});
    }
    return handle(request,env);
  };
}
