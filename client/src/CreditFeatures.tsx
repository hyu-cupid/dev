import React from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {status} from './domain';
import type {ScreenProps} from './screens';
import {useStore} from './store';
import type {Meeting} from './types';
import {Badge,Button,colors,Icon,s} from './ui';

export function isPromoted(meeting:Meeting){
  return (meeting.promotedUntil??0)>Date.now()&&status(meeting)==='open';
}

export function StoreAdPlaceholder(){
  return <View style={styles.ad}>
    <View style={styles.adIcon}><Icon name="storefront-outline" size={24} color={colors.blue}/></View>
    <View style={{flex:1}}>
      <Text style={styles.title}>매장 광고 예정</Text>
      <Text style={styles.caption}>추후 이곳에 ERICA 주변 매장 광고가 표시돼요.</Text>
    </View>
  </View>;
}

export function CreditWallet({confirm,toast}:Pick<ScreenProps,'confirm'|'toast'>){
  const {state,busy,write}=useStore();
  const credits=state.credits;
  if(!credits)return null;

  function topUp(){
    if(!credits)return;
    const {topUpAmount,revision}=credits;
    confirm('체험 크레딧을 충전할까요?',topUpAmount+'크레딧이 잔액에 추가돼요. 실제 결제는 없어요.',async()=>{
      await write('credits/top-up',{revision});
      toast(topUpAmount+'크레딧을 충전했어요.');
    },'체험 충전');
  }

  return <View style={[s.card,styles.creditCard]}>
    <View style={[s.between,{gap:12}]}>
      <View style={{flex:1}}>
        <Text style={styles.caption}>보유 크레딧</Text>
        <Text style={styles.balance} accessibilityLiveRegion="polite">{credits.balance.toLocaleString('ko-KR')} 크레딧</Text>
      </View>
      <Badge>체험 전용</Badge>
    </View>
    <Text style={styles.caption}>실제 결제 없이 충전하고 내 모집글을 상단에 올려 보세요.</Text>
    <Button small secondary disabled={busy} icon="add" onPress={topUp}>{credits.topUpAmount}크레딧 체험 충전</Button>
  </View>;
}

export function MeetingPromotion({meeting,go,confirm,toast}:Pick<ScreenProps,'go'|'confirm'|'toast'>&{meeting:Meeting}){
  const {state,busy,write}=useStore();
  const credits=state.credits;
  if(!credits||status(meeting)!=='open')return null;
  const active=isPromoted(meeting);
  const enough=credits.balance>=credits.promotionCost;
  const duration=credits.promotionMinutes===60?'1시간':credits.promotionMinutes+'분';
  const expires=meeting.promotedUntil?new Date(meeting.promotedUntil).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}):'';

  function promote(){
    if(!credits)return;
    const {promotionCost,revision}=credits;
    confirm('모집글을 상단에 노출할까요?',
      promotionCost+'크레딧으로 홈과 모임 찾기 상단에 최대 '+duration+' 동안 표시돼요. 모임이 시작되거나 모집이 마감되거나 정원이 차면 표시가 끝나요.',
      async()=>{
        await write('meetings/'+meeting.id+'/promote',{revision});
        toast('모집글을 상단에 올렸어요.');
      },'상단에 올리기');
  }

  return <View style={[s.card,styles.creditCard]}>
    <View style={[s.between,{gap:10}]}><Text style={styles.title}>모집글 상단 노출</Text>{active&&<Badge>노출 중</Badge>}</View>
    {active?<Text style={styles.caption}>{expires}까지 상단에 표시돼요.</Text>:<>
      <Text style={styles.caption}>홈과 모임 찾기 상단에 최대 {duration} 동안 표시해요.</Text>
      <Text style={styles.caption}>보유 {credits.balance.toLocaleString('ko-KR')}크레딧</Text>
      <Button small secondary disabled={busy} onPress={enough?promote:()=>go({name:'profile'})}>
        {enough?credits.promotionCost+'크레딧으로 상단에 올리기':'마이페이지에서 충전하기'}
      </Button>
    </>}
  </View>;
}

const styles=StyleSheet.create({
  ad:{borderWidth:1,borderStyle:'dashed',borderColor:'#AFC3F1',backgroundColor:'#F0F5FF',borderRadius:14,padding:16,marginVertical:14,flexDirection:'row',alignItems:'center',gap:12},
  adIcon:{width:42,height:42,borderRadius:12,backgroundColor:'#E0EAFF',alignItems:'center',justifyContent:'center'},
  title:{fontSize:15,fontWeight:'800',color:colors.ink},
  caption:{fontSize:13,lineHeight:19,color:'#51637E'},
  creditCard:{gap:10,marginTop:16},
  balance:{fontSize:21,fontWeight:'800',color:colors.blue,marginTop:3}
});
