# 우리사이 (couple_calendar)

커플 전용 공유 캘린더, 위시리스트, AI 데이트 코스 추천 서비스입니다. Next.js 웹앱(API 서버 포함)과 iOS·Android용 Expo 앱(`mobile/`)이 도메인·유스케이스·훅을 함께 씁니다.

**현재는 모바일 앱에 집중합니다.** 웹 화면은 새로 개발하지 않고, Next.js 쪽은 앱이 쓰는 API 서버로 유지합니다.

## 현재 구현 범위

### 구현 완료
- **인증 및 커플 연결 (`/login`, `/auth/callback`, `/nickname`, `/onboarding`)**: 한 화면에서 이메일/비밀번호 로그인·회원가입 및 소셜 로그인(웹은 카카오·Google, 앱은 카카오·Google·Apple), 최초 로그인 시 프로필 자동 생성, 소셜 가입 후 닉네임 직접 정하기, 6자리 초대 코드 생성(CSPRNG, 7일 만료) 및 `match_couple` RPC 매칭, 비로그인 및 미연결 사용자 접근 차단.
- **대시보드 (`/dashboard`)**: 사귄 날(`connection_date`) 기반 D-Day 및 기념일(100일 단위, 연 단위) 계산, 내 상태 변경 및 Supabase Realtime 기반 파트너 상태 동기화.
- **공유 캘린더 (`/calendar`)**: 월별 일정 조회(앱은 주·목록 보기 포함), 여러 날 일정, 반복 일정과 한 번만 수정, 누구의 일정인지 지정, 메모, 나만 보기, 일정 등록/수정/삭제(본인 생성 일정만 삭제 가능), 생일 등 기념일 직접 추가(앱). 용어와 남은 차이는 [docs/calendar-domain.md](docs/calendar-domain.md), 장소 비우기, 오늘 이동, Supabase Realtime 자동 갱신.
- **위시리스트 (`/wishlist`)**: 카테고리별 가고 싶은 곳 등록, 좋아요(동의) 토글, 안전한 외부 링크(`http://`, `https://`) 검증.
- **AI 데이트 코스 추천 (`/api/date-planner`)**: Supabase 세션 Bearer 인증, 입력 검증, 호출 제한(1분 5회, **계정당 하루 3번**). 질문 답과 그날의 빈 시간으로 `@google/genai`(`gemini-3.8-flash`)를 한 번 부르고, 코드가 시간 겹침과 네이버·카카오 검색으로 확인된 장소인지 검사합니다. 맞지 않는 장소는 빼고, 남은 곳이 모자라면 이유를 붙여 한 번만 다시 부릅니다. 한 번에 서로 다른 코스를 최대 3개 돌려줍니다.
- **장소 바꾸기 (`/api/date-planner/swap`)**: 코스에서 한 곳만 AI에게 바꿔 달라고 할 수 있습니다. 추천 한 번에 3번까지이고 데이터베이스가 셉니다. 가격·영업시간·주차·예약 질문에는 횟수를 쓰지 않고 지도를 안내합니다.
- **주변 장소와 경로 (`/api/places/nearby`, `/api/places/locate`)**: 같은 지역의 식당·카페·볼거리를 네이버·카카오 검색에서 바로 가져오고, 저장된 장소 이름의 위치를 다시 찾아 카카오맵 경로 링크를 만듭니다. 결과는 저장하지 않습니다.
- **데이터 격리 (`supabase/schema.sql`)**: 모든 주요 테이블 RLS 적용, `get_my_couple_id()` 비재귀 헬퍼, `couple_id` 및 소유권 임의 변경 차단, `PRIVATE` 일정 작성자 격리, 멱등 실행 지원.
- **알림 Edge Function (`supabase/functions/zapier-webhook`)**: `SUPABASE_WEBHOOK_SECRET` 및 `ZAPIER_WEBHOOK_URL` 필수 검증 후 일정 등록 시 Zapier 웹훅 호출.

- **모바일 앱 (`mobile/`)**: 하단 탭은 캘린더·우리·저장·코스이고, 앱을 열면 캘린더가 먼저 보입니다. 캘린더의 월·주·목록은 머리글의 월 제목을 눌러 바꿉니다. 코스 탭은 질문 6개(날짜만 필수)에 답하면 코스를 추천하고, 분위기·음식·예산·이동 답은 사람별로 저장해 다음에 미리 채웁니다. 코스를 캘린더에 담으면 카카오맵에서 경로를 열 수 있고, 캘린더에서 그날 경로를 다시 열 수도 있습니다. 로그인·커플 연결, 일정 추가, 장소 저장 화면이 있습니다. 코스 추천은 Next.js API를 HTTP로 호출합니다.

### 아직 구현되지 않은 범위
- **모바일 디자인에만 있는 기능**: 저장한 장소의 메모·설명(저장할 컬럼 없음), 장소별 네이버·카카오 링크 동시 제공(검증된 쪽 하나만 제공), 설정 화면(로그아웃만 제공), 연결 이후 처음 만난 날 등록.
- **모바일 푸시 알림, 스토어 배포 설정**: 미구현입니다.
- **웹의 코스 질문**: 질문은 모바일 앱에만 있습니다. 웹 `DatePlannerModal`의 분위기 태그 4개는 표시만 하며, 웹 추천은 답 없이 일정과 저장한 장소로 만듭니다.
- **장소 크롤링 및 영업 여부 확인**: 네이버·카카오 공식 검색 API만 사용하며, 별도 크롤러나 실시간 영업시간/휴무 확인 기능은 없습니다.
- **다이어리**: 방문 후기/사진 기록 기능은 미구현입니다.
- **일부 웹 UI 연결**: 웹 하단 네비게이션에서 `/wishlist` 진입 버튼, 초대 코드 생성 측의 자동 대시보드 이동, 커플 연결 해제 기능은 아직 연결되지 않았습니다.

