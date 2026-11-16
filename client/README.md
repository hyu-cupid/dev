# 에잇 ERICA 잇다 React Native 앱

이 폴더는 이제 공개 웹과 Android·iOS가 공유하는 기준 소스입니다. 공개 웹은 https://eight-erica-cupit-demo.vivid-newt-1542.chatgpt.site 에서 바로 이용하며, 아래 Expo Go 실행 절차는 네이티브 앱 개발 테스트에만 해당합니다. 아이폰 Safari 웹 이용에는 컴퓨터 실행이나 같은 Wi-Fi가 필요하지 않습니다.

공개 웹은 같은 출처의 /api와 기존 HttpOnly 게스트 쿠키를 사용합니다. 웹 게스트 토큰을 sessionStorage에 저장하지 않습니다. 네이티브 앱의 보안 저장소 방식과 기존 게스트 DB는 유지합니다. 저장소 루트의 README.md가 통합 웹 빌드·배포의 최신 안내입니다.

큐피트 팀의 사업계획서·명세서를 바탕으로 기존 웹 데모의 디자인과 기능을 React Native + Expo로 옮긴 Android·iOS 앱 프로젝트입니다. 웹 페이지를 감싼 WebView가 아니라 React Native의 View, Text, Pressable, TextInput, Modal과 기기의 날짜 선택기로 화면을 구성했습니다.

## 이 컴퓨터에서 휴대폰으로 실행하기

1. 이 폴더의 **앱-실행.cmd**를 실행합니다. 이미 설치된 패키지가 없으면 최초 한 번 다운로드합니다. Node.js LTS와 npm 또는 pnpm이 필요하며, Codex의 번들 Node·pnpm도 지원합니다.
2. 컴퓨터와 휴대폰을 같은 Wi-Fi에 연결합니다.
3. **Expo SDK 57과 호환되는 Expo Go**에서 터미널에 나온 QR 코드를 엽니다. 프로젝트 버전은 Expo 57.0.33, React Native 0.86.3입니다. Android용 호환 버전은 https://expo.dev/go 에서 선택할 수 있습니다. 휴대폰의 Expo Go가 다른 SDK용이라면 맞는 버전 또는 별도 development build가 필요합니다.
4. 닉네임을 입력하고 모임을 개설·신청합니다. 실행 중에는 터미널과 컴퓨터를 켜 둡니다. 종료는 Ctrl+C입니다.

PowerShell에서 직접 시작할 때는 이 폴더에서 다음을 실행합니다.

    pnpm install --frozen-lockfile
    pnpm start

npm을 사용하는 컴퓨터에서는 npm install 후 npm start로 시작해도 됩니다. 개발 중 브라우저 미리보기는 pnpm web입니다. http://localhost:8081에서 열립니다. 브라우저판은 sessionStorage를 사용하며 실제 모바일 앱의 SecureStore와 저장 방식이 다릅니다.

같은 Wi-Fi에서 연결되지 않으면 공용·학교 네트워크의 기기 간 차단 여부와 운영체제의 기존 방화벽 안내를 확인하세요. 이 프로젝트는 방화벽 설정을 변경하지 않습니다. 호환성·기기 환경은 https://docs.expo.dev/get-started/set-up-your-environment/ 및 https://docs.expo.dev/troubleshooting/expo-go-version-mismatch/ 를 참고하세요.

## 구현한 기능

- 파랑·보라색 그라데이션, 식사 일러스트, 카드, 모바일 하단 메뉴를 유지한 네이티브 화면.
- 게스트 시작, 소속 선택, 앱 재실행 후 세션 복구.
- 홈 모집 목록, 제목·장소 검색, 오늘·모집 상태·태그 필터.
- 모임 상세, 참여 신청·취소, 개설자 승인·거절, 정원·중복·마감 검증.
- 모임 개설: 제목, 기기 날짜·시간 선택, 장소, 정원 3~6명, 태그, 소개.
- 개설자 모집 마감·모임 삭제와 확인 창. 기본 샘플 모임에서 승인 결과 체험 및 내 모임에 시연용 신청자 추가.
- 내 활동, 활동 소식, 가상 매장·시연 지도, 쿠폰 저장·쿠폰함·조건·유효기간·갱신일.
- 마이페이지, 선택형 학교 인증 모의 체험. 샘플 아이디 eight.demo, 코드 123456.
- 로딩·오류·빈 목록·재연결·당겨서 새로고침, 앱이 활성 상태일 때 4초 간격 갱신.

## 기존 웹과 데이터 공유

기본 API 주소는 https://eight-erica-cupit-demo.vivid-newt-1542.chatgpt.site 입니다. 같은 Sites API와 Supabase PostgreSQL 저장소를 공유하므로 웹에서 개설한 모임이 앱에서도 보이고 앱의 모임도 웹에서 보입니다. 2026년 11월 16일 기존 D1의 데이터와 세션을 이전했으며 서버의 정원·개설자 권한 검증과 삭제 동작을 유지합니다.

