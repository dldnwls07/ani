# couple_calendar (우리사이) — 커플 라이프 매니지먼트 모바일 앱

커플 연결(초대 코드), 공유 캘린더, 위시리스트, 질문에 답해 받는 AI 데이트 코스 추천을 제공하는 **iOS·Android 모바일 앱**입니다. Expo 모바일 앱(`mobile/`)이 모든 사용자 화면을 담당하고, 루트의 Next.js 서버(`app/api/`)는 AI 코스 추천·장소 검색 API만 제공합니다.

**작업 대상은 모바일 앱입니다.** 웹 화면은 두지 않으며, `app/`에는 모바일이 호출하는 API 라우트(`app/api/`)만 유지합니다(`tests/unit/mobile-only-architecture.test.ts`와 `eslint.config.mjs`로 강제).

스택: Expo SDK 58, React Native, Expo Router(`mobile/`), TypeScript(strict), zustand, Supabase(Auth·Postgres·RLS·Realtime·Edge Function), Next.js 16 API 서버(`app/api/`), `@google/genai`(`gemini-3.8-flash`), 네이버·카카오 장소 검색.

## 구조와 의존 방향

| 폴더 | 내용 |
|---|---|
| `domain/` | 엔티티, 값 객체, 저장소 인터페이스, `shared/types.ts`(`Result<T>`). 바깥 계층을 import하지 않음 |
| `application/` | 유스케이스. `domain`에만 의존해야 함 |
| `infrastructure/` | `supabase/client.ts`, Supabase 저장소 구현, `di/usecases.ts`(앱 조립 루트), `di/server.ts`(API 서버 조립 루트), `ai/`, `api/`(요청 처리는 `handlers/`), `places/`, `mock/`(단위 테스트용) |
| `app/api/` | 모바일이 호출하는 Next.js API 라우트(`date-planner`, `places`, `holidays`). 웹 페이지·컴포넌트는 두지 않음 |
| `hooks/` | zustand 스토어, 플랫폼 중립 화면 로직 훅(모바일 화면·단위 테스트 공용) |
| `mobile/` | Expo 앱. `src/app`(라우트), `src/features`, `src/ui`(디자인 토큰·공통 요소), `src/bootstrap.ts`(런타임 설정). 공용 코드는 `@/`로 가져옴 |
| `assets/social/` | 모바일 로그인 제공사 로고(공식 파일). 다시 그리거나 색을 바꾸지 않음 |
| `supabase/` | `schema.sql`(전체 스키마: 테이블·RLS·`match_couple`), `migrations/`(기존 DB에 적용할 변경. `schema.sql`에도 똑같이 넣고 테스트가 확인), Deno Edge Function (`tsc` 검사 제외) |
| `tests/`, `mobile/tests/` | Vitest 자동 테스트, 모바일 화면 부품 테스트(Jest, React Native Testing Library) |

지켜야 할 방향:
- 클라이언트: `mobile · hooks → application → domain ← infrastructure`
- API 서버: `app/api → infrastructure · domain`

경계 강제:
- `app/`, `hooks/`, `mobile/`에서 `@/infrastructure/supabase/*`나 `@supabase/*`를 직접 import하지 않습니다(`eslint.config.mjs`로 차단). 인증 상태 구독·자동 갱신은 `AuthUseCase`, 실시간 구독은 `domain/shared/ports/IRealtimeClient.ts`(`infrastructure/di/usecases.ts` 주입)를 통합니다.
- `hooks/`에서는 `next`, `react-native`, `expo*`를 import하지 않습니다.
- `mobile/`에서는 `infrastructure/{ai,api,places}`, `app/`, `next`, `@google/genai`, `react-dom`, `react-native-web`을 import하지 않습니다. 서버 기능은 `IApiClient`로 HTTP 호출합니다.
- `mobile/src/`의 화면은 `@/infrastructure/*`를 import하지 않고 `hooks/`를 거칩니다(`bootstrap.ts`만 예외).
- 테스트용 함수(`*ForTesting`)를 내보내지 않습니다. 바꿔 끼울 것은 생성 함수의 인자로 받습니다.
- `app/`은 `app/api/**/route.ts`만 허용하며, `components/`·Tailwind·웹 페이지 추가는 ESLint와 `tests/unit/mobile-only-architecture.test.ts`로 차단합니다.
- 환경별 값(Supabase 키, API 주소, OAuth 복귀 주소)은 `infrastructure/config/runtime.ts`의 `configureRuntime`으로 넣습니다.

## 명령

