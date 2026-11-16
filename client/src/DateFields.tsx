import React,{useState} from 'react';
import {View,Text,Platform} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import {Button,Field,s} from './ui';
import {localDate,parseDateTime} from './domain';
export default function DateFields({date,clock,onDate,onClock}:{date:string;clock:string;onDate:(v:string)=>void;onClock:(v:string)=>void}){
  const [mode,setMode]=useState<'date'|'time'|null>(null);
  let selected=new Date();try{selected=new Date(parseDateTime(date,clock));}catch{}
  if(Platform.OS==='web')return <View style={[s.row,{alignItems:'flex-start'}]}><View style={{flex:1}}><Field label="날짜 *" accessibilityLabel="모임 날짜" value={date} onChangeText={onDate} placeholder="YYYY-MM-DD" maxLength={10}/></View><View style={{flex:1}}><Field label="시간 *" accessibilityLabel="모임 시간" value={clock} onChangeText={onClock} placeholder="HH:MM" maxLength={5}/></View></View>;
  return <View style={{marginBottom:20}}>
    <View style={s.row}><View style={{flex:1}}><Text style={s.label}>날짜 *</Text><Button secondary onPress={()=>setMode('date')} icon="calendar-outline">{date}</Button></View><View style={{flex:1}}><Text style={s.label}>시간 *</Text><Button secondary onPress={()=>setMode('time')} icon="time-outline">{clock}</Button></View></View>
    {mode&&<View style={{marginTop:12}}><DateTimePicker value={selected} mode={mode} display={Platform.OS==='ios'?'spinner':'default'} minimumDate={mode==='date'?new Date():undefined} is24Hour onChange={(event,value)=>{
      if(Platform.OS==='android')setMode(null);
      if(event.type==='set'&&value){
        if(mode==='date')onDate(localDate(value));
        else onClock([String(value.getHours()).padStart(2,'0'),String(value.getMinutes()).padStart(2,'0')].join(':'));
      }
    }}/>{Platform.OS==='ios'&&<Button small secondary onPress={()=>setMode(null)}>선택 완료</Button>}</View>}
  </View>;
}
