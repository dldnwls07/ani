# ani (URI) — 커플 라이프 매니지먼트 웹앱

커플 연결(초대 코드), 공유 캘린더, 위시리스트, AI 채팅, AI 데이트 코스 추천을 목표로 하는 Next.js 앱입니다.
**현재 `main`은 빌드되지 않습니다** (아래 "알려진 문제").

스택: Next.js 14.1 App Router, React 18, TypeScript(strict), Tailwind 3, zustand, Supabase(Auth·Postgres·RLS·Realtime·Edge Function), Gemini, 네이버·카카오 장소 검색.

## 구조와 의존 방향

| 폴더 | 내용 |
|---|---|
| `domain/` | 엔티티, 값 객체, 저장소 인터페이스, `shared/types.ts`(`Result<T>`). 바깥 계층을 import하지 않음 |
| `application/` | 유스케이스. `domain`에만 의존해야 함 |
| `infrastructure/` | `supabase/client.ts`, Supabase 저장소 구현, `mock/`(쓰이지 않음) |
| `app/`, `components/`, `hooks/` | 화면, API 라우트(`app/api/{chat,date-planner,place-search}`), zustand 스토어 |
| `supabase/` | `schema.sql`(테이블·RLS·`match_couple`), Deno Edge Function (`tsc` 검사 제외) |

지켜야 할 방향: `app·components·hooks → application → domain ← infrastructure`.

현재 어긋난 곳(따라 하지 말 것):
- `application`의 `Auth/Couple/Schedule` 유스케이스가 Supabase 구현체를 직접 생성하고, `Chat/DatePlanner` 유스케이스는 `supabaseBrowser`를 직접 호출합니다.
- `IAuthRepository` 인터페이스가 `domain`이 아니라 `infrastructure`에 정의돼 있습니다.
- `app/`의 `calendar`, `dashboard`, `login`, `onboarding`과 `hooks/useRealtimeSync.ts`가 `supabaseBrowser`를 직접 씁니다.
- `WishlistUseCase.ts`에는 유스케이스 대신 Supabase 커플 저장소 코드가 들어 있습니다.

## 명령

| 명령 | 2026-12-27 실행 결과 (Node 26.8.2, npm 11.19.1) |
|---|---|
| `npm ci` | 성공 |
| `npx tsc --noEmit` | 실패, 오류 11건 |
| `npm run build` | 실패, `Can't resolve '../client'` |
| `npm run lint` | ESLint 설정이 없어 설정 질문만 뜨고 **종료 코드 0** (아무것도 검사하지 않음) |
| `graphify update .` | 성공, LLM 불필요 (`schema.sql`은 `tree_sitter_sql`이 없어 그래프에서 빠짐) |
| `npm run dev`, `npm start` | 실행하지 않음 |
| 테스트 | 테스트 코드와 `test` 스크립트가 없음 |

