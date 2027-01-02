# 프로젝트 진행 상황 (TODO.md)

## 📌 상시 핵심 태스크
- [ ] PLAN.md 및 TODO.md 최신화 유지
- [ ] Supabase RLS 보안 정책 준수

## 🚀 단계별 진행 현황

### Phase 1: 비즈니스 및 기술 기획 ✅ 완료
- [x] 실시간 시장 조사 및 경쟁사(Between, Sumone 등) 분석 완료 (@biz-strategist)
- [x] 타당성 평가(Feasibility) 및 비즈니스/수익 모델 설계 완료 (@biz-strategist)
- [x] 신사업 수준 초상세 마스터 플랜 작성 완료 (@biz-strategist)
- [x] 초상세 기술 스펙, 시스템 워크플로우 및 통합 아키텍처 명세 완료 (@prompt-planner)
- [x] 상세 User Flow, 와이어프레임 및 UI/UX 디자인 시스템 가이드 도출 (@ux-designer)

### Phase 2: 인프라 및 핵심 기능 구축 ✅ 완료
- [x] Supabase 프로젝트 생성 및 테이블 정의 (@be-dev)
- [x] API 키 관리 환경 변수(.env.local) - **Gemini 2.5 Flash 연동 완료** (@be-dev)
- [x] Row Level Security (RLS) 정책 적용 완료 (@be-dev)
- [x] 초대 코드 기반 커플 매칭 RPC(match_couple) 적용 완료 (@be-dev)
- [x] **AI 채팅 비서(couple_calendar Assistant) Gemini 연동 완료** (@agent-skill-dev)
- [x] **[고도화] Superpowers(obra/superpowers) 에이전트 방법론 통합 완료** (@prompt-planner)

### Phase 3: 도메인 고도화 및 데이터 연동 (완료 ✅)
- [x] DDD 아키텍처 전환 완료 (domain / application / infrastructure / app) (@fe-dev)
- [x] 대시보드 무한 로딩 해결 및 상태 관리 최적화 (@fe-dev)
- [x] **[핵심 1] 캘린더 일정 CRUD (등록/수정/삭제) 실전화** (@be-dev)
- [x] **[핵심 2] 위시리스트 저장고 기능 구현** (@fe-dev)
- [x] **[핵심 3] 데이트 플래너 AI 엔진 Gemini 2.5 Flash 탑재** (@agent-skill-dev)
- [x] **[고도화] 하네스 엔지니어링(Planner-Generator-Evaluator) 엔진 설계 및 구현** (@prompt-planner)
- [x] 캘린더 화면 AI 데이트 코스 추천 UI 연동 완료 (@fe-dev)
- [x] **[검증] 하네스 기반 고정밀 데이트 코스 테스트셋 및 루틴 구축** (@qa-tester)
- [x] 로그인/회원가입 및 온보딩 Flow 구현 (@fe-dev)
- [x] **[보완] Mock 데이터 환경 에러 가드 및 렌더링 이슈 해결** (@be-dev)

### Phase 3.5: 코드 고도화 및 UX 완성 (완료 ✅)
- [x] **[버그] D-Day 하드코딩 → connectionDate 기반 실제 계산** (@fe-dev)
- [x] **[버그] 캘린더 AI 추천이 존재하지 않는 Edge Function 호출 → /api/date-planner 연동** (@fe-dev)
- [x] **[UX] 공통 BottomNav 컴포넌트 분리 및 전 페이지 적용** (@fe-dev)
- [x] **[기능] DatePlannerModal '전체 일정 등록' 실제 구현** (@fe-dev)
- [x] **[경고] Next.js metadata viewport 분리 (Viewport export)** (@fe-dev)
- [x] **[아키텍처] Supabase 클라이언트 중복 제거 (lib → infrastructure 통합)** (@be-dev)
- [x] **[품질] TypeScript 타입 안전성 강화 (any 제거)** (@fe-dev)
- [x] **[기능] 기념일 자동 계산 (100일, 200일, 1주년 등)** (@fe-dev)
- [x] **[기능] 콕 찌르기 인터랙션 구현** (@fe-dev)
- [x] **[기능] 실시간 동기화(Realtime) 활성화** (@be-dev)
- [x] **[AI] 하네스 엔지니어링 Multi-Agent 루프 실제 구현** (@agent-skill-dev)
- [x] **[버그] 캘린더 페이지 하단 AI 버튼 BottomNav 겹침/가림 현상 해결 및 QA 검증 완료** (@fe-dev, @qa-tester)
- [x] **[UI/UX] 캘린더 상세 섹션 스크롤링 하단 여백 스페이서(h-40) 추가** (@fe-dev)

