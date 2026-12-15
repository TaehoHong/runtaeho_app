# RunTaeho App

## 프로젝트 구성

휴대폰 앱과 워치 앱은 각각의 네이티브 프로젝트에서 빌드합니다.

| 프로젝트 | 진입점 | 개발 안내 |
| --- | --- | --- |
| iPhone | `ios/app.xcworkspace` | 아래 개발·배포 절차 |
| Android 휴대폰 | `android/` | 아래 개발·배포 절차 |
| Apple Watch | `watchos/RunTaehoWatch.xcodeproj` | [watchOS](watchos/README.md) |
| Wear OS | `wearos/` | [Wear OS](wearos/README.md) |

워치 프로젝트는 Expo·React Native 없이 빌드할 수 있습니다. iPhone 앱은
독립 watchOS 프로젝트의 결과물을 포함하며, Android 휴대폰과 Wear OS는
`shared/watchsync-android/`의 전송·저장 코드를 함께 사용합니다.
기록 동기화 계약과 검증 절차는 [워치 연동 안내](src/features/watchSync/README.md)를 참조합니다.

워치도 휴대폰과 같은 `local / development / production` 프로필을 사용합니다.
로컬·개발은 `.dev` 앱 ID와 개발 서명키를 공유하고, 운영은 기존 앱 ID를 사용합니다.
watchOS는 `WatchLocal / WatchDevelopment / WatchProduction` 스킴으로,
Wear OS는 `local / development / production` Gradle flavor로 빌드합니다.
구체적인 명령은 각 개발 안내에 있습니다.

## 개발

```bash
# 의존성 설치
npm install

# 개발 서버 실행
npm run start:local

# iOS 실행
npm run ios:local

# Android 실행
npm run android:local
```

## 테스트

```bash
# 단위/화면/훅 테스트
npm run test:all
```

## 새싹 캐릭터와 아이템 이미지 생성

`tools/sprout/`의 `draw.cjs`, `hair.json`, `items.json`을 수정하면 앱 루트에서 다음 순서로 실행합니다. 캐릭터와 아이템은 부위별로 저장하고 착용 시 합성합니다. 도감과 로딩 이미지는 대기 동작의 첫 프레임에서 생성합니다.

```bash
node tools/sprout/pack.cjs
npm run assets:generate-hair-colors
node tools/sprout/pack.cjs --verify
npm run assets:verify-hair-colors
```

- 색상별 헤어는 `assets/items/Hair/<colorId>/`에, 상의와 하의·신발은 `assets/items/Sprout/`에 생성합니다.
- 로딩 이미지는 `assets/images/icons/pixel-avatar.png`에 생성합니다.
- 기본 이미지 연결은 `src/shared/constants/images.ts`에서 관리합니다. 색상별 헤어 매핑은 `src/shared/constants/generated/hairColorImages.generated.ts`에 자동으로 생성합니다.

## Android 스플래시 에셋 생성

앱 루트에서 아래 순서로 실행합니다.

```sh
node tools/sprout/pack.cjs
npm run assets:generate-hair-colors
node tools/sprout/brand.cjs
node tools/sprout/brand.cjs --verify
```

마지막 생성기는 대기와 달리기 도트에서 폰과 워치 아이콘, iOS 시작 화면과 Android 5개 밀도별 로고를 만듭니다.
기존 `node tools/generate-android-splash.cjs` 명령도 같은 생성기를 실행합니다.
Android에서는 288dp 캔버스에 러너를 160dp로 가운데 정렬하고 두 모드 모두 초록색(`#59EC3A`)을 씁니다.
런처와 시작 화면은 새 네이티브 빌드에 반영됩니다.

## 배포

### 1. 앱 빌드 (앱스토어 심사 필요)

```bash
# Xcode에서 빌드
open ios/app.xcworkspace
# Product > Archive > Distribute App > App Store Connect
```

### 2. OTA 업데이트 (심사 불필요)

OTA 업데이트는 EAS 환경 변수를 사용한다. 배포 전 EAS `preview`/`production` 환경에 아래 값이 등록되어 있어야 한다.

- `EXPO_PUBLIC_GOOGLE_SERVER_CLIENT_ID`: Google Cloud OAuth의 `Web application` 타입 Client ID
- `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`
- `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`
- `EXPO_PUBLIC_API_BASE_URL`

휴대폰 OTA 스크립트는 iOS/Android 업데이트를 각각 발행한다.

```bash
# 스테이징 배포
npm run update:staging "메시지"

# 프로덕션 배포
npm run update:prod "메시지"

# 롤백
npm run update:rollback
```



### 상태 확인

```bash
eas update:list --branch production
```

### 앱스토어 심사가 필요한 경우

- 새 라이브러리 추가/삭제
- Expo SDK 업그레이드
- Skia 네이티브 라이브러리 변경
- `app.config.js` 네이티브 설정 변경
