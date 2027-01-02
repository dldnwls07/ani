# Global Technical Standards & Conventions
> 이 파일은 `.agents/rules/` 에 위치하며 Antigravity가 항상 참조한다.
> 프로젝트 단일 기준 문서는 루트의 `AGENTS.md`이다.

---

## 1. 공통 원칙
- **응답 언어**: 사용자와의 모든 대화는 **한국어**로 한다.
- **문서**: `PLAN.md`, `TODO.md` 등 모든 프로젝트 문서는 **한국어**로 작성한다.
- **시작 전 확인**: 모든 태스크 시작 전 `AGENTS.md` → `PLAN.md` → `TODO.md` 순서로 읽는다.
- **모르면 멈춘다**: 불확실한 경우 추측으로 진행하지 말고 솔직하게 말하고 멈춘다.

---

## 2. Mobile UI 표준 (Expo / React Native)
- **Target**: iOS·Android 모바일 앱 전용 (`mobile/`). 웹 UI 페이지·컴포넌트는 만들지 않는다.
- **Framework**: Expo SDK 58 (React Native, Expo Router)
- **Styling**: `StyleSheet`와 `mobile/src/ui/theme.ts` 디자인 토큰 사용
- **Icons**: `mobile/src/ui/Icon.tsx`
- **Touchable**: `Pressable` 직접 사용 금지, `mobile/src/ui/Touchable.tsx` 사용
- **Naming**: 컴포넌트 `PascalCase`, 함수 `camelCase`

---

## 3. API Server & Backend 표준 (Next.js API & Supabase)
- **API Server**: `app/api/` Route Handlers 전용 (AI 데이트 코스 추천, 장소 검색)
- **DB & Auth**: Supabase (PostgreSQL, Auth, Realtime, Edge Functions)
- **보안**: 모든 테이블에 RLS 적용 필수
- **의존 경계**: Supabase 구현은 `infrastructure/supabase/`에만 두고, `mobile/`·`hooks/`·`app/api/`에서는 직접 import하지 않는다.
- **비밀키**: 절대 하드코딩 금지. 서버 키는 `.env.local`, 모바일 공개값은 `mobile/.env.local` 사용.

---

## 4. 코드 품질 표준
- **TypeScript 필수**: `any` 타입 금지, 파일당 600줄 이하 (`eslint.config.mjs`로 강제)
- **디렉토리 구조** (Clean Architecture):
  - `domain/` — 엔티티, 값 객체, 저장소 인터페이스
  - `application/` — 유스케이스
  - `infrastructure/` — Supabase/AI/장소/HTTP 구현체, DI 조립 루트
  - `hooks/` — 플랫폼 중립 화면 로직 훅
  - `mobile/` — Expo 모바일 앱 화면·UI 컴포넌트
  - `app/api/` — Next.js API Route Handlers
- **검증**: 모든 변경은 `npm run check` 통과 후 리뷰를 거쳐 반영한다.

---

## 5. 핸드오프 규칙
- 태스크 완료 시 반드시 `TODO.md` 업데이트 후 다음 담당자를 명시한다.
- 예시: `"@ux-designer, 플랜 기반으로 모바일 UI 설계를 시작해주세요."`

---

## 6. 비즈니스 전략 표준 (신규 프로젝트 한정)
- **분석 프레임워크**: SWOT 분석 + 경쟁사 매트릭스 (최소 3개 경쟁사)
- **고객 분석**: Primary/Secondary 페르소나 명확히 정의
- **수익화**: 최소 2개 수익 모델 제안 (Freemium, Subscription, API 과금 등)
- **결론**: 시장 포화도 + 기술 난이도 기반 Go/No-Go 판정
- **언어**: 전략 보고서는 한국어로 작성

> ⚠️ 이 섹션은 신규 프로젝트 시작 시에만 적용된다.
> 버그 픽스, 리팩토링, 소규모 수정에는 적용하지 않는다.
