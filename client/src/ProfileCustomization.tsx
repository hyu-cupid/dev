import React, {useEffect, useState} from 'react';
import {Platform, Pressable, StyleSheet, Text, View} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {useStore} from './store';
import {Badge, Button, Chips, Heading, Icon, colors, s} from './ui';
import type {ScreenProps} from './screens';
import {appearanceOption, backgrounds, badges, defaultAppearance, frames, parseProfileAppearance, type ProfileAppearance} from './profileAppearance';

const storageKey=(userId:string)=>'eight-profile-appearance-'+userId.replace(/[^a-zA-Z0-9_.-]/g,'_');
const creditStyles=[
  {id:'gold-spoon',label:'골드 스푼',icon:'restaurant-outline',background:'#FFF1D3',avatar:'#FFF9EC',frame:'#C98C37',ink:'#783F12',badge:'orange'},
  {id:'night-campus',label:'밤하늘 캠퍼스',icon:'moon-outline',background:'#243252',avatar:'#3B4B73',frame:'#A9B7FF',ink:'#F1F4FF',badge:'purple'}
] as const;
type CreditStyle=(typeof creditStyles)[number];

export function useProfileAppearance(userId:string, enabled:boolean) {
  const [saved,setSaved]=useState<{userId:string;appearance:ProfileAppearance}|null>(null);
  useEffect(()=>{
    if (!enabled) return;
    let active=true;
    const key=storageKey(userId);
    async function read() {
      try {
        const value=Platform.OS==='web'?globalThis.localStorage.getItem(key):await SecureStore.getItemAsync(key);
        if (active) setSaved({userId,appearance:parseProfileAppearance(value)});
      } catch {
        if (active) setSaved(null);
      }
    }
    void read();
    return ()=>{active=false;};
  },[userId,enabled]);
  return enabled&&saved?.userId===userId?saved.appearance:defaultAppearance;
}

export function profileBackground(appearance:ProfileAppearance) {
  const color=appearanceOption(backgrounds,appearance.background).color;
  return color?{backgroundColor:color}:undefined;
}

export function profileFrame(appearance:ProfileAppearance) {
  const color=appearanceOption(frames,appearance.frame).color;
  return color?{borderColor:color,borderWidth:3}:undefined;
}

export function ProfileDecorativeBadge({appearance}:{appearance:ProfileAppearance}) {
  if (appearance.badge==='none') return null;
  return <Badge tone="purple">{appearanceOption(badges,appearance.badge).label}</Badge>;
}

function Choices<T extends string>({title,items,value,onChange}:{
  title:string; items:readonly {id:T;label:string}[]; value:T; onChange:(id:T)=>void;
}) {
  return <View>
    <Text style={s.label}>{title}</Text>
    <Chips items={items.map(item=>item.label)} value={appearanceOption(items,value).label}
      onChange={label=>{const item=items.find(option=>option.label===label);if (item) onChange(item.id);}}/>
  </View>;
}

