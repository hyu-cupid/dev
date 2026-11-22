// Local public preview. Guest identity is issued by the same cookie-based Worker API as production.
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
  const {openLocalDB}=await import('./scripts/local-db.mjs');
  const worker=(await import(pathToFileURL(path.join(__dirname,'dist/server/index.js')).href)).default;
  fs.mkdirSync(path.join(__dirname,'.local'),{recursive:true});
  const DB=openLocalDB(path.join(__dirname,'.local/demo.sqlite'));
  const port=Number(process.env.PORT||4173);
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://'+req.headers.host);
      const headers=new Headers(req.headers);
      headers.delete('oai-authenticated-user-id');headers.delete('oai-authenticated-user-email');
      const chunks=[];let bytes=0;for await(const c of req){chunks.push(c);bytes+=c.length;if(bytes>200000)throw new Error('Request too large');}
      const request=new Request(url,{method:req.method,headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})});
      const response=await worker.fetch(request,{DB,DATABASE_PROVIDER:process.env.DATABASE_PROVIDER||'d1',SUPABASE_URL:process.env.SUPABASE_URL,SUPABASE_SECRET_KEY:process.env.SUPABASE_SECRET_KEY,SUPABASE_SERVICE_ROLE_KEY:process.env.SUPABASE_SERVICE_ROLE_KEY,SUPABASE_PROXY_URL:process.env.SUPABASE_PROXY_URL,SUPABASE_PUBLISHABLE_KEY:process.env.SUPABASE_PUBLISHABLE_KEY,SUPABASE_BACKEND_TOKEN:process.env.SUPABASE_BACKEND_TOKEN,STORAGE_MIGRATION_TOKEN:process.env.STORAGE_MIGRATION_TOKEN,KAKAO_MAP_JS_KEY:process.env.KAKAO_MAP_JS_KEY,SCHOOL_OTP_ENABLED:process.env.SCHOOL_OTP_ENABLED,PROFILE_CUSTOMIZATION_ENABLED:process.env.PROFILE_CUSTOMIZATION_ENABLED});
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
    }catch(e){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}
  });
  server.listen(port,'127.0.0.1',()=>console.log(`에잇 공유 데모: http://127.0.0.1:${port}\n두 번째 게스트: http://localhost:${port}\n각 브라우저에서 닉네임을 입력해 시작합니다.`));
})();
