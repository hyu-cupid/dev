import type {Meeting,MeetingInput,Shop} from './types';
export const count=(m:Meeting)=>1+m.members.length;
export function status(m:Meeting,now=Date.now()){return m.closed||Date.parse(m.start)<=now?'closed':count(m)>=m.capacity?'full':'open';}
export const application=(m:Meeting,id?:string)=>m.applications.find(a=>a.userId===id);
export const statusLabel={open:'모집 중',full:'정원 마감',closed:'모집 종료'};
export const applicationLabel={pending:'승인 대기',accepted:'참여 확정',rejected:'신청 거절'};
export function localDate(d:Date){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export function time(s:string){return new Date(s).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false});}
export function day(s:string){const d=new Date(s),today=new Date(),tomorrow=new Date();tomorrow.setDate(today.getDate()+1);return localDate(d)===localDate(today)?'오늘':localDate(d)===localDate(tomorrow)?'내일':`${d.getMonth()+1}.${d.getDate()}`;}
export function fullDate(s:string){return new Date(s).toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'short'});}
export function validateMeeting(input:MeetingInput,now=Date.now()):MeetingInput{
  const title=input.title.trim(),description=input.description.trim(),place=input.place.trim();
  if(!title||!description||!place)throw new Error('제목, 장소, 모임 소개를 모두 입력해 주세요.');
  if(title.length>60||description.length>1000||place.length>60)throw new Error('입력 가능한 글자 수를 확인해 주세요.');
  if(!Number.isInteger(input.capacity)||input.capacity<3||input.capacity>6)throw new Error('정원은 개설자를 포함해 3~6명이에요.');
  if(!Number.isFinite(Date.parse(input.start))||Date.parse(input.start)<=now)throw new Error('현재 이후의 시작 일시를 선택해 주세요.');
  return {...input,title,description,place,start:new Date(input.start).toISOString()};
}
export function parseDateTime(date:string,clock:string){
  const parts=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date),t=/^(\d{2}):(\d{2})$/.exec(clock);
  if(!parts||!t)throw new Error('날짜는 YYYY-MM-DD, 시간은 HH:MM 형식으로 입력해 주세요.');
  const [,y,m,d]=parts.map(Number),[,h,min]=t.map(Number),v=new Date(y,m-1,d,h,min);
  if(v.getFullYear()!==y||v.getMonth()!==m-1||v.getDate()!==d||h>23||min>59)throw new Error('올바른 날짜와 시간을 입력해 주세요.');
  return v.toISOString();
}
export function couponExpiry(createdAt:string){const d=new Date(createdAt);d.setDate(d.getDate()+30);d.setUTCHours(14,59,59,999);return d;}
export const departments=['ERICA 캠퍼스','컴퓨터학부','ICT융합학부','산업경영공학과','경영학부','디자인대학','기타 학과'];
export const tags=['새 친구 환영','가볍게 한 끼','편하게 수다','맛집 탐방'];
export const shops:Shop[]=[
  {id:'cafe',name:'카페 오월',type:'카페',emoji:'☕',caption:'A LITTLE COFFEE BREAK',place:'정문 앞 · 도보 3분',address:'ERICA 정문 앞 카페 거리 (시연용 위치)',benefit:'아메리카노 20% 할인',desc:'따뜻한 커피 한 잔과 쉬어 가는 공강. 대화하기 좋은 작은 카페예요.',conditions:'아메리카노 1잔에 적용 · 1인 1매 · 다른 할인과 중복 불가',hours:'평일 09:00–21:00',color:'#edf8f2'},
  {id:'sodam',name:'소담 덮밥',type:'식당',emoji:'🍚',caption:'A GOOD MEAL TOGETHER',place:'정문 앞 · 도보 5분',address:'ERICA 정문 앞 음식 거리 (시연용 위치)',benefit:'덮밥 메뉴 1,000원 할인',desc:'갓 지은 밥 위에 든든한 한 끼. 친구들과 편하게 식사하기 좋아요.',conditions:'덮밥 메뉴 1개 주문 시 · 14:00–17:00 한정 · 1인 1매',hours:'평일 11:00–20:30',color:'#fff3df'},
  {id:'pasta',name:'오후의 식탁',type:'식당',emoji:'🍝',caption:'PASTA & GOOD COMPANY',place:'후문 앞 · 도보 4분',address:'ERICA 후문 앞 먹자골목 (시연용 위치)',benefit:'3인 이상 방문 시 음료 1잔',desc:'파스타를 나누며 새로운 친구를 만나요. 공강의 작은 기분 전환.',conditions:'식사 메뉴 3개 이상 주문 시 · 테이블당 1매 · 탄산음료 1잔',hours:'평일 11:30–21:00',color:'#f0edff'},
  {id:'bakery',name:'모닝 테이블',type:'카페',emoji:'🥐',caption:'FRESHLY BAKED MOMENTS',place:'정문 앞 · 도보 6분',address:'ERICA 정문 앞 산책길 (시연용 위치)',benefit:'음료 + 베이커리 세트 10% 할인',desc:'고소한 빵과 음료를 함께. 수업 사이 잠깐의 여유를 즐겨 보세요.',conditions:'음료와 베이커리 동시 주문 시 · 1인 1매 · 일부 메뉴 제외',hours:'평일 08:30–20:00',color:'#fceff2'}
];
