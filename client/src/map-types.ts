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
