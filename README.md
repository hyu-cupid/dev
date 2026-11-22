# 에잇 ERICA 잇다 Expo 웹·앱 데모

공개 주소: https://eight-erica-cupit-demo.vivid-newt-1542.chatgpt.site

2026년 11월 16일 기존 데이터를 이전하고 공개 데모의 저장소를 **Supabase PostgreSQL**로 전환했습니다. 프로젝트는 `eight-erica-demo`이며 서울 리전을 사용합니다. 기존 D1은 쓰기가 잠긴 이전 자료로 보관하고, 새 모임·신청·쿠폰·세션은 Supabase에 저장합니다. 연결 구조와 이전 기록은 [Supabase 안내](supabase/README.md)와 [검증 기록](supabase/MIGRATION_CHECKS.md)을 참고하세요.

공개 웹과 Android·iOS 앱의 화면을 client/의 **React Native + Expo 공통 소스**로 통합했습니다. 웹은 React Native for Web으로 빌드해 기존 Sites 주소의 API와 Supabase 저장소에 연결합니다. 이전 HTML 화면은 web/에 보관하지만 공개 화면으로 제공하지 않습니다.

## 링크로 이용하기

아이폰 Safari, 안드로이드 Chrome, PC 브라우저에서 공개 주소를 열면 됩니다. 공개 웹에는 Expo Go, 앱 설치, ChatGPT 로그인, 같은 Wi-Fi, 컴퓨터 개발 서버가 필요하지 않습니다.

1. 처음 방문하면 닉네임과 선택형 소속을 입력합니다.
2. 제목·장소·일시·정원 3~6명·소개를 입력해 모임을 개설합니다. 개설자는 확정 인원 1명으로 포함합니다.
3. 다른 게스트가 참여를 신청하고 개설자가 상세 화면에서 승인·거절합니다.
4. 신청·확정·취소 결과와 인원은 웹·앱에서 공유하며 활성 화면에서 약 4초마다 갱신합니다.
5. 주변 가상 매장에서 시연용 쿠폰을 저장하고 내 쿠폰함에서 확인합니다.
6. 마이페이지의 학교 이메일 인증에서 학교 메일로 받은 8자리 코드를 입력합니다.

모임 상세의 모임 삭제는 본인이 개설한 모임에만 표시됩니다. 마감한 모임도 삭제할 수 있습니다. 삭제하면 제목·소개·장소·신청·확정 정보를 제거하고 모두의 목록에서 숨깁니다. 과거 로컬 데이터가 삭제한 모임을 다시 만들지 못하도록 최소한의 삭제 표지만 남깁니다.

## 기존 데이터와 게스트 권한

사이트 ID, 공개 범위, DB 바인딩과 기존 테이블·행을 유지합니다. 공개 웹은 기존 eight_guest HttpOnly·SameSite=Lax 쿠키를 그대로 사용하므로 같은 브라우저의 개설·신청·쿠폰과 관리 권한을 유지합니다. 새 웹 프런트에는 게스트 토큰을 노출하거나 저장하지 않습니다.

기존 #/meeting/모임ID, #/meetings, #/wallet 등 링크와 브라우저 뒤로가기·새로고침을 지원합니다. 최초 로컬 버전의 미이전 모임과 쿠폰은 같은 방식으로 중복 없이 이전합니다. 시작 화면으로는 서버 세션을 지우지 않고 해당 브라우저의 시작 화면 표시 설정만 저장합니다.

네이티브 앱은 동일 API에 연결하되 개별 게스트 토큰을 Expo SecureStore에 보관합니다. 브라우저와 앱은 각각 별도의 게스트이며 같은 닉네임으로 권한을 합치지 않습니다. 서버에는 토큰 원문 대신 SHA-256 해시만 저장합니다. 세션은 발급 후 90일이며 쿠키·앱 데이터 삭제나 만료 후 복구 기능은 없습니다.

모임 내용·닉네임·참여 인원은 공개됩니다. 신청 상세는 개설자와 해당 신청자에게만 보이며 서버가 개설자 권한, 중복, 정원, 마감을 검증합니다. 동시 승인에는 revision 비교 후 갱신을 사용합니다.

## 디자인과 데모 범위

기존 파랑·보라색 그라데이션, 식사 일러스트, 흰 카드, 모바일 하단 메뉴, PC 옆 메뉴·일정·혜택 영역을 유지했습니다. Expo 웹도 일반적인 모바일 웹입니다. 브라우저의 날짜·시간 입력을 사용하고 네이티브 앱에서는 기기의 날짜 선택기를 사용합니다.

모임 개설에서 학교 안·학교 앞을 고르고 장소를 입력합니다. 웹의 카카오맵이 설정되면 지도에서 선택한 지점을 저장해 모임 상세에 표시합니다. 기존 모임과 네이티브 앱에서는 장소 이름과 카카오맵 링크로 위치를 확인할 수 있습니다. 주변 매장과 쿠폰은 시연용이며 지도에 표시되는 매장 위치도 예시입니다. 지도는 모임·매장 좌표를 사용하며 개인 GPS는 수집하지 않습니다.

