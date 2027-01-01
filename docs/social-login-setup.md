# 카카오·Google·Apple 로그인 설정 (소유자용)

코드는 준비되어 있습니다. 아래 콘솔 설정은 소유자만 할 수 있습니다.
비밀값(Secret, `.p8`)은 Supabase 대시보드에만 넣고, 저장소와 `.env` 파일에는 넣지 않습니다.

`<ref>`는 Supabase 프로젝트 주소 `https://<ref>.supabase.co`의 앞부분입니다.
세 콘솔에 공통으로 넣는 콜백 주소는 `https://<ref>.supabase.co/auth/v1/callback`입니다.

## 1. Supabase 복귀 주소

1. Supabase 대시보드 > Authentication > URL Configuration을 엽니다.
2. Redirect URLs에 `couplecalendar://auth/callback`을 추가합니다.
3. 웹도 쓰면 `http://localhost:3000/auth/callback`과 배포 주소의 `/auth/callback`을 추가합니다.

## 2. 카카오

1. [Kakao Developers](https://developers.kakao.com) > 앱 > 앱 추가하기로 앱을 만들고 앱 아이콘을 올립니다.
2. 앱 > 일반 > 비즈니스 정보에서 **개인 개발자 비즈 앱**으로 전환합니다(본인인증 필요). 이메일 동의항목을 쓰려면 필요합니다.
3. 카카오 로그인 > 사용 설정을 **ON**으로 바꿉니다.
4. 카카오 로그인 > 동의항목에서 `닉네임`, `프로필 사진`, `카카오계정(이메일)`을 설정합니다. **세 항목이 모두 있어야 합니다.** Supabase가 항상 셋을 함께 요청하므로, 하나라도 빠지면 KOE205 오류가 납니다.
5. 앱 > 플랫폼 키 > REST API 키를 열어 카카오 로그인 리다이렉트 URI에 콜백 주소를 넣고, 카카오 로그인 클라이언트 시크릿을 **활성화**합니다.
6. Supabase > Authentication > Sign In / Providers > Kakao를 켜고 REST API 키(Client ID)와 클라이언트 시크릿을 넣습니다.
7. 같은 화면에서 **Allow users without an email**을 켭니다. 이메일 제공을 거부한 사람도 로그인할 수 있습니다.

## 3. Google

1. [Google Cloud Console](https://console.cloud.google.com) > Google Auth Platform에서 앱 이름, 지원 이메일을 입력하고 대상을 **외부**로 정합니다.
2. 클라이언트 > 클라이언트 만들기 > **웹 애플리케이션**을 고릅니다. 앱도 웹 로그인 창을 쓰므로 iOS·Android용은 필요 없습니다.
3. 승인된 리디렉션 URI에 콜백 주소를 넣고 만듭니다.
4. Supabase > Providers > Google을 켜고 클라이언트 ID와 보안 비밀번호를 넣습니다.
5. 게시 상태가 "테스트"이면 테스트 사용자만 로그인할 수 있습니다. 공개 전에 **앱 게시**를 누릅니다.

## 4. Apple

유료 Apple Developer Program 가입이 필요합니다.

1. [Apple Developer](https://developer.apple.com/account/resources/identifiers/list) > Identifiers > + > App IDs에서 `com.dldnwls07.couplecalendar`를 등록하고 **Sign in with Apple**을 켭니다.
2. Supabase > Providers > Apple을 켜고 Client IDs에 `com.dldnwls07.couplecalendar`를 넣습니다. iPhone 앱은 여기까지면 됩니다.
3. Android에서도 쓰려면 Identifiers > + > **Services IDs**에서 `com.dldnwls07.couplecalendar.web`을 만들고, Sign in with Apple > Configure에서 도메인 `<ref>.supabase.co`와 콜백 주소를 넣습니다.
4. Keys > +에서 Sign in with Apple 키를 만들고 `.p8` 파일을 내려받습니다. 한 번만 받을 수 있으니 안전한 곳에 보관합니다.
5. [Supabase Apple 안내](https://supabase.com/docs/guides/auth/social-login/auth-apple)의 생성 도구로 `.p8`에서 Secret Key를 만들어 Supabase에 넣습니다.
6. Client IDs를 `com.dldnwls07.couplecalendar.web,com.dldnwls07.couplecalendar` 순서로 바꿉니다. 웹 로그인은 **첫 번째 값**을 씁니다.
7. Secret Key는 6개월마다 만료됩니다. 만료 전에 5번을 다시 하도록 달력에 적어 둡니다.

## 5. 실제 기기 확인

Expo Go에서는 앱 주소(`couplecalendar://`)와 Apple 권한이 달라 개발 빌드로 확인합니다.

1. CocoaPods를 설치합니다: `brew install cocoapods`
2. iPhone을 연결하고 `cd mobile && npx expo run:ios --device`를 실행합니다. 서명 팀을 물으면 유료 계정 팀을 고릅니다.
3. Android는 `cd mobile && npx expo run:android --device`를 실행합니다.
4. 세 버튼으로 각각 로그인해 닉네임을 정하는 화면이 나오고, 정한 이름이 앱에 보이는지 봅니다. Apple은 **첫 로그인에만** 이름을 줍니다. 다시 시험하려면 iPhone 설정 > Apple 계정 > Apple로 로그인에서 우리사이를 삭제합니다.

## 6. 오류가 날 때

| 화면에 보이는 것 | 원인 | 고칠 곳 |
|---|---|---|
| "아직 사용할 수 없는 로그인 방식입니다" 또는 `provider is not enabled` | Supabase에서 그 로그인 방식이 꺼져 있음. 카카오·Google·Apple 콘솔만 설정해서는 켜지지 않음 | Supabase > Authentication > Sign In / Providers에서 켜고 키를 넣은 뒤 **Save** |
| KOE004 | 카카오 로그인 사용 설정이 꺼져 있음 | 위 2번의 3단계 |
| KOE006 | 카카오에 콜백 주소가 없거나 다름 | 위 2번의 5단계 |
| KOE205 | 동의항목이 빠져 있음. 이메일이 `권한 없음`이면 아직 비즈 앱이 아님 | 위 2번의 2·4단계 |
| KOE101 | 키가 잘못됨. REST API 키가 아닌 다른 키를 넣은 경우가 많음 | 위 2번의 6단계 |