export default function ProfileCustomization({onDone,toast,confirm}:{onDone:()=>void}&Pick<ScreenProps,'toast'|'confirm'>) {
  const {state,busy,write}=useStore();
  const user=state.user!;
  const enabled=state.features?.profileCustomization===true;
  const saved=useProfileAppearance(user.id,enabled);
  const [draft,setDraft]=useState<ProfileAppearance|null>(null);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [creditStyle,setCreditStyle]=useState<CreditStyle|null>(null);
  const appearance=draft??saved;
  const credits=state.credits;
  const cost=credits?.profilePreviewCost;
  const unlocked=credits?.unlockedProfileStyles??[];

  function openCreditStyle(style:CreditStyle) {
    if (!credits||cost===undefined) return;
    if (unlocked.includes(style.id)) {
      setCreditStyle(style);
      return;
    }
    if (credits.balance<cost) {
      confirm('크레딧이 부족해요','마이페이지에서 무료로 체험 크레딧을 충전할 수 있어요.',onDone,'충전하러 가기');
      return;
    }
    const revision=credits.revision;
    confirm(style.label+' 스타일을 열어 볼까요?',cost+'크레딧을 사용해 스타일을 미리 봐요. 한 번 열면 다시 볼 때 추가 차감 없이 체험할 수 있어요.',async()=>{
      await write('credits/preview-style',{styleId:style.id,revision});
      setCreditStyle(style);
      toast(style.label+' 스타일을 열었어요.');
    },cost+'크레딧으로 열기');
  }

  function chooseBasic(next:ProfileAppearance) {
    setCreditStyle(null);
    setDraft(next);
  }

  async function save() {
    if (!enabled||saving||creditStyle) return;
    setSaving(true);
    setError('');
    try {
      const key=storageKey(user.id),value=JSON.stringify(appearance);
      if (Platform.OS==='web') globalThis.localStorage.setItem(key,value);
      else await SecureStore.setItemAsync(key,value);
      toast('프로필 스타일을 저장했어요.');
      onDone();
    } catch {
      setError('스타일을 저장하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  }

  return <>
    <Heading title="프로필 꾸미기" subtitle={enabled?'테두리, 배지, 배경을 골라 보세요.':'스타일을 고르면 아래 미리보기에 적용돼요.'}
      action={enabled?undefined:<Badge tone="gray">준비 중</Badge>}/>
    <View style={[s.card,styles.preview,creditStyle?{backgroundColor:creditStyle.background}:profileBackground(appearance)]}>
      <View style={[styles.avatar,creditStyle?{backgroundColor:creditStyle.avatar,borderColor:creditStyle.frame,borderWidth:3}:profileFrame(appearance)]}>
        {creditStyle?<Icon name={creditStyle.icon} color={creditStyle.ink} size={29}/>:
          <Text style={styles.initial}>{user.name.slice(0,1)}</Text>}
      </View>
      <Text style={[s.sectionTitle,creditStyle&&{color:creditStyle.ink}]}>{user.name}</Text>
      {creditStyle?<View><Badge tone={creditStyle.badge}>{creditStyle.label}</Badge></View>:<ProfileDecorativeBadge appearance={appearance}/>}
      {creditStyle&&<Text accessibilityLiveRegion="polite" style={[s.small,{color:creditStyle.ink}]}>{creditStyle.label} 미리보기</Text>}
    </View>
    <View style={[s.card,styles.creditSection]}>
      <View style={s.between}><Text style={s.sectionTitle}>크레딧 꾸미기 체험</Text><Badge tone="orange">추가 예정</Badge></View>
      <Text style={styles.caption}>크레딧으로 더 다양한 테두리, 배지, 배경을 꾸미는 기능을 추가할 예정이에요.</Text>
      {credits&&cost!==undefined&&<>
        <Text style={styles.caption}>보유 {credits.balance.toLocaleString('ko-KR')}크레딧 · 스타일당 {cost}크레딧</Text>
        <View style={styles.stylesRow}>
          {creditStyles.map(style=>{
            const opened=unlocked.includes(style.id),selected=creditStyle?.id===style.id;
            return <Pressable key={style.id} accessibilityRole="button"
              accessibilityLabel={style.label+(opened?' 미리보기':' '+cost+'크레딧으로 열기')}
              accessibilityState={{selected,disabled:busy}} disabled={busy} onPress={()=>openCreditStyle(style)}
              style={[styles.option,{backgroundColor:style.background,borderColor:selected?style.frame:'transparent'}]}>
              <Icon name={style.icon} color={style.ink} size={22}/>
              <Text style={[styles.optionLabel,{color:style.ink}]}>{style.label}</Text>
              <Text style={[styles.caption,{color:style.ink}]}>{opened?'미리보기':cost+'크레딧으로 열기'}</Text>
            </Pressable>;
          })}
        </View>
        <Text style={styles.caption}>처음 열 때만 차감되며 선택한 스타일은 이 화면에서 미리 볼 수 있어요.</Text>
        {creditStyle&&<Button small secondary onPress={()=>setCreditStyle(null)}>일반 스타일 보기</Button>}
      </>}
    </View>
    <View style={[s.card,{marginTop:12}]}>
      <Choices title="아바타 테두리" items={frames} value={appearance.frame} onChange={frame=>chooseBasic({...appearance,frame})}/>
      <Choices title="장식 배지" items={badges} value={appearance.badge} onChange={badge=>chooseBasic({...appearance,badge})}/>
      <Choices title="프로필 배경" items={backgrounds} value={appearance.background} onChange={background=>chooseBasic({...appearance,background})}/>
      {!!error&&<Text accessibilityRole="alert" style={[s.error,{marginBottom:10}]}>{error}</Text>}
      {enabled?
        <Button loading={saving} disabled={!draft||!!creditStyle} onPress={()=>void save()}>스타일 저장</Button>:
        <Button secondary onPress={onDone}>마이페이지로 돌아가기</Button>}
    </View>
  </>;
}

const styles=StyleSheet.create({
  preview:{alignItems:'center',gap:10,paddingVertical:25},
  avatar:{width:66,height:66,borderRadius:24,backgroundColor:'#E5ECFF',justifyContent:'center',alignItems:'center'},
  initial:{fontSize:25,fontWeight:'800',color:colors.blue},
  creditSection:{marginTop:12,gap:10},
  stylesRow:{flexDirection:'row',gap:10},
  option:{flex:1,minWidth:0,padding:12,borderRadius:12,borderWidth:2,gap:4},
  optionLabel:{fontSize:14,fontWeight:'800'},
  caption:{fontSize:13,lineHeight:19,color:'#51637E'}
});
