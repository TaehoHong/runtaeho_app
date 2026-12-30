# 로컬 UI QA fixture

소셜 계정 없이 실제 네이티브 화면을 검사하기 위한 로컬 전용 진입점이다. 실제 인증·서버 저장·센서 정확도·스토어 빌드 검증을 대신하지 않는다.

```sh
EXPO_PUBLIC_UI_QA=1 npm start -- --localhost
# 부팅한 기기에 기존 npm run android / npm run ios로 설치·실행한다.
```

Metro의 `__DEV__`, 선택된 앱 manifest의 `extra.env=develop`, `EXPO_PUBLIC_UI_QA=1`이 모두 필요하다. Metro virtual env에 이전 dotenv 값이 남는 경우가 있어 환경 선택은 `app.config.js`가 만든 manifest를 따른다. 배포 환경에서는 `/qa`가 로그인으로 돌아간다. 기존 앱 API client와 직접 axios 호출은 메모리 fixture adapter로 격리된다. 정의하지 않은 endpoint는 501로 실패하며 실제 서버로 전달하지 않는다. 기존 토큰 갱신 소유자도 QA 토큰을 로컬에서만 갱신한다. fixture 토큰은 정상 API 모드에서 일반 요청·fetch 갱신 모두 거부된다.

개발 클라이언트가 Metro에 연결된 후 `runtaeho-dev://qa?scenario=populated`를 연다. 기존 `completeLogin`을 사용해 합성 사용자로 로그인하며, 사용자·신발·기록·포인트·알림·리그·아바타 API 응답을 로컬에서 제공한다. 시나리오 진입마다 데이터를 초기화하므로 플랫폼끼리 영향을 주지 않는다. 제품 화면의 글자·간격·컴포넌트는 교체하지 않는다.

회귀 검사 시 통계 목록과 운동 완료 후 기록 상세에서 각각 `populated` 링크를 다시 연다. iOS는 QA 화면이 열리자마자 세션을 교체하므로 [루트 Stack](../app/_layout.tsx)에서 `qa` 진입 애니메이션을 끈다. 캐릭터와 선택된 러닝 탭만으로 성공을 판정하지 않는다. 다른 탭을 거치지 않고 `러닝 시작` 버튼이 보이고 한 번 눌러 운동이 시작돼야 한다.

로컬 기록은 시작 요청 때 ID를 만들고 종료 요청이 들어온 뒤에만 목록과 통계에 포함한다. 같은 시나리오에서 10m 미만 운동을 종료하면 횟수와 기록 목록이 유지되고, 정상 운동을 완료하면 한 건만 늘어야 한다. 시나리오를 다시 열면 데이터가 초기화되므로 전후 비교 도중에는 전환하지 않는다.

시나리오 초기 configuration의 서버 언어는 `ko`다. 언어를 바꾼 뒤 시나리오를 다시 초기화하면 한국어로 돌아올 수 있다. OS가 영어인 상태의 한국어 화면만으로 언어 미설정 사용자의 최초 fallback까지 검증했다고 판정하지 않는다.

`EXPO_PUBLIC_UI_QA=1 EXPO_PUBLIC_UI_QA_UPDATES=1 npm start -- --localhost`는 같은 QA gate 아래에서 업데이트 확인 응답만 2초 지연한 뒤 업데이트 없음으로 완료한다. 기존 로그인 화면의 업데이트 바·useAutoUpdate·AuthProvider를 사용한다. 먼저 populated로 합성 로그인한 뒤 앱을 완전히 종료하고 일반 실행하면 중간 QA 라우트 없이 로그인 화면의 확인 바→러닝 전환을 녹화할 수 있다. 실제 OTA 다운로드·적용·재시작을 검증하는 옵션은 아니다. 종료 후 두 flag를 제거한다.

