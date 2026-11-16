import React from 'react';
import {View,Text} from 'react-native';
import {s,colors} from './ui';
import {localDate} from './domain';
export default function DateFields({date,clock,onDate,onClock}:{date:string;clock:string;onDate:(v:string)=>void;onClock:(v:string)=>void}){
  const style:React.CSSProperties={boxSizing:'border-box',width:'100%',minWidth:0,minHeight:48,padding:'12px 10px',fontSize:15,fontFamily:'inherit',color:colors.ink,background:'#FFF',border:'1px solid #DFE6F1',borderRadius:11,colorScheme:'light'};
  return <View style={[s.row,{alignItems:'flex-start',marginBottom:20}]}>
    <View style={{flex:1,minWidth:0}}><Text style={s.label}>날짜 *</Text><input type="date" aria-label="모임 날짜" min={localDate(new Date())} value={date} onChange={event=>onDate(event.target.value)} style={style}/></View>
    <View style={{flex:1,minWidth:0}}><Text style={s.label}>시간 *</Text><input type="time" aria-label="모임 시간" value={clock} onChange={event=>onClock(event.target.value)} style={style}/></View>
  </View>;
}