## 기술 스택

- **Frontend**: Next.js 16 (App Router), React 18, TypeScript (strict), Tailwind CSS 3, Framer Motion, Zustand, lucide-react
- **Mobile**: Expo SDK 58, React Native 0.88, Expo Router, react-native-svg
- **Backend / DB**: Supabase (Auth, PostgreSQL, RLS, Realtime, Deno Edge Function)
- **AI & Search**: `@google/genai` (`gemini-3.8-flash`, `GEMINI_MODEL`로 변경 가능), 네이버 지역 검색 API, 카카오 로컬 키워드 검색 API
- **Quality & Testing**: ESLint 9 (`eslint.config.mjs`), Vitest 5, PGlite (로컬 Postgres RLS 검증)

## 아키텍처

클린 아키텍처 의존 방향을 따릅니다: `app · components · mobile · hooks → application → domain ← infrastructure`.

```text
domain/          엔티티, 값 객체, 저장소 인터페이스, 순수 유틸리티 (외부 계층 의존 금지)
application/     유스케이스 (domain 인터페이스만 의존)
infrastructure/  Supabase 저장소 구현, DI 조립 루트(di/usecases.ts), AI/장소/인증 어댑터
app/             Next.js App Router 페이지 및 API Route Handlers (/api/date-planner)
components/      재사용 UI 컴포넌트 및 모달
hooks/           Zustand 스토어, 웹·모바일 공용 화면 로직 훅
mobile/          Expo 앱 (화면과 네이티브 설정만. 서버 전용 코드는 import 금지)
supabase/        schema.sql, migrations/ 및 Edge Function (zapier-webhook)
tests/           단위 테스트, PGlite RLS 정책 테스트, API 보호·실패 경로 테스트
```

## 시작하기

### 1. 의존성 설치

```bash
npm ci
npm ci --prefix mobile   # 모바일 앱. 타입 검사(npm run check)에도 필요
```

### 2. 환경 변수 설정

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

\* 데이트 코스 추천(`/api/date-planner`)은 네이버 또는 카카오 장소 검색 API 키 중 최소 한 가지가 설정되어 있어야 동작합니다.

Supabase Edge Function (`supabase/functions/zapier-webhook`)을 사용하는 경우 Supabase Secrets에 아래 두 값을 모두 설정해야 합니다.
- `SUPABASE_WEBHOOK_SECRET`
- `ZAPIER_WEBHOOK_URL` (`https://hooks.zapier.com/hooks/catch/...`)

### 3. Supabase 데이터베이스 스키마 적용

Supabase Dashboard > **SQL Editor**에서 [`supabase/schema.sql`](./supabase/schema.sql) 전체를 실행합니다. 멱등하게 작성되어 기존 데이터가 있는 환경에서도 안전하게 재실행할 수 있습니다.

소셜 로그인(앱: 카카오·Google·Apple, 웹: Google) 콘솔 설정은 [`docs/social-login-setup.md`](./docs/social-login-setup.md)를 따르세요.

### 4. 로컬 개발 서버 실행

```bash
npm run dev
```

브라우저에서 `http://localhost:3000`으로 접속합니다.

### 5. 모바일 앱 실행

```bash
cp mobile/.env.local.example mobile/.env.local
npm run dev                    # API 서버 (코스 추천)
npm --prefix mobile run ios    # 또는 android, web
```

| 변수 (`mobile/.env.local`) | 설명 |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | 웹의 `NEXT_PUBLIC_SUPABASE_URL`과 같은 값 |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | 웹의 `NEXT_PUBLIC_SUPABASE_ANON_KEY`와 같은 값 |
| `EXPO_PUBLIC_API_BASE_URL` | Next.js 서버 주소. 실제 기기에서는 LAN IP나 배포 주소 |

- `EXPO_PUBLIC_` 값은 앱에 그대로 포함됩니다. Gemini·네이버·카카오 키는 서버에만 둡니다.
- 소셜 로그인 확인에는 개발 빌드가 필요합니다. Expo Go는 앱 스킴과 Apple 권한이 다릅니다.
- Expo 웹은 화면 확인용입니다. Next.js API에 CORS 설정이 없어 브라우저에서는 코스 추천이 막히며, iOS·Android에서는 해당하지 않습니다.

## 품질 검사 및 Git 훅

로컬 전체 검사(GitHub Actions 부재 확인, 타입 검사, ESLint, 단위/RLS/API 테스트, 프로덕션 빌드):

```bash
npm run check
```

개별 명령:

```bash
npm run typecheck   # tsc --noEmit (웹 + 모바일)
npm run lint        # eslint (클린 아키텍처 import 경계, no-explicit-any, max-lines 600)
npm test            # vitest run (단위 + PGlite RLS + API 테스트) + 모바일 Jest 테스트
npm run build       # next build
```

푸시 전 자동 검사를 위한 pre-push 훅 활성화:

```bash
git config core.hooksPath .githooks
```
