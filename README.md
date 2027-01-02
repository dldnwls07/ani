# 우리사이 (couple_calendar)

커플 전용 공유 캘린더, 위시리스트, AI 데이트 코스 추천 **모바일 앱**입니다. iOS·Android용 Expo 앱(`mobile/`)이 모든 화면을 제공하고, 루트의 Next.js 서버(`app/api/`)는 AI 코스 추천과 장소 검색 API만 담당합니다.

## 현재 구현 범위

### 구현 완료
- **인증 및 커플 연결 (`mobile/`)**: 한 화면에서 이메일/비밀번호 로그인·회원가입 및 소셜 로그인(카카오·Google, iPhone은 Apple도), 최초 로그인 시 프로필 자동 생성, 소셜 가입 후 닉네임·선호 지도(`네이버 지도` / `카카오맵`) 정하기, Keychain/Keystore 암호화 세션 저장, 6자리 초대 코드 생성(CSPRNG, 5분 만료, 두 사람이 고른 처음 만난 날이 같아야 연결) 및 `match_couple` RPC 매칭, 비로그인 및 미연결 사용자 접근 차단.
- **우리 탭 (`mobile/`)**: 사귄 날(`connection_date`) 기반 D-Day 및 기념일(100일 단위, 연 단위) 계산, 내 상태 변경 및 Supabase Realtime 기반 파트너 상태 동기화.
- **공유 캘린더 (`mobile/`)**: 앱의 첫 화면. 월·주·일·목록 보기(머리글의 월 제목을 눌러 전환, 참여자 필터 `전체/함께/나/상대` 지원), 좌우 스와이프로 기간 이동, 오프라인·인접 기간 일정 캐시(SWR, 로그아웃 시 삭제), 시간표에서 끌어서 옮기기, 일정 검색, 공휴일, 일정별 색, 여러 날 일정, 반복 일정과 한 번만 수정·삭제, 5분 단위 시간 피커와 길이 프리셋(1·2·3시간), 누구의 일정인지 지정, 메모, 나만 보기, 일정 등록/수정/삭제(본인 생성 일정만 삭제 가능), 생일 등 기념일 직접 추가, 일정 장소 검색 및 비우기, 오늘 이동, 그날 일정의 카카오맵 경로 열기, Supabase Realtime 자동 갱신. 용어와 남은 차이는 [docs/calendar-domain.md](docs/calendar-domain.md) 참고.
- **저장 탭 (`mobile/`)**: 카테고리별 가고 싶은 곳 등록, 좋아요(동의) 토글, 안전한 외부 링크(`http://`, `https://`) 검증, 캘린더 "일정 잡기" 바로 연결.
- **코스 탭 & AI 데이트 코스 추천 (`/api/date-planner`)**: 질문 6개(날짜만 필수, 분위기·음식·예산·이동에 `기타 (직접 쓰기)` 지원)에 답하면 선호 답변을 사람별로 저장해 다음에는 답 확인 화면에서 바로 시작하고, 선호 지도의 검증 결과를 우선해 링크를 제공합니다. Supabase 세션 Bearer 인증과 호출 제한(1분 5회, **계정당 하루 3번**, AI·장소 검증 오류로 코스를 만들지 못하면 미차감) 아래 `@google/genai`(`gemini-3.8-flash`)를 한 번 불러 코스를 만듭니다. 코드가 시간 겹침과 네이버·카카오 검색으로 확인된 장소인지 검사해 맞지 않는 장소는 빼고, 남은 곳이 모자라면 이유를 붙여 한 번만 다시 부릅니다. 한 번에 서로 다른 코스를 최대 3개 돌려주며 캘린더에 담은 뒤 카카오맵으로 경로를 열 수 있습니다.
- **장소 바꾸기 (`/api/date-planner/swap`)**: 코스에서 한 곳만 AI에게 바꿔 달라고 할 수 있습니다. 추천 한 번에 3번까지이고 데이터베이스가 셉니다. 가격·영업시간·주차·예약 질문이나 AI·장소 검증 실패에는 횟수를 차감하지 않습니다.
- **장소 검색과 경로 (`/api/places/search`, `/api/places/nearby`, `/api/places/locate`)**: 일정의 장소를 네이버·카카오 검색으로 찾고(이름만 저장하고 결과는 바로 버림), 같은 지역의 식당·카페·볼거리를 바로 가져오며, 저장된 장소 이름의 위치를 다시 찾아 카카오맵 경로 링크를 만듭니다. 결과는 저장하지 않습니다.
- **데이터 격리 (`supabase/schema.sql`)**: 모든 주요 테이블 RLS 적용, `get_my_couple_id()` 비재귀 헬퍼, `couple_id` 및 소유권 임의 변경 차단, `PRIVATE` 일정 작성자 격리, 멱등 실행 지원.
- **알림 Edge Function (`supabase/functions/zapier-webhook`)**: `SUPABASE_WEBHOOK_SECRET` 및 `ZAPIER_WEBHOOK_URL` 필수 검증 후 일정 등록 시 Zapier 웹훅 호출.

