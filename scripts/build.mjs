import {readFileSync,writeFileSync,mkdirSync,existsSync,rmSync,cpSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const client=path.join(root,'client'),webOutput=path.join(client,'dist'),output=path.join(root,'dist');
if(output!==path.join(root,'dist')||!existsSync(path.join(root,'web/model.js'))||!existsSync(path.join(client,'App.tsx')))throw new Error('Invalid build paths');
if(!process.argv.includes('--skip-client')){
  let buildClient=client;
  if(process.env.EIGHT_EXPO_BUILD_DIR){
    buildClient=path.resolve(process.env.EIGHT_EXPO_BUILD_DIR);
    if(buildClient!==path.resolve(root,'../eight-mobile'))throw new Error('The Windows build mirror must be the sibling eight-mobile project.');
    // Reuse the already verified Windows dependency installation. All authored
    // code is copied from client/; the mirror is never a separate source version.
    for(const name of ['App.tsx','index.ts','app.json','package.json','tsconfig.json','src','assets','scripts','tests']){
      cpSync(path.join(client,name),path.join(buildClient,name),{recursive:true});
    }
  }
  const cli=path.join(buildClient,'node_modules/expo/bin/cli');
  if(!existsSync(cli))throw new Error('Install the dependencies in client/ first.');
  const built=spawnSync(process.execPath,[cli,'export','--platform','web','--output-dir','dist','--clear'],{cwd:buildClient,stdio:'inherit',env:{...process.env,EXPO_PUBLIC_API_URL:''}});
  if(built.status!==0)process.exit(built.status||1);
  if(buildClient!==client){
    if(webOutput!==path.join(client,'dist'))throw new Error('Invalid web output');
    rmSync(webOutput,{recursive:true,force:true});
    cpSync(path.join(buildClient,'dist'),webOutput,{recursive:true});
  }
}
if(!existsSync(path.join(webOutput,'index.html')))throw new Error('Expo web export is missing.');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.ttf':'font/ttf','.otf':'font/otf','.woff':'font/woff','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.json':'application/json; charset=utf-8','.ico':'image/x-icon'};
const assets={};
function collect(dir){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
    const full=path.join(dir,entry.name);
    if(entry.isDirectory()){collect(full);continue;}
    if(entry.name.endsWith('.map')||entry.name==='metadata.json')continue;
    const key='/'+path.relative(webOutput,full).split(path.sep).join('/');
    let data=readFileSync(full),type=mime[path.extname(entry.name)]||'application/octet-stream';
    if(key==='/index.html'){
      let html=data.toString('utf8').replace('<html lang="en">','<html lang="ko">').replace(/<title>.*?<\/title>/,'<title>에잇 · ERICA 잇다</title>');
      html=html.replace('</head>','<meta name="theme-color" content="#365cf5"/><meta name="description" content="에잇 ERICA 잇다 · 공강 시간의 밥친구를 찾고 함께 모임을 만들어요."/><link rel="icon" href="/favicon.svg"/></head>');
      if(!html.includes('/_expo/static/js/web/'))throw new Error('Expected an Expo web bundle.');
      data=Buffer.from(html,'utf8');
    }
    assets[key]={body:data.toString('base64'),encoding:'base64',type};
  }
}
collect(webOutput);
assets['/favicon.svg']={body:readFileSync(path.join(root,'web/favicon.svg')).toString('base64'),encoding:'base64',type:'image/svg+xml'};
// Only generated deployment output is replaced. Database and authored sources are retained.
rmSync(output,{recursive:true,force:true});
mkdirSync(path.join(output,'server'),{recursive:true});
mkdirSync(path.join(output,'.openai'),{recursive:true});
const model=readFileSync(path.join(root,'web/model.js'),'utf8');
const seedCode=model.slice(model.indexOf('  function seed('),model.indexOf('  function count('));
const serverSource=['storage.mjs','storage-migration.mjs','school-otp.mjs','api.mjs'].map(name=>readFileSync(path.join(root,'worker',name),'utf8').replace(/^import .+ from '\.\/(storage|storage-migration|school-otp)\.mjs';\r?\n/gm,'')).join('\n');
writeFileSync(path.join(output,'server/index.js'),'const ASSETS='+JSON.stringify(assets)+';\n'+seedCode+'\n'+serverSource+'\nexport default {fetch:createHandler(ASSETS,seed)};\n');
writeFileSync(path.join(output,'server/package.json'),'{"type":"module"}\n');
cpSync(path.join(root,'.openai/hosting.json'),path.join(output,'.openai/hosting.json'));
console.log('Built Expo web + shared-state Worker: '+Object.keys(assets).length+' assets, '+Math.round(readFileSync(path.join(output,'server/index.js')).length/1024)+' KiB.');
