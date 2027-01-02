# 코드 품질 점검 보고서 (`docs/code-quality-audit.md`)

> Claude Code 전달용 점검 문서입니다. 본 보고서는 **톰 롱(Tom Long), 『좋은 코드, 나쁜 코드 (Good Code, Bad Code)』 1~11장 및 부록 B** 기준으로 저장소 본체 코드 전체를 정적·동적 점검한 결과를 정리합니다.

---

## 1. 문서 메타데이터 및 점검 기준선

- **작성일**: `2027-01-02`
- **대상 저장소**: `couple_calendar` (우리사이)
- **점검 브랜치 / 커밋**: `dldnwls07/calendar-unslop` (`617a025`)
- **점검 범위**: `.worktrees/` 및 `node_modules/` 제외 본체 전체 (`domain/`, `application/`, `infrastructure/`, `app/`, `components/`, `hooks/`, `mobile/src/`, `supabase/`, `tests/`, `mobile/tests/`)
- **평가 기준**: 『좋은 코드, 나쁜 코드 (Good Code, Bad Code)』 Part I (1~4장), Part II (5~9장), Part III (10~11장), Appendix B (널 안전성과 옵셔널)

### 기준선 실행 결과

| 검사 | 결과 | 비고 |
|---|---|---|
| `npm run typecheck` | **통과** | 웹(`tsc --noEmit`) + 모바일(`mobile` `tsc --noEmit`) 모두 EXIT 0. 단 로컬에 `.worktrees/course-survey`, `.worktrees/iphone` 잔존(규칙상 정리 대상) |
| `npm run lint` | **오류 0 / 경고 1** | `app/dashboard/page.tsx:122` `@next/next/no-img-element` 경고 1건 |
| `npm test` | **통과 (167/167)** | Vitest 20파일 116건 + Mobile Jest 8파일 51건. 단 `tests/unit/social-sign-in.test.ts` 실행 중 `stderr`에 `fetch failed / bad port` 로그 누출 |

### Claude Code 작업 시 준수할 프로젝트 규칙 (`AGENTS.md`)

- **모바일 우선**: 기능·디자인·문서는 `mobile/` 기준. 웹 화면(`app/` 페이지, `components/`)은 요청이 있을 때만 수정(`app/api/`는 모바일이 쓰는 서버이므로 계속 관리).
- **의존 방향**: `app · components · mobile · hooks → application → domain ← infrastructure`.
- **구조적 강제 (`eslint.config.mjs`)**: `max-lines: 600`, `@typescript-eslint/no-explicit-any: error`, 계층별 `no-restricted-imports`, 모바일 `Touchable` 강제(`Pressable`/`Touchable*`/`Button` 직접 import 금지).
- **CI 금지**: `.github/workflows/` 생성 금지(`npm run check` / `.githooks/pre-push` 차단).
- **운영 DB 주의**: `supabase/schema.sql`이나 Edge Function을 운영 Supabase에 적용·배포하는 작업은 사용자 확인 없이 실행 금지.
- **워크트리/브랜치**: 프로젝트 규칙상 `git worktree add .worktrees/<name> -b <branch>`에서 작업하고, `npm run check` 통과 후 PR/머지, 종료 시 로컬·원격 브랜치 및 워크트리 정리.

---

## 2. 종합 판정 및 장별 요약 성적표

> **종합 판정**: **"뼈대는 상위권, 계약·오류·상태·테스트 경계에는 실제 버그로 이어지는 구조적 약점 존재."**

### 유지해야 할 핵심 강점

- **ESLint 기반 계층 경계 강제**: `eslint.config.mjs:30-167`로 `domain/`, `application/`, `hooks/`, `mobile/`의 import 방향과 `Touchable` 사용, `any` 금지, 600줄 상한을 구조적으로 강제.
- **실제 Postgres 기반 RLS·마이그레이션 검증**: `tests/db/testDb.ts:27-68` (PGlite), `tests/db/rls.test.ts:32-58` (`schema.sql` 멱등 실행 및 Realtime 등록), `tests/db/recurring-schedules.test.ts:47-51` (`migrations/` ↔ `schema.sql` 일치 검증).
- **높은 품질의 "왜(Why)" 주석**: `domain/shared/timeZone.ts:1-4,55`, `mobile/src/secureSessionStorage.ts:20,29-31,41`, `mobile/src/ui/Sheet.tsx:48,76,138,152,165`, `infrastructure/supabase/repositories/SupabaseScheduleRepository.ts:118-120`, `infrastructure/supabase/client.ts:25-35` 등 플랫폼 제약과 설계 의도를 간결하게 기록.
- **보안·정합성 가드레일**: `supabase/functions/zapier-webhook/index.ts:4-33,58-60` (SHA-256 constant-time 비교, SSRF allowlist, `SHARED` 필터), `domain/couple/entities/Couple.ts:24-39` (CSPRNG rejection sampling), `domain/shared/url.ts:6-20` (`http:`/`https:` allowlist), `infrastructure/ai/datePlannerHarness.ts:336-393` (`runCriticCopyOnly` 검증 장소 불변성), `infrastructure/supabase/repositories/SupabaseWishlistRepository.ts:63-83` (CAS 3회 재시도), `application/schedule/usecases/DatePlannerUseCase.ts:37-42` (fail-safe 공개 일정 필터).
- **모바일 디자인 시스템·접근성 자동 검증**: `mobile/src/ui/theme.ts:1-214`, `mobile/tests/spec.test.tsx:22-66` (WCAG 4.5:1 대비, 48pt 최소 터치 영역).

### 장별 요약 성적표

| 장 | 주제 | 평가 | 핵심 진단 |
|---|---|---|---|
| **1장** | 코드 품질 목표·중복 방지 | **양호** | 웹·모바일 공용 훅 분리는 우수하나, 날짜 포맷·라벨·검증 상수·API 보일러플레이트 중복 누적 |
| **2장** | 추상화 계층 | **양호** | 도메인/유스케이스 경계 강제는 탄탄하나, 1줄 패스스루 유스케이스와 528줄 God 모듈이 공존 |
| **3장** | 코드 계약·체크·어서션 | **보통** | 주석("세부 조항")에만 의존하는 계약이 많고, 반복 일정 수정/전개 및 DB 트리거에 불변식 구멍 존재 |
| **4장** | 오류 처리 | **미흡** | `Result<T>`가 판별 유니온이 아니고, 일시적 네트워크 오류 시 세션 초기화·오류 은폐·raw DB 에러 유출 다수 |
| **5장** | 가독성 높은 코드 | **양호** | "왜" 주석과 600줄 제한은 모범적이나, 6중 삼항·매직 넘버·오해를 부르는 명칭(`pioneerUrl`, `-pgvec-v3`) 잔존 |
| **6장** | 예측 가능한 코드 | **미흡** | 코스 추천 날짜 덮어쓰기 실제 버그, 초기 마운트 2~3중 중복 조회, `HIDDEN` 일정 타입 뭉개기 |
| **7장** | 오용하기 어려운 코드 | **미흡** | 전 계층 `readonly` 부재, 6종 시간 표현 혼재·가짜 UTC `Date`, 종일 일정 부분 수정 시 정합성 깨짐 |
| **8장** | 모듈화 | **보통** | UseCase DI는 깔끔하나 6개 Supabase 저장소·14개 훅이 전역 싱글톤 직접 import + 31키 폼 객체 전달 |
| **9장** | 재사용성·일반화 | **보통** | 전역 가변 상태 5종, 낮은 층위의 하드코딩 기본값(`'서울'`/`'로맨틱'`), 불필요한 매개변수 |
| **10~11장** | 단위 테스트 원칙·실제 | **미흡** | PGlite·순수 도메인 테스트는 우수하나, `*ForTesting` 백도어 3개·테스트 격리 버그·핵심 보안/폼 모듈 테스트 0건 |