환경 변수(`.env.local`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`(선택), `GEMINI_API_KEY`, `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`, `KAKAO_REST_API_KEY`.
Edge Function: `ZAPIER_WEBHOOK_URL`, `SUPABASE_WEBHOOK_SECRET`. `.env.local.example`에는 앞의 두 개만 있습니다.

## 도메인 규칙

- 데이터는 커플(`couple_id`) 단위로 격리합니다. 새 테이블에는 RLS를 켜고 정책을 같이 만듭니다.
- 커플은 `partner_1`, `partner_2` 두 명입니다. 초대 코드는 `[A-Z0-9]{6}`이고, 본인 코드나 이미 연결된 코드로는 매칭할 수 없습니다.
- 일정·위시리스트는 커플이 함께 보고 추가합니다. 일정 삭제는 만든 사람만 가능합니다.
- `messages.sender_id`가 NULL이면 AI 메시지입니다.
- 유스케이스는 실패를 예외 대신 `Result`의 `error`로 돌려줍니다. 호출부는 `error`를 확인하고 사용자에게 알립니다.
- 추천 장소는 네이버·카카오 검색으로 확인된 것만 "검증됨"으로 표시합니다. 다른 장소로 바꿔 놓고 검증됨으로 표시하지 않습니다.
- 네이버 API 약관상 검색 결과의 저장·캐시에는 제한이 있습니다. 저장 범위를 늘리기 전에 약관을 확인합니다.

## 코드 규칙

`.agents/GEMINI.md`, `.agents/rules/ai-team-standards.md`(Antigravity용)에서 이어받은 것입니다. 두 파일은 그대로 둡니다.

- 사용자와의 대화와 `PLAN.md`, `TODO.md` 등 문서는 한국어. 코드 주석, 변수명, 커밋 메시지는 영어.
- App Router만 사용, 스타일은 Tailwind 유틸리티 클래스만(인라인 스타일 금지), 아이콘은 lucide-react.
- 컴포넌트는 `PascalCase`, 함수는 `camelCase`. `any` 금지(현재 남아 있으니 늘리지 말 것).
- 비밀키는 하드코딩하지 않습니다.
- 인증, 권한(RLS·RPC), 입력 검증, 외부 호출 API를 바꿀 때는 보안 점검을 거칩니다.
- 작업 전 `PLAN.md`, `TODO.md`를 읽고, 끝나면 `TODO.md`를 갱신합니다.

## 건드리면 안 되는 것

- 비밀값(`.env*`)을 커밋하지 않습니다. 저장소는 **공개**입니다.
- 운영 Supabase에 `schema.sql`이나 Edge Function을 적용·배포하는 일은 사용자 확인 없이 하지 않습니다.
- `.agents/skills/`는 들여온 외부 스킬입니다. 앱 작업에서 수정하지 않습니다.
- `node_modules/`를 커밋하지 않습니다(`push_error.txt`는 과거 100MB 초과 push 실패 기록).

## 알려진 문제 (커밋 `07b124a` 기준)

- 빌드 실패: `WishlistUseCase.ts`가 덮어써졌고 `AuthUseCase`에서 `signInWithGoogle`이 사라졌습니다. 직전 커밋 `f5d74ee`에서 되살릴 수 있습니다.
- `schema.sql`의 RLS 정책이 무한 재귀를 일으켜 주요 테이블 조회가 실패합니다.
- 로그인해도 `useAuthStore`, `useCoupleStore`의 고정된 개발용 커플이 쓰입니다.
- 추천이 실패해도 성공처럼 보이고, 저장 결과의 `error`를 확인하지 않는 화면이 있습니다.
- `gemini-2.5-flash`와 `@google/generative-ai`는 지원이 끝났습니다.
- `README.md`, 테스트, ESLint 설정이 없습니다. `DELIVERY_REPORT.md`의 "빌드 통과, `any` 제거"는 현재 코드와 다릅니다.
- 장소 검색·이름 비교 코드가 `date-planner`와 `place-search` 라우트에 중복되고, Zapier 함수가 두 벌입니다.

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
- **4 (600줄)**: 2026-12-27 현재 600줄 초과 파일은 없습니다. 근접: `app/calendar/page.tsx`(532), `app/api/date-planner/route.ts`(509).
- **5**: `.agents/GEMINI.md`의 "전체 재작성은 범위 밖으로 표시하고 멈춘다"가 작업 범위와 부딪히면 사용자에게 묻습니다.
- **6 (강제 수단)**: 지금은 git 훅, 테스트, 린트 설정이 하나도 없습니다. 필요한 것:
  - `.githooks/pre-push`(`git config core.hooksPath .githooks`): `tsc`, `build`, 린트, 테스트, `.github/workflows/` 부재 확인
  - `.eslintrc.json`: `next/core-web-vitals`, 계층 import 제한(`no-restricted-imports`), `no-explicit-any`(`@typescript-eslint` 플러그인), `max-lines` 600
  - 테스트 러너와 RLS 정책 테스트(본인·상대 허용, 제3자 거부), 추천 실패 경로 테스트
  - 중복 검사(예: jscpd), 비밀값 검사(예: gitleaks)
- **8 (전체 CI)**: 로컬에서 `npm ci && npx tsc --noEmit && npm run build`. 테스트와 린트를 추가하면 여기에 넣습니다. 배포 설정 파일은 저장소에 없고 GitHub 배포 기록도 0건이므로, 배포가 설정되기 전에는 배포 단계를 건너뜁니다.
- **11 (스킬)**: 화면이 있으므로 UI 작업에는 hallmark(새 화면), Impeccable, unslop이 해당합니다. 인증·RLS·API 라우트 작업에는 cloudflare/security-audit-skill. `.agents/skills/`(gstack, superpowers)는 Antigravity용입니다.
- **12**: `.github/workflows/`는 없습니다. 만들지 않습니다.
