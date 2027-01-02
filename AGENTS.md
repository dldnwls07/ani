# couple_calendar (우리사이) — 커플 라이프 매니지먼트 앱

커플 연결(초대 코드), 공유 캘린더, 위시리스트, 질문에 답해 받는 AI 데이트 코스 추천을 목표로 하는 앱입니다. Next.js 웹앱(API 서버)과 Expo 모바일 앱(`mobile/`)이 한 저장소에 있습니다.

**작업 대상은 모바일 앱입니다(2027-01-01 결정).** 기능, 디자인, 문서는 `mobile/`을 기준으로 합니다. 웹 화면(`app/`의 페이지, `components/`)은 요청이 있을 때만 고치거나 추가합니다. `app/api/`는 앱이 쓰는 서버이므로 계속 관리합니다.

스택: Next.js 16 App Router, React 18, TypeScript(strict), Tailwind 3, zustand, Supabase(Auth·Postgres·RLS·Realtime·Edge Function), `@google/genai`(`gemini-3.8-flash`), 네이버·카카오 장소 검색. 모바일은 Expo SDK 58, React Native, Expo Router(의존성은 `mobile/package.json`에 따로 둠).

## 구조와 의존 방향

| 폴더 | 내용 |
|---|---|
| `domain/` | 엔티티, 값 객체, 저장소 인터페이스, `shared/types.ts`(`Result<T>`). 바깥 계층을 import하지 않음 |
| `application/` | 유스케이스. `domain`에만 의존해야 함 |
| `infrastructure/` | `supabase/client.ts`, Supabase 저장소 구현, `di/usecases.ts`(조립 루트), `mock/`(단위 테스트용) |
| `app/`, `components/`, `hooks/` | 화면, API 라우트(`app/api/{date-planner,places}`), zustand 스토어 |
| `mobile/` | Expo 앱. `src/app`(라우트), `src/features`, `src/ui`(디자인 토큰·공통 요소), `src/bootstrap.ts`(런타임 설정). 공용 코드는 `@/`로 가져옴 |
| `assets/social/` | 웹·모바일 공용 로그인 제공사 로고(공식 파일). 다시 그리거나 색을 바꾸지 않음 |
| `supabase/` | `schema.sql`(전체 스키마: 테이블·RLS·`match_couple`), `migrations/`(기존 DB에 적용할 변경. `schema.sql`에도 똑같이 넣고 테스트가 확인), Deno Edge Function (`tsc` 검사 제외) |
| `tests/`, `mobile/tests/` | Vitest 자동 테스트, 모바일 화면 부품 테스트(Jest, React Native Testing Library) |

지켜야 할 방향: `app·components·mobile·hooks → application → domain ← infrastructure`.

경계 강제:
- `app/`, `components/`, `hooks/`, `mobile/`에서 `@/infrastructure/supabase/*`나 `@supabase/*`를 직접 import하지 않습니다(`eslint.config.mjs`로 차단). 인증 상태 구독·자동 갱신은 `AuthUseCase`, 실시간 구독은 `domain/shared/ports/IRealtimeClient.ts`(`infrastructure/di/usecases.ts` 주입)를 통합니다.

모바일과 함께 쓰는 코드:
- 화면 로직은 `hooks/`에 두고 웹과 모바일이 같이 씁니다. `hooks/`에서는 `next`, `react-native`를 import하지 않습니다(웹 전용 `useSessionSync.ts`만 예외).
- `mobile/`에서는 `infrastructure/{ai,api,places}`를 import하지 않습니다. 서버 기능은 `IApiClient`로 HTTP 호출합니다. 두 규칙 모두 ESLint가 막습니다.
- 환경별 값(Supabase 키, API 주소, OAuth 복귀 주소)은 `infrastructure/config/runtime.ts`의 `configureRuntime`으로 넣습니다.

## 명령

