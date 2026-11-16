import type {State} from './types';
export interface TokenStorage {get():Promise<string|null>;set(token:string):Promise<void>;remove():Promise<void>}
export type IdentityMode='native'|'cookie';
export class ApiError extends Error {status:number;constructor(message:string,status:number){super(message);this.status=status;}}
export class EightApi {
  private token:string|null=null;
  private readonly base:string;
  private readonly storage:TokenStorage;
  private readonly transport:typeof fetch;
  readonly mode:IdentityMode;
  constructor(base:string,storage:TokenStorage,transport:typeof fetch=(...args)=>fetch(...args),mode:IdentityMode='native'){this.base=base;this.storage=storage;this.transport=transport;this.mode=mode;}
  async restore(){if(this.mode==='native')this.token=await this.storage.get();}
  async request<T=Record<string,unknown>>(path:string,body?:unknown):Promise<T>{
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
    try{
      const response=await this.transport(this.base+'/api/'+path,{method:body===undefined?'GET':'POST',credentials:this.mode==='cookie'?'same-origin':'omit',cache:'no-store',signal:controller.signal,headers:{...(this.mode==='native'?{'X-Eight-Client':'native',...(this.token?{Authorization:'Bearer '+this.token}:{})}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
      const result=await response.json().catch(()=>null);
      if(!response.ok)throw new ApiError(result?.error||'서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.',response.status);
      if(!result)throw new ApiError('서버 응답을 확인하지 못했어요.',502);
      if(this.mode==='native'&&path==='guest'&&typeof result.sessionToken!=='string')throw new ApiError('앱 연결을 지원하는 서버인지 확인해 주세요.',502);
      if(this.mode==='native'&&typeof result.sessionToken==='string'){
        if(!/^[a-f0-9]{64}$/.test(result.sessionToken))throw new ApiError('앱 세션 응답을 확인해 주세요.',502);
        // Save before accepting the profile so a failed save cannot create an unmanageable meeting.
        await this.storage.set(result.sessionToken);this.token=result.sessionToken;
      }
      return result as T;
    }catch(e){if(e instanceof ApiError)throw e;if(e instanceof Error&&e.name==='AbortError')throw new Error('연결 시간이 초과됐어요. 인터넷 연결을 확인해 주세요.');throw e instanceof Error?e:new Error('인터넷 연결을 확인해 주세요.');}
    finally{clearTimeout(timeout);}
  }
  async state(){const value=await this.request<State>('state');if(this.token&&!value.user){this.token=null;await this.storage.remove();}return value;}
}