### Phase 4: 외부 연동 및 자동화 (완료 ✅)
- [x] 외부 알림 연동 및 자동화(Zapier/MCP) 설계 및 Edge Function 작성 (@automation-eng)

### Phase 5: 최종 테스트 및 배포 (완료 ✅)
- [x] 최종 QA 엣지 케이스 시나리오 도출 및 매트릭스 작성 완료 (@qa-tester)
- [x] Vercel 배포 설정 및 최종 결과 보고서 작성 완료 (@ops-manager)

### Phase 6: 아키텍처 표준화 및 Repository 패턴 도입 (완료 ✅)
- [x] 전 도메인 인프라 레이어 분리 (infrastructure/supabase/repositories) (@2번 터미널)
- [x] Auth 도메인 리팩토링 (IAuthRepository, SupabaseAuthRepository) (@2번 터미널)
- [x] Wishlist 도메인 리팩토링 (IWishlistRepository, SupabaseWishlistRepository) (@2번 터미널)
- [x] Couple 도메인 리팩토링 (ICoupleRepository, SupabaseCoupleRepository) (@2번 터미널)
- [x] **[Schedule] Repository 패턴 적용 및 profiles 테이블 오타 버그 수정** (@1번 터미널)
- [x] Mock 데이터 전략 표준화 (infrastructure/mock/repositories) (@2번 터미널)
- [x] 전 도메인 UseCase DI(의존성 주입) 최종 검증 및 통합 (@1, 2번 터미널)

### Phase 10: Git 저장소 동기화 및 품질 안정화 (완료 ✅)
- [x] 빌드 복구(`WishlistUseCase`/`AuthUseCase` 복원, `IAuthRepository` 도메인 이동, 타입 오류 해결, `.env.local.example` 보완, ESLint/Vitest/`npm run check`/pre-push 훅 구축, `AGENTS.md` 단일 원본 전환)
- [x] 저장소 리네임(`dldnwls07/ani` → `dldnwls07/couple_calendar`, `urisai` → `couple_calendar`)에 따른 패키지·메타데이터·문서·코드 식별자 정리
- [x] DB 권한 정책(RLS) 수정 및 PGlite 테스트 (`get_my_couple_id`, `couple_id`/멤버십 보호, `PRIVATE` 격리, `match_couple` 인증·만료 검증, Realtime 등록, 멱등성)
- [x] 가짜 사용자 제거 및 실제 세션 연결 (비로그인 차단, 프로필 자동 생성, 저장·삭제 실패 알림, 캘린더·위시리스트 버그 수정)
- [x] 추천 API 보호 및 정직한 실패 처리 (Bearer 인증, 입력 길이·호출 제한, 실제 타임아웃, 장소 바꿔치기 제거, Critic 장소 불변성, Zapier 웹훅 fail-closed, API 테스트)
- [x] 의존성/SDK 교체, 죽은 코드 정리, README 작성 (`@google/genai` + `gemini-3.8-flash`, Next.js 16 / ESLint 9 / Vitest 5 보안 패치, 미사용 라우트·함수·의존성 제거, 전역 `no-explicit-any: error`, `README.md` 작성)

