import type {Screen} from './types';
const valid=new Set(['home','meetings','meeting','create','activities','stores','store','wallet','profile','profile-customization','school-email','notifications']);
export function parseRoute(hash:string):Screen{
  const [page,id]=hash.replace(/^#\/?/,'').split('/');
  const name=page==='school'?'school-email':page;
  if(!valid.has(name))return {name:'home'};
  let decoded:string|undefined;try{decoded=id?decodeURIComponent(id):undefined;}catch{return {name:'home'};}
  return {name:name as Screen['name'],...(decoded?{id:decoded}:{})};
}
export function routeHash(screen:Screen){return '#/'+screen.name+(screen.id?'/'+encodeURIComponent(screen.id):'');}
