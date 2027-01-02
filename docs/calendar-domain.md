# 캘린더 용어와 기능 비교

2026-12-29에 공개 문서를 읽고 정리했습니다. 개념과 동작만 참고했고 문구와 디자인은 가져오지 않았습니다.

## 용어

| 용어 | 뜻 | 우리 코드 |
|---|---|---|
| Event (`VEVENT`) | 달력에 놓이는 일정 하나 | `Schedule` (테이블 이름이 `schedules`라 유지) |
| Start / End (`DTSTART` / `DTEND`) | 시작은 포함하고 종료는 포함하지 않음. 자정에 끝나면 다음 날 일정이 아님 | `DateRange`, `doesScheduleOverlapDay` |
| Duration | 시작부터 종료까지의 길이. 시작을 옮기면 종료도 같이 움직임 | `withStartDate`, `withStartTime` |
| All-day event | 시각 없이 날짜만 가진 일정. 시간대의 영향을 받지 않음 | `isAllDay`, `startDate`, `endDate` (종료일은 포함하지 않음) |
| Multi-day event | 이틀 이상 이어지는 일정 | `getScheduleDaySpan` |
| Recurrence rule (`RRULE`) | 반복 규칙 (매주, 매년 등) | `recurrenceRule`, `domain/schedule/utils/recurrence.ts`. 기념일의 `isRecurring`은 매년 반복에 해당 |
| Occurrence / instance | 반복 일정에서 실제로 돌아오는 한 번 | `expandSchedules`가 조회 기간 안에서 계산. 기념일은 `doesAnniversaryOccurOn` |
| Exception (`EXDATE`, detached) | 반복 중 한 번만 빼거나 바꾼 것 | 원래 반복을 가리키는 행 하나 (`recurringScheduleId`, `originalDate`, 뺀 것은 `isCancelled`) |
| Reminder / alarm (`VALARM`) | 일정 전에 울리는 알림. Google은 사람마다 따로 저장함 | 없음 |
| Time zone (`TZID`) | 시각을 해석하는 기준 지역 | 시각이 있는 일정은 UTC로 저장하고 기기 시간대로 표시. 반복은 만든 지역의 시각을 따름 (`timeZone`) |
| Classification / visibility | 공개 범위 | `scheduleType` (`SHARED`, `PRIVATE`) |
| Organizer / creator | 일정을 만든 사람 | `creatorId` |
| Attendee | 누구의 일정인지 | `attendee` (만든 사람 기준 `CREATOR`, `PARTNER`, `BOTH`). 화면에는 보는 사람 기준으로 나, 상대, 함께 |
| Description | 메모 | `description` |
| Agenda / list view | 일정이 있는 날만 모은 목록 | `CalendarView`의 `agenda` |

## 세 앱의 동작

| 항목 | Apple | Google | Samsung | 우리 앱 |
|---|---|---|---|---|
| 보기 | 일, 여러 날, 주, 월, 목록. 월은 표시 밀도를 고름 | 일정 목록, 일, 3일, 주, 월 | 읽은 문서에 없음 | 월, 주(시간표), 일(시간표), 목록 |
| 종일·여러 날 | 지원 (`isAllDay`) | 지원. 시작과 종료가 모두 날짜이거나 모두 시각이어야 함 | 읽은 문서에 없음 | 지원 |
| 반복 | 지원. 한 번만 따로 바꿀 수 있음 | 지원. 반복 종료를 정할 수 있고 최대 730회 | 매일, 매주, 매월, 매년 | 매일, 매주·2주마다(요일 여러 개), 매월(날짜 또는 n번째 요일), 매년. 끝은 없음·날짜·횟수. 한 번만 바꾸거나 뺄 수 있음 |
| 알림 | 지원 (`alarms`) | 지원. 기본값과 일정별 설정, 사람마다 따로 | 10분, 1시간, 1일 전 등 | 없음 |
| 시간대 | 일정마다 지정 | 일정마다 지정. 종일 일정에는 의미 없음 | 읽은 문서에 없음 | 기기 시간대로 표시 |
| 색 | 읽은 문서에서 확인하지 않음 | 일정별 색 | 읽은 문서에 없음 | 막대는 누구의 일정인지에 따른 색, 제목 앞 점은 일정별 색 |
| 기념일 | 연락처 생일 | 생일 전용 일정 종류 | 읽은 문서에 없음 | 만난 날부터 100일 단위와 주년, 직접 추가한 기념일 |

