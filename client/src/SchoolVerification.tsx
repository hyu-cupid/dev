import React, {useEffect, useState} from 'react';
import {Text, View} from 'react-native';
import {useStore} from './store';
import {Button, Field, Heading, Info, s} from './ui';

type Props = {onDone:()=>void; onDemo:()=>void};
type Request = {challenge:string; expiresAt:number; email:string; sentAt:number};
const codeLength = 8;

export function SchoolEmailCard({onOpen}: {onOpen:()=>void}) {
  const {state}=useStore();
  const verified=!!state.user?.schoolEmailVerifiedAt;
  return <View style={[s.card,{marginTop:12,gap:10}]}>
    <Text style={s.sectionTitle}>{verified?'학교 이메일 확인 완료':'학교 이메일 인증'}</Text>
    <Button small secondary icon="mail-outline" onPress={onOpen}>{verified?'인증 상태 보기':'학교 메일로 인증하기'}</Button>
  </View>;
}

export default function SchoolVerification({onDone,onDemo}:Props) {
  const {state,write,busy} = useStore();
  const [email,setEmail] = useState('');
  const [code,setCode] = useState('');
  const [request,setRequest] = useState<Request|null>(null);
  const [error,setError] = useState('');
  const [now,setNow] = useState(Date.now);
  const enabled = !!state.features?.schoolOtp;
  const verified = !!state.user?.schoolEmailVerifiedAt;

  useEffect(() => {
    if (!request || verified) return;
    const timer = setInterval(() => setNow(Date.now()),1000);
    return () => clearInterval(timer);
  },[request,verified]);

  async function send() {
    setError('');
    const address = email.trim().toLowerCase();
    if (!/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@hanyang\.ac\.kr$/.test(address)) {
      setError('@hanyang.ac.kr 학교 메일 주소를 입력해 주세요.');
      return;
    }
    try {
      const result = await write('school/otp/send',{email:address});
      if (result.state.user?.schoolEmailVerifiedAt) return;
      const sentAt = Date.now();
      setRequest({challenge:result.challenge,expiresAt:result.expiresAt,email:address,sentAt});
      setNow(sentAt);
      setCode('');
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  async function verify() {
    if (!request) return;
    setError('');
    try {
      await write('school/otp/verify',{email:request.email,code,challenge:request.challenge});
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  const resendIn = request ? Math.max(0,Math.ceil((request.sentAt+60000-now)/1000)) : 0;
  const expired = request ? now>=request.expiresAt : false;
  return <>
    <Heading title="학교 이메일 인증" subtitle={`한양대 메일함에서 숫자 ${codeLength}자리 코드를 확인해요.`}/>
    <View style={s.card}>
      {verified ? <>
        <Info success>학교 이메일 확인을 완료했어요. 이 브라우저 또는 앱의 게스트 프로필에 확인 기록을 저장했어요.</Info>
        <Button onPress={onDone}>마이페이지로 돌아가기</Button>
      </> : enabled ? <>
        {!request ? <>
          <Field label="학교 이메일" value={email} onChangeText={setEmail}
            keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
            editable={!busy} maxLength={78} placeholder="아이디@hanyang.ac.kr"/>
          <Button loading={busy} disabled={!email.trim()} onPress={()=>void send()}>인증 코드 보내기</Button>
        </> : <>
          <Info>{request.email}로 코드를 보냈어요. {expired?'코드가 만료됐어요. 다시 받아 주세요.':'코드는 10분 동안 사용할 수 있어요.'}</Info>
          <Field label="인증 코드" value={code} onChangeText={value=>setCode(value.replace(/[^0-9]/g,''))}
            keyboardType="number-pad" textContentType="oneTimeCode" editable={!busy&&!expired} maxLength={codeLength}/>
          <Button loading={busy} disabled={expired||code.length!==codeLength} onPress={()=>void verify()}>코드 확인</Button>
          <View style={[s.row,{marginTop:10,flexWrap:'wrap'}]}>
            <Button small secondary disabled={busy||resendIn>0} onPress={()=>void send()}>{resendIn>0?`다시 보내기 (${resendIn}초)`:'코드 다시 보내기'}</Button>
            <Button small secondary disabled={busy} onPress={()=>{setRequest(null);setError('');setCode('');}}>이메일 수정</Button>
          </View>
        </>}
        {!!error&&<Text accessibilityRole="alert" style={[s.error,{marginTop:12}]}>{error}</Text>}
      </> : <>
        <Info>학교 인증 메일 발송을 준비 중이에요.</Info>
        <Button secondary onPress={onDemo}>모의 인증 체험하기</Button>
      </>}
      <Text style={[s.small,{marginTop:14}]}>이메일 인증으로 학교 메일 계정의 소유를 확인해요. ERICA 소속과 재학·휴학 여부는 별도 학적 확인이 필요해요.</Text>
    </View>
  </>;
}