| 명령 | 설명 |
|---|---|
| `npm ci && npm ci --prefix mobile` | 의존성 설치 (웹, 모바일) |
| `npm --prefix mobile run ios` | Expo 앱 실행 (`android`, `web`도 있음) |
| `npm run typecheck` | TypeScript 타입 검사 (웹 + 모바일, `tsc --noEmit`) |
| `npm run lint` | ESLint 검사 (`next/core-web-vitals`, 계층 import 규칙, `max-lines` 600) |
| `npm test` | Vitest 테스트와 모바일 Jest 테스트 실행 (`npm --prefix mobile test`) |
| `npm run build` | Next.js 프로덕션 빌드 |
| `npm run check` | `.github/workflows` 부재 확인 + `typecheck` + `lint` + `test` + `build` 일괄 실행 |
| `git config core.hooksPath .githooks` | pre-push 훅 활성화 (푸시 전 `npm run check` 자동 실행) |
| `graphify update .` | 지식 그래프 갱신 (`schema.sql`은 `tree_sitter_sql`이 없어 그래프에서 빠짐) |

환경 변수(`.env.local`, `.env.local.example` 참고): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`(선택, 기본 `gemini-3.8-flash`, 막히면 `gemini-3.5-flash-lite`로 자동 전환), `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`, `KAKAO_REST_API_KEY`.
모바일(`mobile/.env.local`): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_BASE_URL`. 앱에 포함되는 값이므로 서버 키를 넣지 않습니다.
Edge Function: `ZAPIER_WEBHOOK_URL`, `SUPABASE_WEBHOOK_SECRET`.

## 도메인 규칙

- 데이터는 커플(`couple_id`) 단위로 격리합니다. 새 테이블에는 RLS를 켜고 정책을 같이 만듭니다.
- 커플은 `partner_1`, `partner_2` 두 명입니다. 초대 코드는 `[A-Z0-9]{6}`이고, 본인 코드나 이미 연결된 코드로는 매칭할 수 없습니다.
- 일정·위시리스트는 커플이 함께 보고 추가합니다. 일정 삭제는 만든 사람만 가능합니다.
- 반복 일정에서 바꾸거나 뺀 날은 `schedules`에 원래 반복을 가리키는 행으로 저장합니다. 커플과 공개 범위는 트리거가 원래 반복에 맞춥니다. 뺄 수 있는 사람은 반복을 만든 사람뿐입니다.
- AI와 자유롭게 대화하는 기능은 두지 않습니다(비용과 사실이 아닌 답 때문에 2027-01-02 결정). `messages` 테이블은 남아 있지만 앱이 쓰지 않습니다.
- 코스 추천은 계정당 하루 3번(한국 시간)이고 `consume_course_quota()`가 AI 호출 전에 셉니다. 추천 한 번에 모델 답은 최대 2번 받습니다(기본 모델이 막히면 예비 모델 호출이 한 번 더 생깁니다). 일정과 겹치는지, 장소가 있는지는 모델이 아닌 코드가 확인합니다.
- 추천 한 번에 코스를 최대 3개 보여 줍니다. 장소 하나를 AI에게 바꿔 달라는 요청은 추천 한 번에 3번(코스 3개 합산)이고 `consume_course_swap()`이 AI 호출 전에 셉니다. 식당·카페·볼거리 목록은 AI 없이 지도 검색 결과를 그대로 보여 줍니다.
- 네이버·카카오 검색 결과(장소 이름, 주소)는 AI에 보내지 않습니다(카카오 약관의 제3자 제공 제한). AI에는 AI가 직접 낸 이름(`proposedName`)만 다시 보냅니다.
- 일정에는 장소 이름만 저장합니다. 경로를 열 때 좌표를 다시 검색하고, 경로는 카카오맵 링크(`domain/course/utils/kakaoRoute.ts`)로 엽니다.
- 가격, 영업시간, 예약처럼 확인할 수 없는 내용은 추천에 쓰지 않습니다.
- 유스케이스는 실패를 예외 대신 `Result`의 `error`로 돌려줍니다. 호출부는 `error`를 확인하고 사용자에게 알립니다.
- 추천 장소는 네이버·카카오 검색으로 확인된 것만 "검증됨"으로 표시합니다. 다른 장소로 바꿔 놓고 검증됨으로 표시하지 않습니다.
- 네이버 API 약관상 검색 결과의 저장·캐시에는 제한이 있습니다. 저장 범위를 늘리기 전에 약관을 확인합니다.

## 코드 규칙

`.agents/GEMINI.md`, `.agents/rules/ai-team-standards.md`(Antigravity용)에서 이어받은 것입니다. 두 파일은 그대로 둡니다.

