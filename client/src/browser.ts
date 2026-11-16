import {Platform} from 'react-native';
import type {Screen} from './types';
import {parseRoute,routeHash} from './routing';
export {parseRoute,routeHash} from './routing';
export const isWeb=Platform.OS==='web';
export function initialRoute():Screen{return isWeb?parseRoute(window.location.hash):{name:'home'};}
export function publishRoute(screen:Screen){if(isWeb&&window.location.hash!==routeHash(screen))window.location.hash=routeHash(screen);}
export function subscribeRoute(fn:(screen:Screen)=>void){if(!isWeb)return()=>{};const callback=()=>fn(parseRoute(window.location.hash));window.addEventListener('hashchange',callback);return()=>window.removeEventListener('hashchange',callback);}
export function readPreference(key:string){if(!isWeb)return null;try{return window.localStorage.getItem(key);}catch{return null;}}
export function writePreference(key:string,value:string|null){if(!isWeb)return;try{if(value===null)window.localStorage.removeItem(key);else window.localStorage.setItem(key,value);}catch{}}
export function webTitle(title:string){if(isWeb)document.title=title+' · 에잇';}
export function browserOrigin(){return isWeb?window.location.origin:'';}
export function legacyImport(userId:string){
  const key='eight-imported-v2-'+userId;
  if(readPreference(key)==='1')return null;
  let old;try{old=JSON.parse(readPreference('eight-erica-demo-v1')||'null');}catch{}
  const meetings=(Array.isArray(old?.meetings)?old.meetings:[]).filter((m:any)=>m.hostId==='me'&&typeof m.id==='string').slice(0,100);
  return {key,meetings,coupons:Array.isArray(old?.coupons)?old.coupons:[]};
}
