import React, {useMemo, useState} from 'react';
import {Keyboard, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import CampusMap from './CampusMap';
import {campusCenter, type MapMarker} from './map-types';
import {useStore} from './store';
import type {MeetingLocation, Point, Shop} from './types';
import {Brand, Button, Chips, colors, Heading, Icon, Info, s} from './ui';

const canShowMap = Platform.OS==='web'||Platform.OS==='android';
const zones = ['학교 안','학교 앞'] as const;
const meetingSpots:Record<MeetingLocation['zone'],string[]> = {
  '학교 안':['학생식당','학생복지관','학술정보관','셔틀콕'],
  '학교 앞':['정문 앞','후문 앞']
};
// Positions are demonstration points for the existing fictional coupons.
const sampleShopPoints:Record<string,Point> = {
  cafe:{lat:37.30462,lng:126.83919},
  sodam:{lat:37.30488,lng:126.83949},
  pasta:{lat:37.29188,lng:126.83425},
  bakery:{lat:37.30505,lng:126.83963}
};

function MapLink({label,point}: {label:string;point?:Point}) {
  const [error,setError] = useState(false);
  const path = point ? 'map/'+encodeURIComponent(label)+','+point.lat+','+point.lng
    : 'search/'+encodeURIComponent('한양대 ERICA '+label);
  return <>
    <Button small secondary icon="map-outline" onPress={()=>void Linking.openURL('https://map.kakao.com/link/'+path).catch(()=>setError(true))}>카카오맵에서 보기</Button>
    {error&&<Text accessibilityRole="alert" style={s.error}>카카오맵을 열 수 없어요.</Text>}
  </>;
}

export function MeetingPlacePicker({place,location,onName,onLocation}: {
  place:string; location:MeetingLocation;
  onName:(name:string)=>void; onLocation:(value:MeetingLocation)=>void;
}) {
  const {zone}=location;
  return <View style={{gap:8,marginBottom:12}}>
    <Text style={s.label}>장소 구역</Text>
    <Chips items={[...zones]} value={zone} onChange={value=>{
      if(value===zone)return;
      onName('');
      onLocation({zone:value==='학교 앞'?'학교 앞':'학교 안'});
    }}/>
    <Chips items={meetingSpots[zone]} value={place} onChange={value=>{
      onName(value);
      onLocation({zone});
    }}/>
  </View>;
}

export function MeetingPlaceConfirmation({place,location,onLocation}:{
  place:string;location:MeetingLocation;onLocation:(value:MeetingLocation)=>void;
}){
  const {state}=useStore();
  const key=canShowMap ? state.features?.kakaoMapKey : null;
  const [visible,setVisible]=useState(false);
  const [draft,setDraft]=useState<Point>();
  const [error,setError]=useState('');
  const name=place.trim();
  const {lat,lng,zone}=location;
  const selected=lat!==undefined&&lng!==undefined;
  const markers=useMemo(()=>draft?[{...draft,id:'meeting',label:name}]:[],[draft,name]);

  function open(){
    Keyboard.dismiss();
    setDraft(lat!==undefined&&lng!==undefined?{lat,lng}:undefined);
    setError('');
    setVisible(true);
  }

  function pick(point:Point){
    if(point.lat<37.27||point.lat>37.33||point.lng<126.80||point.lng>126.87){
      setError('ERICA 주변에서 만날 장소를 선택해 주세요.');
      return;
    }
    setError('');
    setDraft(point);
  }

  function accept(){
    if(draft)onLocation({...draft,zone});
    setVisible(false);
  }

  return <View style={{gap:8,marginBottom:20}}>
    <Button secondary small icon="location-outline" disabled={!name} onPress={open}>지도에서 위치 확인</Button>
    {selected&&<Text accessibilityLiveRegion="polite" style={s.small}>{zone} · 지도 위치 선택 완료</Text>}
    {visible&&<Modal visible animationType="slide" onRequestClose={()=>setVisible(false)}>
      <SafeAreaView style={locationStyles.safe}>
        <View style={locationStyles.header}><Brand size={28}/></View>
        <ScrollView contentContainerStyle={locationStyles.content}>
          <Pressable accessibilityRole="button" accessibilityLabel="뒤로" onPress={()=>setVisible(false)} style={[s.row,locationStyles.back]}>
            <Icon name="chevron-back" size={17}/><Text style={s.small}>뒤로</Text>
          </Pressable>
          <Heading title="매장 위치 확인" subtitle="입력한 장소가 맞는지 지도에서 확인해 주세요."/>
          {key
            ? <CampusMap apiKey={key} title="ERICA 모임 장소 선택 지도" markers={markers} onPick={pick}/>
            : <Info>카카오맵에서 입력한 장소를 검색할 수 있어요.</Info>}
          <View style={[s.card,locationStyles.details]}>
            <Text style={s.small}>입력한 장소</Text>
            <Text style={s.sectionTitle}>{name}</Text>
            <Text style={s.small}>한양대학교 ERICA 캠퍼스 · {zone}</Text>
          </View>
          <MapLink label={name} point={draft}/>
          <Info>{key?'지도에서 만날 지점을 눌러 주세요. ':''}다른 장소라면 뒤로 가서 수정해 주세요.</Info>
          {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          <Button onPress={accept}>이 위치 사용</Button>
        </ScrollView>
      </SafeAreaView>
    </Modal>}
  </View>;
}

const locationStyles=StyleSheet.create({
  safe:{flex:1,backgroundColor:colors.bg},
  header:{paddingHorizontal:22,paddingVertical:15,backgroundColor:'#FFF',borderBottomWidth:1,borderBottomColor:colors.line},
  content:{width:'100%',maxWidth:860,alignSelf:'center',padding:22,paddingBottom:32},
  back:{alignSelf:'flex-start',paddingVertical:8,marginBottom:13},
  details:{gap:8,marginTop:16,marginBottom:12}
});

export function MeetingLocationMap({id}: {id?:string}) {
  const {state} = useStore();
  const meeting = state.meetings.find(item=>String(item.id)===id);
  const key = state.features?.kakaoMapKey;
  const location = meeting?.location;
  const place = meeting?.place;
  const lat=location?.lat,lng=location?.lng;
  const markers = useMemo(()=>lat!==undefined&&lng!==undefined&&place?[{lat,lng,id:id||'meeting',label:place}]:[],[lat,lng,id,place]);
  if (!meeting) return null;
  return <View style={[s.card,{gap:12,marginTop:12}]}>
    <Text style={s.sectionTitle}>만나는 곳</Text>
    <Text style={s.body}>{location?location.zone+' · ':''}{meeting.place}</Text>
    {key&&markers.length>0&&<CampusMap apiKey={key} title="모임 장소 지도" markers={markers}/>}
    <MapLink label={meeting.place} point={markers[0]}/>
  </View>;
}

export function ShopLocationMap({shops,onOpen}: {shops:Shop[];onOpen?:(id:string)=>void}) {
  const {state} = useStore();
  const key = state.features?.kakaoMapKey;
  const markers = useMemo(()=>shops.flatMap((shop):MapMarker[]=>{
    const point = sampleShopPoints[shop.id];
    return point?[{...point,id:shop.id,label:shop.name+' (시연용)'}]:[];
  }),[shops]);
  const single = markers.length===1 ? markers[0] : undefined;
  return <View style={{gap:10,marginVertical:12}}>
    <Text style={s.small}>매장 위치는 화면 시연을 위한 예시예요.</Text>
    {key&&markers.length>0&&<CampusMap apiKey={key} title="ERICA 주변 시연용 매장 지도" markers={markers} onMarkerPress={onOpen}/>}
    <MapLink label={single?.label||'한양대학교 ERICA'} point={single||campusCenter}/>
  </View>;
}