| 명령 | 설명 |
|---|---|
| `npm ci && npm ci --prefix mobile` | 의존성 설치 (API 서버·공용 코드, 모바일 앱) |
| `npm run dev` | Next.js API 서버 실행 (`app/api/*`) |
| `npm --prefix mobile run ios` | Expo iOS 앱 실행 (`android`도 있음) |
| `npm run typecheck` | TypeScript 타입 검사 (루트 + 모바일, `tsc --noEmit`) |
| `npm run lint` | ESLint 검사 (`next/core-web-vitals`, 계층 import 규칙, `max-lines` 600) |
| `npm test` | Vitest 테스트와 모바일 Jest 테스트 실행 (`npm --prefix mobile test`) |
| `npm run build` | Next.js API 서버 프로덕션 빌드 |
| `npm run check` | `.github/workflows` 부재 확인 + `typecheck` + `lint` + `test` + `build` 일괄 실행 |
| `git config core.hooksPath .githooks` | pre-push 훅 활성화 (푸시 전 `npm run check` 자동 실행) |
| `graphify update .` | 지식 그래프 갱신 (`schema.sql`은 `tree_sitter_sql`이 없어 그래프에서 빠짐) |

환경 변수(API 서버: `.env.local`, `.env.local.example` 참고): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`(선택, 기본 `gemini-3.8-flash`, 막히면 `gemini-3.5-flash-lite`로 자동 전환), `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`, `KAKAO_REST_API_KEY`, `KASI_SERVICE_KEY`(공휴일).
모바일(`mobile/.env.local`): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_BASE_URL`. 앱에 포함되는 값이므로 서버 키를 넣지 않습니다.
Edge Function: `ZAPIER_WEBHOOK_URL`, `SUPABASE_WEBHOOK_SECRET`.

## 도메인 규칙

- 데이터는 커플(`couple_id`) 단위로 격리합니다. 새 테이블에는 RLS를 켜고 정책을 같이 만듭니다.
- 커플은 `partner_1`, `partner_2` 두 명입니다. 초대 코드는 `[A-Z0-9]{6}`이고, 본인 코드나 이미 연결된 코드로는 매칭할 수 없습니다. 코드는 5분 뒤 만료되고, 두 사람이 고른 처음 만난 날이 같아야 연결됩니다(`match_couple`이 확인하며, 상대가 고른 날짜는 알려 주지 않습니다).
- 일정·위시리스트는 커플이 함께 보고 추가합니다. 일정 삭제는 만든 사람만 가능합니다.
- 반복 일정에서 바꾸거나 뺀 날은 `schedules`에 원래 반복을 가리키는 행으로 저장합니다. 커플과 공개 범위는 트리거가 원래 반복에 맞춥니다. 뺄 수 있는 사람은 반복을 만든 사람뿐입니다.
- AI와 자유롭게 대화하는 기능은 두지 않습니다(비용과 사실이 아닌 답 때문에 2027-01-02 결정). `messages` 테이블은 남아 있지만 앱이 쓰지 않습니다.
- 코스 추천은 계정당 하루 3번(한국 시간)이고 AI 호출 전에 남은 횟수를 확인한 뒤 유효한 코스가 만들어졌을 때만 `consume_course_quota()`로 차감합니다(AI·장소 검색 오류나 코스 생성 실패 시 차감하지 않음). 추천 한 번에 모델 답은 최대 2번 받습니다(기본 모델이 막히면 예비 모델 호출이 한 번 더 생깁니다). 일정과 겹치는지, 장소가 있는지는 모델이 아닌 코드가 확인합니다.
- 추천 한 번에 코스를 최대 3개 보여 줍니다. 장소 하나를 AI에게 바꿔 달라는 요청은 추천 한 번에 3번(코스 3개 합산)이고 호출 전에 남은 횟수를 확인한 뒤 대체 장소가 확정되었을 때만 `consume_course_swap()`으로 차감합니다. 식당·카페·볼거리 목록은 AI 없이 지도 검색 결과를 그대로 보여 줍니다.
- 네이버·카카오 검색 결과(장소 이름, 주소)는 AI에 보내지 않습니다(카카오 약관의 제3자 제공 제한). AI에는 AI가 직접 낸 이름(`proposedName`)만 다시 보냅니다.
- 일정에는 장소 이름만 저장합니다. 경로를 열 때 좌표를 다시 검색하고, 경로는 카카오맵 링크(`domain/course/utils/kakaoRoute.ts`)로 엽니다.
- 아이폰 달력에서 가져온 일정(`external_events`)은 제목·시간·달력 색(`#RRGGBB`)만 저장하고, 제목을 AI에 보내지 않습니다. 사용자의 달력에는 앱이 표시를 남긴 이벤트만 고치거나 지웁니다.
- 공휴일은 API 서버가 한국천문연구원 자료를 읽어 줍니다(`infrastructure/holidays`). `domain/shared/holidays.ts`의 목록은 서버에 닿기 전에만 쓰는 예비 자료입니다.
- "나만 보기" 일정의 제목은 잠금 화면 알림과 아이폰 달력에 쓰지 않습니다.
- 가격, 영업시간, 예약처럼 확인할 수 없는 내용은 추천에 쓰지 않습니다.
- 유스케이스는 실패를 예외 대신 `Result`의 `error`로 돌려줍니다. 호출부는 `error`를 확인하고 사용자에게 알립니다.
- 추천 장소는 네이버·카카오 검색으로 확인된 것만 "검증됨"으로 표시합니다. 다른 장소로 바꿔 놓고 검증됨으로 표시하지 않습니다.
- 네이버 API 약관상 검색 결과의 저장·캐시에는 제한이 있습니다. 저장 범위를 늘리기 전에 약관을 확인합니다.

