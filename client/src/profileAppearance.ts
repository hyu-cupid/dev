export const frames = [
  {id:'basic', label:'기본', color:null},
  {id:'blue', label:'파랑', color:'#355CF5'},
  {id:'mint', label:'민트', color:'#237F6B'},
  {id:'purple', label:'보라', color:'#8352BA'}
] as const;

export const badges = [
  {id:'none', label:'없음'},
  {id:'meal', label:'밥친구'},
  {id:'break', label:'공강 메이트'},
  {id:'campus', label:'캠퍼스 탐방'}
] as const;

export const backgrounds = [
  {id:'paper', label:'기본', color:null},
  {id:'mint', label:'민트', color:'#EBF8F3'},
  {id:'peach', label:'복숭아', color:'#FFF0E5'},
  {id:'lavender', label:'라벤더', color:'#F2EDFC'}
] as const;

export type ProfileAppearance = {
  frame:(typeof frames)[number]['id'];
  badge:(typeof badges)[number]['id'];
  background:(typeof backgrounds)[number]['id'];
};

export const defaultAppearance:ProfileAppearance = {frame:'basic',badge:'none',background:'paper'};

export function appearanceOption<T extends {id:string}>(options:readonly T[], value:unknown):T {
  return options.find(item=>item.id===value)??options[0];
}

export function parseProfileAppearance(value:string|null):ProfileAppearance {
  if (!value) return defaultAppearance;
  try {
    const data=JSON.parse(value);
    return {
      frame:appearanceOption(frames,data?.frame).id,
      badge:appearanceOption(badges,data?.badge).id,
      background:appearanceOption(backgrounds,data?.background).id
    };
  } catch {
    return defaultAppearance;
  }
}