### Phase 11: 모바일 앱(Expo) 전환 (진행 중)
- [x] 웹 화면 로직을 공용 훅으로 분리, 채팅·플래너 유스케이스를 `IApiClient`·저장소 인터페이스 주입으로 전환
- [x] `mobile/` Expo 앱 추가, 승인된 Stitch 디자인 8개 화면 적용
- [x] 서버 전용 코드 import 차단(ESLint), `npm run check`에 모바일 타입 검사 포함
- [x] 결함 수정: 자정을 넘긴 일정이 둘째 날에서 수정하면 옮겨지던 문제, 기념일 D-day가 시각에 따라 하루 어긋나던 문제, 로그인 오류가 영어로 표시되던 문제, 추천 코스를 담을 때 종료 시간이 무시되고 재시도하면 중복 등록되던 문제, 오전 9시 전 추천 기본 날짜가 전날로 잡히던 문제, 로그아웃이 실패해도 로그아웃된 것처럼 보이던 문제
- [x] 앱 로그인 세션 암호화 저장 (키는 Keychain/Keystore)
- [ ] 앱 식별자(`com.dldnwls07.couplecalendar`) 확정
- [x] 전용 앱 아이콘 적용: 카카오 개발자 콘솔에 등록한 것과 같은 달력·하트 마크 (iOS, Android 적응형·단색, 스플래시)
- [x] 실제 Supabase 프로젝트와 연결해 모바일 앱 확인 (iOS 시뮬레이터와 웹에서 테스트 사용자 두 명으로 로그인, 커플 연결, 일정, 위시, 채팅, Realtime 확인)
- [x] 실서버 QA 결함 수정: 상대가 지운 일정·위시가 바로 반영되지 않던 문제, 위시 동의가 서로 덮어써지던 문제, 달을 넘기면 선택한 날짜가 이전 달에 남아 일정이 엉뚱한 날에 추가되던 문제, 웹 아이콘 버튼에 이름이 없던 문제
- [x] 네이버·카카오 장소 검색 키로 실제 검색·이름 확인 동작 확인 (2027-01-02)
- [x] 결함 수정: 네이버 장소의 "네이버 지도" 링크가 가게 홈페이지로 열리던 문제, `&`가 든 네이버 가게 이름이 깨져 보이고 확인에 실패하던 문제, Gemini 과부하·한도 초과(503·429)가 일반 오류로 표시되던 문제
- [x] Gemini 과부하·한도 초과·시간 초과 때 `gemini-3.5-flash-lite`로 자동 전환 (5분 뒤 원래 모델 재시도)
- [x] 데이트 코스 추천 전체 과정을 실제 API로 확인 (2027-01-02, 대체 모델로 약 20초)
- [ ] 실제 iOS·Android 기기에서 확인
- [x] 앱 로그인에 카카오·Google·Apple 추가 (제공사 버튼 지침 적용, iPhone은 Apple 시스템 창, 첫 로그인 이름을 닉네임으로 사용), 웹 로그인의 깨진 Google 로고 수정
- [x] 소셜 가입 후 닉네임 직접 정하기 (웹·앱). 제공사 이름으로 이미 가입한 계정도 다음 접속 때 한 번 정함
- [x] 결함 수정: Supabase에서 꺼진 로그인 방식을 누르면 영어 오류 페이지가 열리던 문제
- [x] 카카오 로그인 콘솔 설정: 사용 설정, 닉네임·프로필 사진 동의항목, 리다이렉트 URI, Supabase 제공사 켜기 (2027-01-02)
- [x] 카카오 앱 비즈 앱 전환, 이메일 동의항목(선택 동의), 실제 카카오 로그인 확인 (2027-01-02)
- [x] 로그인과 회원가입을 한 화면으로 합치기 (웹에도 카카오 버튼 추가, 이메일 로그인과 회원가입 링크는 위, 소셜 버튼은 아래)
- [x] AI 답변에서 이모지 없애기 (지시문 + 코드에서 제거)
- [ ] 소유자: 이용약관·개인정보 처리방침 문안과 공개 주소 준비. 준비되면 첫 가입 때 동의 화면 추가
- [ ] 소유자: Apple 설정(보류 중) 후 실제 기기에서 세 로그인 확인