### 아직 구현되지 않은 범위
- **디자인에만 있는 기능**: 저장한 장소의 메모·설명(저장할 컬럼 없음), 장소별 네이버·카카오 링크 동시 제공(검증된 쪽 하나만 제공), 설정 화면(로그아웃만 제공), 커플 연결 해제.
- **모바일 푸시 알림, 스토어 배포 설정**: 미구현입니다.
- **장소 크롤링 및 영업 여부 확인**: 네이버·카카오 공식 검색 API만 사용하며, 별도 크롤러나 실시간 영업시간/휴무 확인 기능은 없습니다.
- **다이어리**: 방문 후기/사진 기록 기능은 미구현입니다.

## 기술 스택

- **Mobile App**: Expo SDK 58, React Native 0.88, Expo Router, TypeScript (strict), Zustand, react-native-svg
- **API Server**: Next.js 16 (App Router API Route Handlers 전용, `app/api/`)
- **Backend / DB**: Supabase (Auth, PostgreSQL, RLS, Realtime, Deno Edge Function)
- **AI & Search**: `@google/genai` (`gemini-3.8-flash`, `GEMINI_MODEL`로 변경 가능), 네이버 지역 검색 API, 카카오 로컬 키워드 검색 API
- **Quality & Testing**: ESLint 9 (`eslint.config.mjs`), Vitest 5, PGlite (로컬 Postgres RLS 검증), Jest + React Native Testing Library (`mobile/tests/`)

## 아키텍처

클린 아키텍처 의존 방향을 따릅니다:
- 클라이언트: `mobile · hooks → application → domain ← infrastructure`
- API 서버: `app/api → infrastructure · domain`

```text
domain/          엔티티, 값 객체, 저장소 인터페이스, 순수 유틸리티 (외부 계층 의존 금지)
application/     유스케이스 (domain 인터페이스만 의존)
infrastructure/  Supabase 저장소 구현, DI 조립 루트(앱 di/usecases.ts, API 서버 di/server.ts), AI/장소/인증 어댑터
app/api/         모바일용 Next.js API Route Handlers (/api/date-planner, /api/places)
hooks/           Zustand 스토어, 플랫폼 중립 화면 로직 훅
mobile/          Expo 모바일 앱 (화면과 네이티브 설정. 서버 전용 코드는 import 금지)
supabase/        schema.sql, migrations/ 및 Edge Function (zapier-webhook)
tests/           단위 테스트, PGlite RLS 정책 테스트, API 보호·실패 경로 테스트
```

## 시작하기

### 1. 의존성 설치

```bash
npm ci
npm ci --prefix mobile   # 모바일 앱. 타입 검사(npm run check)에도 필요
```

### 2. 환경 변수 설정 (API 서버)

`.env.local.example`을 복사해 `.env.local`을 만들고 값을 채웁니다. **`.env.local`은 절대 Git에 커밋하지 마세요.**

```bash
cp .env.local.example .env.local
```