---

## 3. 우선순위별 실행 백로그 (Claude Code 작업 체크리스트)

> **처리 결과 (2027-01-02)**: 아래 항목을 모두 검토해 처리했습니다. 제안과 다르게 한 것은 다음과 같습니다. 본문의 파일·줄 번호는 점검 당시 기준입니다.
>
> - **이미 해결됨(PR #32)**: P0-1, `mock-` 필터, '서울'·'로맨틱' 기본값, 추천 하네스 분리, 채팅 API. 웹 화면 항목은 PR #33에서 웹 화면이 삭제되어 해당 없음.
> - **`Result<T>`**: `ok` 필드나 오류 클래스 없이 `{ data, error }` 판별 유니온으로 바꿈.
> - **실시간 첫 연결 때 다시 읽기**: 유지함. 없애면 첫 조회와 구독 사이의 변경을 놓침.
> - **반복 일정 예외 행 검사**: 추가할 때만 검사함.
> - **하지 않음**: `UUID` 브랜딩, 훅 의존성 주입, 장소 검색의 환경 변수·`fetch` 주입.
> - **운영 적용**: 마이그레이션 2개는 2027-01-02에 적용함. Edge Function도 같은 날 배포했고, 비밀값과 Database Webhook 설정이 남음. `TODO.md` Phase 20 참고.

### P0 — 실제 버그 · 데이터 정합성 · 크래시 · 성능 결함

- [x] **`P0-1`** (Ch 6.3, 7.5) **데이트 코스 추천 시트 날짜 덮어쓰기 버그**
  - **위치**: `mobile/src/features/DateCourseSheet.tsx:90-102`, `hooks/useDateCourse.ts:22-24`, `mobile/src/app/(tabs)/_layout.tsx:28`
  - **현상/원인**: `DateCourseSheet`가 `(tabs)/_layout.tsx`에 상시 마운트된 상태에서 내부 `DatePick`이 `useCalendar()`를 `initialDate` 없이 호출(오늘로 초기화)하고, `useEffect(() => setLocalDate(selected))`로 `editedDate`를 즉시 덮어씁니다. 캘린더에서 미래 날짜를 선택해 `openPlannerModal(targetDate)`을 호출해도 `editedDate ?? planner.targetDate`가 오늘로 고정되고, 닫았다 다시 열면 화면 달력과 실제 제출 날짜가 어긋납니다.
  - **권장 수정**: `planner.targetDate`를 단일 진실 원천으로 통합(또는 `DatePick`이 시트 오픈 시 `course.parsedDate`를 초기값으로 받거나 `targetDate`를 controlled prop으로 사용).
  - **검증 방법**: 미래 날짜로 `openModal` → 시트 오픈 시 달력/버튼/제출 값이 동일 날짜인지 검증하는 컴포넌트/훅 테스트 추가.

- [x] **`P0-2`** (Ch 4.2.4, 6.5) **일시적 네트워크/DB 오류 시 강제 로그아웃 및 오류 은폐**
  - **위치**: `hooks/useSessionActions.ts:13-16,34-36`, `hooks/useSessionHydration.ts:23-28,39-55`
  - **현상/원인**: `refreshSessionStores`가 `error !== null`(프로필/커플 DB 일시 장애 등)을 `status: 'unauthenticated'`로 뭉개고, `useSessionHydration`이 이를 받아 `clearSessionStores()`로 세션을 비우며 오류를 화면에 전혀 알리지 않습니다. `onAuthStateChange` 구독 오류도 빈 `catch {}`로 삼킵니다.
  - **권장 수정**: `SessionRefresh`에 `{ status: 'error'; error: string }` 분기를 추가하고, 일시 오류 시 스토어를 초기화하지 않은 채 오류/재시도 상태를 노출하도록 변경.
  - **검증 방법**: `hydrateSession`이 `{ data: null, error: 'network error' }`를 반환할 때 세션 스토어가 유지되고 에러가 전달되는 단위 테스트 추가.

- [x] **`P0-3`** (Ch 3.4, 7.5) **`updateOccurrence` 불변식 구멍 및 DB 트리거 조건 누락**
  - **위치**: `application/schedule/usecases/ScheduleUseCase.ts:38-62`, `supabase/schema.sql:284-289`, `supabase/migrations/20261229100000_recurring_schedules.sql`
  - **현상/원인**:
    1. `updateOccurrence`의 `if (occurrence.recurringScheduleId)` 분기(`L43-45`)가 `changes`를 그대로 `update()`에 넘겨 `scheduleType`/`creatorId`/`recurringScheduleId`/`originalDate`/`coupleId`/`recurrenceRule` 보호가 누락됨.
    2. `else` 분기(`L46-62`)에 `isOccurrence(occurrence)` 검증이 없어 비반복 일정 호출 시 깨진 예외 행(`originalDate: undefined`) 생성, `...changes`가 `coupleId`/`recurrenceRule` 덮어쓰기 가능.
    3. `schema.sql:284-289` `inherit_recurring_schedule` 트리거가 `WHERE id = NEW.recurring_schedule_id AND recurring_schedule_id IS NULL`만 확인하고 `AND recurrence_rule IS NOT NULL`을 누락.
  - **권장 수정**: `updateOccurrence`에 `isOccurrence` 사전조건 및 보호 필드 덮어쓰기(또는 전용 patch 타입) 적용. DB 트리거 수정 시 `schema.sql`과 `migrations/` 동시 반영(**운영 DB 적용은 사용자 확인 필수**).
  - **검증 방법**: `tests/unit/schedule-occurrence.test.ts`에 보호 필드 변조 시도·비반복 일정 거부 케이스 추가, `tests/db/recurring-schedules.test.ts`에 비반복 부모 첨부 차단 케이스 추가.

- [x] **`P0-4`** (Ch 7.4, 7.5) **종일 일정 부분 수정 시 `start_date`/`end_date` 불일치**
  - **위치**: `infrastructure/supabase/repositories/SupabaseScheduleRepository.ts:41-64,75-76`
  - **현상/원인**: `toRow()`가 `data.isAllDay !== undefined`일 때만 `start_date`/`end_date`를 기록합니다. 종일 일정의 `startDatetime`/`endDatetime`만 `update()`하면 DB의 `start_date`/`end_date`가 이전 값으로 남아 재조회 시 `dayOrInstant()`가 이전 값을 우선 반환(수정 무효화). 반대로 `isAllDay: true`만 넘기면 `start_date: null, end_date: null`로 기록.
  - **권장 수정**: 부분 수정 시 날짜 변경 계약을 명시(종일 여부+시각 쌍 필수 또는 Repository/DB 트리거에서 일관성 보강)하고 `format(new Date(instant), ...)`의 `Invalid Date` 예외를 `Result.error`로 변환.
  - **검증 방법**: `tests/unit/schedule-repository.test.ts`에 종일 일정 부분 수정(날짜만/플래그만) 케이스 추가.

- [x] **`P0-5`** (Ch 3.4, 7.6) **반복 일정 전개 무한 루프·잘못된 `UNTIL`·종료 경계 불일치**
  - **위치**: `domain/schedule/utils/recurrence.ts:19-29,83-86,116`, `domain/schedule/utils/scheduleDate.ts:25`, `application/schedule/usecases/DatePlannerUseCase.ts:71`
  - **현상/원인**:
    1. `expandSeries`의 `for (let n = ...; ; n++)`에 `range.start`/`range.end` 유효성(`!Number.isNaN`) 및 `rule.interval >= 1` 가드가 없어 `Invalid Date` 시 무한 루프.
    2. `parseRecurrenceRule`의 `UNTIL=(\d{4})(\d{2})(\d{2})`가 `20260231` 같은 불가능한 날짜 통과(그리고 `formatRecurrenceRule`은 `interval`/`until` 검증 없음).
    3. `expandSchedules` L116의 `new Date(endDatetime) >= range.start`가 `scheduleDate.ts:25`의 exclusive-end 규칙과 불일치 → `DatePlannerUseCase.ts:71`이 중복 재필터링 수행.
  - **권장 수정**: 유효성 가드 추가, `UNTIL`을 `parseLocalDateString`으로 검증, L116을 `>`로 통일(필요 시 `DatePlannerUseCase.ts:71` 중복 필터 정리).
  - **검증 방법**: `tests/unit/recurrence.test.ts`에 `Invalid Date`, `UNTIL=20260231`, 자정 종료 경계 테스트 추가.

- [x] **`P0-6`** (Ch 4.2.4, 7.4) **파트너 조회 오류 은폐 및 `us.tsx` `parseISO` 크래시 위험**
  - **위치**: `application/user/usecases/SessionBootstrapUseCase.ts:127`, `mobile/src/app/(tabs)/us.tsx:94,102,127,160-165`
  - **현상/원인**:
    1. `SessionBootstrapUseCase.ts:127`이 파트너 `findById`의 `error`를 무시해 DB/RLS 실패 시 조용히 `partner: null` 성공 반환.
    2. `us.tsx:102,127`이 유효성 검증 없이 `format(parseISO(connectionDate))`, `formatDistanceToNowStrict(parseISO(partner.statusUpdatedAt))` 호출 → 비정상 문자열 시 `RangeError`로 화면 크래시. 또한 `TodayCard`/`DaysTogetherCard`는 자정 경과 갱신이 없음.
  - **권장 수정**: 파트너 조회 `error`를 명시 처리(에러 반환 또는 UI 경고 상태 구분). `parseLocalDateString`/`isValid`로 안전 파싱하고 자정 갱신(`followToday` 패턴) 연결.
  - **검증 방법**: `SessionBootstrapUseCase` 파트너 조회 에러 테스트 및 `us.tsx` 비정상 날짜 렌더링 테스트 추가.

- [x] **`P0-7`** (Ch 4.2, 4.6) **훅 비동기 예외 · 로딩 영구 잠금 · stale 응답 덮어쓰기**
  - **위치**:
    - `hooks/useAnniversaries.ts:25-29,46-75` (`add`에 `try/finally` 없어 예외 시 `saving` 영구 `true`, `remove`에 `try/catch` 및 중복 클릭 가드 없음, `load` `.catch()` 없음)
    - `hooks/useAssistantChat.ts:36-44` (`try/finally`만 있고 `catch` 없어 unhandled rejection + 에러 말풍선 누락)
    - `hooks/useSchedules.ts:26-41` (`load()`에 `try/catch` 없어 예외 시 `isLoaded` 영구 `false`, 에러 시 이전 기간 `schedules` 잔존)
    - `hooks/useScheduleForm.ts:122-125` (`getSeries` `.then()`에 `.catch()`·stale 가드 없음, `loadError === null` 시 `"...: null"` 출력)
    - `hooks/useDatePlannerStore.ts:40-55` (진행 중 요청 취소/generation 체크 없어 `clear()`/재호출 시 옛 응답 덮어쓰기, `console.error` 직접 출력)
    - `hooks/useWishlist.ts:30-39` (`.catch()` 없음) 및 `mobile/src/app/(tabs)/wishlist.tsx:56` (`isLoaded ? undefined : retry`로 초기 로드 후 재조회 실패 시 재시도 버튼 숨김)
  - **권장 수정**: 모든 비동기 액션에 `try/catch/finally` + generation/active 가드 통일, `useSchedules`/`useWishlist` 재시도 UX 복원.
  - **검증 방법**: 각 훅에서 Repository가 reject할 때 로딩 상태 해제·에러 메시지 노출·unhandled rejection 부재 검증.

- [x] **`P0-8`** (Ch 6.3) **초기 마운트 시 2~3중 중복 네트워크 조회**
  - **위치**: `infrastructure/supabase/SupabaseRealtimeClient.ts:76-78`, `hooks/useCoupleTableSync.ts:29`, `mobile/src/app/(tabs)/wishlist.tsx:31`, `mobile/src/app/(tabs)/index.tsx:37`
  - **현상/원인**: `SupabaseRealtimeClient`가 재연결뿐 아니라 **최초 `SUBSCRIBED`**에서도 `onSubscribed()`를 호출하여, `useSchedules`/`useWishlist`의 마운트 조회 직후 동일 조회가 1회 더 실행됨. 위시리스트는 `wishlist.tsx:31`의 `useFocusEffect`까지 겹쳐 최초 진입 시 **3회 연속 조회**, 기념일은 `index.tsx:37`과 겹쳐 2회 조회.
  - **권장 수정**: `hasSubscribedOnce` 플래그 등으로 최초 구독과 재연결(`CHANNEL_ERROR`/`TIMED_OUT` 이후 재구독)을 구분해 재연결 때만 `onSubscribed()` 호출. `useFocusEffect`는 최초 마운트를 건너뛰고 재진입 시에만 reload하도록 조정.
  - **검증 방법**: `tests/unit/realtime-and-auth-lifecycle.test.ts`에 최초 `SUBSCRIBED` 미호출 / 재구독 시 호출 검증 추가.

- [x] **`P0-9`** (Ch 4.2, 7.4) **서버 API 시간 훼손 · 타임아웃 누락 · 잘못된 HTTP 상태 코드**
  - **위치**:
    - `app/api/date-planner/route.ts:102-139` (종일 일정이 `"00:00~00:00"`으로, 자정 넘김 일정이 `"18:00~14:00"`으로 잘려 LLM에 전달; `'mock-'` 접두사 필터 잔존; snake/camel 이중 필드 허용; `rawSchedules` 런타임 검증 없이 무음 폐기)
    - `infrastructure/http/ApiClient.ts:21,30-42` (아웃바운드 `fetch` 타임아웃 부재; `response.json().catch(() => ({}))`가 non-JSON 200을 빈 성공으로 위장; JSON `null` 바디 시 `TypeError`)
    - `infrastructure/api/authGuard.ts:11-16,54,60-65,86-103` (서버 env 누락·Supabase 장애를 503/500이 아닌 `401`로 응답; `checkRateLimit`이 `limit <= 0`일 때 첫 요청 허용)
    - `infrastructure/ai/geminiClient.ts:75,81-82` (`remainingMs <= 0`일 때도 폴백 호출 시도; `502` 등 모델 자체 장애 시 폴백 미작동)
    - `supabase/functions/zapier-webhook/index.ts:35,54-62` (`POST` 메서드 검증 누락, 잘못된 JSON을 400이 아닌 500으로 응답, 종일 일정에 `start_date` 대신 `start_datetime` 전송)
  - **권장 수정**: 종일/야간 일정 시간 슬롯 표현 개선, `ApiClient`에 `AbortController` 타임아웃 및 JSON 파싱/객체 검증 추가, `authGuard` 오류 상태 코드 분리(`401` vs `503`), `remainingMs <= 0` 가드 추가.
  - **검증 방법**: `tests/api/date-planner.test.ts`, `tests/unit/api-client.test.ts`, `tests/unit/gemini-client.test.ts`에 각 경계 케이스 추가.

- [x] **`P0-10`** (Ch 6.5, 6.6) **상태/열거형 오분류 · Realtime 채널 충돌 · `unsavedFullName` 잔류**
  - **위치**:
    - `domain/schedule/utils/attendee.ts:13` (`userId === undefined`일 때 `'PARTNER'` 반환)
    - `hooks/useScheduleForm.ts:62,95,198`, `hooks/scheduleLabels.ts:44`, `mobile/src/features/AgendaDay.tsx:97` (`scheduleType !== 'SHARED'` 분기로 `'HIDDEN'`을 `'PRIVATE'`로 뭉개고 수정 시 덮어씀)
    - `infrastructure/supabase/SupabaseRealtimeClient.ts:34,72` (`subscribeToPartnerProfile`에 `channelKey` 없어 다중 구독 시 채널 충돌; `DELETE` 핸들러가 `old`가 `null`일 때 예외)
    - `infrastructure/supabase/repositories/SupabaseAuthRepository.ts:53,78,105` (`unsavedFullName`을 `signUp`/`signInWithProvider`에서 초기화하지 않아 이전 계정 메타데이터 혼입 가능)
    - `infrastructure/places/placeValidator.ts:149,209,261` (미검증 원본 검색 결과에도 `verified: true` 반환; 한쪽만 성공하면 다른 쪽 429 한도 초과가 숨겨짐)
  - **권장 수정**: 철저한 `switch` + `never` 검사 적용, `subscribeToPartnerProfile`에 `channelKey` 부여 및 `old?.id` 가드, `unsavedFullName` 초기화 지점 통일, `verified` 판정은 매칭 성공 시점에만 부여.
  - **검증 방법**: 각 모듈 단위 테스트 추가(특히 `'HIDDEN'` 보존, `userId === undefined`, 다중 채널 구독/해제).

---

### P1 — 아키텍처 · 오류 계약 · 타입 안전성 · DI · 중복 제거 (Ch 1~9)

- [x] **`P1-1`** (Ch 4.3.5, 8.7, 부록 B) **`Result<T>` 판별 유니온 전환 및 raw DB 에러 번역**
  - **위치**: `domain/shared/types.ts:20-23`, 6개 `infrastructure/supabase/repositories/Supabase*.ts` (`error.message` 직접 반환)
  - **현상/원인**: `{ data: T | null; error: string | null }` 구조가 `{ data: null, error: null }`(void 성공/미인증/미발견 혼용)과 `{ data: T, error: string }` 같은 불가능한 상태를 허용합니다. 6개 Supabase 저장소는 영문 PostgREST/RLS/트리거 에러 원문을 그대로 UI 토스트로 노출합니다.
  - **권장 수정**: `Result<T>`를 `{ ok: true; data: T } | { ok: false; error: DomainError }` 형태로 단계적 전환하고, Repository 계층에 에러 코드→사용자 안전 메시지 매퍼를 도입(`client.ts:14` 미설정 예외도 `Result.error`로 포착).
  - **검증 방법**: `npm run check` 통과 및 Repository 오류 매핑 단위 테스트 추가.

- [x] **`P1-2`** (Ch 7.1~7.4) **불변성(`readonly`) · 브랜디드 타입 · 패치 타입 · 판별 세션**
  - **위치**: `domain/` 및 `application/` 31개 파일 전체(`readonly` 0건), `domain/shared/localDate.ts:39` (`HALF_HOUR_OPTIONS: string[]`), `domain/shared/timeZone.ts:36-58`, `domain/schedule/repositories/IScheduleRepository.ts:16`, `application/user/usecases/SessionBootstrapUseCase.ts:12-19`, `domain/shared/types.ts:6`
  - **현상/원인**:
    - 전역 상수 `HALF_HOUR_OPTIONS`와 엔티티·DTO 배열이 모두 가변 상태.
    - `toWallClock()`이 반환하는 가짜 UTC 벽시계 `Date`가 일반 `Date` 타입과 동일해 혼용을 컴파일러가 못 잡음.
    - `UUID = string`이 unbranded여서 ID 간 오용 가능, `Partial<Schedule>`이 `id`/`coupleId`/`creatorId` 변조 허용, `HydratedSession`이 `{ status: 'authenticated', user: null }` 허용.
  - **권장 수정**: `readonly` / `ReadonlyArray` 도입, `WallClockDate` 브랜디드 타입(또는 전용 struct) 도입, `ScheduleUpdate` 패치 타입 분리, `HydratedSession` 판별 유니온화.
  - **검증 방법**: `npm run typecheck` 및 기존 테스트 통과 확인.

- [x] **`P1-3`** (Ch 8.1, 9.2, 11.2, 11.6) **DI 도입으로 전역 가변 상태 5종 및 `*ForTesting` 백도어 제거**
  - **위치**: `infrastructure/supabase/repositories/Supabase*.ts`, `infrastructure/supabase/SupabaseRealtimeClient.ts`, `infrastructure/config/runtime.ts:16-30`, `infrastructure/supabase/client.ts:8`, `infrastructure/api/authGuard.ts:31-35,73-78`, `infrastructure/ai/geminiClient.ts:20-24`, `infrastructure/ai/datePlannerHarness.ts`, `infrastructure/di/usecases.ts`, 14개 훅(`hooks/*.ts`)
  - **현상/원인**: Repository/Realtime이 전역 `supabaseBrowser`를 직접 import하고, 14개 훅이 싱글톤 `usecases`를 직접 import하며, 서버 모듈이 `process.env`/`fetch`/전역 쿨다운에 강결합되어 프로덕션에 `*ForTesting` 3개가 노출됨. `configureRuntime()`은 초기화 후 늦게 호출돼도 경고 없이 무시되며, `getRuntimeConfig()`는 가변 객체를 그대로 반환.
  - **권장 수정**: Repository/Realtime 생성자에 선택적 `SupabaseClient` 주입, `authGuard`/`geminiClient`/`placeValidator`/`datePlannerHarness`를 옵션/팩토리 DI로 전환해 `*ForTesting` 3개 제거. `runtime.ts`는 `Object.freeze` 반환 및 클라이언트 생성 후 `configureRuntime()` 호출 시 경고/리셋 처리. `hooks/`는 점진적으로 Context 또는 기본값 있는 인자 DI 검토.
  - **검증 방법**: `*ForTesting` grep 결과 0건, 전역 몽키패치 테스트 제거 후 `npm run check` 통과.

- [x] **`P1-4`** (Ch 2.2, 8.4) **저응집 훅 · God 모듈 분할 및 Zustand 구독 최적화**
  - **위치**: `hooks/useWishlist.ts` (144줄), `hooks/useAnniversaries.ts` (97줄), `hooks/useScheduleForm.ts` (267줄, 31개 반환 키), `mobile/src/app/_layout.tsx:43` (selector 없는 `useAuthStore()`), `infrastructure/ai/datePlannerHarness.ts` (528줄), `mobile/src/ui/primitives.tsx` (527줄)
  - **현상/원인**:
    - `useWishlist`/`useAnniversaries`가 목록 조회와 입력 폼 상태를 합쳐, 기념일 제목 타이핑 한 글자마다 `CalendarScreen`/`MonthGrid` 전체 리렌더.
    - `_layout.tsx:43`을 비롯해 `useDateCourse.ts:16`, `useSessionSync.ts:57`, `PlannerBanner.tsx:8-9`, `ChatBotModal.tsx:13`, `calendar/page.tsx:38`, `wishlist/page.tsx:14`가 전체 스토어 구독.
    - `datePlannerHarness.ts`와 `primitives.tsx`가 600줄 상한 직전.
  - **권장 수정**: 목록 훅/폼 훅 분리, `useScheduleForm` 역할 분리 및 하위 컴포넌트에 필요한 슬라이스만 전달, Zustand selector 적용, `datePlannerHarness.ts`(프롬프트/검증/루프)와 `primitives.tsx`(Typography/Buttons/Chips/Inputs 등) 분할.
  - **검증 방법**: `npm run check` 통과 및 각 분할 파일 300줄 이하 확인.

- [x] **`P1-5`** (Ch 1.2.4, 2.3, 5.1, 7.6) **중복 제거 · 계층 월권 해소 · 린트 경고 · 잔존 워크트리 정리**
  - **위치**:
    - `domain/shared/localDate.ts` ↔ 12곳의 `format(..., 'yyyy-MM-dd')` (`useAnniversaries.ts:53`, `useDateCourse.ts:24`, `useDatePlannerStore.ts:32`, `useScheduleForm.ts:173`, `RecurrenceFields.tsx:11`, `DatePickerField.tsx:27-29`, `DateCourseSheet.tsx:100`, `index.tsx:161,174`, `us.tsx:231`, `ScheduleFormModal.tsx:103`, `calendar/page.tsx:281`, `dashboard/page.tsx:194`)
    - `hooks/scheduleLabels.ts:35` ↔ `mobile/src/ui/theme.ts:56-81` (`ownerColors`와 `ownerMeta.*.dot`/라벨 이중 정의)
    - `mobile/src/features/ScheduleSheet.tsx:21-26` ↔ `components/ScheduleRepeatFields.tsx:12-15` / `ScheduleFormModal.tsx:231-237`
    - `hooks/useCoupleConnect.ts:84` (`inviteCode.length === 6` → `InviteCode.isValid(inviteCode)` 미사용)
    - `mobile/src/app/(tabs)/wishlist.tsx:20` (필터에 `'ETC'` 누락 — 저장은 가능한데 필터 불가) 및 `app/wishlist/page.tsx:190`
    - `mobile/src/app/_layout.tsx:16`, `mobile/src/app/login.tsx:6`, `app/auth/callback/page.tsx:6` (UI에서 `infrastructure/` 직접 참조)
    - `mobile/src/features/RecurrenceFields.tsx:55` (기본 반복 종료일 `+3개월` 비즈니스 규칙을 도메인/훅으로 이동)
    - `application/schedule/usecases/DatePlannerUseCase.ts:15-33` (`DateCourse`/`DateCourseItem`을 `domain/`으로 이동) 및 `AuthUseCase.ts`/`WishlistUseCase.ts`/`ChatUseCase.ts` 패스스루 vs `useScheduleForm.ts` 검증 규칙 하향 이동
    - `app/dashboard/page.tsx:122` (`@next/next/no-img-element` 경고)
    - `.worktrees/course-survey`, `.worktrees/iphone` (병합 여부 확인 후 정리 — 사용자 확인 권장)
  - **권장 수정**: `formatLocalDate()` 추가, 중복 상수/라벨 단일화, ESLint에서 `mobile/src/app/**`의 `@/infrastructure/di/*`·`@/infrastructure/config/*` 직접 참조 제한 검토.
  - **검증 방법**: `npm run lint` 경고 0건, `npm run check` 통과.

- [x] **`P1-6`** (Ch 3.3, 5.1~5.7, 9.3) **DB 제약 보강 · 오해 유발 명칭 및 가독성 개선**
  - **위치**:
    - `supabase/schema.sql:63,65,76-77,87,97` (`schedule_type`, `wishlists.category`, `messages.message_type`, `end_datetime > start_datetime`, `invite_code` 테이블 `CHECK` 및 `is_all_day`/`is_recurring`/`agreed_by` `NOT NULL` 보강 — **운영 DB 반영은 사용자 확인 필수**)
    - `infrastructure/ai/datePlannerHarness.ts:230-231,519` (`runPlanner` 파싱 실패 시 `'서울'`/`'로맨틱'` 무음 폴백 제거; `engine` 문자열의 `-pgvec-v3` 오명칭 및 폴백 모델 오표기 수정)
    - `infrastructure/ai/geminiClient.ts:6-13,19,100,112` (저수준 클라이언트에서 `NO_EMOJI_RULE` 제품 정책 분리, `jsonMode: true` 시 `stripEmoji` 오동작 방지, `// ponytail:` 주석 정리)
    - `domain/wishlist/entities/WishItem.ts:10` (`pioneerUrl` 명칭 개선 검토), `mobile/src/ui/DatePickerField.tsx:27` (`formatIsoDate` → `formatLocalDate`), `app/wishlist/page.tsx:17` (`getEmoji` → 아이콘 반환 명칭)
    - `mobile/src/features/MonthGrid.tsx:43-45,107-117` (6중 삼항 함수화, `!items` 암묵 모드 전환을 명시적 prop/분리 컴포넌트로 개선)
    - `mobile/src/ui/theme.ts:183-213` (`type()` 5개 위치 인자를 옵션 객체로 전환)
    - `hooks/useNicknameSetup.ts:24` (`SessionBootstrapUseCase`의 구체적 검증 오류 메시지 보존)
    - `hooks/useAuthForm.ts:20`, `hooks/useCoupleConnect.ts:8` (모바일이 빈 no-op `() => {}`을 넘기게 하는 필수 콜백 선택적화)
    - `infrastructure/places/placeValidator.ts:101-218` (네이버/카카오 공통 fetch/timeout/429 헬퍼 추출) 및 `app/api/{chat,date-planner}/route.ts` 공통 요청 가드 추출
  - **검증 방법**: `npm run check` 통과, `tests/db/recurring-schedules.test.ts` 및 API 테스트 통과.

---

### P2 — 단위 테스트 신뢰성 · 격리 · 커버리지 보강 (Ch 10~11)

- [x] **`P2-1`** (Ch 11.4) **테스트 설정 및 격리/허위 통과 버그 즉시 수정**
  - **위치**:
    - `vitest.config.mts`: `restoreMocks: true`, `unstubGlobals: true`, `unstubEnvs: true` 추가
    - `mobile/package.json:47-60`: Jest 설정에 `clearMocks: true`, `restoreMocks: true` 추가, `testMatch`에 `*.test.ts` 허용
    - `mobile/tests/aiScreen.test.tsx:14-30`: `it.each` 반복 간 `chatUseCase.getAIResponse` mock 미초기화(2회차가 1회차 호출 기록으로 허위 통과 가능) 및 `useAuthStore` 미초기화 수정
    - `tests/unit/schedule-repository.test.ts:4-29`: 모듈 레벨 가변 `row`가 테스트 간 누적됨(`beforeEach` 리셋 필요) + `afterEach`에서 `process.env.TZ = undefined` 대입 시 문자열 `"undefined"`로 변환되는 버그(`delete process.env.TZ`로 수정)
    - `tests/unit/usecases.test.ts:118-134`: `runtime.ts` import 시점 env 캐시에 의존해 셸에 `NEXT_PUBLIC_SUPABASE_URL`이 있으면 실패하는 문제 수정
    - `tests/unit/gemini-client.test.ts:97-108`, `mobile/tests/feedback.test.tsx:74-81,104-112`, `tests/unit/session-and-ui-helpers.test.ts:281-298`: 테스트 말미 인라인 cleanup을 `afterEach`로 이동
    - `tests/unit/social-sign-in.test.ts`: `stderr`에 출력되는 `fetch failed / bad port` 원인(stub 누락) 제거
  - **검증 방법**: `TZ` 및 `NEXT_PUBLIC_SUPABASE_URL`이 설정된 셸에서도 `npm test` 통과, 테스트 순서 랜덤화 시에도 통과.

- [x] **`P2-2`** (Ch 10.3) **테스트 0건 핵심 모듈 테스트 추가 (우선순위 순)**
  1. `mobile/src/secureSessionStorage.ts` (AES 암복호화, Keychain 병렬 로드 mutex, 실패 후 재시도, 손상 blob 자동 삭제)
  2. `hooks/useScheduleForm.ts` (267줄 — 반복 범위/공개 범위/소유권/유효성/stale 시리즈 응답)
  3. `application/couple/usecases/AnniversaryUseCase.ts` (제목 trim/100자, 날짜 검증)
  4. `infrastructure/supabase/repositories/SupabaseWishlistRepository.ts` (CAS 3회 재시도, 동시 변경 충돌, 배열 포맷)
  5. `infrastructure/supabase/repositories/SupabaseUserRepository.ts` (`ensureProfile` 동시 생성 경쟁 재시도)
  6. `infrastructure/supabase/repositories/SupabaseScheduleRepository.ts` (`findByRange` `.or(...)` 필터, `update`, `delete` 본인 체크)
  7. `infrastructure/places/placeValidator.ts` (`searchKakao`, `deduplicatePlaceResults`, `verifySinglePlace` 부분 장애/429)
  8. `hooks/useDateCourse.ts` (부분 저장 재시도, `targetDate` 동기화)
  9. `hooks/useAnniversaries.ts` / `hooks/useWishlist.ts`
  10. `mobile/src/app/+native-intent.ts` (Android OAuth 딥링크 필터)

- [x] **`P2-3`** (Ch 10.2, 10.4, 11.3, 11.5) **초대형 테스트 분할 · 어서션 강화 · Mock/Fake 정합성**
  - **위치**:
    - `tests/db/rls.test.ts:87-220` (134줄), `222-408` (187줄): 단일 동작 단위 `it()`으로 분할하고, `tests/db/rls.test.ts`(48회) + `tests/db/recurring-schedules.test.ts`(12회)의 `expect(res.ok).toBe(true/false)`를 `toMatchObject({ ok: true })` / 구체적 에러 메시지 매칭으로 교체(실패 원인 Postgres 에러 즉시 노출, SQL 문법 오류 오탐 방지).
    - `tests/api/date-planner.test.ts:48-487`: `globalThis.fetch` 11회 덮어쓰기 및 한국어 프롬프트 부분문자열(`'전략 Planner'`, `'데이트 코스 마스터'`, `'검증 전문가'`) 분기를 `P1-3` DI 도입 후 스텁/페이크로 전환. 혼재된 `it()` (`L104-158`, `L429-445`, `L447-467`) 분할.
    - `mobile/tests/calendarToday.test.tsx:20`, `chipRow.test.tsx:34-41,62-63`, `feedback.test.tsx:16-20`, `realtime-and-auth-lifecycle.test.ts:95,105`: 약한 `toBeTruthy()`/`toBe(true)` 및 과도한 내부 구현 결합(JSON gradient 문자열 검사 등) 개선.
    - `infrastructure/mock/repositories/Mock*.ts`: 실제 DB 동작과 일치하도록 보강(아래 부록 표 참고).
    - `infrastructure/api/authGuard.ts` 등 테스트 전용 export 정리: `isDismissDrag`, `stripEmoji`, `readOAuthCode`, `resolveRouteRedirect`, `isNameMatch`, `extractJSON` 등은 `P1-3` 리팩토링 및 공개 API 테스트 전환 시 함께 재검토.

---

## 4. 장별 상세 진단 (1~11장 + 부록 B)

### Part I. 이론 (1~4장)

- **1장 (코드 품질·중복 금지)**: 공용 훅 분리(`hooks/`)는 좋으나, `format(..., 'yyyy-MM-dd')` 12곳+, 참석자 라벨/색상(`scheduleLabels.ts:35` vs `theme.ts:56-81`), 편집/삭제 범위 문구(웹 vs 모바일), `WEEKDAYS`, 검증 상수(`100`, `6`), `AbortController`/429/JSON 검증 보일러플레이트가 중복됨.
- **2장 (추상화 계층)**: 의존 방향은 예외 없이 준수. 다만 `AuthUseCase.ts:15-53`(9/9), `WishlistUseCase.ts:11-31`(4/4), `ChatUseCase.ts:7-17`(1/1)은 1줄 위임 계층인 반면 `datePlannerHarness.ts`(528줄)·`primitives.tsx`(527줄)는 비대하고, `DateCourse` 타입(`DatePlannerUseCase.ts:15-33`) 위치·`RecurrenceFields.tsx:55` 비즈니스 규칙·UI의 `infrastructure/` 직접 참조가 경계를 흐림.
- **3장 (코드 계약·체크·어서션)**: 주석("세부 조항")에만 의존하는 계약이 많음(`Schedule.ts:20-37` 관계 불변식, `runtime.ts:23` 초기화 순서, `schema.sql:65,76,97` 열거형). `ICoupleRepository.findById` vs `IUserRepository.findById`의 `{ data: null, error: null }` 의미 모순, `ScheduleUseCase.updateOccurrence` 불변식 누락, `recurrence.ts:83` 무한 루프, `authGuard.ts:86` `limit <= 0` 버그 확인.
- **4장 (오류 처리 + 부록 B)**: 비판별 `Result<T>`와 한글 문자열 오류로 복구 분기 불가. 일시적 오류를 로그아웃으로 처리(`useSessionHydration.ts:24-27`), 파트너 조회 에러 무시(`SessionBootstrapUseCase.ts:127`), `ApiClient.ts:30` non-JSON 200 성공 위장, 훅 `try/catch/finally` 누락, 6개 Supabase 저장소의 raw DB 에러 유출, `dashboard/page.tsx:122` 린트 경고 방치.

### Part II. 실전 (5~9장)

- **5장 (가독성)**: "왜" 주석은 최상급. 단 `pioneerUrl`, `-pgvec-v3`, `formatIsoDate`, `getEmoji`, `// ponytail:` 등 오해 유발 명칭과 `MonthGrid.tsx:107-117` 6중 삼항, `dashboard/page.tsx` JSX IIFE, `theme.ts:183` 5위치 인자(`type()`), boolean 플래그 인자(`toStoredAttendee`, `toStoredRange`, `setAgreement`), 매직 넘버(`6000`, `0.5`/`0.7`, `48`/`216`)가 가독성을 저하시킴. 또한 `domain/` 일부 파일에 한국어 인라인 주석이 혼재(`Message.ts:7`, `WishItem.ts:10,12`).
- **6장 (예측 가능성)**: `DatePick`의 `targetDate` 덮어쓰기 버그, 초기 마운트 2~3중 중복 페치, `getScheduleDaySpan`/`getUpcomingMilestone`의 매직/NaN 반환, `date-planner/route.ts:103`의 `'mock-'` 필터, `placeValidator.ts:149,209`의 미검증 결과 `verified: true`, `BottomNav.tsx:10-19`의 무시되는 `_props`, `attendee.ts:13`의 `undefined` 오분류, `ScheduleType` `'HIDDEN'` 붕괴.
- **7장 (오용 방지)**: `domain/`·`application/` 전체 `readonly` 0건, 6종 시간 표현 혼재와 가짜 UTC `Date`, 종일 일정 부분 수정 불일치, `us.tsx` `parseISO` 크래시 위험, `scheduleDate.ts:25` vs `recurrence.ts:116` exclusive/inclusive 종료 불일치, `useCoupleConnect.ts:84` `InviteCode.isValid()` 미사용, `wishlist.tsx:20` `'ETC'` 필터 누락, `useAuthStore.isAuthenticated`/`useDatePlannerStore.isVerified` 파생 상태 중복 저장.
- **8장 (모듈화)**: UseCase DI는 깔끔하나 Repository/Realtime/Hooks 계층에서 DI가 끊어짐. `useScheduleForm`(267줄·31키), `useWishlist`/`useAnniversaries`(조회+폼 결합), selector 없는 Zustand 구독, `IApiClient`의 HTTP 경로/봉투 누출, `IAuthRepository`의 `userMetadata`/`setAutoRefresh` 누출, `DatePlannerUseCase.ts:24`의 `'naver' | 'kakao'` 벤더 누출.
- **9장 (재사용성·일반화)**: 전역 가변 상태 5종, `runPlanner`의 `'서울'`/`'로맨틱'` 하드코딩 폴백, `geminiClient.ts`의 한국어 `NO_EMOJI_RULE` 내장, `placeValidator.ts:65`의 한국어 주소 토큰 가정, `WishlistUseCase.toggleAgree`의 불필요한 `currentAgreed` 전체 배열 인자, `MonthGrid`의 `!items` 암묵 모드 전환.

### Part III. 단위 테스트 (10~11장)

- **10장 (원칙)**: PGlite·순수 도메인·접근성 스펙 테스트는 우수. 단 `date-planner.test.ts`의 프롬프트 부분문자열 분기, `chipRow.test.tsx:62-63` JSON 직렬화 검사, `Mock*Repository`의 실제 DB와의 괴리, 핵심 모듈(보안/폼/CAS/카카오 검증) 커버리지 공백이 치명적.
- **11장 (실제)**: `*ForTesting` 백도어 3개 및 테스트 전용 export 다수, `aiScreen.test.tsx`/`schedule-repository.test.ts`/`usecases.test.ts`의 격리 결함, `rls.test.ts`의 134줄·187줄 초대형 테스트, 60회 `expect(res.ok).toBe(...)`의 실패 원인 은폐, `vitest`/`jest` 자동 mock 정리 미설정.

---

## 5. 부록: 핵심 참조 표

### A. 전역 가변 상태 인벤토리

| 파일 | 전역 가변 상태 | 문제 / 테스트 백도어 |
|---|---|---|
| `infrastructure/config/runtime.ts:16-30` | `let runtimeConfig` (비동결 반환) | 늦은 `configureRuntime()` 호출이 캐시된 Supabase 클라이언트와 불일치 |
| `infrastructure/supabase/client.ts:8-23` | `let browserClientInstance` | 최초 접근 시 영구 메모이즈(리셋 불가) |
| `infrastructure/ai/geminiClient.ts:20-24` | `let primaryUnavailableUntil` | 프로세스 로컬 쿨다운 → `resetGeminiFallbackForTesting()` 노출 |
| `infrastructure/api/authGuard.ts:31-35,73-78` | `let activeVerifier`, `const rateBuckets` | `setTokenVerifierForTesting()`, `resetRateLimiterForTesting()` 노출; 서버리스 인스턴스 간 레이트리밋 미공유 |
| `infrastructure/di/usecases.ts:22-45` | 모듈 싱글톤(팩토리 없음) | `SupabaseAuthRepository.unsavedFullName`(`L53`)이 전역 가변 상태로 동작 |

### B. Mock vs Real 저장소 괴리 표

| Mock 저장소 | 실제 Supabase / DB 대비 주요 괴리 |
|---|---|
| `MockScheduleRepository.ts` | `findByRange`(`L17-22`)가 `range.start`를 완전히 무시, 정렬 없음, `dayOrInstant` 종일 처리 없음, 불변 컬럼 보호/트리거 없음, 삭제 오류 문구 불일치 |
| `MockCoupleRepository.ts` | `matchPartner`(`L40-44`)가 no-op(7일 만료·본인 매칭·중복 매칭·대문자 정규화 미검증, `partner2Id` 미저장); `create`가 `partner2Id` 유지(Supabase는 무시); `updateTheme` 미발견 시 에러(Supabase는 무음 성공) |
| `MockWishlistRepository.ts` | `MockCoupleRepository`와 불일치하는 기본 `coupleId`, 정렬 없음(`created_at DESC` 누락), `agreedBy` 제자리 변이 가능, 미발견 오류 문구 불일치 |
| `MockAuthRepository.ts` | `getSession()`이 `userMetadata` 누락, `onAuthStateChange` 미발행, `signInWithIdToken`이 `fullName` 무시, 매직 패스워드 `'error'`(`L16`) |
| (누락) | `MockAnniversaryRepository`, `MockUserRepository` 없음 |

### C. 테스트 커버리지 공백 맵

| 계층 | 잘 검증됨 | 부분 검증 | 테스트 0건 (고위험 강조) |
|---|---|---|---|
| **Domain** | `anniversary.ts`, `recurrence.ts`, `scheduleDate.ts`, `localDate.ts`, `url.ts` | `Couple.ts`(`InviteCode`), `attendee.ts`, `timeZone.ts`, `agreement.ts` | `canRepeat`, `isOccurrence` 직접 테스트 없음 |
| **Application** | `SessionBootstrapUseCase`, `ScheduleUseCase`(예외 수정/취소) | `WishlistUseCase`, `AuthUseCase`, `CoupleUseCase`, `DatePlannerUseCase`, `ChatUseCase` | **`AnniversaryUseCase`** |
| **API Routes** | `date-planner/route.ts`(기본 인증·제한·400/422/429/503) | `chat/route.ts`, `date-planner/route.ts`(tz/mock 필터/비정상 JSON) | — |
| **Infrastructure** | `SupabaseRealtimeClient`, `geminiClient.ts`, `schema.sql`/migrations | `ApiClient.ts`, `placeValidator.ts`(`searchNaver`만), `SupabaseAuthRepository`, `SupabaseScheduleRepository`(종일 create만), `authGuard.ts`, `datePlannerHarness.ts` | **`SupabaseWishlistRepository`(CAS)**, **`SupabaseUserRepository`(경쟁 재시도)**, `SupabaseCoupleRepository`, `SupabaseAnniversaryRepository`, `placeValidator.ts`(`searchKakao`/`verifySinglePlace`) |
| **Hooks** | `monthLayout.ts`, `scheduleLabels.ts` | `useSessionSync`, `useCalendar`, `useAuthForm`, `useSessionActions`, `useDatePlannerStore`, `wishCategories` | **`useScheduleForm`**, **`useWishlist`**, **`useDateCourse`**, `useCoupleConnect`, `useAnniversaries`, `useSchedules`, `useAssistantChat`, `useNicknameSetup`, `useRealtimeSync`, `useCoupleTableSync`, `useSessionHydration`, `recurrenceLabels` |
| **Mobile (`mobile/src/`)** | `ChipRow`, `Toast`, `theme`(대비/터치), `CalendarViewSheet`, `TabBar`, `ai.tsx` | `primitives.tsx`, `Sheet.tsx`(`isDismissDrag`만) | **`secureSessionStorage.ts`**, **`+native-intent.ts`**, `openLink.ts`, `bootstrap.ts`, `_layout.tsx`, `login.tsx`, `connect.tsx`, `nickname.tsx`, `(tabs)/index.tsx`, `(tabs)/us.tsx`, `(tabs)/wishlist.tsx`, `ScheduleSheet`, `DateCourseSheet`, `ScheduleRangeFields`, `AgendaDay`, `MonthGrid`, `MonthBars`, `SocialSignIn`, `WishSheet`, `RecurrenceFields`, `AnniversaryFields`, `DatePickerField` 등 |

---

## 6. Claude Code 권장 실행 순서

1. **워크트리 준비**: `git worktree add .worktrees/code-quality-fixes -b fix/code-quality-audit` (기존 `.worktrees/course-survey`, `.worktrees/iphone` 처리 방침은 사용자 확인).
2. **Step 1 — 테스트 안전망 정비 (`P2-1`)**: `vitest.config.mts`, `mobile/package.json` 설정 및 격리 버그 수정으로 이후 리팩토링 회귀 방지 기준선 확보.
3. **Step 2 — 실제 버그 수정 (`P0-1` ~ `P0-10`)**: 각 항목을 원자적 커밋으로 수정하고 해당 회귀 테스트를 함께 추가. (`P0-3` DB 트리거 수정 시 운영 DB 반영 전 반드시 사용자 승인.)
4. **Step 3 — 핵심 무테스트 보안/비즈니스 모듈 테스트 (`P2-2` 우선순위 1~7)**: `secureSessionStorage.ts`, `useScheduleForm.ts`, `AnniversaryUseCase.ts`, `SupabaseWishlistRepository`, `placeValidator.ts` 등 테스트 먼저 보강.
5. **Step 4 — 구조 개선 (`P1-1` ~ `P1-6`)**: 영향 범위가 큰 `P1-1`(`Result<T>` 판별 유니온)과 `P1-3`(DI 전환 + `*ForTesting` 제거)은 별도 커밋/PR로 분리하는 것을 권장. `P1-6`의 DB `CHECK`/`NOT NULL` 마이그레이션은 기존 운영 데이터 검증 후 사용자 승인 필수.
6. **Step 5 — 테스트 정리 (`P2-3`) & 전체 검증**: `rls.test.ts` 분할·매처 교체, `date-planner.test.ts` DI 스텁 전환 후 `npm run check` 통과 확인 및 `TODO.md` 업데이트.