### Phase 12: 캘린더 강화 (진행 중)
- [x] 공개 문서로 용어·동작 비교, `docs/calendar-domain.md` 작성
- [x] 여러 날 일정, 주·목록 보기, 추가한 사람별 색, 나만 보기, 메모, 기념일 직접 추가(매년 반복)
- [x] 결함 수정: 자정에 끝난 일정이 다음 날에도 보이던 문제, 기념일이 1000일·10주년에서 끊기던 문제, 늦은 밤 기본 시간이 과거로 잡히던 문제
- [x] 나만 보기 일정의 제목·장소·메모를 AI 코스 추천과 Zapier 알림으로 보내지 않도록 수정
- [x] 종일 일정을 날짜로 저장, 반복 일정과 한 번만 수정·삭제, 누구의 일정인지 지정 (운영 DB에 백업 후 적용, 기존 행은 그대로)
- [x] 결함 수정: 앱의 입력 창이 가끔 48pt 아래에 멈춰 맨 아래 버튼이 잘리던 문제
- [ ] 소유자 결정: DB 변경(일정별 색, 기념일 실시간), 알림, 기기 달력 연동, 공휴일

### Phase 13: 버튼 반응과 진행 안내 (진행 중)
- [x] 앱·웹 전 화면 점검과 수정: 누름·사용 불가·처리 중·성공·실패 표시 통일 (`docs/ui-feedback-audit.md`)
- [x] 앱 컴포넌트 테스트 추가 (`mobile/tests/`), `Pressable` 직접 사용 차단
- [ ] 소유자 확인: 아이폰에 설치해 직접 눌러 보기

### Phase 14: 탭 이름과 디자인 규격 맞추기 (2027-01-02)
- [x] 하단 탭을 홈·캘린더·저장·AI로 바꾸고 화면 제목, 버튼, 안내 문구를 함께 변경
- [x] 결함 수정: 48보다 작던 터치 영역, 흐린 입력 안내 글자와 로그인 전환 링크, 기념일 삭제 버튼이 제목을 누르던 배치, 글자를 키우면 잘리던 날짜 칸과 시간 목록
- [x] 시트를 머리 부분에서 끌어내려 닫기
- [ ] 소유자 확인: 실기기에서 시트 끌기, 앱 아이콘, 스플래시
- [x] 가로 칩 줄(홈 상태, 위시리스트, AI 채팅): 칩이 더 있는 쪽에만 가장자리 페이드 (2027-01-02)

### Phase 15: 캘린더 화면 정리 (2027-01-02)
- [x] 일정 입력을 네 묶음(제목, 시간, 누구 일정, 장소·메모)으로 나누고 저장 버튼을 아래에 고정
- [x] 일정 추가 버튼을 하나로 합치고, 일정 줄 전체를 눌러 수정, 시작·종료 시간을 함께 표시
- [ ] 소유자 확인: 아이폰에서 일정 추가와 수정

### Phase 16: 구글·애플·삼성 캘린더 분석 적용 (2027-01-02)
- [x] 분석 결과를 프로젝트 스킬 `.claude/skills/calendar-design`으로 정리
- [x] 월 칸에 제목 막대(여러 날은 한 줄, 넘치면 +n), 오늘 원과 선택 테두리, 범례 제거, 일정 추가를 머리글로 이동, 일정 줄에서 카드 제거
- [ ] 소유자 확인: 실기기에서 월 보기
- [ ] 보고만 함(새 기능): 좌우로 밀어 달 넘기기, 날짜 지정 빠른 추가, 제목에서 시간 인식, 시간 눈금 일·주 보기, 검색, 다크 모드

