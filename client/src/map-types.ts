import type {Point} from './types';

export type MapMarker = Point & {id:string; label:string};
export type CampusMapProps = {
  apiKey:string;
  title:string;
  markers:MapMarker[];
  onPick?:(point:Point)=>void;
  onMarkerPress?:(id:string)=>void;
};

export const campusCenter:Point = {lat:37.296923,lng:126.834216};
export const campusMapHeight = 240;

export function kakaoMapsScriptUrl(apiKey:string) {
  return 'https://dapi.kakao.com/v2/maps/sdk.js?appkey='+encodeURIComponent(apiKey)+'&autoload=false';
}
