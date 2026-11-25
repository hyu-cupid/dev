// Server-side storage only. The public client continues to use the same /api.
export class StorageError extends Error {
  constructor(message='저장소 연결을 확인해 주세요.',status=503){super(message);this.status=status;}
}

export class D1Storage {
  constructor(db){this.db=db;this.provider='d1';}
  async metadata(key){return (await this.db.prepare('SELECT value FROM metadata WHERE key = ?').bind(key).first())?.value??null;}
  async bootstrap(seed){
    const current=await this.metadata('createdAt');if(current)return current;
    const initial=seed();await this.db.batch([
      ...initial.meetings.map(m=>this.db.prepare('INSERT OR IGNORE INTO meetings (id, data, revision) VALUES (?, ?, 0)').bind(String(m.id),JSON.stringify(m))),
      this.db.prepare('INSERT OR IGNORE INTO metadata (key,value) VALUES (?,?)').bind('createdAt',initial.createdAt)
    ]);return this.metadata('createdAt');
  }
  async session(hash,now){return (await this.db.prepare('SELECT user_id FROM guest_sessions WHERE token_hash = ? AND expires_at > ?').bind(hash,now).first())?.user_id??null;}
  async saveSession(hash,userId,expiresAt){await this.db.prepare('INSERT INTO guest_sessions (token_hash,user_id,expires_at) VALUES (?,?,?)').bind(hash,userId,expiresAt).run();}
  async profile(id){const row=await this.db.prepare('SELECT data FROM profiles WHERE user_id = ?').bind(id).first();return row?JSON.parse(row.data):null;}
  async saveProfile(profile){await this.db.prepare('INSERT INTO profiles (user_id,data) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data').bind(profile.id,JSON.stringify(profile)).run();}
  async meetings(){return (await this.db.prepare('SELECT data FROM meetings ORDER BY rowid DESC').all()).results.map(r=>JSON.parse(r.data));}
  async meeting(id){const row=await this.db.prepare('SELECT data, revision FROM meetings WHERE id = ?').bind(id).first();return row?{data:JSON.parse(row.data),revision:row.revision}:null;}
  async createMeeting(m){await this.db.prepare('INSERT INTO meetings (id,data,revision) VALUES (?,?,0)').bind(String(m.id),JSON.stringify(m)).run();}
  async compareAndSwap(id,revision,data){return (await this.db.prepare('UPDATE meetings SET data = ?, revision = revision + 1 WHERE id = ? AND revision = ?').bind(JSON.stringify(data),id,revision).run()).meta.changes===1;}
  async changeCredits(key,expected,next,meeting){
    const guard=meeting?' AND EXISTS (SELECT 1 FROM meetings WHERE id=? AND revision=?)':'';
    const match=meeting?[String(meeting.data.id),meeting.revision]:[];
    const wallet=expected===null
      ?this.db.prepare('INSERT INTO metadata (key,value) SELECT ?,? WHERE 1=1'+guard+' ON CONFLICT(key) DO NOTHING').bind(key,next,...match)
      :this.db.prepare('UPDATE metadata SET value=? WHERE key=? AND value=?'+guard).bind(next,key,expected,...match);
    if(!meeting)return (await wallet.run()).meta.changes===1;
    // Only the transaction that wrote this unique wallet value can update the meeting.
    const promote=this.db.prepare('UPDATE meetings SET data=?,revision=revision+1 WHERE id=? AND revision=? AND EXISTS (SELECT 1 FROM metadata WHERE key=? AND value=?)')
      .bind(JSON.stringify(meeting.data),...match,key,next);
    const [charged]=await this.db.batch([wallet,promote]);
    return charged.meta.changes===1;
  }
  async coupons(userId){return (await this.db.prepare('SELECT coupon_id FROM coupons WHERE user_id = ?').bind(userId).all()).results.map(c=>c.coupon_id);}
  async saveCoupon(userId,id){await this.db.prepare('INSERT OR IGNORE INTO coupons (user_id,coupon_id) VALUES (?,?)').bind(userId,id).run();}
  async importLegacy(meetings,coupons,userId){
    const commands=meetings.map(m=>this.db.prepare('INSERT OR IGNORE INTO meetings (id,data,revision) VALUES (?,?,0)').bind(String(m.id),JSON.stringify(m)));
    for(const id of coupons)commands.push(this.db.prepare('INSERT OR IGNORE INTO coupons (user_id,coupon_id) VALUES (?,?)').bind(userId,id));
    if(commands.length)await this.db.batch(commands);
  }
  async assertWritable(){if(await this.metadata('storage_migration_lock'))throw new StorageError('저장소를 이전하고 있어요. 잠시 후 다시 시도해 주세요.');}
}

