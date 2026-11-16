# 에잇 Supabase 전환

2026년 11월 16일 기존 React Native + Expo 화면, 공개 주소, 게스트 쿠키·앱 토큰과 API 계약을 유지하면서 실제 공개 데모의 데이터 저장소를 Supabase PostgreSQL로 변경했습니다. `yo-fla` 조직의 `eight-erica-demo` 프로젝트와 서울 리전을 사용합니다. 연결 확인과 데이터 이전을 완료했으며 현재 Sites의 `DATABASE_PROVIDER`는 `supabase`입니다. 로컬 실행의 기본값은 D1 대체 SQLite입니다.

## 구조

- `worker/storage.mjs`: D1과 Supabase의 저장소 구현. Supabase는 서버에서 Data API를 호출합니다.
- `migrations/202611160001_eight_storage.sql`: `eight_` 접두어의 5개 테이블과 트랜잭션 RPC입니다.
- `worker/storage-migration.mjs`: 운영자 전용 D1 → Supabase 이전. 기존 프로필·신청·승인·삭제 표지·쿠폰·게스트 세션 해시와 만료일을 보존합니다.
- `drizzle/0002_storage_migration_guard.sql`: 이전 중 D1 쓰기를 차단하는 트리거입니다. 평상시에는 쓰기에 영향을 주지 않습니다.

Supabase Auth 가입 절차는 추가하지 않습니다. 기존 게스트 권한 확인을 서버에서 계속 수행합니다. 테이블은 RLS를 활성화하고 `anon`·`authenticated`의 접근 권한을 제거합니다. RPC도 서버의 `service_role`에만 허용합니다. 서버 전용 키를 웹·Expo 앱에 넣지 않습니다.

현재 연결은 `Sites 서버 → eight-storage Edge Function → Supabase Data API` 방식입니다. 연결 도구가 서버 전용 API 키를 반환하지 않으므로, Supabase가 서버 함수에 제공하는 서비스 키를 함수 내부에서 사용합니다. Sites의 별도 256비트 서버 연결 키는 보안 환경 변수에만 저장하고, Edge Function 소스에는 SHA-256 해시만 둡니다. 함수는 요청의 서버 연결 키를 확인한 뒤 정해진 테이블과 RPC의 GET·POST만 중계합니다. 플랫폼 JWT 검증 대신 이 서버 전용 인증을 수행하므로 공개 키만으로는 호출할 수 없습니다.

## 연결과 실제 이전 순서

1. 사용자 소유의 Supabase 프로젝트를 선택합니다. 비용이 발생하는 요금제나 옵션은 별도 동의 없이 선택하지 않습니다.
2. Supabase의 마이그레이션 기능 또는 SQL Editor로 SQL 파일을 적용합니다. 기존 `eight_` 테이블이 있는 프로젝트에 덮어쓰지 않습니다.
3. 사이트 서버 환경 변수에 `SUPABASE_URL`, `SUPABASE_PROXY_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_BACKEND_TOKEN`과 일회용 `STORAGE_MIGRATION_TOKEN`을 등록합니다. 서버 연결 키는 서버 함수에 등록된 해시와 일치해야 합니다. 이전이 끝날 때까지 `DATABASE_PROVIDER=d1`을 유지합니다. 직접 연결 방식에서는 프록시 설정 대신 `SUPABASE_SECRET_KEY` 또는 레거시 `SUPABASE_SERVICE_ROLE_KEY`를 사용할 수도 있습니다.
4. 이 서버 버전과 D1 쓰기 보호 마이그레이션을 배포한 뒤, 운영자만 `POST /api/admin/storage-migration`을 호출합니다. `Authorization: Bearer <STORAGE_MIGRATION_TOKEN>`과 JSON `{ "action": "migrate" }`를 사용합니다. 키를 커맨드 인수나 로그·소스에 남기지 않습니다.
5. 서버는 D1 쓰기를 잠근 후 스냅샷을 내부적으로 전송합니다. Supabase에서 전체 이전을 하나의 트랜잭션으로 처리하고 개수와 스냅샷 SHA-256을 확인합니다. 응답에는 건수와 확인 값만 포함하며 원본 데이터나 세션 해시를 공개하지 않습니다.
6. `ready_to_switch: true`를 확인한 뒤 `DATABASE_PROVIDER=supabase`로 전환합니다. 이전 확인 표지가 없으면 Supabase 모드는 실패 처리하며, D1로 자동 우회해서 새 기록을 나누어 저장하지 않습니다.
7. 서로 다른 두 게스트의 조회·개설·신청·승인·취소·삭제·쿠폰 저장과 기존 쿠키의 개설자 권한을 검증합니다. 이후 서버에서 `STORAGE_MIGRATION_TOKEN`을 제거해 이전 API를 비활성화합니다.

이전 호출의 응답이 끊기면 D1 쓰기 잠금을 유지하고 동일 작업을 재시도합니다. 같은 스냅샷의 재시도는 중복 저장하지 않습니다. 이전 도중 데이터가 섞이지 않도록 기존 D1은 보관하되 쓰기는 잠근 상태로 둡니다. Supabase에 새 기록이 생긴 뒤 D1로 임의 복귀하면 새 기록을 잃을 수 있으므로 복귀는 별도 역이전 작업으로 처리합니다.

## 로컬 검증

기존 서버·업무 규칙 테스트와 Supabase HTTP 계약·기존 세션 이전 테스트:

    node --test tests/*.test.mjs tests/*.test.cjs

`supabase/tests/storage.sql`은 마이그레이션을 적용한 빈 전용 PostgreSQL 프로젝트에서 데이터 이전 전에 실행하는 SQL 검증입니다. 데이터가 있으면 검사를 거부하며, 검사 중 넣은 행은 예외 블록에서 롤백합니다. 역할별 권한, RLS, 원자적 갱신, 쿠폰 중복, 이전 재시도·롤백과 세션·정렬 보존을 검사합니다.

로컬 서버의 Supabase 시험 연결에는 별도의 시험 프로젝트와 `.env`를 사용합니다.

    node --env-file=.env server.cjs

프로젝트가 D1 바인딩과 함께 실행될 때는 이전 확인 표지가 필요합니다. 실제 운영 데이터와 로컬 SQLite 데이터의 이전을 혼동하지 않습니다.

## 운영과 보관

Supabase는 Sites와 별도의 서비스입니다. Sites 사이트를 삭제해도 Supabase 프로젝트와 데이터는 자동으로 삭제되지 않습니다. 과제 종료 시 두 서비스의 데이터를 필요한 범위에서 백업하고 각 서비스에서 정리해야 합니다. Supabase 요금제·사용량은 해당 계정에서 별도로 확인합니다.

공식 문서: [API 키](https://supabase.com/docs/guides/getting-started/api-keys), [데이터베이스 함수](https://supabase.com/docs/guides/database/functions), [API 접근 제어](https://supabase.com/docs/guides/api/securing-your-api).