## 코드 규칙

`.agents/GEMINI.md`, `.agents/rules/ai-team-standards.md`(Antigravity용)도 모바일 전용 기준으로 함께 맞춥니다.

- 사용자와의 대화와 `PLAN.md`, `TODO.md` 등 문서는 한국어. 코드 주석, 변수명, 커밋 메시지는 영어.
- 모바일 UI는 `StyleSheet`와 `mobile/src/ui/theme.ts` 토큰, `mobile/src/ui/Icon.tsx`를 씁니다. 누를 수 있는 것은 `Pressable` 대신 `mobile/src/ui/Touchable.tsx`로 만듭니다(ESLint로 강제).
- 화면에 문구나 입력 항목을 더하기 전에 `docs/ux-principles.md`를 봅니다. 지워도 사용자가 실수하거나 막히지 않는 것은 넣지 않습니다.
- 컴포넌트는 `PascalCase`, 함수는 `camelCase`. `any` 금지(`eslint.config.mjs`에서 `error`로 강제).
- 비밀키는 하드코딩하지 않습니다.
- 인증, 권한(RLS·RPC), 입력 검증, 외부 호출 API를 바꿀 때는 보안 점검을 거칩니다.
- 작업 전 `PLAN.md`, `TODO.md`를 읽고, 끝나면 `TODO.md`를 갱신합니다.

## 디자인 스킬 (모든 에이전트 공통)

Claude, Gemini, Codex(GPT), Antigravity 등 어떤 에이전트든 `mobile/` 화면·컴포넌트나 UI 시안을 만들거나 고치거나 리뷰하기 **전에** 아래 파일을 읽습니다. 스킬을 자동으로 불러오지 않는 도구는 파일을 직접 엽니다.

- `.agents/skills/madia-uiux/SKILL.md`: UI/UX 공통 기준과 검수 목록
- `.claude/skills/calendar-design/SKILL.md`: 캘린더 화면을 다룰 때 추가로

## 건드리면 안 되는 것

- 비밀값(`.env*`)을 커밋하지 않습니다. 저장소는 **공개**입니다.
- 운영 Supabase에 `schema.sql`이나 Edge Function을 적용·배포하는 일은 사용자 확인 없이 하지 않습니다.
- `.agents/skills/`는 들여온 외부 스킬입니다. 앱 작업에서 수정하지 않습니다. 이 저장소에서 만든 `madia-uiux`만 예외입니다.
- `node_modules/`를 커밋하지 않습니다.

## 알려진 문제

- 주요 점검 항목(빌드, RLS 재귀·권한, 가짜 사용자, 추천 API 보호·실패 처리, SDK·의존성, 죽은 코드, 웹 UI 제거, README)은 모두 해결되었습니다.
- 남은 기능 확장 범위(영업 여부 확인, 다이어리, 푸시 알림, 커플 연결 해제)는 `README.md`의 "아직 구현되지 않은 범위"를 참고하세요.
- 과거 문서(`DELIVERY_REPORT.md`)는 2026-04 시점 기록이므로 현재 상태는 `README.md`와 `AGENTS.md`를 기준으로 봅니다.

## 작업 규칙

