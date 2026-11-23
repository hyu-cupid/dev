import {kakaoMapsScriptUrl} from './map-types';
import type {Point} from './types';

export type MapMessage =
  | {type:'ready'|'error'}
  | {type:'pick';point:Point}
  | {type:'marker';id:string};

export function readMapMessage(data:string):MapMessage|null {
  if (data.length>1024) return null;
  try {
    const message=JSON.parse(data);
    if (message?.type==='ready'||message?.type==='error') return {type:message.type};
    if (message?.type==='marker'&&typeof message.id==='string') return {type:'marker',id:message.id};
    if (message?.type==='pick') {
      const {lat,lng}=message.point||{};
      if (Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180) {
        return {type:'pick',point:{lat,lng}};
      }
    }
  } catch {}
  return null;
}

export function nativeMapPage(apiKey:string,center:Point,pickable:boolean,clickable:boolean) {
  const config=JSON.stringify({sdkUrl:kakaoMapsScriptUrl(apiKey),center,pickable,clickable}).replace(/</g,'\\u003c');
  return '<!doctype html><html lang="ko"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' https://dapi.kakao.com https://t1.daumcdn.net https://t1.kakaocdn.net; style-src \'unsafe-inline\'; img-src data: blob: https://*.daumcdn.net https://*.kakaocdn.net https://dapi.kakao.com; base-uri \'none\'; form-action \'none\'">'
    + '<style>html,body,#map{width:100%;height:100%;margin:0;overflow:hidden}</style>'
    + '</head><body><div id="map"></div><script>'
    + 'const config='+config+';'
    + `let finished=false;
const send=(type,details={})=>window.ReactNativeWebView.postMessage(JSON.stringify({type,...details}));
const timeout=setTimeout(fail,8000);
function fail(){
  if(finished)return;
  finished=true;
  clearTimeout(timeout);
  send('error');
}
const script=document.createElement('script');
script.src=config.sdkUrl;
script.referrerPolicy='origin';
script.async=true;
script.onerror=fail;
script.onload=()=>{
  const sdk=window.kakao&&window.kakao.maps;
  if(!sdk){fail();return;}
  sdk.load(()=>{
    if(finished)return;
    try{
      const center=new sdk.LatLng(config.center.lat,config.center.lng);
      const map=new sdk.Map(document.getElementById('map'),{center,level:config.pickable?4:5});
      let pins=[];
      window.setEightMapMarkers=points=>{
        pins.forEach(pin=>pin.setMap(null));
        const bounds=new sdk.LatLngBounds();
        pins=points.map(({id,label,lat,lng})=>{
          const position=new sdk.LatLng(lat,lng);
          bounds.extend(position);
          const marker=new sdk.Marker({position,title:label,clickable:config.clickable});
          if(config.clickable)sdk.event.addListener(marker,'click',()=>send('marker',{id}));
          marker.setMap(map);
          if(!config.pickable&&points.length===1)map.setCenter(position);
          return marker;
        });
        if(!config.pickable&&points.length>1)map.setBounds(bounds);
      };
      if(config.pickable)sdk.event.addListener(map,'click',({latLng})=>send('pick',{
        point:{lat:latLng.getLat(),lng:latLng.getLng()}
      }));
      window.addEventListener('resize',()=>map.relayout());
      finished=true;
      clearTimeout(timeout);
      send('ready');
    }catch(error){fail();}
  });
};
document.head.appendChild(script);
</script></body></html>`;
}