### Phase 17: 캘린더 첫 화면과 AI 화면 (2027-01-02)
- [x] 앱을 열면 캘린더가 먼저 보이도록 탭 순서를 캘린더·우리·저장·AI로 변경, "홈"을 "우리"로 변경
- [x] 월·주·목록 전환 줄을 없애고 월 제목을 누르면 열리는 시트로 이동
- [x] AI 채팅을 시트에서 별도 탭 화면으로 변경
- [x] 앱으로 돌아왔을 때 날짜가 바뀌었으면 오늘로 이동하고 기념일을 다시 불러오기
- [ ] 소유자 확인: 실기기에서 첫 화면, 보기 전환
- [x] Figma에 반영: 탭 이름·순서와 하트 아이콘, 캘린더 보기 전환 시트

### Phase 18: AI 채팅을 없애고 질문형 코스 추천으로 (2027-01-02)
- [x] AI 채팅 화면·API 삭제, 'AI' 탭을 '코스' 탭으로 변경
- [x] 질문 6개와 답 확인 화면, 분위기·음식·예산·이동 답을 사람별로 저장
- [x] 계정당 하루 3번 제한(DB에서 확인), 추천 한 번의 AI 호출을 4~6번에서 1번(최대 2번)으로 감소
- [x] 시간 겹침·장소 확인을 AI 점수 대신 코드로 검사
- [x] 추천 한 번에 서로 다른 코스 3개(AI 호출 수는 그대로)
- [x] 장소마다 "다른 곳 보기": AI에게 부탁(추천 한 번에 3번, DB에서 확인) 또는 식당·카페·볼거리 목록에서 선택
- [x] 캘린더에 담은 뒤와 캘린더의 그날 화면에서 카카오맵 경로 열기
- [x] 운영 DB에 `20270102120000_course_survey.sql` 적용 (2027-01-02, 백업 후 적용, 기존 행은 그대로)
- [ ] 소유자 확인: Google 결제 설정에서 Gemini API 월 한도나 예산 알림 설정
- [ ] 소유자 확인: 카카오맵 앱이 있는 실기기에서 세 곳 이상 경로 열기
- [ ] 소유자 확인: Gemini 유료 등급 전환(무료 등급은 기본 모델이 앱 전체 하루 20번)
- [x] Figma에 반영: 코스 탭(질문, 답 확인, 결과, 장소 바꾸기 시트), 캘린더 경로 버튼
- [ ] 보고만 함(새 기능): AI가 추가로 묻는 질문, 영업 여부 확인, 네이버 지도 경로(여러 곳을 잇는 공식 링크를 확인하지 못함)

### Phase 19: 웹 UI 및 웹 잔재 제거 (2027-01-02)
- [x] Next.js 웹 페이지(`app/` 웹 라우트·레이아웃·CSS), `components/`, `hooks/useSessionSync.ts`, Tailwind·PostCSS 설정 삭제 (`app/api/`만 유지)
- [x] 루트 및 `mobile/` 웹 전용 의존성(`framer-motion`, `lucide-react`, `tailwindcss`, `postcss`, `autoprefixer`, `react-native-web`, `react-dom`)과 Expo Web 분기·설정 제거
- [x] `eslint.config.mjs` 및 `tests/unit/mobile-only-architecture.test.ts`로 모바일 전용 + API 서버 구조 강제
- [x] `AGENTS.md`, `.agents/GEMINI.md`, `.agents/rules/ai-team-standards.md`, `PLAN.md`, `README.md`, `docs/*`를 모바일 전용 기준으로 정비

