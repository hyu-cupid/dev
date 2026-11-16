import {SupabaseStorage,StorageError} from './storage.mjs';

async function snapshotD1(db){
  const queries={
    profiles:'SELECT user_id, data FROM profiles ORDER BY user_id',
    meetings:'SELECT rowid AS sort_order, id, data, revision FROM meetings ORDER BY rowid',
    coupons:'SELECT user_id, coupon_id FROM coupons ORDER BY user_id, coupon_id',
    guest_sessions:'SELECT token_hash, user_id, expires_at FROM guest_sessions ORDER BY token_hash',
    metadata:"SELECT key, value FROM metadata WHERE key NOT LIKE 'storage_%' ORDER BY key"
  };
  const snapshot={version:1};
  for(const [table,sql] of Object.entries(queries))snapshot[table]=(await db.prepare(sql).all()).results.map(row=>Object.hasOwn(row,'data')?{...row,data:JSON.parse(row.data)}:row);
  if(!snapshot.metadata.some(m=>m.key==='createdAt'))throw new StorageError('기존 저장소의 초기 데이터 확인이 필요해요.');
  return snapshot;
}
async function sha256Hex(value){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(n=>n.toString(16).padStart(2,'0')).join('');}
async function sameSecret(a,b){const x=await sha256Hex(a),y=await sha256Hex(b);let diff=0;for(let i=0;i<x.length;i++)diff|=x.charCodeAt(i)^y.charCodeAt(i);return diff===0;}

export async function handleStorageMigration(request,env,{supabaseFetch}={}){
  const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  const secret=env.STORAGE_MIGRATION_TOKEN;
  // This endpoint is disabled until an operator configures a one-time secret.
  if(typeof secret!=='string'||!/^[a-f0-9]{64}$/.test(secret))return reply({error:'요청을 찾을 수 없어요.'},404);
  const supplied=request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]||'';
  if(!supplied||!await sameSecret(secret,supplied))return reply({error:'이전 작업 권한이 필요해요.'},401);
  if(request.method!=='POST')return reply({error:'POST 요청이 필요해요.'},405);
  if(!env.DB)throw new StorageError('이전할 D1 저장소가 연결되지 않았어요.');
  const body=await request.json().catch(()=>null);
  if(!body||!['status','migrate'].includes(body.action))return reply({error:'이전 작업을 확인해 주세요.'},400);
  const target=new SupabaseStorage(env,supabaseFetch);
  const marker=await target.metadata('d1_import_sha256');
  const lock=await env.DB.prepare('SELECT value FROM metadata WHERE key = ?').bind('storage_migration_lock').first();
  if(body.action==='status')return reply({provider:env.DATABASE_PROVIDER||'d1',d1_locked:!!lock,supabase_imported:!!marker});
  if((env.DATABASE_PROVIDER||'d1')!=='d1')return reply({error:'이미 전환된 저장소에는 다시 이전할 수 없어요.'},409);
  if(!marker&&await target.metadata('createdAt'))return reply({error:'기존 데이터가 없는 전용 Supabase 프로젝트가 필요해요.'},409);
  const guards=await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'storage_guard_%'").first();
  if(Number(guards?.n)!==12)throw new StorageError('D1 쓰기 보호 마이그레이션을 먼저 적용해 주세요.');
  const destination=JSON.stringify({target:target.url});
  await env.DB.prepare('INSERT OR IGNORE INTO metadata (key,value) VALUES (?,?)').bind('storage_migration_lock',destination).run();
  const held=await env.DB.prepare('SELECT value FROM metadata WHERE key = ?').bind('storage_migration_lock').first();
  if(held?.value!==destination)return reply({error:'다른 저장소로 이전 작업이 진행 중이에요.'},409);
  // SQL triggers stop even in-flight writes before the snapshot is read. Reads
  // remain available; on an uncertain network outcome the fence stays in place.
  const snapshot=await snapshotD1(env.DB),fingerprint=await sha256Hex(JSON.stringify(snapshot));
  const result=await target.rpc('eight_import_d1',{p_snapshot:snapshot,p_sha256:fingerprint});
  for(const key of ['profiles','meetings','coupons','guest_sessions'])if(Number(result?.[key])!==snapshot[key].length)throw new StorageError('이전한 데이터의 개수 확인이 필요해요.');
  if(result.sha256!==fingerprint)throw new StorageError('이전한 데이터의 무결성 확인이 필요해요.');
  return reply({ready_to_switch:true,counts:{profiles:result.profiles,meetings:result.meetings,coupons:result.coupons,guest_sessions:result.guest_sessions},sha256:fingerprint});
}