1. 구현, 개선, 수정 등 작업 진행은 로컬과 원격에 브랜치/워크트리(반드시 프로젝트 폴더 `.worktrees` 밑에 만들 것) 개설 후 진행.
2. 모든 코드는 '클린아키텍처'와 'SOLID' 원칙을 절대 준수할 것. (아키텍처는 일류적 구성이어야 함.)
3. 설계상 필요한(타당한) 경우를 제외하고 중복구현을 절대 금지함.
4. advisor 및 code-review를 적극 활용해 2번 원칙과 코드 품질을 유지할 것. 리뷰는 변경 전체를 한 번에 하고, 지적 사항을 모두 고친 뒤 고친 부분만 다시 확인할 것. (600줄이 넘어가는 파일은 미준수 의심해볼 것.)
5. 작업 범위를 축소하거나 미루지 말 것. 발견한 결함은 모두 근본 수정. 새 기능은 추가하지 말고 보고.
6. 규칙은 메모리가 아닌 구조(테스트·훅·검사)로 강제할 것.
7. 해당 브랜치를 각 단계별로 커밋(커밋은 항상 원격도 함께)/푸시. (원격 레포가 없는 경우 private 레포 생성)
8. 끝나면, 전체 CI를 통과시킨 뒤 PR로 묶어 메인으로 머지 후 배포·검증. (배포 설정이 되어 있지 않으면 무시) 테스트 합격 여부를 시간·속도나 재실행에 기대지 말 것.
9. 마무리로 해당 브랜치와 워크트리를 로컬·원격 모두 제거(로컬 브랜치 폴더 포함). graphify 지식그래프 갱신.
10. 작업은 의존관계를 파악해 워크플로우 및 다중 에이전트를 활용할 것. (의미없는 대기 시간 최소화)
11. 스킬을 적절하게 활용할 것. (필수: graphify[`graphify-out`은 `.gitignore`에 추가] / 선택: hallmark, Impeccable, unslop, cloudflare/security-audit-skill)
12. 깃허브 CI 사용 금지. (배포를 위한 Caddy 정도만 허용)
13. Paseo Advisor(/paseo-advisor, [Advisor])는 사용자가 별도로 지정하지 않으면 Advisor(Claude)를 우선 사용한다. Claude 사용 불가·한도 초과·서비스 오류일 때만 동일한 요청으로 Advisor Fallback(GPT)을 한 번 호출하고 전환 사실을 알린다. 거절·취소·권한 대기 시에는 전환하지 않는다.

## 이 프로젝트에 적용할 때

- **1·9 (워크트리)**: `git worktree add .worktrees/<이름> -b <브랜치>`. `.agents/GEMINI.md`보다 위 규칙을 따릅니다(`dev` 브랜치는 없음). `tsconfig.json`이 `**/*.ts`를 포함하므로, 워크트리가 남아 있으면 원래 체크아웃의 `tsc`가 그 코드까지 검사합니다.
- **2 (클린 아키텍처)**: 계층은 위 "구조와 의존 방향". 새 코드는 `domain` 인터페이스를 통해 주입합니다. `/lib`, `@/lib/supabaseClient.ts`는 없고 Supabase 클라이언트는 `infrastructure/supabase/client.ts`입니다.
- **3 (중복)**: 장소 검색 로직은 한 곳으로 모읍니다.
- **4 (600줄)**: 600줄 초과 파일 금지(`eslint.config.mjs`의 `max-lines`로 강제).
- **5**: `.agents/GEMINI.md`의 "전체 재작성은 범위 밖으로 표시하고 멈춘다"가 작업 범위와 부딪히면 사용자에게 묻습니다.
- **6 (강제 수단)**:
  - `.githooks/pre-push`(`git config core.hooksPath .githooks`): `npm run check` 실행 및 `.github/workflows/` 부재 확인
  - `eslint.config.mjs`: `eslint-config-next/core-web-vitals`, `eslint-config-next/typescript`, 계층 import 제한(`no-restricted-imports`), `@typescript-eslint/no-explicit-any`, `max-lines` 600
  - `vitest` 기반 자동 테스트(`tests/`, 모바일 전용 구조 검사 포함), 모바일 Jest 테스트(`mobile/tests/`)
- **8 (전체 CI)**: 로컬에서 `npm run check` (`check:no-ci`, `typecheck`, `lint`, `test`, `build`). API 서버는 Cloud Run(`couplecalender`, 서울)에 배포합니다. 배포 절차와 필요한 권한은 `README.md`의 "Cloud Run 배포"를 따릅니다. 루트 `Dockerfile`을 바꾸면 이미지가 달라지므로 로컬에서 `docker build`로 확인한 뒤 배포합니다. 운영 배포는 소유자 확인 뒤에만 합니다.
- **11 (스킬)**: 화면이 있으므로 UI 작업에는 hallmark(새 화면), Impeccable, unslop이 해당합니다. 인증·RLS·API 라우트 작업에는 cloudflare/security-audit-skill. `.agents/skills/`(gstack, superpowers)는 Antigravity용입니다.
- **12**: `.github/workflows/`는 없습니다. 만들지 않습니다(`check:no-ci` 및 `pre-push` 훅으로 차단).