브라우저와 휴대폰 앱은 **서로 다른 게스트**입니다. 같은 닉네임으로 시작해도 기존 웹 게스트의 권한을 넘겨받지 않습니다. 앱에서 새로 만든 모임은 같은 앱에 저장된 세션으로 관리합니다. Android·iOS에서는 Expo SecureStore로 토큰을 암호화해 보관하고 서버에는 해시만 저장합니다. 세션 유효 기간은 90일이며, 만료·기기 변경·앱 데이터 삭제 후 복구 기능은 없습니다.

API 서버를 바꿀 때만 .env.example을 .env로 복사하고 EXPO_PUBLIC_API_URL을 수정한 뒤 Expo 서버를 다시 시작합니다. 이 값은 공개 서버 주소이며 비밀키가 아닙니다. API는 원격 HTTPS 또는 로컬 개발 서버를 가리켜야 합니다.

2026년 말 기존 Sites 사이트를 삭제하면 이 앱의 공유 모임 기능도 연결할 서버가 없어집니다. 앱 소스와 발표 자료는 사이트 삭제 전에 따로 보관하세요.

Supabase 프로젝트와 데이터는 Sites 사이트와 별개이므로 종료 시 Supabase에서도 정리해야 합니다.

## 명세서와 실제 연동 범위

앱 개발 도구는 문서에 적힌 React Native + Expo를 적용했습니다. 문서에서 데모 단계에 실제 연결 여부를 정하도록 한 Firebase Auth·Firestore는 연결하지 않았습니다. 기존 게스트 정책과 웹·앱 간 공유 데이터를 유지하도록 현재 서버 API를 사용합니다. FCM, 카카오맵 API, 실제 이메일·학적 서류 인증, GPS 수집, 채팅·푸시, 실제 예약·결제·쿠폰 사용은 구현 범위 밖입니다. 인증은 모의, 매장과 쿠폰은 가상임을 앱에도 표시했습니다.

추가 OpenAI API, Firebase 프로젝트, 유료 EAS 빌드 또는 앱스토어 등록을 생성하지 않습니다.

## APK·스토어 앱 빌드

이 폴더에는 Expo Go로 실행 가능한 소스와 EAS 빌드 설정이 있습니다. APK·IPA·스토어 제출 결과물은 포함하지 않습니다. 이 컴퓨터에서 Android SDK 및 휴대폰·에뮬레이터 연결이 확인되지 않아 실제 기기 실행이나 서명된 설치파일 생성은 완료하지 않았습니다.

Expo 계정으로 빌드할 때는 Expo 공식 EAS CLI에서 프로젝트를 연결한 뒤 Android의 경우 eas build --platform android --profile preview를 실행하면 APK를 만드는 설정입니다. 인증, 서명키, 서비스 약관, 계정의 빌드 한도·요금 확인은 계정 소유자가 진행해야 합니다. EAS 프로젝트 ID나 소유자를 임의로 넣지 않았습니다. iPhone 설치·배포는 지원되는 Expo Go 또는 Apple의 서명·배포 요건을 충족하는 별도 빌드가 필요합니다.

설정 근거: https://docs.expo.dev/build-reference/apk/ , https://docs.expo.dev/build/setup/

## 개발 검증

    pnpm typecheck
    pnpm test
    pnpm exec expo install --check
    pnpm export

앱의 날짜·정원·세션 복구·세션 저장 실패·권한 오류를 테스트합니다. 서버 프로젝트 eight-demo의 tests/native.test.mjs는 앱과 웹의 공유·권한·삭제·CORS 동작을 검증합니다. 루트 verify-native-live.mjs는 배포 서버에서 자체 테스트 모임만 생성하고 검사가 끝나면 해당 모임을 삭제합니다.

Expo export는 Android·iOS JavaScript/Hermes 번들을 만들며 APK/IPA를 생성하는 명령은 아닙니다. 실제 기기의 보안 저장소·날짜 선택기·하드웨어 뒤로가기는 기기에서 최종 확인해야 합니다.

## 파일 안내

- App.tsx: 앱 틀, 화면 이동, 하단 메뉴, 확인 창, 로딩·연결 오류.
- src/screens.tsx: 주요 화면과 기능.
- src/ui.tsx: 공통 디자인과 기존 식사 일러스트.
- src/DateFields.tsx: 기기 날짜·시간 선택과 웹 입력.
- src/store.tsx, src/api.ts, src/session.ts: 서버 상태, 공유 API, 보안 세션.
- src/domain.ts, src/types.ts: 업무 규칙·가상 매장·타입.
- app.json, eas.json: 앱 식별자·빌드 설정.
