export type Application = {userId:string; name:string; dept:string; status:'pending'|'accepted'|'rejected'};
export type Meeting = {id:string|number; title:string; place:string; start:string; capacity:number; hostId:string; hostName:string; hostDept:string; description:string; members:{id:string;name:string}[]; applications:Application[]; closed:boolean; tag:string};
export type Profile = {id:string; name:string; dept:string; email?:string; guest?:boolean; demoVerified?:boolean; studentStatus?:string};
export type State = {user:Profile|null; meetings:Meeting[]; coupons:string[]; createdAt:string; signedIn:boolean};
export type MeetingInput = {title:string; description:string; place:string; start:string; capacity:number; tag:string};
export type Screen = {name:'home'|'meetings'|'meeting'|'create'|'activities'|'stores'|'store'|'wallet'|'profile'|'school'|'notifications'; id?:string};
export type Shop = {id:string; name:string; type:string; emoji:string; caption:string; place:string; address:string; benefit:string; desc:string; conditions:string; hours:string; color:string};
