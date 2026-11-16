import {test} from 'node:test';
import assert from 'node:assert/strict';
import {count,status,parseDateTime,validateMeeting,couponExpiry} from '../src/domain.ts';
import type {Meeting} from '../src/types.ts';
const meeting:Meeting={id:'m-test',hostId:'host',hostName:'개설자',hostDept:'학과',title:'밥친구',place:'학생식당',description:'함께 먹어요',start:'2027-01-02T04:00:00.000Z',capacity:3,members:[],applications:[],closed:false,tag:'새 친구 환영'};
test('앱 인원은 개설자 포함, 대기 신청 제외이며 과거 모임은 마감이다',()=>{
  assert.equal(count({...meeting,applications:[{userId:'guest',name:'친구',dept:'학과',status:'pending'}]}),1);
  assert.equal(status(meeting,Date.parse('2027-01-01')), 'open');
  assert.equal(status({...meeting,members:[{id:'a',name:'가'},{id:'b',name:'나'}]},Date.parse('2027-01-01')),'full');
  assert.equal(status(meeting,Date.parse('2027-01-03')),'closed');
});
test('날짜 자동 보정과 잘못된 시간·과거 시간·정원 입력을 차단한다',()=>{
  assert.throws(()=>parseDateTime('2027-02-30','12:30'));
  assert.throws(()=>parseDateTime('2027-01-01','24:00'));
  assert.throws(()=>parseDateTime('2027-01-01','12:60'));
  assert.equal(new Date(parseDateTime('2027-01-02','12:30')).getHours(),12);
  assert.throws(()=>validateMeeting({...meeting,capacity:7},Date.parse('2027-01-01')));
  assert.throws(()=>validateMeeting(meeting,Date.parse('2027-01-03')));
  assert.throws(()=>validateMeeting({...meeting,title:' '},Date.parse('2027-01-01')));
  assert.equal(validateMeeting({...meeting,title:' 밥친구 '},Date.parse('2027-01-01')).title,'밥친구');
});
test('쿠폰 만료 시각은 서버의 한국 시간 자정 기준과 일치한다',()=>{
  assert.equal(couponExpiry('2026-11-11T09:00:00Z').toISOString(),'2026-12-11T14:59:59.999Z');
});
