import React, {useEffect, useState} from 'react';
import {Platform, Text, View} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {useStore} from './store';
import {Badge, Button, Chips, Heading, s} from './ui';
import {appearanceOption, backgrounds, badges, defaultAppearance, frames, parseProfileAppearance, type ProfileAppearance} from './profileAppearance';

const storageKey=(userId:string)=>'eight-profile-appearance-'+userId.replace(/[^a-zA-Z0-9_.-]/g,'_');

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

export default function ProfileCustomization({onDone,toast}:{onDone:()=>void;toast:(message:string)=>void}) {
  const {state}=useStore();
  const user=state.user!;
  const enabled=state.features?.profileCustomization===true;
  const saved=useProfileAppearance(user.id,enabled);
  const [draft,setDraft]=useState<ProfileAppearance|null>(null);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const appearance=draft??saved;

  async function save() {
    if (!enabled||saving) return;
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
    <View style={[s.card,{alignItems:'center',gap:10,paddingVertical:25},profileBackground(appearance)]}>
      <View style={[{width:66,height:66,borderRadius:24,backgroundColor:'#E5ECFF',justifyContent:'center',alignItems:'center'},profileFrame(appearance)]}>
        <Text style={{fontSize:25,fontWeight:'800',color:'#365CF5'}}>{user.name.slice(0,1)}</Text>
      </View>
      <Text style={s.sectionTitle}>{user.name}</Text>
      <ProfileDecorativeBadge appearance={appearance}/>
    </View>
    <View style={[s.card,{marginTop:12}]}>
      <Choices title="아바타 테두리" items={frames} value={appearance.frame} onChange={frame=>setDraft({...appearance,frame})}/>
      <Choices title="장식 배지" items={badges} value={appearance.badge} onChange={badge=>setDraft({...appearance,badge})}/>
      <Choices title="프로필 배경" items={backgrounds} value={appearance.background} onChange={background=>setDraft({...appearance,background})}/>
      {!!error&&<Text accessibilityRole="alert" style={[s.error,{marginBottom:10}]}>{error}</Text>}
      {enabled?
        <Button loading={saving} disabled={!draft} onPress={()=>void save()}>스타일 저장</Button>:
        <Button secondary onPress={onDone}>마이페이지로 돌아가기</Button>}
    </View>
  </>;
}