마이페이지의 학교 이메일 인증은 `@hanyang.ac.kr` 메일로 받은 숫자 8자리를 서버에서 검증합니다. 인증 결과는 기존 게스트 프로필에 기록됩니다. 이메일 소유 확인에 해당하며, ERICA 소속과 재학·휴학 확인은 별도 학적 확인이 필요합니다.

마이페이지의 프로필 꾸미기는 아바타 테두리, 장식 배지, 배경을 미리볼 수 있습니다. 저장을 공개하려면 런타임 환경 변수 `PROFILE_CUSTOMIZATION_ENABLED=true`로 배포합니다. 저장한 스타일은 해당 게스트가 사용한 브라우저 또는 앱에 보관됩니다.

### 카카오맵 설정

카카오디벨로퍼스에서 카카오맵 API를 활성화하고 JavaScript 키에 공개 사이트의 HTTPS 출처를 등록합니다. 개발용 등록이 필요하면 로컬 웹의 실제 출처도 추가합니다. Sites 런타임 환경 변수 `KAKAO_MAP_JS_KEY`에 JavaScript 키를 넣고 배포합니다. 지도 SDK와 타일 출처는 이 키가 설정된 경우에만 허용합니다. [카카오맵 Web API 가이드](https://apis.map.kakao.com/web/guide/)

### 학교 메일 OTP 설정

1. Supabase Auth에 승인된 발신 주소와 Custom SMTP를 설정합니다. 기본 SMTP는 프로젝트 팀 주소만 지원합니다. [Supabase SMTP 설정](https://supabase.com/docs/guides/auth/auth-smtp)
2. Supabase Auth의 Magic Link와 Confirm signup 메일 템플릿에 `{{ .Token }}`을 넣고 이메일 코드 길이를 8자리로 설정합니다. 에잇의 인증 요청은 발송 후 10분간 유효합니다. 처음 사용한 학교 주소는 Supabase Auth에 이메일 사용자로 등록됩니다. 앱의 프로필에는 인증 시각만 추가됩니다. [Supabase OTP 설정](https://supabase.com/docs/guides/auth/auth-email-passwordless)
3. Sites 런타임 환경 변수 `SCHOOL_OTP_ENABLED=true`로 활성화하고 배포합니다. 학교 메일 수신, 코드 확인, 잘못된 코드 거절을 실제 메일함으로 검증합니다. 메일 발송 자격 증명은 Supabase에 보관합니다.

## 소스와 실행

- client/: 웹·Android·iOS의 공통 Expo 소스. 앞으로 화면·기능 수정은 이곳에서 합니다.
- worker/api.mjs: 공유 API, 쿠키·앱 세션, 권한·정원 검증, 정적 자산 제공.
- drizzle/: 적용한 DB 마이그레이션. 기존 마이그레이션 파일은 변경하지 않습니다.
- web/: 이전 웹 소스와 서버 기본 데이터·호환성 테스트용 모델.
- scripts/build.mjs: Expo 웹 번들과 폰트 등을 포함한 Cloudflare Worker 생성.
- server-shared.cjs: 로컬 D1 대체 SQLite와 동일 Worker를 실행하는 미리보기.

Node.js 24 이상을 권장합니다. client/에서 pnpm install --frozen-lockfile을 실행한 뒤, 저장소 루트에서 다음을 실행합니다.

    node scripts/build.mjs
    node server.cjs

미리보기 주소는 http://127.0.0.1:4173, 두 번째 게스트 주소는 http://localhost:4173입니다. 로컬 DB인 .local/demo.sqlite는 운영 DB와 분리되며 배포하지 않습니다.

현재 Windows 환경에서는 검증된 기존 의존성 설치를 사용하기 위해 EIGHT_EXPO_BUILD_DIR을 같은 작업 폴더의 eight-mobile 절대 경로로 지정하고 빌드할 수 있습니다. 빌더가 client/의 실제 소스를 이 폴더에 복사하므로 별도 버전으로 관리하지 않습니다. 해당 폴더가 없는 다른 환경에서는 기본 client/ 빌드를 사용합니다. 빌드 결과와 소스 저장소는 항상 이 eight-demo 프로젝트입니다.

    node --test tests/*.test.mjs tests/*.test.cjs

client/에서 다음 검사도 실행합니다.

    pnpm typecheck
    pnpm test

## 배포와 보관

기존 .openai/hosting.json의 프로젝트 ID와 DB 바인딩을 그대로 사용합니다. 빌드의 HTML·API 응답은 캐시하지 않고, 이름에 해시가 들어간 JS·폰트는 캐시합니다. 공개 웹의 API는 같은 출처를 사용하므로 Safari에서도 타사 쿠키에 의존하지 않습니다.

공개 웹 교체는 APK·IPA나 App Store·TestFlight 배포를 생성하지 않습니다. 별도의 Apple 개발자 가입이나 Firebase 프로젝트, GPT API 호출도 추가하지 않습니다. 2026년 말 Sites 사이트를 삭제하면 웹과 네이티브 앱의 공유 서버도 사용할 수 없으므로 소스·발표 자료를 미리 보관하세요.

Supabase는 Sites와 별도 서비스이므로 사이트 삭제 시 Supabase 프로젝트가 자동으로 삭제되지는 않습니다. 과제 종료 시 Supabase의 데이터와 프로젝트도 따로 정리합니다.
