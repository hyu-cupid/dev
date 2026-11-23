import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Text, View} from 'react-native';
import {WebView, type WebViewMessageEvent} from 'react-native-webview';
import {campusCenter, campusMapHeight, type CampusMapProps} from './map-types';
import {nativeMapPage, readMapMessage} from './native-map-page';
import {API_URL} from './store';
import {s} from './ui';

const mapBaseUrl = API_URL + '/';

export default function CampusMap({apiKey,title,markers,onPick,onMarkerPress}:CampusMapProps) {
  const view = useRef<WebView>(null);
  const initialCenter = useRef(markers.length===1 ? {lat:markers[0].lat,lng:markers[0].lng} : campusCenter);
  const pickable = !!onPick;
  const clickable = !!onMarkerPress;
  const source = useMemo(() => ({
    baseUrl:mapBaseUrl,
    html:nativeMapPage(apiKey,initialCenter.current,pickable,clickable)
  }), [apiKey,pickable,clickable]);
  const [status,setStatus] = useState<'loading'|'ready'|'error'>('loading');

  useEffect(() => {
    if (status==='ready') {
      const points=JSON.stringify(markers).replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
      view.current?.injectJavaScript('window.setEightMapMarkers('+points+'); true;');
    }
  }, [status,markers]);

  function receive(event:WebViewMessageEvent) {
    const message=readMapMessage(event.nativeEvent.data);
    if (message?.type==='ready'||message?.type==='error') setStatus(message.type);
    if (message?.type==='pick') onPick?.(message.point);
    if (message?.type==='marker'&&markers.some(marker=>marker.id===message.id)) onMarkerPress?.(message.id);
  }

  if (status==='error') return <Text accessibilityLiveRegion="polite" style={s.small}>
    카카오맵을 불러오지 못했어요. 아래 링크로 위치를 확인할 수 있어요.
  </Text>;

  return <>
    {status==='loading'&&<Text accessibilityLiveRegion="polite" style={s.small}>카카오맵을 불러오고 있어요.</Text>}
    <View style={{width:'100%',height:campusMapHeight,borderRadius:12,overflow:'hidden'}}>
      <WebView ref={view} source={source} accessibilityLabel={title} originWhitelist={['*']}
        onShouldStartLoadWithRequest={request=>request.url==='about:blank'||request.url===mapBaseUrl}
        onMessage={receive} onLoadStart={()=>setStatus('loading')} onError={()=>setStatus('error')}
        onHttpError={()=>setStatus('error')} onRenderProcessGone={()=>setStatus('error')}
        allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
        thirdPartyCookiesEnabled={false} mixedContentMode="never" setSupportMultipleWindows={false}
        nestedScrollEnabled scrollEnabled={false}/>
    </View>
  </>;
}
