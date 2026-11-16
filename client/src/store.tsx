import React,{createContext,useContext,useState,useRef,useCallback,useEffect} from 'react';
import {AppState,Platform} from 'react-native';
import {EightApi} from './api';
import {tokenStorage} from './session';
import type {State} from './types';
import {browserOrigin,legacyImport,readPreference,writePreference} from './browser';
export const API_URL=(process.env.EXPO_PUBLIC_API_URL??(Platform.OS==='web'?'':'https://eight-erica-cupit-demo.vivid-newt-1542.chatgpt.site')).replace(/\/$/,'');
const cookieMode=Platform.OS==='web'&&(!API_URL||new URL(API_URL,browserOrigin()).origin===browserOrigin());
const PAUSE='eight-session-paused-v2';
const empty:State={user:null,meetings:[],coupons:[],createdAt:new Date().toISOString(),signedIn:false};
type Store={state:State;loading:boolean;busy:boolean;offline:boolean;error:string;paused:boolean;refresh:()=>Promise<void>;connect:()=>Promise<void>;write:(path:string,body:unknown)=>Promise<any>;pause:()=>void};
const Context=createContext<Store|null>(null);
export function StoreProvider({children}:{children:React.ReactNode}){
  const api=useRef(new EightApi(API_URL,tokenStorage,undefined,cookieMode?'cookie':'native')).current;
  const [state,setState]=useState(empty),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[offline,setOffline]=useState(false),[error,setError]=useState(''),[paused,setPaused]=useState(()=>readPreference(PAUSE)==='1');
  const epoch=useRef(0),writing=useRef(false),refreshing=useRef(false),mounted=useRef(true);
  const ready=useRef(false);
  const migrate=useCallback(async(next:State)=>{if(!cookieMode||!next.user)return next;const old=legacyImport(next.user.id);if(!old)return next;let result=next;if(old.meetings.length||old.coupons.length)result=(await api.request<{state:State}>('import',{meetings:old.meetings,coupons:old.coupons})).state;writePreference(old.key,'1');return result;},[api]);
  const refresh=useCallback(async()=>{if(!ready.current||writing.current||refreshing.current)return;refreshing.current=true;const generation=epoch.current;try{const next=await api.state();if(mounted.current&&generation===epoch.current&&!writing.current){setState(next);setOffline(false);setError('');}}catch(e){if(mounted.current){setOffline(true);setError((e as Error).message);}}finally{refreshing.current=false;}},[api]);
  const connect=useCallback(async()=>{setLoading(true);ready.current=false;try{await api.restore();const next=await migrate(await api.state());if(mounted.current){setState(next);setError('');setOffline(false);}}catch(e){if(mounted.current){setError((e as Error).message);setOffline(true);}}finally{ready.current=true;if(mounted.current)setLoading(false);}},[api,migrate]);
  useEffect(()=>{mounted.current=true;void connect();const interval=setInterval(()=>{if(AppState.currentState==='active')void refresh();},4000);const sub=AppState.addEventListener('change',s=>{if(s==='active')void refresh();});return()=>{mounted.current=false;clearInterval(interval);sub.remove();};},[connect,refresh]);
  const write=useCallback(async(path:string,body:unknown)=>{if(writing.current)throw new Error('처리 중이에요. 잠시만 기다려 주세요.');writing.current=true;epoch.current++;setBusy(true);try{const result=await api.request<{state:State;meeting?:unknown}>(path,body);const next=path==='guest'?await migrate(result.state):result.state;if(mounted.current){setState(next);setPaused(false);writePreference(PAUSE,null);setOffline(false);setError('');}return result;}finally{epoch.current++;writing.current=false;if(mounted.current)setBusy(false);}},[api,migrate]);
  return <Context.Provider value={{state,loading,busy,offline,error,paused,refresh,connect,write,pause:()=>{setPaused(true);writePreference(PAUSE,'1');}}}>{children}</Context.Provider>;
}
export function useStore(){const ctx=useContext(Context);if(!ctx)throw new Error('StoreProvider is required');return ctx;}