| 변수 | 필수 여부 | 설명 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 필수 | Supabase 프로젝트 URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 필수 | Supabase anon public 키 |
| `GEMINI_API_KEY` | 필수 | Google AI Studio Gemini API 키 |
| `GEMINI_MODEL` | 선택 | 사용할 Gemini 모델명 (기본값: `gemini-3.8-flash`). 과부하·한도 초과·시간 초과면 5분 동안 `gemini-3.5-flash-lite`로 자동 전환 |
| `NAVER_CLIENT_ID` | 장소 검증 시 필수* | NAVER API HUB (NCP) 검색 API Client ID |
| `NAVER_CLIENT_SECRET` | 장소 검증 시 필수* | NAVER API HUB (NCP) 검색 API Client Secret |
| `KAKAO_REST_API_KEY` | 장소 검증 시 필수* | 카카오 로컬 REST API 키 |
| `KASI_SERVICE_KEY` | 선택 | 공휴일 API 인증키([공공데이터포털 특일 정보](https://www.data.go.kr/data/15012690/openapi.do)의 Decoding 키). 없으면 앱에 든 공휴일 목록만 씁니다 |

\* 데이트 코스 추천(`/api/date-planner`)은 네이버 또는 카카오 장소 검색 API 키 중 최소 한 가지가 설정되어 있어야 동작합니다.

Supabase Edge Function (`supabase/functions/zapier-webhook`)을 사용하는 경우 Supabase Secrets에 아래 두 값을 모두 설정해야 합니다.
- `SUPABASE_WEBHOOK_SECRET`
- `ZAPIER_WEBHOOK_URL` (`https://hooks.zapier.com/hooks/catch/...`)

### 3. Supabase 데이터베이스 스키마 적용

Supabase Dashboard > **SQL Editor**에서 [`supabase/schema.sql`](./supabase/schema.sql) 전체를 실행합니다. 멱등하게 작성되어 기존 데이터가 있는 환경에서도 안전하게 재실행할 수 있습니다.

소셜 로그인(카카오·Google·Apple) 콘솔 설정은 [`docs/social-login-setup.md`](./docs/social-login-setup.md)를 따르세요.

### 4. API 서버와 모바일 앱 실행

```bash
cp mobile/.env.local.example mobile/.env.local
npm run dev                    # Next.js API 서버 (코스 추천, 장소 검색)
npm --prefix mobile run ios    # 또는 android
```

| 변수 (`mobile/.env.local`) | 설명 |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase 프로젝트 URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon public 키 |
| `EXPO_PUBLIC_API_BASE_URL` | Next.js API 서버 주소. 실제 기기에서는 LAN IP나 배포 주소 |

- `EXPO_PUBLIC_` 값은 앱에 그대로 포함됩니다. Gemini·네이버·카카오 키는 API 서버(`.env.local`)에만 둡니다.
- 소셜 로그인 확인에는 개발 빌드가 필요합니다. Expo Go는 앱 스킴과 Apple 권한이 다릅니다.

## Cloud Run 배포 (API 서버)

API 서버(`app/api/*`)는 Google Cloud Run(`couplecalender` 프로젝트, 리전 `asia-northeast3`)에 배포합니다. 모바일 앱은 배포 주소를 `EXPO_PUBLIC_API_BASE_URL`로 받습니다.

```bash
gcloud config set project <PROJECT_ID>
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com

# 비밀값은 Secret Manager에 둡니다. 값은 .env.local에서 읽고 출력하지 않습니다.
# 같은 이름으로 다시 실행하면 새 버전이 추가됩니다.
for name in NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY GEMINI_API_KEY NAVER_CLIENT_ID NAVER_CLIENT_SECRET KAKAO_REST_API_KEY KASI_SERVICE_KEY; do
  v=$(grep "^${name}=" .env.local | head -1 | cut -d= -f2-)
  [ -n "$v" ] || continue
  gcloud secrets describe "$name" >/dev/null 2>&1 \
    && printf '%s' "$v" | gcloud secrets versions add "$name" --data-file=- \
    || printf '%s' "$v" | gcloud secrets create "$name" --replication-policy=automatic --data-file=-
done

gcloud run deploy couple-calendar-api --source . --region=asia-northeast3 \
  --allow-unauthenticated --min-instances=0 --max-instances=2 --execution-environment=gen2 \
  --set-secrets="NEXT_PUBLIC_SUPABASE_URL=NEXT_PUBLIC_SUPABASE_URL:latest,NEXT_PUBLIC_SUPABASE_ANON_KEY=NEXT_PUBLIC_SUPABASE_ANON_KEY:latest,GEMINI_API_KEY=GEMINI_API_KEY:latest,NAVER_CLIENT_ID=NAVER_CLIENT_ID:latest,NAVER_CLIENT_SECRET=NAVER_CLIENT_SECRET:latest,KAKAO_REST_API_KEY=KAKAO_REST_API_KEY:latest,KASI_SERVICE_KEY=KASI_SERVICE_KEY:latest"
```

- 실행 환경은 2세대(`gen2`)여야 합니다. 1세대에서는 공공데이터포털 조회가 응답 없이 멈춰 `/api/holidays`가 503을 냅니다(2027-01-02 확인).
- `KASI_SERVICE_KEY`가 없으면 `--set-secrets`에서 그 항목을 빼고 배포합니다. 공휴일은 앱에 든 목록으로 표시됩니다.
- 처음 배포할 때는 Secret을 읽을 수 있도록 런타임 서비스 계정(`<PROJECT_NUMBER>-compute@developer.gserviceaccount.com`)에 `roles/secretmanager.secretAccessor`를 주고, Cloud Build에 `roles/cloudbuild.builds.builder`, `roles/storage.objectViewer`, `roles/logging.logWriter`, `roles/artifactregistry.writer`를 줘야 합니다.
- 이미지는 루트 `Dockerfile`로 만듭니다(`node:22-slim`, 운영 의존성만 설치). 로컬 확인: `docker build -t couple-calendar-api . && docker run -p 8080:8080 --env-file .env.local couple-calendar-api`.
- 요청 제한(분당 횟수)은 인스턴스마다 메모리에서 셉니다. 최대 인스턴스 2개에서는 제한이 인스턴스 수만큼 느슨해집니다. 코스 하루 횟수는 DB에서 세므로 영향이 없습니다.
- 서비스 주소: `https://couple-calendar-api-663326623565.asia-northeast3.run.app`

## 품질 검사 및 Git 훅

로컬 전체 검사(GitHub Actions 부재 확인, 타입 검사, ESLint, 단위/RLS/API/모바일 테스트, API 서버 프로덕션 빌드):

```bash
npm run check
```

개별 명령:

```bash
npm run typecheck   # tsc --noEmit (루트 + 모바일)
npm run lint        # eslint (클린 아키텍처 import 경계, no-explicit-any, max-lines 600)
npm test            # vitest run (단위 + PGlite RLS + API 테스트) + 모바일 Jest 테스트
npm run build       # next build (API 서버 빌드)
```

푸시 전 자동 검사를 위한 pre-push 훅 활성화:

```bash
git config core.hooksPath .githooks
```
