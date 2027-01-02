# [공식] couple_calendar (우리사이) 프로젝트 기획 및 아키텍처 (PLAN.md)

## 1. Business Strategy & Goals
- **시장 목표**: 2030 직장인 및 학생 커플을 타겟으로 한 '지능형 라이프 매니지먼트 플랫폼' 런칭, 1년 내 시장 점유율 10% 확보.
- **수익 모델**: 프리미엄 멤버십(구독) 및 데이트 코스 제휴 수수료.
- **AI 전략**: **Google Gemini 3.8 Flash (`@google/genai`)**를 도입하여 비용 효율적이고 고성능인 AI 비서 환경 구축 완료.

## 2. 프로젝트 비전
**"단순한 일정 공유를 넘어, 커플의 일상을 조율하고 유대감을 강화하는 든든한 파트너"**
본 프로젝트는 커플 전용 라이프 매니지먼트 플랫폼으로, AI 기반의 스마트한 일정 제안과 정서적 교감을 위한 인터페이스를 제공함과 동시에 실제 출시를 목표로 하는 상용화 수준의 퀄리티를 지향합니다.

## 3. 타겟 오디언스 & 핵심 가치
- **Primary**: 일정 조율에 리소스를 많이 쓰는 2030 직장인 커플 (효율성 극대화)
- **Secondary**: 기념일과 기록을 중요시하는 1020 커플 (감성적 유대감)
- **핵심 가치**: 실시간 동기화, 지능적 데이트 제안, 프라이버시가 보장되는 둘만의 공간.

## 4. 기술 스택 (Tech Stack)
- **Frontend**: Next.js 16 (App Router), Tailwind CSS, Framer Motion, Lucide-react.
- **Mobile**: Expo SDK 58 (React Native, Expo Router). iOS·Android 앱이 주 화면이며, 도메인·유스케이스·훅을 웹과 공유하고 AI·장소 검색은 Next.js API를 호출.
- **Backend/DB**: Supabase (PostgreSQL, Realtime Sync, Storage).
- **AI Model**: **Google Gemini 3.8 Flash (`@google/genai`)** (데이트 코스 생성).
- **AI Harness**: **[Planner-Generator-Evaluator]** 다중 에이전트 루프 기반 고신뢰성 응답 엔진. (Harness Engineering 적용 - 생성자와 검증자가 목표 성능에 도달할 때까지 무한 루프를 도는 구조)
- **HDD (Harness-Driven Development)**: 모든 에이전트 사이의 결과물은 검증단계를 거치며, 통과하지 못할 경우 피드백과 함께 이전 단계로 루프백(Infinite Loop) 함.
- **Security**: Row Level Security (RLS)를 통한 철저한 커플간 데이터 격리.
- **Automation**: Zapier/MCP 기반의 외부 알림 및 데이터 연동.

## 5. 핵심 기능 명세 (Phase 3.5 고도화 과제)
1. **질문형 코스 추천**: 짧은 질문에 답하면 두 사람의 빈 시간에 맞춰 실제 장소로 코스를 추천. 한 번에 코스 3개를 비교하고, 장소를 바꾸고, 카카오맵으로 경로를 엶. 자유 대화는 제공하지 않음.
2. **Dynamic Calendar**: 일정을 실시간(Supabase)으로 저장, 관리하는 인터랙티브 달력.
3. **Harness AI Planner**: 하네스 설계(Sprint Contract)가 적용된 고정밀 데이트 코스 제안 엔진.
4. **Shared Wishlist**: 커플이 가고 싶은 곳을 공유하고 카테고리별로 관리하는 위시 저장소.

## 6. 고도화 단계별 개발 로드맵 (Refined)
1. **Phase 1–4 (웹 MVP·하네스 AI·배포 기반 완료)**: 커플 매칭, 캘린더·위시리스트, AI 채팅(2027-01-02 삭제) 및 하네스 데이트 플래너, 기념일 자동 계산, 실시간 동기화, 알림 Edge Function(Zapier) 설계 및 초기 빌드 검증 완료.
2. **Phase 10 (완료 ✅)**: 품질·보안·RLS·의존성 안정화(`@google/genai`, Next.js 16, ESLint 9, Vitest 5, PGlite RLS 테스트, 추천 API 보호).
3. **Phase 11 (진행 중)**: Expo 모바일 앱(`mobile/`) 전환, 공용 훅·유스케이스 공유, 암호화 세션 저장, 소셜 로그인 연동.
4. **Phase 12 (진행 중)**: 캘린더 강화(여러 날 일정, 주·목록 보기, 나만 보기, 반복 일정·단일 예외 수정/취소, 종일 일정 저장 규칙).

*실시간 진행 상태와 남은 과제는 `TODO.md`와 `README.md`를 기준으로 확인합니다.*

---
*본 문서는 프로젝트의 나침반 역할을 하며, 기획 고도화에 따라 지속적으로 업데이트됩니다.*