### Phase 20: 코드 품질 점검 반영 (2027-01-02)
점검 항목과 처리 결과는 `docs/code-quality-audit.md`에 있습니다.
- [x] `Result<T>`를 판별 유니온으로 바꾸고, 세션을 읽지 못하면 로그아웃 대신 오류 화면(다시 시도, 다시 로그인하기) 표시
- [x] 오류 화면에서 나갈 때 서버가 응답하지 않아도 기기에 저장된 세션 삭제
- [x] API 라우트를 `infrastructure/api/handlers`와 `infrastructure/di/server.ts`로 분리, `*ForTesting` 함수 제거
- [x] 화면에서 `@/infrastructure/*`를 직접 가져오지 못하도록 ESLint로 차단
- [x] 저장소, API 보호, 세션 암호화 저장, 일정 입력, 우리 탭 테스트 추가
- [x] 운영 DB에 `20270102180000_occurrence_parent.sql`, `20270102210000_value_constraints.sql` 적용 (2027-01-02, 백업 후 적용, 기존 행은 그대로)
- [x] `zapier-webhook` Edge Function을 운영에 처음 배포(2027-01-02, 함수가 비밀값을 직접 검사하므로 JWT 검사는 끔)
- [ ] 소유자: Zapier 알림을 쓰려면 Supabase Secrets에 `SUPABASE_WEBHOOK_SECRET`, `ZAPIER_WEBHOOK_URL`을 넣고 `schedules` INSERT용 Database Webhook 생성(그 전에는 모든 요청을 거절)

### Phase 21: Cloud Run 배포 (2027-01-02)
- [x] 루트 `Dockerfile`과 `.dockerignore` 추가(`node:22-slim`, 운영 의존성만 설치), 로컬 컨테이너에서 API 응답 확인
- [x] `couplecalender` 프로젝트(결제 계정 `내 결제 계정` 연결)에 Cloud Run `couple-calendar-api`를 서울 리전으로 배포(최소 0, 최대 2 인스턴스)
- [x] 비밀값 6개를 Secret Manager로 옮기고 `mobile/.env.local`의 `EXPO_PUBLIC_API_BASE_URL`을 배포 주소로 변경
- [ ] 소유자 확인: 운영 Gemini 키가 결제 계정에 묶였으므로 결제 예산 알림 설정
- [ ] 요청 제한을 인스턴스 간에 공유하려면 저장소(DB 또는 Redis) 기반 제한으로 바꿈(현재는 인스턴스별 메모리)

### Phase 22: 화면 단순화 (2027-01-02)
- [x] 이름표를 반복하거나 동작을 설명하는 문구와 예시 글자 정리, 기준을 `docs/ux-principles.md`에 기록하고 예시 글자는 테스트로 검사
- [x] 코스 질문에 답한 적이 있으면 답 확인 화면에서 바로 시작
- [x] 일정 추가에서 반복, 나만 보기, 메모는 접어 두고 쓰는 일정만 펼쳐서 열기
- [x] 코스 탭과 겹치는 우리 탭의 코스 추천 카드 제거(앱, Figma)
- [x] Figma에 반영
- [ ] 소유자 확인: 실기기 설치 후 회원가입, 일정 추가, 코스 탭

