import React, {useEffect, useRef, useState} from 'react';
import {Text} from 'react-native';
import type {Point} from './types';
import type {CampusMapProps} from './map-types';
import {campusCenter} from './map-types';
import {s} from './ui';

type LatLng = {getLat():number; getLng():number};
type Bounds = {extend(point:LatLng):void};
type MapInstance = {setCenter(point:LatLng):void; setBounds(bounds:Bounds):void; relayout():void};
type Marker = {setMap(map:MapInstance|null):void};
type Maps = {
  load(callback:()=>void):void;
  LatLng:new(lat:number,lng:number)=>LatLng;
  LatLngBounds:new()=>Bounds;
  Map:new(node:HTMLElement,options:{center:LatLng;level:number})=>MapInstance;
  Marker:new(options:{position:LatLng;title:string;clickable:boolean})=>Marker;
  event:{
    addListener(target:MapInstance|Marker,type:'click',callback:(event:{latLng:LatLng})=>void):void;
    removeListener(target:MapInstance|Marker,type:'click',callback:(event:{latLng:LatLng})=>void):void;
  };
};
let sdkLoad:Promise<Maps>|undefined;

function loadMaps(apiKey:string):Promise<Maps> {
  if (sdkLoad) return sdkLoad;
  const host = window as Window & {kakao?:{maps?:Maps}};
  sdkLoad = new Promise<Maps>((resolve,reject)=>{
    const script = document.createElement('script');
    const done = (maps?:Maps) => {
      clearTimeout(timer);
      if (maps) resolve(maps);
      else {script.remove();reject(new Error('카카오맵을 불러오지 못했어요.'));}
    };
    const timer = setTimeout(()=>done(),8000);
    script.src = 'https://dapi.kakao.com/v2/maps/sdk.js?appkey='+encodeURIComponent(apiKey)+'&autoload=false';
    script.referrerPolicy = 'origin';
    script.async = true;
    script.onload = ()=>{
      const maps = host.kakao?.maps;
      if (!maps) {done();return;}
      maps.load(()=>done(maps));
    };
    script.onerror = ()=>done();
    document.head.appendChild(script);
  }).catch(error=>{sdkLoad=undefined;throw error;});
  return sdkLoad;
}

export default function CampusMap({apiKey,title,markers,onPick,onMarkerPress}:CampusMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const callbacks = useRef({onPick,onMarkerPress});
  callbacks.current = {onPick,onMarkerPress};
  const [map,setMap] = useState<{sdk:Maps;instance:MapInstance}|null>(null);
  const [error,setError] = useState('');
  const pickable = !!onPick;
  const first = markers.length===1 ? markers[0] : campusCenter;
  const origin = useRef<Point>(first);

  useEffect(()=>{
    const node = container.current;
    if (!node) return;
    let active = true;
    let cleanup = ()=>{};
    loadMaps(apiKey).then(sdk=>{
      if (!active) return;
      const center = new sdk.LatLng(origin.current.lat,origin.current.lng);
      const instance = new sdk.Map(node,{center,level:pickable?4:5});
      const pick = (event:{latLng:LatLng})=>callbacks.current.onPick?.({lat:event.latLng.getLat(),lng:event.latLng.getLng()});
      if (pickable) sdk.event.addListener(instance,'click',pick);
      const observer = typeof ResizeObserver==='undefined' ? null : new ResizeObserver(()=>instance.relayout());
      observer?.observe(node);
      cleanup = ()=>{
        observer?.disconnect();
        if (pickable) sdk.event.removeListener(instance,'click',pick);
        node.replaceChildren();
      };
      setMap({sdk,instance});
    }).catch(()=>{if(active)setError('카카오맵을 불러오지 못했어요. 아래 링크로 위치를 확인할 수 있어요.');});
    return ()=>{active=false;cleanup();};
  },[apiKey,pickable]);

  useEffect(()=>{
    if (!map) return;
    const {sdk,instance} = map;
    const bounds = new sdk.LatLngBounds();
    const pins = markers.map(point=>{
      const position = new sdk.LatLng(point.lat,point.lng);
      bounds.extend(position);
      const marker = new sdk.Marker({position,title:point.label,clickable:!!callbacks.current.onMarkerPress});
      const press = ()=>callbacks.current.onMarkerPress?.(point.id);
      if (callbacks.current.onMarkerPress) sdk.event.addListener(marker,'click',press);
      marker.setMap(instance);
      if (!pickable && markers.length===1) instance.setCenter(position);
      return {marker,press};
    });
    if (!pickable && markers.length>1) instance.setBounds(bounds);
    return ()=>{
      for (const {marker,press} of pins) {
        sdk.event.removeListener(marker,'click',press);
        marker.setMap(null);
      }
    };
  },[map,markers,pickable]);

  return <>
    {!map&&!error&&<Text accessibilityLiveRegion="polite" style={s.small}>카카오맵을 불러오고 있어요.</Text>}
    {!!error&&<Text accessibilityLiveRegion="polite" style={s.small}>{error}</Text>}
    <div ref={container} aria-label={title}
      style={{width:'100%',height:240,borderRadius:12,overflow:'hidden',display:error?'none':'block'}}/>
  </>;
}
