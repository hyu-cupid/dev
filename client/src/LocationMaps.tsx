import React, {useMemo, useState} from 'react';
import {Linking, Platform, Text, View} from 'react-native';
import CampusMap from './CampusMap';
import {campusCenter, type MapMarker} from './map-types';
import {useStore} from './store';
import type {MeetingLocation, Point, Shop} from './types';
import {Button, Chips, s} from './ui';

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
  const {state} = useStore();
  const key = state.features?.kakaoMapKey;
  const [mapOpen,setMapOpen] = useState(false);
  const [error,setError] = useState('');
  const {zone,lat,lng}=location;
  const markers = useMemo(()=>lat!==undefined&&lng!==undefined?[{lat,lng,id:'meeting',label:'선택한 만남 위치'}]:[],[lat,lng]);
  function pick(point:Point) {
    if (point.lat<37.27 || point.lat>37.33 || point.lng<126.80 || point.lng>126.87) {
      setError('ERICA 주변에서 만날 장소를 선택해 주세요.');
      return;
    }
    setError('');
    onLocation({...point,zone});
  }
  return <View style={{gap:8,marginBottom:12}}>
    <Text style={s.label}>장소 구역</Text>
    <Chips items={[...zones]} value={zone} onChange={value=>{if(value!==zone){onName('');onLocation({zone:value==='학교 앞'?'학교 앞':'학교 안'});setError('');}}}/>
    <Chips items={meetingSpots[zone]} value={place} onChange={value=>{onName(value);onLocation({zone});}}/>
    {Platform.OS==='web'&&key&&<>
      <Button small secondary icon="map-outline" onPress={()=>setMapOpen(!mapOpen)}>{mapOpen?'지도 접기':'지도에서 위치 선택'}</Button>
      {mapOpen&&<>
        <Text style={s.small}>지도에서 만날 지점을 눌러 주세요.</Text>
        <CampusMap apiKey={key} title="ERICA 모임 장소 선택 지도" markers={markers} onPick={pick}/>
      </>}
      {markers.length>0&&<Text accessibilityLiveRegion="polite" style={s.small}>{zone} · 지도 위치 선택 완료</Text>}
      {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    </>}
    <MapLink label={place.trim()||'캠퍼스'} point={markers[0]}/>
  </View>;
}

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