Samsung은 공식 도움말 한 쪽만 확인할 수 있었고 내용이 짧아 빈칸이 많습니다.

## 차이와 처리

### 먼저 넣은 것 (DB 변경 없음)

1. 여러 날 일정: 시작 날짜와 종료 날짜를 따로 고르고, 목록에 "2/3일"처럼 몇째 날인지 표시
2. 시작을 옮기면 길이를 유지하고, 종료가 시작보다 빠르면 저장하지 않음
3. 자정에 끝난 일정이 다음 날에도 보이던 문제 수정
4. 주 보기와 목록 보기
5. 추가한 사람별 색 점과 "내가 추가 / 상대가 추가" 표시 (색만으로 구분하지 않음)
6. 나만 보기 일정. 이미 공유한 일정은 상대가 봤을 수 있어 다시 숨길 수 없음
7. 메모
8. 생일 같은 기념일 직접 추가와 매년 반복. 2월 29일은 평년에 2월 28일로 표시 (RFC 5545는 없는 날짜를 건너뛰지만 생일이 사라지지 않게 함)
9. 100일 단위와 주년이 1000일, 10주년에서 끊기던 제한 제거
10. 밤 11시 30분이 지나 일정을 추가하면 이미 지난 오늘 0시가 기본값이던 문제 수정

### 다음으로 넣은 것 (DB 변경, `supabase/migrations/20261229100000_recurring_schedules.sql`)

1. 종일 일정을 날짜(`start_date`, `end_date`)로 저장. 다른 시간대에서 봐도 같은 날임. 이전 일정은 바꾸지 않고 예전 방식으로 읽으며, 다시 저장하면 날짜가 채워짐
2. 반복 일정과 "이 일정만" / "모든 반복" 수정·삭제
   - 규칙은 `RRULE`의 일부(`FREQ`, `INTERVAL`, `BYDAY`, `UNTIL`, `COUNT`)만 씁니다. 없는 날짜는 RFC 5545대로 건너뜁니다. 매월 31일 반복은 31일이 없는 달에 나오지 않습니다.
   - 횟수에는 바꾸거나 뺀 날도 들어갑니다(RFC 5545).
   - 시작일이 고른 요일이 아니면 저장할 때 시작일을 첫 번째 해당 요일로 옮깁니다. 매월 n번째 요일은 시작일에서 정하고, 다섯째 주는 "마지막"으로 봅니다.
   - 상대도 한 번만 바꿀 수 있지만, 빼거나 지우는 것은 반복을 만든 사람만 할 수 있습니다.
   - 따로 바꾼 날은 "모든 반복"을 수정해도 그대로 남습니다.
   - "이 일정과 이후 모두"는 없습니다. 반복 종료일을 정하고 새로 만들면 됩니다.
3. 누구의 일정인지 지정 (나, 상대, 함께). 이전 일정은 "내가 추가 / 상대가 추가"로 계속 표시

바꾼 날의 커플과 공개 범위는 DB 트리거가 원래 반복과 같게 맞춥니다. 나만 보기 반복은 바꾼 날도 상대에게 보이지 않습니다.

### 확인이 필요한 것

| 번호 | 기능 | 필요한 것 |
|---|---|---|
| 1 | 알림 | 네이티브 전용: 기기 알림 권한과 `expo-notifications`. 상대가 추가한 일정까지 알리려면 푸시 서버도 필요 |
| 2 | 기기 달력(Apple, Samsung)과 연동 | 네이티브 전용: 달력 권한과 `expo-calendar` |

### 나중에 바꾼 것

- 시간표 형태의 일·주 보기: 처음에는 그날 목록이면 충분하다고 봤지만, 두 사람이 함께 비는 시간을 찾기 어려워 2027-01-02에 넣었습니다. 겹친 일정의 자리는 `domain/schedule/utils/timetable.ts`가 계산합니다.
- 일정별 색, 공휴일, 기념일 실시간 반영, 일정 검색 (2027-01-02). 공휴일은 API 대신 한국천문연구원 달력 자료를 `domain/shared/holidays.ts`에 넣었습니다. 1년에 한 번 바뀌는 자료라 서버 호출과 API 키가 필요 없습니다. 반복 일정은 검색 결과에 가장 가까운 날 하나로 나옵니다.
- 일정 알림 (2027-01-02). 사람마다 따로 정하며 상대는 볼 수 없습니다. 반복 일정은 전체에 하나이고, 바꾼 날은 바꾼 시각에 맞춰 울립니다. 종일 일정은 오전 9시부터 셉니다. 서버 푸시가 아니라 기기에 예약합니다.
  - 가까운 60개, 180일 안의 것만 예약합니다(iOS 한도 64개). 앱을 열거나 일정이 바뀔 때 다시 맞춥니다.
  - 내 앱이 꺼져 있을 때 상대가 일정을 바꾸면, 앱을 다시 열기 전까지 예약된 알림은 그대로입니다. 다른 기기에서 알림을 바꿨을 때도 같습니다.
  - Android 14부터는 시스템 설정에서 정확한 알람을 허용하지 않으면 몇 분 늦게 울릴 수 있습니다.

