# 우리사이 (couple_calendar)

커플 전용 공유 캘린더, 위시리스트, AI 데이트 코스 추천 웹 애플리케이션입니다.

## 현재 구현 범위

### 구현 완료
- **인증 및 커플 연결 (`/login`, `/auth/callback`, `/onboarding`)**: 이메일/비밀번호 및 Google OAuth 로그인, 최초 로그인 시 프로필 자동 생성, 6자리 초대 코드 생성(CSPRNG, 7일 만료) 및 `match_couple` RPC 매칭, 비로그인 및 미연결 사용자 접근 차단.
- **대시보드 (`/dashboard`)**: 사귄 날(`connection_date`) 기반 D-Day 및 기념일(100일 단위, 연 단위) 계산, 내 상태 변경 및 Supabase Realtime 기반 파트너 상태 동기화.
- **공유 캘린더 (`/calendar`)**: 월별 일정 조회, 다일 일정 표시, 일정 등록/수정/삭제(본인 생성 일정만 삭제 가능), 장소 비우기, 오늘 이동, Supabase Realtime 자동 갱신.
- **위시리스트 (`/wishlist`)**: 카테고리별 가고 싶은 곳 등록, 좋아요(동의) 토글, 안전한 외부 링크(`http://`, `https://`) 검증.
- **AI 데이트 코스 추천 (`/api/date-planner`)**: Supabase 세션 Bearer 인증, 사용자별 호출 제한(5회/분), 입력 검증, `@google/genai`(`gemini-3.8-flash`) 기반 PGVEC 파이프라인, 네이버·카카오 공식 검색 API 실존 장소 검증(미일치 장소 제외·바꿔치기 금지), 최종 문구 다듬기 단계의 검증 장소 불변성 보장, 캘린더 일괄 등록 및 실패 알림.
- **AI 채팅 API (`/api/chat`)**: Bearer 인증, 호출 제한(20회/분), 입력 길이 제한, `@google/genai` 연동.
- **데이터 격리 (`supabase/schema.sql`)**: 모든 주요 테이블 RLS 적용, `get_my_couple_id()` 비재귀 헬퍼, `couple_id` 및 소유권 임의 변경 차단, `PRIVATE` 일정 작성자 격리, 멱등 실행 지원.
- **알림 Edge Function (`supabase/functions/zapier-webhook`)**: `SUPABASE_WEBHOOK_SECRET` 및 `ZAPIER_WEBHOOK_URL` 필수 검증 후 일정 등록 시 Zapier 웹훅 호출.

### 아직 구현되지 않은 범위
- **커플 취향 설문**: `DatePlannerModal`의 4개 분위기 태그는 정적 표시이며, 설문 저장 테이블과 추천 연동은 미구현입니다.
- **장소 크롤링 및 영업 여부 확인**: 네이버·카카오 공식 검색 API만 사용하며, 별도 크롤러나 실시간 영업시간/휴무 확인 기능은 없습니다.
- **다이어리**: 방문 후기/사진 기록 기능은 미구현입니다.
- **일부 UI 연결**: 하단 네비게이션에서 `/wishlist` 진입 버튼과 `ChatBotModal` 열기 버튼, 초대 코드 생성 측의 자동 대시보드 이동, 커플 연결 해제 기능은 아직 연결되지 않았습니다.

## 기술 스택

- **Frontend**: Next.js 16 (App Router), React 18, TypeScript (strict), Tailwind CSS 3, Framer Motion, Zustand, lucide-react
- **Backend / DB**: Supabase (Auth, PostgreSQL, RLS, Realtime, Deno Edge Function)
- **AI & Search**: `@google/genai` (`gemini-3.8-flash`, `GEMINI_MODEL`로 변경 가능), 네이버 지역 검색 API, 카카오 로컬 키워드 검색 API
- **Quality & Testing**: ESLint 9 (`eslint.config.mjs`), Vitest 5, PGlite (로컬 Postgres RLS 검증)

## 아키텍처

클린 아키텍처 의존 방향을 따릅니다: `app · components · hooks → application → domain ← infrastructure`.

```text
domain/          엔티티, 값 객체, 저장소 인터페이스, 순수 유틸리티 (외부 계층 의존 금지)
application/     유스케이스 (domain 인터페이스만 의존)
infrastructure/  Supabase 저장소 구현, DI 조립 루트(di/usecases.ts), AI/장소/인증 어댑터
app/             Next.js App Router 페이지 및 API Route Handlers (/api/date-planner, /api/chat)
components/      재사용 UI 컴포넌트 및 모달
hooks/           Zustand 스토어, 세션 동기화, 캘린더·실시간 훅
supabase/        schema.sql 및 Edge Function (zapier-webhook)
tests/           단위 테스트, PGlite RLS 정책 테스트, API 보호·실패 경로 테스트
```

## 시작하기

### 1. 의존성 설치

```bash
npm ci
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
| `GEMINI_MODEL` | 선택 | 사용할 Gemini 모델명 (기본값: `gemini-3.8-flash`) |
| `NAVER_CLIENT_ID` | 장소 검증 시 필수* | 네이버 검색 API Client ID |
| `NAVER_CLIENT_SECRET` | 장소 검증 시 필수* | 네이버 검색 API Client Secret |
| `KAKAO_REST_API_KEY` | 장소 검증 시 필수* | 카카오 로컬 REST API 키 |

\* 데이트 코스 추천(`/api/date-planner`)은 네이버 또는 카카오 장소 검색 API 키 중 최소 한 가지가 설정되어 있어야 동작합니다.

Supabase Edge Function (`supabase/functions/zapier-webhook`)을 사용하는 경우 Supabase Secrets에 아래 두 값을 모두 설정해야 합니다.
- `SUPABASE_WEBHOOK_SECRET`
- `ZAPIER_WEBHOOK_URL` (`https://hooks.zapier.com/hooks/catch/...`)

### 3. Supabase 데이터베이스 스키마 적용

Supabase Dashboard > **SQL Editor**에서 [`supabase/schema.sql`](./supabase/schema.sql) 전체를 실행합니다. 멱등하게 작성되어 기존 데이터가 있는 환경에서도 안전하게 재실행할 수 있습니다.

Google 로그인을 사용하는 경우 Supabase Auth 설정의 Redirect URL에 `http://localhost:3000/auth/callback` 및 배포 도메인의 `/auth/callback`을 등록하세요.

### 4. 로컬 개발 서버 실행

```bash
npm run dev
```

브라우저에서 `http://localhost:3000`으로 접속합니다.

## 품질 검사 및 Git 훅

로컬 전체 검사(GitHub Actions 부재 확인, 타입 검사, ESLint, 단위/RLS/API 테스트, 프로덕션 빌드):

```bash
npm run check
```

개별 명령:

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint (클린 아키텍처 import 경계, no-explicit-any, max-lines 600)
npm test            # vitest run (단위 + PGlite RLS + API 테스트)
npm run build       # next build
```

푸시 전 자동 검사를 위한 pre-push 훅 활성화:

```bash
git config core.hooksPath .githooks
```