### Phase 23: 캘린더 강화와 아이폰 달력 연동 (2027-01-02, 진행 중)
- [x] 하루·주 시간표: 겹친 일정 나란히, 현재 시각 선, 함께 비는 시간, 빈 시간을 눌러 추가
- [x] 끌어서 옮기기: 길게 눌러 15분 단위로 옮김. 반복 일정은 그날만 바뀜
- [x] 검색(제목·장소·메모), 공휴일(2026~2028년), 일정별 색 점, 기념일 실시간
- [x] 운영 DB에 `20270103090000_schedule_color_and_anniversary_sync.sql`, `20270103100000_recurrence_rules.sql`, `20270103110000_schedule_reminders.sql`, `20270103120000_external_events.sql` 적용·검증 완료 (2027-01-02, `schema_migrations` 기록 포함)
- [x] 공휴일 자동 반영: `/api/holidays`가 한국천문연구원 API를 읽고 앱은 하루에 한 번 확인 (2027-01-02)
- [x] 공휴일 자동 반영 배포: `KASI_SERVICE_KEY` 등록, 2세대 실행 환경으로 전환, `couple-calendar-api-00004-sok` (2027-01-02)
- [ ] Gemini 선불 크레딧 소진으로 코스 추천이 502로 실패함(2027-01-02 16:28, 22:35 로그). 소유자가 AI Studio에서 충전해야 함
- [ ] 2028-12까지 공휴일 API 활용기간 연장 신청(만료 2029-01-02)
- [x] 반복 규칙 늘리기: 요일 여러 개, 횟수, 매월 n번째 요일(다섯째 주는 "마지막")
- [x] 일정 알림: 사람마다 따로 정하고 기기 안에서 울림. "나만 보기" 일정은 잠금 화면에 제목을 보이지 않음
- [x] 아이폰 달력 양방향: 고른 달력은 제목·시간만 가져오고, 앱 일정은 "우리사이" 달력에만 넣음
- [x] 일정 장소 검색
- [x] Cloud Run API 서버 재배포 완료 (2027-01-02, `couple-calendar-api-00002-nk7`, `/api/places/search` 포함 5개 API 401 가드 확인)
- [ ] 소유자 확인: 실기기에서 일정 장소 검색 및 전체 기능 확인

### Phase 24: 캘린더 피드백 반영 (2027-01-02, 진행 중)
- [x] `schedules(couple_id, start_datetime)` 인덱스 추가 (`20270103130000_schedule_couple_index.sql`, `schema.sql` 반영)
- [x] 월별·오프라인 일정 캐시(SWR, 로그아웃 시 삭제) 및 인접 기간 미리 불러오기
- [x] 5분 단위 2열 시간 피커 및 길이 프리셋(`1시간`, `2시간`, `3시간`, 자정 넘김 지원)
- [x] 월/목록 그리드 좌우 스와이프 이동(날짜 선택기 분리, 왼쪽 가장자리 보호)
- [x] 저장 탭 → 캘린더 "일정 잡기" 단발성 프리필(오늘 날짜로 열림, 제목·검증된 링크만 채움)
- [x] `나만 보기` 일정의 `누구 일정` 정합성 정리(`CREATOR` 고정), 참여자 필터(`전체/함께/나/상대`), 시간표 `"공유 일정이 비는 시간"` 문구 정직화
- [x] 운영 DB에 `20270103130000_schedule_couple_index.sql` 적용·검증 완료 (2027-01-02, `schema_migrations` 기록 포함)
- [ ] 소유자 확인: 실기기에서 스와이프, 5분 시간 피커, 오프라인 재열기, 저장 탭 일정 잡기 확인

### Phase 25: 선호 지도 설정, 코스 설문 기타 입력 및 설문 UI 개선 (2027-01-02, 진행 중)
- [x] 회원가입·소셜 닉네임 설정·설정에 `선호하는 지도`(네이버 지도 / 카카오맵) 선택 추가
- [x] AI 코스 추천·장소 바꾸기·주변 장소 검색에서 선호 지도의 검증 결과를 우선 반환(미일치 시 다른 지도로 폴백)
- [x] 코스 설문 `분위기`·`음식`·`예산`·`이동`에 `기타 (직접 쓰기)` 추가 및 저장·프롬프트 반영
- [x] 코스 탭 설문 UI 전면 개편(진행 막대, 아이콘 히어로, 2열 타일·단일 선택 카드, 답 확인 요약 카드, 결과 지도 링크 pill)
- [x] 운영 DB에 `20270103140000_map_pref_and_survey_other.sql` 적용·검증 완료 (2027-01-02, `schema_migrations` 기록 포함)
- [x] Cloud Run API 서버 재배포 완료 (2027-01-02, `couple-calendar-api-00002-nk7`, `/api/date-planner`·`/api/date-planner/swap`·`/api/places/nearby` 반영)
- [x] 노션 14개 페이지 전체를 현재 코드(`main 2d4945e`)·운영 DB·Cloud Run 기준으로 비교·최신화 (2027-01-02)
- [x] Figma에 반영: Phase 23~26 신규·개편 화면, 새 부품, 일정 색 6개 (2027-01-02, 파일 버전 `Phase 23~26 반영`)
- [x] Figma를 시뮬레이터의 실제 앱과 비교해 맞춤: 간격·선 두께·글자 위치, 카드 없는 월 그리드·시간표, 일정 색 막대, 색 직접 고르기 화면, 아이폰 달력 색 (2027-01-02, 파일 버전 `실제 앱 비교 2차 반영`)
- [x] 색 직접 고르기 색상이 한 줄에 5개만 나오던 것을 6개로, 일 보기의 `이날 경로 보기` 버튼이 화면 폭만큼 늘어나던 것을 제 너비로 수정 (앱, Figma)
- [ ] 소유자 확인: 실기기에서 회원가입·닉네임·설정 선호 지도, 설문 탭 UI·기타 입력, 선호 지도 링크 확인