export class SupabaseStorage {
  constructor(env,transport=globalThis.fetch.bind(globalThis)){
    this.provider='supabase';this.transport=transport;
    let url;try{url=new URL(env.SUPABASE_URL);}catch{throw new StorageError('Supabase 프로젝트 주소가 설정되지 않았어요.');}
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw new StorageError('Supabase 프로젝트 주소를 확인해 주세요.');
    this.url=url.origin;
    this.proxy=env.SUPABASE_PROXY_URL||null;
    this.backendToken=env.SUPABASE_BACKEND_TOKEN;
    this.key=this.proxy?env.SUPABASE_PUBLISHABLE_KEY:(env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY);
    if(this.proxy){
      if(this.proxy!==this.url+'/functions/v1/eight-storage'||!/^sb_publishable_[\w-]+$/.test(this.key||'')||!/^[a-f0-9]{64}$/.test(this.backendToken||''))throw new StorageError('Supabase 서버 함수 연결 설정을 확인해 주세요.');
    }else if(typeof this.key!=='string'||(!this.key.startsWith('sb_secret_')&&!/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(this.key)))throw new StorageError('Supabase 서버 전용 키가 설정되지 않았어요.');
    this.requireMigration=!!env.DB;
  }
  async request(path,{method='GET',body,query={},prefer,range}={}){
    const url=new URL((this.proxy?this.proxy+'/':this.url+'/rest/v1/')+path);
    for(const [key,value] of Object.entries(query))url.searchParams.set(key,String(value));
    const headers={apikey:this.key,'Content-Type':'application/json'};
    if(this.proxy)headers['X-Eight-Backend-Token']=this.backendToken;
    else if(!this.key.startsWith('sb_secret_'))headers.Authorization='Bearer '+this.key;
    if(prefer)headers.Prefer=prefer;
    if(range){headers.Range=range;headers['Range-Unit']='items';}
    let response;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
    try{response=await this.transport(url.href,{method,headers,signal:controller.signal,...(body===undefined?{}:{body:JSON.stringify(body)})});}
    catch(error){console.error('Supabase transport error',error?.name||'Error');throw new StorageError('Supabase 저장소에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');}
    finally{clearTimeout(timer);}
    if(!response.ok)throw new StorageError('Supabase 저장소의 설정과 연결 상태를 확인해 주세요.');
    if(response.status===204)return null;
    const text=await response.text();if(!text)return null;
    try{return JSON.parse(text);}catch{throw new StorageError('Supabase 응답을 확인하지 못했어요.');}
  }
  rpc(name,body){return this.request('rpc/'+name,{method:'POST',body});}
  async metadata(key){return (await this.request('eight_metadata',{query:{select:'value',key:'eq.'+key,limit:1}}))[0]?.value??null;}
  async bootstrap(seed){
    if(this.requireMigration&&!await this.metadata('d1_import_sha256'))throw new StorageError('기존 모임 데이터의 Supabase 이전 확인이 필요해요.');
    const current=await this.metadata('createdAt');if(current)return current;
    const initial=seed();return this.rpc('eight_bootstrap',{p_created_at:initial.createdAt,p_meetings:initial.meetings});
  }
  async session(hash,now){return (await this.request('eight_guest_sessions',{query:{select:'user_id',token_hash:'eq.'+hash,expires_at:'gt.'+now,limit:1}}))[0]?.user_id??null;}
  async saveSession(hash,userId,expiresAt){await this.request('eight_guest_sessions',{method:'POST',body:{token_hash:hash,user_id:userId,expires_at:expiresAt}});}
  async profile(id){return (await this.request('eight_profiles',{query:{select:'data',user_id:'eq.'+id,limit:1}}))[0]?.data??null;}
  async saveProfile(profile){await this.request('eight_profiles',{method:'POST',query:{on_conflict:'user_id'},prefer:'resolution=merge-duplicates',body:{user_id:profile.id,data:profile}});}
  async meetings(){
    const out=[];for(let start=0;;start+=1000){const rows=await this.request('eight_meetings',{query:{select:'data',order:'sort_order.desc'},range:start+'-'+(start+999)});out.push(...rows.map(r=>r.data));if(rows.length<1000)return out;}
  }
  async meeting(id){return (await this.request('eight_meetings',{query:{select:'data,revision',id:'eq.'+id,limit:1}}))[0]??null;}
  async createMeeting(m){await this.request('eight_meetings',{method:'POST',body:{id:String(m.id),data:m}});}
  compareAndSwap(id,revision,data){return this.rpc('eight_compare_and_swap',{p_id:String(id),p_revision:revision,p_data:data});}
  changeCredits(key,expected,next,meeting){
    return this.rpc('eight_change_credits',{
      p_key:key,p_expected:expected,p_next:next,
      p_meeting_id:meeting?String(meeting.data.id):null,p_meeting_revision:meeting?.revision??null,p_meeting:meeting?.data??null
    });
  }
  async coupons(userId){return (await this.request('eight_coupons',{query:{select:'coupon_id',user_id:'eq.'+userId}})).map(r=>r.coupon_id);}
  async saveCoupon(userId,id){await this.request('eight_coupons',{method:'POST',prefer:'resolution=ignore-duplicates',body:{user_id:userId,coupon_id:id}});}
  async importLegacy(meetings,coupons,userId){if(meetings.length||coupons.length)await this.rpc('eight_import_legacy',{p_meetings:meetings,p_coupons:coupons,p_user_id:userId});}
  async assertWritable(){}
}

export function createStorageResolver(transport){
  const d1=new WeakMap();let remote;
  return env=>{
    const provider=env.DATABASE_PROVIDER||'d1';
    if(provider==='supabase'){
      const key=env.SUPABASE_PROXY_URL?env.SUPABASE_PUBLISHABLE_KEY:(env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY);
      if(!remote||remote.url!==env.SUPABASE_URL?.replace(/\/$/,'')||remote.key!==key||remote.proxy!==(env.SUPABASE_PROXY_URL||null)||remote.backendToken!==env.SUPABASE_BACKEND_TOKEN||remote.requireMigration!==!!env.DB)remote=new SupabaseStorage(env,transport);
      return remote;
    }
    if(provider!=='d1')throw new StorageError('저장소 종류 설정을 확인해 주세요.');
    if(!env.DB)throw new StorageError('공유 저장소에 연결되지 않았어요. 잠시 후 다시 시도해 주세요.');
    if(!d1.has(env.DB))d1.set(env.DB,new D1Storage(env.DB));return d1.get(env.DB);
  };
}