- 아이폰 달력 연동 (2027-01-02, iOS만). 우리 탭의 설정에서 켭니다.
  - 가져오기: 고른 달력의 제목과 시간만 `external_events`에 저장하고 상대에게 보입니다. 장소와 메모는 저장하지 않습니다. 앱에서는 읽기 전용이고 알림과 검색에는 나오지 않습니다. 코스 추천에는 시간만 보내며, 종일 일정은 보내지 않습니다.
  - 보내기: "우리사이" 달력을 따로 만들어 그곳에만 씁니다. 쓴 이벤트의 URL에 표시를 남기고, 표시가 있는 것만 고치거나 지웁니다. 직접 넣은 일정이 있으면 연결을 끊어도 달력을 남깁니다. "나만 보기" 일정은 제목을 "일정"으로 바꿉니다.
  - 범위는 지난 30일부터 앞으로 180일이며 앱을 열 때와 일정이 바뀔 때 맞춥니다.
  - 아이폰 설정에서 달력 접근을 끄면 가져온 사본을 지웁니다. 로그아웃하면 앱이 쓴 이벤트를 지웁니다.
  - 한 계정으로 기기를 여러 대 쓰면 마지막에 맞춘 기기가 고른 달력만 남습니다.

- 일정 장소 검색 (2027-01-02). 일정 입력에서 장소를 누르면 지도 검색으로 찾고, 없으면 입력한 글자를 그대로 쓸 수 있습니다. 검색 결과는 화면을 닫으면 버리고 일정에는 이름만 저장합니다.

- 캘린더 피드백 반영 (2027-01-02).
  - 오프라인·월별 캐시(SWR): 메모리 12개, 기기 저장소 6개 범위를 유지하고 인접 기간을 미리 불러오며, 로그아웃 시 캐시를 지웁니다.
  - 5분 단위 2열 시간 피커와 1·2·3시간 길이 프리셋(자정을 넘겨 계산).
  - 월 그리드 좌우 스와이프는 메인 달력에만 적용하고 왼쪽 가장자리 뒤로 가기 영역(`24pt`)을 피합니다.
  - 저장 탭의 "일정 잡기"는 오늘 날짜로 캘린더 시트를 열고 제목과 검증된 링크만 채웁니다(장소는 직접 검색·입력).
  - "나만 보기" 일정은 `누구 일정`을 만든 사람으로 고정하고, 참여자 필터에서 `함께`나 `상대`로 섞이지 않습니다. 상대방의 비공개 일정은 알 수 없으므로 시간표는 "공유 일정이 비는 시간"으로 적습니다.

## 출처

- [RFC 5545 iCalendar](https://www.rfc-editor.org/rfc/rfc5545)
- [Google Calendar API: 일정과 달력](https://developers.google.com/workspace/calendar/api/concepts/events-calendars), [알림](https://developers.google.com/workspace/calendar/api/concepts/reminders), [Events 참조](https://developers.google.com/workspace/calendar/api/v3/reference/events)
- [Google Calendar 도움말: 반복 일정](https://support.google.com/calendar/answer/37115), [화면 읽기 프로그램 안내(보기 종류)](https://support.google.com/calendar/answer/6101541)
- [Apple EventKit: EKEvent](https://developer.apple.com/documentation/eventkit/ekevent), [EKCalendarItem](https://developer.apple.com/documentation/eventkit/ekcalendaritem)
- [iPhone 사용 설명서: 달력 보기 바꾸기](https://support.apple.com/guide/iphone/change-how-you-view-events-iphfd1054569/ios)
- [Samsung Calendar 사용법](https://www.samsung.com/ae/support/mobile-devices/how-to-use-the-samsung-calendar-app/)
