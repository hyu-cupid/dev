(function (root) {
  'use strict';
  const KEY = 'eight-erica-demo-v1';
  function localDate(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
  function seed(now = new Date()) {
    const next = (hours) => new Date(now.getTime() + hours*3600000).toISOString();
    const sample = (id,title,place,hours,capacity,count,extra={}) => ({id,title,place,start:next(hours),capacity,hostId:`host-${id}`,hostName:['지민','서연','도현','수빈'][id%4],hostDept:['컴퓨터학부','ICT융합학부','산업경영공학과'][id%3],description:'공강 시간에 맛있는 밥 먹으면서 편하게 이야기해요. 학과나 학년 상관없이 누구나 환영해요! 처음 만나는 자리인 만큼 서로 배려해 주세요.',members:Array.from({length:count-1},(_,i)=>({id:`member-${id}-${i}`,name:['민서','하준','지우'][i%3]})),applications:[],closed:false,tag:['편하게 수다','새 친구 환영','맛집 탐방'][id%3],...extra});
    return {version:1,user:null,coupons:[],createdAt:now.toISOString(),meetings:[
      sample(1,'수업 끝나고 같이 저녁 먹어요 🍚','정문 앞',2,4,2,{tag:'새 친구 환영'}),
      sample(2,'오늘 점심은 든든한 학식 어때요?','학생식당',1,4,3,{tag:'가볍게 한 끼'}),
      sample(3,'정문 앞 파스타 맛집 같이 가요','정문 앞',4,6,3,{tag:'맛집 탐방'}),
      sample(4,'과제는 잠시, 따뜻한 국밥 한 그릇','후문 앞',3,3,2,{tag:'편하게 수다'}),
      sample(5,'새로운 친구들과 내일 점심 약속','학생복지관',25,5,2,{tag:'새 친구 환영'}),
      sample(6,'오늘의 메뉴는 돈가스!','정문 앞',3.5,3,3,{tag:'맛집 탐방'}),
      sample(7,'점심 먹고 캠퍼스 한 바퀴','학생식당',-2,4,2,{closed:true,tag:'가볍게 한 끼'})
    ]};
  }
  function count(m) { return 1 + m.members.length; }
  function status(m, now = Date.now()) { return m.closed || new Date(m.start).getTime() <= now ? 'closed' : count(m)>=m.capacity ? 'full' : 'open'; }
  function application(m,userId) { return m.applications.find(a=>a.userId===userId); }
  function createStore(storage, now) {
    let state;
    try { const saved=JSON.parse(storage.getItem(KEY)); state=saved && saved.version===1 && Array.isArray(saved.meetings) ? saved : seed(now); } catch { state=seed(now); }
    const save=()=>{storage.setItem(KEY,JSON.stringify(state));};
    const requireUser=()=>{if(!state.user) throw new Error('학교 인증을 먼저 완료해 주세요.');return state.user;};
    const meeting=(id)=>{const m=state.meetings.find(m=>m.id===id);if(!m)throw new Error('모임을 찾을 수 없어요.');return m;};
    return {
      get state(){return state;}, save,
      login(email,name,dept,studentStatus){state.user={id:'me',email,name:name.trim()||'에리카',dept,studentStatus,verified:true};save();},
      create(input){const u=requireUser(); const title=input.title.trim(), place=input.place.trim(),description=input.description.trim();const capacity=Number(input.capacity);if(!title||!place||!description||!input.start)throw new Error('필수 항목을 모두 입력해 주세요.');if(title.length>60||description.length>1000||place.length>60)throw new Error('입력 가능한 글자 수를 확인해 주세요.');if(!Number.isInteger(capacity)||capacity<3||capacity>6)throw new Error('정원은 개설자를 포함해 3~6명이에요.');if(!Number.isFinite(Date.parse(input.start))||new Date(input.start)<=new Date())throw new Error('현재 이후의 시작 일시를 선택해 주세요.');const m={id:'m-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),title,place,description,start:new Date(input.start).toISOString(),capacity,hostId:u.id,hostName:u.name,hostDept:u.dept,members:[],applications:[],closed:false,tag:input.tag||'새 친구 환영'};state.meetings.unshift(m);save();return m;},
      apply(id){const u=requireUser(),m=meeting(id);if(m.hostId===u.id)throw new Error('내가 개설한 모임이에요.');if(status(m)!=='open')throw new Error('지금은 신청할 수 없는 모임이에요.');if(application(m,u.id)||m.members.some(a=>a.id===u.id))throw new Error('이미 신청한 모임이에요.');m.applications.push({userId:u.id,name:u.name,dept:u.dept,status:'pending'});save();},
      cancel(id){const u=requireUser(),m=meeting(id);if(status(m)==='closed')throw new Error('모집이 종료된 모임은 신청을 취소할 수 없어요.');m.applications=m.applications.filter(a=>a.userId!==u.id);m.members=m.members.filter(a=>a.id!==u.id);save();},
      decide(id,userId,decision,simulate=false){const u=requireUser(),m=meeting(id);if(m.hostId!==u.id&&!simulate)throw new Error('개설자만 신청을 관리할 수 있어요.');if(simulate&&userId!==u.id)throw new Error('내 신청의 시연 결과만 변경할 수 있어요.');if(!['accepted','rejected'].includes(decision))throw new Error('잘못된 처리예요.');const a=application(m,userId);if(!a||a.status!=='pending')throw new Error('대기 중인 신청이 없어요.');if(status(m)==='closed')throw new Error('모집이 종료되었어요.');if(decision==='accepted'&&count(m)>=m.capacity)throw new Error('정원이 가득 찼어요.');a.status=decision;if(decision==='accepted')m.members.push({id:a.userId,name:a.name});save();},
      addSample(id){const u=requireUser(),m=meeting(id);if(m.hostId!==u.id)throw new Error('개설자만 사용할 수 있어요.');if(status(m)!=='open')throw new Error('모집 중일 때 신청자를 추가할 수 있어요.');const pending=m.applications.filter(a=>a.status==='pending');if(pending.length>=3)throw new Error('먼저 대기 중인 신청을 처리해 주세요.');const n=m.applications.length;m.applications.push({userId:'sample-'+Date.now()+'-'+n,name:['김민서','이하준','박지우'][n%3],dept:['컴퓨터학부','ICT융합학부','경영학부'][n%3],status:'pending'});save();},
      close(id){const u=requireUser(),m=meeting(id);if(m.hostId!==u.id)throw new Error('개설자만 모집을 마감할 수 있어요.');m.closed=true;save();},
      coupon(id){requireUser();if(!state.coupons.includes(id)){state.coupons.push(id);save();return true;}return false;},
      logout(){state.user=null;save();},
      reset(){state=seed();save();}
    };
  }
  function createRemoteStore(storage, transport = (...args)=>fetch(...args)) {
    const LOGOUT='eight-session-paused-v2';
    let state={version:2,shared:true,signedIn:false,user:null,coupons:[],meetings:[],createdAt:new Date().toISOString()};
    let paused=storage.getItem(LOGOUT)==='1',pending=0,epoch=0;
    async function request(path,data){
      const response=await transport('/api/'+path,{method:data===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:data===undefined?{}:{'Content-Type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})});
      let result;try{result=await response.json();}catch{throw new Error('서버 응답을 확인할 수 없어요. 페이지를 새로고침해 주세요.');}
      if(!response.ok)throw new Error(result.error||'서버 연결에 실패했어요.');return result;
    }
    function accept(next){state=paused?{...next,user:null}:next;}
    async function write(path,data){pending++;epoch++;try{const result=await request(path,data);accept(result.state);return result;}finally{pending--;}}
    async function migrate(){
      if(!state.user)return;
      const migrationKey='eight-imported-v2-'+state.user.id;
      if(storage.getItem(migrationKey)==='1')return;
      let old;try{old=JSON.parse(storage.getItem(KEY));}catch{}
      const meetings=(old?.meetings||[]).filter(m=>m.hostId==='me'&&typeof m.id==='string');
      if(meetings.length||old?.coupons?.length)await write('import',{meetings:meetings.slice(0,100),coupons:old.coupons||[]});
      storage.setItem(migrationKey,'1');
    }
    return {
      get state(){return state;},
      async init(){accept(await request('state'));let old;try{old=JSON.parse(storage.getItem(KEY));}catch{}if(state.signedIn&&!state.user&&!paused&&old?.user){const user=old.user;await this.login(user.email,user.name,user.dept,user.studentStatus);}else await migrate();return state;},
      async refresh(){if(pending)return false;const before=JSON.stringify(state),generation=epoch;const next=await request('state');if(generation!==epoch||pending)return false;accept(next);return before!==JSON.stringify(state);},
      async login(email,name,dept,studentStatus){paused=false;storage.removeItem(LOGOUT);await write('profile',{email,name,dept,studentStatus});await migrate();},
      async startGuest(name,dept){paused=false;storage.removeItem(LOGOUT);await write('guest',{name,dept});await migrate();},
      async create(input){return (await write('meetings',input)).meeting;},
      async apply(id){await write('meetings/'+encodeURIComponent(id)+'/apply',{});},
      async cancel(id){await write('meetings/'+encodeURIComponent(id)+'/cancel',{});},
      async decide(id,userId,decision){await write('meetings/'+encodeURIComponent(id)+'/decide',{userId,decision});},
      async addSample(id){await write('meetings/'+encodeURIComponent(id)+'/sample',{});},
      async close(id){await write('meetings/'+encodeURIComponent(id)+'/close',{});},
      async remove(id){await write('meetings/'+encodeURIComponent(id)+'/delete',{});},
      async coupon(id){await write('coupons',{id});},
      logout(){paused=true;storage.setItem(LOGOUT,'1');state={...state,user:null};},
      reset(){this.logout();},
    };
  }
  const api={KEY,seed,count,status,application,createStore,createRemoteStore,localDate};
  if(typeof module!=='undefined'&&module.exports)module.exports=api; else root.EightModel=api;
})(typeof window!=='undefined'?window:globalThis);