| scenario | 데이터와 제약 |
| --- | --- |
| populated | 기록·신발·알림·포인트·참여 중 리그·팔로잉 6명·팔로워 4명 |
| empty | 빈 목록·0포인트·리그 미참여 |
| long | 긴 닉네임·신발명·알림 제목과 큰 잔액 |
| loading | 모든 fixture API에 1.8초 지연 |
| error | 각 비부트스트랩 GET의 첫 응답 503, 다음 요청 성공. React Query 자동 재시도가 오류를 곧 지울 수 있으므로 영상으로 확인 |
| terms | 약관 미동의 토큰과 활성 세 종류의 합성 배정·스냅샷. 본문 주소는 예시용 HTTPS URL이며 운영 약관 WebView 검증에는 실제 약관 문서가 필요하다. |
| league-result | 미확인 승급 결과 제공 |
| guest | 기존 logout을 거쳐 로그인 화면으로 이동 |
| billing | [로컬 결제 점검](#인앱결제-로컬-검증). 합성 로그인과 사용자 전환 없이 스토어 연결만 확인 |

`populated`의 `RUN1234567`은 나를 팔로우한 가을러너의 코드다. 친구 찾기에서 팔로우하면 친구 순위에 추가되고 해제하면 팔로워에만 남는다. 달리미는 공유 기록이 없는 팔로잉이다. 내 정보 → 설정에서 주간 거리 공유를 바꿔도 내 순위는 유지되며, 시나리오를 다시 열면 공유가 꺼진다. 순위는 2026년 12월 14~20일의 고정 예시다.

친구 초대는 `runtaeho-dev://user/friends?invite=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`로 연다. `invite=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb`는 내가 보낸 링크 안내를 보여준다. `guest`에서 먼저 열고 `populated`로 로그인하면 로그인 전 초대가 이어지는지 볼 수 있다.

주간 목표는 `populated`에서 3일 중 2일과 4주 연속, `empty`에서 미설정으로 시작한다. 전광판을 눌러 저장한 목표는 시나리오를 다시 열 때까지 유지된다. 기간과 진행도는 고정 예시다.

업적은 `populated`에서 16개 달성과 칭호 3개, `empty`에서 0개로 시작한다. `populated`에서는 진열장을 열거나 러닝을 마치는 첫 확인에서 새 메달 3개와 900P를 한 번 보여준다. 포인트 잔액은 바뀌지 않는 예시다.

실행 예: Android는 `adb shell am start -a android.intent.action.VIEW -d 'runtaeho-dev://qa?scenario=empty' com.runtaeho.runtaeho.dev`, iOS는 `xcrun simctl openurl <UDID> 'runtaeho-dev://qa?scenario=empty'`.

Mac 잠금 여부만으로 iOS 시뮬레이터 QA를 중단하지 않는다. 데스크톱 CUA 입력과 Simulator API는 별도 경로다. 잠긴 Mac에서도 `simctl` 설치·실행·스크린샷과 Maestro/XCTest의 앱 탐색이 실제로 동작했다. 먼저 해당 명령의 결과를 확인하고, 데스크톱 조작이 실제 필요한 단계에서만 잠금 해제를 요청한다.

`populated` 로그인 뒤 `runtaeho-dev://qa-typography`는 같은 QA gate 아래에서 입력 배율을 검사한다. 제품과 같은 NativeTextInput/TextInput을 사용하며 controlled·uncontrolled·짧은/긴 placeholder·여러 줄·비밀번호·힌트 없는 빈 입력·Pretendard 한글/일본어와 줄 간격·고정 배율·1.3 상한을 제공한다. `Changes`와 `selection`은 controlled 입력의 변경 횟수와 커서 위치다. 저장 없이 중간에 커서를 놓고 Android 1→1.3→2→1 또는 iOS 기본→접근성 크기→기본으로 바꾼다. 글꼴 변경만으로 Changes가 늘지 않고, 해당 위치에서 다음 글자를 입력할 수 있어야 한다. 키보드·초안·현재 화면을 유지하고 글자와 입력칸 높이가 함께 커졌다 작아지는지, 같은 배율의 새 실행과 일치하는지 확인한다. 본문에 줄 추가·삭제도 검사한다. 기본 크기에서 확대한 경우와 큰 크기로 처음 실행한 뒤 축소한 경우를 모두 비교한다. 신발 추가·수정은 제목과 버튼 전체, 키보드가 열린 상태의 입력·버튼 스크롤 접근도 확인한다. iOS 긴 한 줄 안내문은 짧은 Hint와 같은 배율의 새 실행도 비교해 글꼴 갱신 실패와 native 크기 맞춤을 구분한다. 프로필은 fontScale>1.3에서 닫기·저장 행 아래 제목 전체 폭을 확보하고, 최대 두 줄 내 native 크기 맞춤과 시스템 줄바꿈을 사용한다. 기본 크기는 기존 한 행을 유지한다. 이 진입점의 영문 검사 라벨은 제품의 영문 번역 지원을 뜻하지 않는다.

홀수 ID 기록(101 등)은 공공 광장 좌표로 만든 합성 경로, 짝수 ID(102 등)는 경로 없음이다. 실제 GPS 수집·OAuth·Garmin·Health·푸시 수신·원격 이미지·광고 응답·OTA·서버 validation은 별도 검증 대상이다. 캐릭터는 앱에 포함된 Skia 렌더러를 사용한다. 테스트 문의 응답은 `LOCAL-UI-QA-0001`이다. 앱 API adapter 외 native SDK의 네트워크 호출까지 차단하는 환경은 아니다.

통계의 시작·끝은 statisticsApi가 Z를 생략해 전송하는 UTC 시각이다. 로컬 응답도 UTC로 범위를 필터링하고 요청한 timeZone으로 날짜를 계산한다. 주·월은 일별, 연은 월별로 거리와 시간을 합산한다. 기간 경계 검증은 실행일과 같은 달의 기록만 월간 그래프에 포함되는지, 같은 날의 여러 러닝이 한 점으로 집계되는지 확인한다.

101은 직접 Garmin, 102는 Garmin Connect가 작성한 Health 기록의 합성 출처를 제공한다. 두 기록 모두 기기 모델명은 제공하지 않는다. 목록의 한 줄 수치·카드 안 출처, 상세 거리 우측의 연동 로고와 `기기 측정` 문구 제거를 확인할 수 있으며 실제 Garmin 수집·연동을 증명하지 않는다.

기록 상세의 큰 글자→기본 복귀에서는 요약 카드가 기본 3열·2열로 돌아오고 칼로리가 오른쪽 화면 밖으로 밀리지 않는지 확인한다. 확대 상태의 한 열과 같은 배율의 새 실행도 비교한다. `StatsGrid`의 카드 너비는 row/column 전환에서 이전 축의 flex basis를 재사용하지 않도록 기본 0+grow, 확대 100%를 사용한다.

Garmin fixture는 `available:false`로 준비 중 화면만 제공하며 외부 인가 흐름은 제공하지 않는다. QA 중 이 필드 누락으로 동일한 비활성 화면이 표시됐고, 종료 후 응답 타입을 명시해 정리했다. 실제 서비스가 준비 중이라는 뜻은 아니다.

종료 전 `scenario=guest` 또는 설정의 로그아웃을 실행해 합성 세션을 지운 뒤 QA Metro를 종료한다. 일반 실행은 flag를 제거한 `npm start`와 앱 완전 종료 후 재실행이다. synthetic token이 남아 있으면 정상 API 요청을 차단하므로 로그아웃 후 재실행한다.

검증: `npm run test:unit -- --runTestsByPath src/qa/fixtures.test.ts`, `npx tsc --noEmit`, 변경 파일 ESLint. 실제 화면 QA 보고서에는 사용한 scenario와 작업 트리 상태를 기록한다.

## 인앱결제 개발 서버 연동

UI QA를 끈 개발 앱에서 로그인과 약관 동의 후 `runtaeho-dev://user/store`를 연다. 운영과 합성 QA에서는 이 화면을 사용할 수 없다. [로컬 상품 표](../ios/Local.storekit)는 한국 가격을 점검하는 Xcode용 파일이다. 실제 개발 서버 연동은 Apple 샌드박스 또는 Google Play 테스트 상품을 사용한다. 개발 앱의 스토어 식별자는 양쪽 모두 상품 코드의 소문자 표기와 같다.

- 미구매 계정에서 별 충전 4종(30·120·270·810개), 한강 야경 3,000원, 광고 제거 3,900원, 일반 팩 9,900원을 확인한다. 차액 상품은 보이지 않아야 한다.
- 단품 구매 후 러닝·기록 상세·통계·내정보의 배너가 사라지고 팩은 6,000원만 표시된다. 업그레이드하면 황금 새싹 상의·하의·신발이 한 번씩 지급된다. 계정 전환이나 환불로 결제 직전 자격이 바뀌면 새 가격으로 자동 결제되지 않는다.
- 차액만 환불하면 의상만 회수하고 단품만 환불하면 배너만 다시 표시한다. 일반 팩은 광고 제거와 의상을 함께 복원·회수한다. 업그레이드 보유 중 단품을 환불한 계정에는 광고 제거만 다시 제시한다.
- 한강 야경은 팩과 별개다. 아침 운동장과 눈 덮인 언덕은 각각 500P·1,000P, 히어로 시티는 1,000P 또는 별 30개다. 황금빛 한강·벚꽃 산책로·딸기 우편길·달빛 물결은 각각 별 30개다. 딸기 우체부와 달빛 고양이 의상 8개는 각각 별 30개이며 딸기 운동화와 야간 러닝 팬츠는 1,000P로도 살 수 있다.

같은 유형에 포인트 전용, 선택형, 유료 재화 전용, 현금 전용을 각각 지정해 확인한다. 선택형은 포인트를 먼저 표시한다. 포인트가 부족해도 유료 재화로 자동 전환하지 않아야 한다. 여러 아이템 중 하나만 수단을 바꾸고 두 합계와 잔액을 확인한다. 한쪽이 부족하면 어느 쪽도 차감되지 않아야 한다. 무료 수령과 미판매 배경도 구분한다.

충전 상품이 준비되면 테스트 결제로 두 번 충전하고 각 거래가 한 번씩만 반영되는지 확인한다. 일부 사용 후 원거래 전액 환불로 유료 잔액이 음수가 되어도 러닝 포인트와 구매한 아이템은 유지돼야 한다. 포인트 구매는 계속 가능해야 한다.

개발 앱의 판매 매핑이 활성 상태이고 스토어가 가격을 반환하면 현금 전용 아이템을 구매할 수 있다. 테스트 계정에서 서포터 팩만 보유하면 배경이 열리지 않는지, 구매한 배경을 선택했다가 기본 한강으로 돌릴 수 있는지 확인한다. 판매 종료 후에도 보유한 배경이 남는지 확인한다. 배경 상품을 환불하고 보유 아이템을 다시 조회하면 다른 지급 근거가 없는 배경은 해제돼야 한다. 기존에 보유한 배경 아이템은 재구매 없이 선택할 수 있어야 한다.

## 인앱결제 로컬 검증

1. `npm ci` 후 iOS는 `cd ios && pod install`을 실행하고 앱 루트로 돌아온다. 결제 모듈을 추가한 네이티브 빌드가 필요하다. 구 바이너리에 OTA로 배포하지 않는다.
2. 앱 루트에서 `EXPO_PUBLIC_UI_QA=1 npm start -- --localhost`를 실행한다. 로컬 QA에서는 Metro가 별도 dotenv를 다시 합치지 않도록 해 `develop` 프로필을 유지한다.
3. iOS는 Xcode에서 `ios/app.xcworkspace`를 열고 `Local` 스킴의 Run → Options → StoreKit Configuration에 [Local.storekit](../ios/Local.storekit)이 선택됐는지 확인한다. 시뮬레이터에서 Run으로 시작한다. CLI로 설치·실행만 하면 Xcode 테스트 세션이 없어 `missing`이 나올 수 있다. Android는 `npm run android`로 실행한다.
4. 개발 앱이 Metro에 연결되고 초기 화면이 뜨면 `runtaeho-dev://qa?scenario=billing`을 연다. 합성 로그인은 필요 없다. 실기기와 Android는 조회만 가능하다. `unavailable`은 연결·조회 실패, `missing`은 해당 상품이 없음을 뜻한다. 둘 다 구매 버튼이 없어야 한다.
5. iOS 시뮬레이터에서 `ready`와 스토어가 반환한 가격·통화를 확인한다. `Test in StoreKit`을 연 후 **Xcode 테스트 및 무과금 표시**를 확인한다. 취소하면 `cancelled`, Ask to Buy를 켜고 요청하면 `pending`, 로컬 거래의 상품·환경·계정 식별자가 맞고 증빙이 있으면 `received`가 된다. 재시도는 뒤로 갔다가 링크를 다시 연다. 비소모성 상품 재구매는 Xcode의 StoreKit Transaction Manager에서 테스트 거래를 지운 뒤 확인한다.

`received`는 로컬 이벤트 수신만 의미한다. 임시 UUID를 사용하며 서버 전송, 권한 지급, 거래 완료 처리가 없다. 테스트 가격과 식별자는 판매 설정에 사용하지 않는다.

```sh
npm run test:unit -- --runTestsByPath src/features/billing/__tests__/store.test.ts src/qa/billing.test.tsx src/qa/fixtures.test.ts
```