- 사용자와의 대화와 `PLAN.md`, `TODO.md` 등 문서는 한국어. 코드 주석, 변수명, 커밋 메시지는 영어.
- App Router만 사용, 스타일은 Tailwind 유틸리티 클래스만(인라인 스타일 금지), 아이콘은 lucide-react. 모바일은 `StyleSheet`와 `mobile/src/ui/theme.ts` 토큰, `mobile/src/ui/Icon.tsx`를 씁니다. 누를 수 있는 것은 `Pressable` 대신 `mobile/src/ui/Touchable.tsx`로 만듭니다(ESLint로 강제).
- 컴포넌트는 `PascalCase`, 함수는 `camelCase`. `any` 금지(`eslint.config.mjs`에서 `error`로 강제).
- 비밀키는 하드코딩하지 않습니다.
- 인증, 권한(RLS·RPC), 입력 검증, 외부 호출 API를 바꿀 때는 보안 점검을 거칩니다.
- 작업 전 `PLAN.md`, `TODO.md`를 읽고, 끝나면 `TODO.md`를 갱신합니다.

## 건드리면 안 되는 것

- 비밀값(`.env*`)을 커밋하지 않습니다. 저장소는 **공개**입니다.
- 운영 Supabase에 `schema.sql`이나 Edge Function을 적용·배포하는 일은 사용자 확인 없이 하지 않습니다.
- `.agents/skills/`는 들여온 외부 스킬입니다. 앱 작업에서 수정하지 않습니다.
- `node_modules/`를 커밋하지 않습니다.

## 알려진 문제

- 주요 점검 항목(빌드, RLS 재귀·권한, 가짜 사용자, 추천 API 보호·실패 처리, SDK·의존성, 죽은 코드, README)은 모두 해결되었습니다.
- 남은 기능 확장 범위(영업 여부 확인, 다이어리, 하단 네비게이션 메뉴 연결, 커플 연결 해제)는 `README.md`의 "아직 구현되지 않은 범위"를 참고하세요.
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

- **1·9 (워크트리)**: `git worktree add .worktrees/<이름> -b <브랜치>`. `.agents/GEMINI.md`의 `main/dev/feature/*` 전략보다 위 규칙을 따릅니다(`dev` 브랜치는 없음). `tsconfig.json`이 `**/*.ts`를 포함하므로, 워크트리가 남아 있으면 원래 체크아웃의 `tsc`가 그 코드까지 검사합니다.
- **2 (클린 아키텍처)**: 계층은 위 "구조와 의존 방향". 새 코드는 `domain` 인터페이스를 통해 주입합니다. `/lib`, `@/lib/supabaseClient.ts`는 없고 Supabase 클라이언트는 `infrastructure/supabase/client.ts`입니다.
- **3 (중복)**: 장소 검색 로직은 한 곳으로 모읍니다.
- **4 (600줄)**: 600줄 초과 파일 금지(`eslint.config.mjs`의 `max-lines`로 강제).
- **5**: `.agents/GEMINI.md`의 "전체 재작성은 범위 밖으로 표시하고 멈춘다"가 작업 범위와 부딪히면 사용자에게 묻습니다.
- **6 (강제 수단)**:
  - `.githooks/pre-push`(`git config core.hooksPath .githooks`): `npm run check` 실행 및 `.github/workflows/` 부재 확인
  - `eslint.config.mjs`: `eslint-config-next/core-web-vitals`, `eslint-config-next/typescript`, 계층 import 제한(`no-restricted-imports`), `@typescript-eslint/no-explicit-any`, `max-lines` 600
  - `vitest` 기반 자동 테스트(`tests/`), 모바일 Jest 테스트(`mobile/tests/`)
- **8 (전체 CI)**: 로컬에서 `npm run check` (`check:no-ci`, `typecheck`, `lint`, `test`, `build`). 배포 설정 파일은 저장소에 없고 GitHub 배포 기록도 0건이므로, 배포가 설정되기 전에는 배포 단계를 건너뜁니다.
- **11 (스킬)**: 화면이 있으므로 UI 작업에는 hallmark(새 화면), Impeccable, unslop이 해당합니다. 인증·RLS·API 라우트 작업에는 cloudflare/security-audit-skill. `.agents/skills/`(gstack, superpowers)는 Antigravity용입니다.
- **12**: `.github/workflows/`는 없습니다. 만들지 않습니다(`check:no-ci` 및 `pre-push` 훅으로 차단).
