const path=require('node:path');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const cli=path.join(root,'node_modules','expo','bin','cli');
const env={...process.env,PATH:path.dirname(process.execPath)+path.delimiter+process.env.PATH};
function find(command){const r=spawnSync('where.exe',[command],{encoding:'utf8',env,windowsHide:true});return r.status===0?r.stdout.trim().split(/\r?\n/)[0]:null;}
if(!fs.existsSync(cli)){
  const bundled=path.resolve(path.dirname(process.execPath),'..','..','bin','fallback','pnpm.cmd');
  const pnpm=find('pnpm.cmd')||(fs.existsSync(bundled)?bundled:null);
  const manager=pnpm||find('npm.cmd');
  if(!manager){console.error('Install Node.js LTS and npm or pnpm, then run this launcher again.');process.exit(1);}
  const command='""'+manager+'" install'+(pnpm?' --frozen-lockfile':'')+'"';
  const installed=spawnSync('cmd.exe',['/d','/s','/c',command],{cwd:root,env,stdio:'inherit',windowsVerbatimArguments:true});
  if(installed.status!==0)process.exit(installed.status||1);
}
console.log('EIGHT / ERICA TOGETHER - React Native + Expo SDK 57');
console.log('Keep this window open. Open the QR code with compatible Expo Go on the same Wi-Fi.');
const result=spawnSync(process.execPath,[cli,'start','--lan','--port','8081'],{cwd:root,env,stdio:'inherit'});
process.exit(result.status||0);
