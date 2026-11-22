import React,{useCallback,useEffect,useRef,useState} from 'react';
import {View,Text,StyleSheet,ScrollView,Pressable,Modal,ActivityIndicator,KeyboardAvoidingView,Platform,RefreshControl,BackHandler,Keyboard,useWindowDimensions} from 'react-native';
import {SafeAreaProvider,SafeAreaView,useSafeAreaInsets} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import {StoreProvider,useStore} from './src/store';
import {Activities,CreateMeeting,Home,MeetingDetail,MeetingList,Notifications,Profile,StoreDetail,Stores,Wallet,Welcome,z,type ScreenProps} from './src/screens';
import {Button,colors,Icon,s,type IconName} from './src/ui';
import type {Screen} from './src/types';
import {Sidebar,RightRail} from './src/Desktop';
import {initialRoute,isWeb,publishRoute,routeHash,subscribeRoute,webTitle} from './src/browser';
import {MeetingLocationMap} from './src/LocationMaps';
import SchoolVerification from './src/SchoolVerification';
import ProfileCustomization from './src/ProfileCustomization';
type Dialog={title:string;message:string;fn?:()=>Promise<void>|void;label?:string;danger?:boolean};
const rootScreens=['home','meetings','stores','profile'];
function EightApp(){
  const store=useStore(),insets=useSafeAreaInsets(),{width}=useWindowDimensions(),[history,setHistory]=useState<Screen[]>(()=>[initialRoute()]),[dialog,setDialog]=useState<Dialog|null>(null),[dialogBusy,setDialogBusy]=useState(false),[dialogError,setDialogError]=useState(''),[toastText,setToastText]=useState(''),[pulling,setPulling]=useState(false),[keyboard,setKeyboard]=useState(false);
  const desktop=isWeb&&width>700,wide=isWeb&&width>=1180;
  const scroll=useRef<ScrollView>(null),toastTimeout=useRef<ReturnType<typeof setTimeout>|null>(null);
  const screen=history[history.length-1],user=store.state.user&&!store.paused?store.state.user:null;
  const go=useCallback((target:Screen)=>{setHistory(previous=>routeHash(previous[previous.length-1])===routeHash(target)?previous:!isWeb&&rootScreens.includes(target.name)?[target]:[...previous,target]);publishRoute(target);scroll.current?.scrollTo({y:0,animated:false});},[]);
  useEffect(()=>subscribeRoute(target=>{setDialog(null);setHistory(previous=>{if(routeHash(previous[previous.length-1])===routeHash(target))return previous;const index=previous.findIndex(s=>routeHash(s)===routeHash(target));return index>=0?previous.slice(0,index+1):[...previous,target];});scroll.current?.scrollTo({y:0,animated:false});}),[]);
  useEffect(()=>{webTitle(!user?'게스트로 시작':({home:'홈',meetings:'모임 찾기',meeting:'모임 상세',create:'모임 만들기',activities:'내 활동',stores:'주변 매장',store:'매장 혜택',wallet:'내 쿠폰함',profile:'마이페이지','profile-customization':'프로필 꾸미기','school-email':'학교 이메일 인증',notifications:'활동 소식'}[screen.name]));},[screen.name,user?.id]);
  const back=useCallback(()=>{if(dialog){if(!dialogBusy)setDialog(null);return true;}if(history.length>1){if(isWeb)window.history.back();else setHistory(h=>h.slice(0,-1));scroll.current?.scrollTo({y:0,animated:false});return true;}if(screen.name!=='home'){go({name:'home'});return true;}return false;},[history.length,screen.name,dialog,dialogBusy,go]);
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',back);return()=>sub.remove();},[back]);
  useEffect(()=>{const show=Keyboard.addListener('keyboardDidShow',()=>setKeyboard(true)),hide=Keyboard.addListener('keyboardDidHide',()=>setKeyboard(false));return()=>{show.remove();hide.remove();if(toastTimeout.current)clearTimeout(toastTimeout.current);};},[]);
  const toast=useCallback((text:string)=>{setToastText(text);if(toastTimeout.current)clearTimeout(toastTimeout.current);toastTimeout.current=setTimeout(()=>setToastText(''),3600);},[]);
  const props:ScreenProps={go,toast,notice:(title,message)=>{setDialogError('');setDialog({title,message});},confirm:(title,message,fn,label='확인',danger=false)=>{setDialogError('');setDialog({title,message,fn,label,danger});}};
  async function confirmDialog(){if(!dialog?.fn||dialogBusy)return;setDialogBusy(true);setDialogError('');try{await dialog.fn();setDialog(null);}catch(e){setDialogError((e as Error).message);}finally{setDialogBusy(false);}}
  async function pull(){setPulling(true);await store.refresh();setPulling(false);}
  let content:React.ReactNode;
  if(store.loading)content=<View style={styles.loading}><ActivityIndicator size="large" color={colors.blue}/><Text style={[s.sectionTitle,{marginTop:24}]}>캠퍼스 소식을 불러오고 있어요</Text><Text style={[s.small,{marginTop:12}]}>웹과 앱이 함께 보는 모임을 준비하고 있어요.</Text></View>;
  else if(store.offline&&!store.state.meetings.length&&!store.state.user)content=<View style={styles.loading}><Icon name="cloud-offline-outline" size={50} color="#9EB1DA"/><Text style={[s.sectionTitle,{marginTop:20}]}>연결을 확인해 주세요</Text><Text style={[s.small,{marginVertical:18,textAlign:'center'}]}>{store.error}</Text><Button onPress={()=>void store.connect()} icon="refresh-outline">다시 연결하기</Button></View>;
  else if(!user)content=<Welcome {...props}/>;
  else switch(screen.name){
    case 'home':content=<Home {...props}/>;break;
    case 'meetings':content=<MeetingList {...props}/>;break;
    case 'meeting':content=<><MeetingDetail {...props} id={screen.id}/><MeetingLocationMap id={screen.id}/></>;break;
    case 'create':content=<CreateMeeting {...props}/>;break;
    case 'activities':content=<Activities {...props}/>;break;
    case 'stores':content=<Stores {...props}/>;break;
    case 'store':content=<StoreDetail {...props} id={screen.id}/>;break;
    case 'wallet':content=<Wallet {...props}/>;break;
    case 'profile':content=<Profile {...props}/>;break;
    case 'profile-customization':content=<ProfileCustomization onDone={()=>go({name:'profile'})} toast={props.toast}/>;break;
    case 'school-email':content=<SchoolVerification onDone={()=>go({name:'profile'})}/>;break;
    case 'notifications':content=<Notifications {...props}/>;break;
  }
  const navActive=['meeting','notifications'].includes(screen.name)?'meetings':screen.name==='store'?'stores':['wallet','school-email','profile-customization'].includes(screen.name)?'profile':screen.name;
  const nav=[{name:'home',icon:'home-outline',label:'홈'},{name:'meetings',icon:'people-outline',label:'모임'},{name:'create',icon:'add',label:'개설'},{name:'stores',icon:'storefront-outline',label:'매장'},{name:'activities',icon:'calendar-outline',label:'내 활동'}] as const;
  return <SafeAreaView edges={['top','left','right']} style={styles.safe}><StatusBar style="dark"/>
    {user&&<View style={styles.header}><View style={[styles.headerInner,desktop&&{maxWidth:1320,paddingHorizontal:30}]}><Pressable accessibilityRole="button" accessibilityLabel="에잇 홈으로" onPress={()=>go({name:'home'})}><Text style={[z.brand,{fontSize:28}]}>에잇<Text style={{color:'#A2B3ED'}}> ·</Text></Text><Text style={z.brandSub}>ERICA, TOGETHER</Text></Pressable>{desktop&&<View style={[s.row,{backgroundColor:'#F0F4FF',paddingVertical:9,paddingHorizontal:13,borderRadius:10}]}><Icon name="location-outline" size={14} color="#8A9CCC"/><Text style={[s.small,{fontSize:10,color:'#8294BE'}]}>한양대학교 ERICA</Text><Icon name="shield-checkmark-outline" size={13} color="#8A9CCC"/></View>}<View style={[s.row,{gap:10}]}><View style={[styles.sync,store.offline&&{backgroundColor:'#FFF0E9'}]}><View style={[styles.syncDot,store.offline&&{backgroundColor:'#BC8262'}]}/><Text style={[styles.syncText,store.offline&&{color:'#BC8262'}]}>{store.offline?'연결 확인':'서버 공유'}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="모임 검색" onPress={()=>go({name:'meetings'})} style={styles.headerButton}><Icon name="search-outline" color="#7C8CAC"/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="활동 소식" onPress={()=>go({name:'notifications'})} style={styles.headerButton}><Icon name="notifications-outline" color="#7C8CAC"/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="내 프로필" onPress={()=>go({name:'profile'})} style={z.avatarSmall}><Text style={z.avatarSmallText}>{user.name.slice(0,1)}</Text></Pressable></View></View></View>}
    {store.offline&&user&&<Pressable accessibilityRole="button" onPress={()=>void store.refresh()} style={styles.offline}><Text style={{fontSize:11,color:'#A27455'}}>서버 연결을 확인해 주세요. 누르면 다시 시도합니다.</Text></Pressable>}
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}><View style={{flex:1,flexDirection:'row',width:'100%',maxWidth:1320,alignSelf:'center'}}>
      {user&&desktop&&<Sidebar go={go} active={screen.name==='meeting'?'meetings':screen.name==='store'?'stores':screen.name}/>}
      <ScrollView ref={scroll} style={{flex:1}} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll,{paddingBottom:user?30:Math.max(insets.bottom,24)+20}]} refreshControl={user?<RefreshControl refreshing={pulling} onRefresh={()=>void pull()} tintColor={colors.blue}/>:undefined}>
        <View style={[styles.content,desktop&&{maxWidth:1126,padding:30},!user&&{maxWidth:1100}]}><View style={{flexDirection:'row',gap:28,alignItems:'flex-start'}}><View style={{flex:1,minWidth:0}}>{user&&!rootScreens.includes(screen.name)&&<Pressable accessibilityRole="button" accessibilityLabel="뒤로" onPress={back} style={styles.back}><Icon name="chevron-back" size={17} color="#8392AF"/><Text style={s.small}>뒤로</Text></Pressable>}{content}<Text style={s.footer}>에잇 · ERICA 잇다 | 큐피트 팀 기능 데모{'\n'}공개 게스트 데모 · 매장·쿠폰은 시연용입니다.</Text></View>{user&&wide&&<RightRail go={go}/>}</View></View>
      </ScrollView></View></KeyboardAvoidingView>
    {user&&!keyboard&&!desktop&&<View style={[styles.bottom,{paddingBottom:Math.max(insets.bottom,8)}]}><View style={styles.bottomInner}>{nav.map(item=><Pressable accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{selected:navActive===item.name||screen.name===item.name}} key={item.name} onPress={()=>go({name:item.name})} style={styles.navItem}>{item.name==='create'?<View style={styles.addButton}><Icon name={item.icon} color="#FFF" size={28}/></View>:<Icon name={item.icon as IconName} color={navActive===item.name||screen.name===item.name?colors.blue:'#9AA7BE'} size={22}/>}<Text style={[styles.navText,(navActive===item.name||screen.name===item.name)&&{color:colors.blue,fontWeight:'700'},item.name==='create'&&{marginTop:1}]}>{item.label}</Text></Pressable>)}</View></View>}
    {!!toastText&&<View pointerEvents="none" style={[styles.toast,{bottom:user?95+insets.bottom:30+insets.bottom}]}><Text accessibilityLiveRegion="polite" style={styles.toastText}>{toastText}</Text></View>}
    <Modal transparent animationType="fade" visible={!!dialog} onRequestClose={()=>{if(!dialogBusy)setDialog(null);}}><View style={styles.scrim}><View accessibilityViewIsModal style={styles.dialog}><View style={s.between}><Text style={[s.sectionTitle,{flex:1}]}>{dialog?.title}</Text><Pressable accessibilityRole="button" accessibilityLabel="안내 닫기" disabled={dialogBusy} onPress={()=>setDialog(null)} style={styles.headerButton}><Icon name="close" size={22}/></Pressable></View><ScrollView style={{maxHeight:380}}><Text style={[s.body,{marginTop:18}]}>{dialog?.message}</Text>{!!dialogError&&<Text accessibilityRole="alert" style={s.error}>{dialogError}</Text>}</ScrollView><View style={[s.row,{justifyContent:'flex-end',marginTop:25}]}><Button small secondary disabled={dialogBusy} onPress={()=>setDialog(null)}>{dialog?.fn?'취소':'닫기'}</Button>{dialog?.fn&&<Button small danger={dialog.danger} loading={dialogBusy} onPress={()=>void confirmDialog()}>{dialog.label}</Button>}</View></View></View></Modal>
  </SafeAreaView>;
}
export default function App(){return <SafeAreaProvider><StoreProvider><EightApp/></StoreProvider></SafeAreaProvider>;}
const styles=StyleSheet.create({
  safe:{flex:1,backgroundColor:colors.bg},header:{backgroundColor:'#FFF',borderBottomWidth:1,borderBottomColor:colors.line},headerInner:{width:'100%',maxWidth:860,alignSelf:'center',paddingVertical:15,paddingHorizontal:22,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},headerButton:{minWidth:34,minHeight:35,alignItems:'center',justifyContent:'center'},sync:{flexDirection:'row',alignItems:'center',gap:5,backgroundColor:'#EDF8F2',paddingHorizontal:7,paddingVertical:6,borderRadius:7},syncDot:{width:5,height:5,borderRadius:3,backgroundColor:'#42A786'},syncText:{fontSize:9,color:'#388C73'},offline:{paddingVertical:10,paddingHorizontal:20,backgroundColor:'#FFF3E9',alignItems:'center'},scroll:{flexGrow:1},content:{width:'100%',maxWidth:860,alignSelf:'center',padding:22,paddingTop:26},back:{flexDirection:'row',gap:3,alignItems:'center',alignSelf:'flex-start',paddingVertical:8,paddingRight:15,marginBottom:13},loading:{minHeight:430,alignItems:'center',justifyContent:'center',padding:15},
  bottom:{borderTopWidth:1,borderTopColor:colors.line,backgroundColor:'#FFF',paddingTop:8},bottomInner:{flexDirection:'row',width:'100%',maxWidth:700,alignSelf:'center'},navItem:{flex:1,minHeight:54,alignItems:'center',justifyContent:'center',gap:5},navText:{fontSize:9,color:'#9AA7BE'},addButton:{width:47,height:47,borderRadius:24,backgroundColor:colors.blue,marginTop:-20,alignItems:'center',justifyContent:'center',boxShadow:'0px 5px 15px #365CF53A'},toast:{position:'absolute',alignSelf:'center',maxWidth:'90%',backgroundColor:'#293550',borderRadius:12,paddingHorizontal:19,paddingVertical:13,zIndex:10},toastText:{fontSize:12,lineHeight:19,color:'#FFF',textAlign:'center'},
  scrim:{flex:1,backgroundColor:'#18223E70',alignItems:'center',justifyContent:'center',padding:22},dialog:{backgroundColor:'#FFF',borderRadius:21,padding:25,width:'100%',maxWidth:440,borderWidth:1,borderColor:colors.line}
});