### Phase 26: 이모지 제거, 비밀번호 UX 개선 및 설문·시간 피커 다듬기 (2027-01-02)
- [x] 레거시 DB 상태 문구의 이모지(`🍱` 등) 표시 시 자동 정제(`stripEmojis`) 및 앱 소스 코드 이모지 금지 자동 테스트 추가
- [x] 회원가입 비밀번호 조건(8자 이상 · 영문 포함 · 숫자 포함 · 공백 금지) 실시간 체크리스트 및 로그인/회원가입 공통 보기/숨기기 토글 추가(기존 6자 계정은 로그인 허용)
- [x] 코스 설문 AI티 제거(핑크 아이콘 박스·오버라인·`"맞춤 코스 준비 완료"`·예산 `verified` 배지·이중 중첩 기타 카드·과한 타일 그림자 제거, 얇은 연속 진행 막대 적용)
- [x] 2열 5분 시간 피커 `시`/`분` 헤더 추가 및 중앙 행 스냅 정렬로 경계 잘림·수직 어긋남 해결
- [x] 설정 시트 선호 지도 미선택(`NULL`) 안내 문구 추가
- [x] AI 응답 오류·장소 검색 오류·코스 생성 실패 시 코스 추천 및 장소 바꾸기 횟수 미차감으로 변경, 동일 계정 동시 요청 차단(`singleFlight`) 추가 (2027-01-02)
- [x] 코스 추천 횟수 미차감 변경 사항 Cloud Run API 서버 재배포 (2027-01-02, `couple-calendar-api-00005-zx2`, 6개 API 401 가드와 로그인 후 공휴일·장소 검색 확인)
- [x] 아이폰 달력 색 자동 반영, 달력별 색 덮어쓰기, 우리 앱 일정 자유 색 지정(HEX·색조·팔레트) 및 달력 막대·시간표 블록 색 적용 (`20270103150000_schedule_and_external_colors.sql`, `schema.sql` 반영) (2027-01-02)
- [x] 운영 DB에 `20270103150000_schedule_and_external_colors.sql` 적용·검증 완료, 아이폰에 새 빌드 설치 (2027-01-02, `schema_migrations` 기록 포함)
- [ ] 소유자 확인: 실기기에서 애플 달력 색 반영·커스텀 색 확인

### 아키텍처·문서 정비 (완료 ✅)
- [x] Realtime/Auth 경계 정리(`IRealtimeClient`, `AuthUseCase` 라이프사이클), ESLint 직접 Supabase 참조 차단, 코드 주석 영문 통일 및 `AGENTS.md`·`PLAN.md` 최신화 (2027-01-01)

---
*마지막 업데이트: 2027-01-02*

## 디자인 스킬 (2027-01-02)
- [x] 마디아 UI/UX 기준을 모든 에이전트 공용 스킬(`madia-uiux`)로 추가하고 `AGENTS.md`에 연결
