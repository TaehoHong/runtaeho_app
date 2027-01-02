# 07. watchOS 코드 가이드

## 읽기와 근거 확인

[watchOS 계약](../AGENTS.md)에서 시작한다. 각 행의 소스·원본·테스트가 근거 경로다. `runtaeho_app` Git 저장소에서 관련 경로의 변경을 확인하고 현재 구현과 직접 연결된 소유자로 이어서 읽는다.

## Module Map

| 영역 | 소유 경로·진입점 | 대표 구현/심볼 | 관련 검증 근거 | 연결/책임 |
| --- | --- | --- | --- | --- |
| 앱·SwiftUI 진입 | [RunTaehoWatchApp](../RunTaehoWatch/RunTaehoWatchApp.swift) | [RunTaehoWatchApp](../RunTaehoWatch/RunTaehoWatchApp.swift) | [개발 원본](../README.md) | 앱·화면 구성 진입 |
| 운동 측정·파일 저장·전송 | [RunRecorder](../RunTaehoWatch/RunRecorder.swift) | [RunRecorder](../RunTaehoWatch/RunRecorder.swift) | [기록·전송 계약](../../src/features/watchSync/README.md) | HealthKit/CoreLocation/CoreMotion·현재 세션·체크포인트 파일 저장/복구·전송 |
| 체크포인트 모델·완료 페이로드 | [RunCheckpoint](../RunTaehoWatch/RunCheckpoint.swift) | [RunCheckpoint](../RunTaehoWatch/RunCheckpoint.swift) | [체크포인트 테스트](../Tests/RunCheckpointTests.swift) | 소유자·UUID·측정 원본·활동 시간과 완료 페이로드 검증 |
| 구간 센서 | [RunCheckpoint](../RunTaehoWatch/RunCheckpoint.swift) / [RunRecorder](../RunTaehoWatch/RunRecorder.swift) | addSensor / captureSegment | [체크포인트 테스트](../Tests/RunCheckpointTests.swift) | 구간 샘플·거리/활동 시간 기준점을 체크포인트에 보존하고 완료 JSON의 optional items로 전달한다. 내부 누적 필드는 업로드하지 않는다. 합계·타임라인을 완료 전에 검증하며 상세 없는 이전 체크포인트도 읽는다. |
| 아바타 | [WatchAvatar](../RunTaehoWatch/WatchAvatar.swift) / [RunView](../RunTaehoWatch/RunTaehoWatchApp.swift) | [RunRecorder](../RunTaehoWatch/RunRecorder.swift) / [폰 브리지](../../ios/WatchSync/RNWatchSyncBridge.swift) | [프레임 테스트](../Tests/WatchAvatarTests.swift) | 계정과 PNG를 하나의 WatchConnectivity application context로 수신하고 캐시한다. 현재 계정과 운동 소유자가 다르면 운동 화면에서 숨긴다. [폰 시트 규약](../../src/features/watchSync/README.md#avatar-delivery)에 따라 달리기는 12칸에서 8단계를 80ms 간격으로 재생한다. |
| 표시·설정 | [WatchDisplaySettings](../RunTaehoWatch/WatchDisplaySettings.swift) | [WatchDisplaySettings](../RunTaehoWatch/WatchDisplaySettings.swift) | [표시 설정 테스트](../Tests/WatchDisplaySettingsTests.swift) | 단위·표시 설정과 측정/전송 값의 분리 |
| 백그라운드 진입 | [WatchAppDelegate](../RunTaehoWatch/WatchAppDelegate.swift) | [WatchAppDelegate](../RunTaehoWatch/WatchAppDelegate.swift) | [실행 경로 원본](../../src/features/watchSync/README.md) | 플랫폼 백그라운드와 전송 수명주기 |
| 앱 아이콘 | [공유 AppIcon](../../ios/app/Images.xcassets/AppIcon.appiconset/Contents.json) | [워치 Resources](../RunTaehoWatch.xcodeproj/project.pbxproj) | 빌드된 앱의 Assets.car와 CFBundleIcons 확인 | 공유 카탈로그에서 watch 및 watch-marketing에만 글자 없는 전신을 사용한다. 1024px 원본과 각 역할의 규격을 유지하며 OS가 원형 마스크를 적용한다. |
| 빌드·프로필 | [project.pbxproj](../RunTaehoWatch.xcodeproj/project.pbxproj) / [Info.plist](../RunTaehoWatch/Info.plist) / [entitlements](../RunTaehoWatch/RunTaehoWatch.entitlements) | [app-profiles.json](../../scripts/app-profiles.json) | [빌드 프로필 확인](../Tests/verify-built-profile.py) | 지원 설정·식별자·권한·폰 참조 |

## Shared Capability Catalog

| 공유 기능 | 소유 구현/원본 | 사용·경계 |
| --- | --- | --- |
| 폰 중계·서버 확인 | [RNWatchSyncBridge](../../ios/WatchSync/RNWatchSyncBridge.swift) / [syncWatchRecords](../../src/features/watchSync/watchSyncService.ts) / [연동 계약](../../src/features/watchSync/README.md) | 워치 보관·폰 보관·인증 업로드의 각 소유 경계 |
| 프로필·버전 | [공개 프로필](../../scripts/app-profiles.json) / [버전 연계](../../scripts/version.js) / [폰 프로젝트 참조](../../ios/app.xcodeproj/project.pbxproj) | iOS 대상 버전·빌드번호 변경에만 Watch가 함께 갱신된다. Android 단독 릴리스는 Watch를 변경하지 않는다. |

## Conventions and Dependency Rules

완료 JSON의 구간 경계에서 활동 시간과 epoch 초의 버림으로 1초 차이가 생기면 `RunCheckpoint.completedData()`가 구간 경계만 조정한다. 전체 시각·활동 시간·거리와 원본 체크포인트는 보존한다.

측정·파일 저장/복구는 `RunRecorder`, 체크포인트 모델은 `RunCheckpoint`, 표시 설정은 `WatchDisplaySettings`의 현재 구조를 따른다. `RunCheckpoint`의 원본 식별자·소유자·측정 값과 `WatchDisplaySettings`의 표시 상태를 구분한다. 폰과 서버로 이어지는 계약은 동기화 원본에서 확인한다. 독립 워치 빌드는 Xcode 프로젝트, 폰 참조 관계는 폰 프로젝트가 소유한다. 기본 폰 타깃에는 Watch 빌드 의존성과 포함 단계가 없다. [배포 스크립트](../../scripts/deploy-store.sh)가 개발용 IPA에만 WatchDevelopment를 포함하고 [서명 도구](../../scripts/sign-ios.py)가 검증한다.

[RunCheckpoint](../RunTaehoWatch/RunCheckpoint.swift)는 복구한 운동을 마지막 저장 시점에 일시정지하고 구간을 닫는다. 원래 계정은 워치 또는 연결된 폰에서 재개하거나 종료할 수 있다. 재개하면 새 HealthKit 세션의 거리·활동 시간·칼로리를 기존 누적값에 더하고, 운동 ID·시작 시각·구간·경로를 보존한다. 재부팅 공백과 재개 전 좌표는 제외한다. 앱만 중단되어 HealthKit이 [활성 운동을 반환](https://developer.apple.com/documentation/healthkit/hkhealthstore/recoveractiveworkoutsession(completion:))하면 운동 시각을 대조해 해당 세션에 다시 연결한다.

일시정지 상태로 다시 연결된 HealthKit 운동의 누적 활동 시간이 늘었다면 `setWorkoutElapsed`가 확인 시각도 함께 저장한다. 다시 재부팅한 뒤 재개 없이 종료해도 해당 시각까지의 측정값을 보존한다.

저장 폴더 목록을 읽지 못하거나 `active.json`이 남아 있으면 새 운동을 시작하지 않는다. 파일을 읽었으나 디코딩에 실패한 경우에만 원본을 `.unreadable`로 옮긴다. 종료 시각이 저장된 체크포인트는 재실행 때 완료 파일로 옮기며, 같은 운동의 완료 파일이 이미 있으면 보존한다. `PendingWatchTransfers`는 불변 완료 파일의 소유자를 캐시한다. 워치 계정과 연결된 폰이 보낸 계정이 모두 원본과 일치할 때만 파일을 보내고, 소유자가 바뀌면 전송 대기를 취소하고 원본은 보존한다. [RunCheckpoint.acknowledge](../RunTaehoWatch/RunCheckpoint.swift)는 서버 기록 ID가 양수이고 소유자·운동 ID·출처가 일치할 때만 해당 완료 파일을 지운다.

[폰 보충 구간](../README.md#phone-coverage-after-a-watch-interruption)은 `RunCheckpoint`가 관리한다. 실측 도중 워치 운동이 끊기면 `interruptedAtMs`를 보낸다. 재개하면 `recoveryGaps`에 기간을 추가하고, 재개 없이 종료하면 실측 종료 시각과 별도로 `interruptedFinishMs`를 남긴다. 실시간 응답과 완료 파일 양쪽에서 같은 밀리초 값을 쓴다. 수동 일시정지·연결 끊김·동일한 HealthKit 세션 복구는 보충 구간을 만들지 않는다. `RunRecorder`는 복구 중 수신한 종료 요청의 소유자와 세션을 다시 대조하고 처리한다.

[WatchFinishButton](../RunTaehoWatch/RunTaehoWatchApp.swift)은 워치 자체 운동과 폰 제어에 동일하게 적용한다. 종료 버튼에서 손을 떼거나 밖으로 움직이거나 앱이 비활성화되면 대기를 취소한다. [WatchFinishHold](../RunTaehoWatch/WatchDisplaySettings.swift)는 연속으로 3초간 누른 경우에만 종료를 허용한다.

`RunRecorder`는 워치 홈이 활성화되고 로그인·건강·위치 권한이 이미 확인된 경우에만 최대 10초 동안 위치를 예열한다. 홈에서는 권한 창을 띄우지 않는다. 운동을 시작하면 같은 위치 구독을 이어받고, 홈 이탈·계정 변경·만료 시 사용하지 않은 구독을 종료한다. 직접 시작과 폰 요청 모두 HealthKit과 위치를 함께 준비하며, 경로와 시간의 기준은 실제 HealthKit 시작 시각이다. 확인이 늦어져도 이 시각 이후의 좌표만 보존한다.

워치에서 직접 시작하면 필요한 권한을 확인한 뒤 [WatchCountdownView](../RunTaehoWatch/RunTaehoWatchApp.swift)가 검은 화면에 Cafe24PROUP 숫자 3·2·1을 1초씩 표시한다. 동작 줄이기는 숫자 크기를 고정한다. [WatchStartCountdown](../RunTaehoWatch/WatchDisplaySettings.swift)의 3초와 HealthKit 준비가 모두 끝나면 운동 시작과 데이터 수집을 요청한다. 손목을 내려 비활성 상태가 되어도 카운트다운은 유지한다. 백그라운드 전환·화면 이탈·계정 변경 시 직접 시작 대기를 취소한다. 숫자가 끝나면 기존 지표에 `--`를 표시하며, 실제 측정과 저장이 확인되면 직접 시작한 워치에서 한 번만 시작 햅틱을 준다. 폰의 준비 후 시작 명령과 일시정지 재개에는 워치 카운트다운과 시작 햅틱이 없다.

심박·칼로리와 케이던스의 추가 권한 요청은 설정에서 시작한다. 일시정지 시 해당 시점에 유효한 값을 고정하고 재개 시 새 표본을 기다린다. 로컬 저장 성공 후 확인까지 거리·활동 시간·평균 페이스를 표시한다. 정상 전송 상태는 노출하지 않고 저장 오류와 복구 안내는 유지한다.

[폰에서 시작한 운동](../../src/features/watchSync/README.md#phone-run-display)은 [WatchAppDelegate](../RunTaehoWatch/WatchAppDelegate.swift)가 화면과 공유하는 `RunRecorder`에서 HealthKit을 준비한다. [WorkoutStart](../RunTaehoWatch/WorkoutStart.swift)는 준비 완료와 요청 ID를 모두 확인한 후 시작을 한 번만 허용한다. 직접 시작과 원격 시작 모두 운동 실행과 데이터 수집 성공이 확인되어야 체크포인트를 만들고 폰에 기록 중 상태를 전송한다. 상태와 측정값을 매초 전송하고 일시정지·재개·종료 명령을 받는다. 폰이 측정할 때만 `PhoneRun`이 동일한 지표 화면에서 폰으로 조작을 전달한다.

개발 빌드에서 `WatchStartTiming`은 이미 요청한 위치의 첫 유효 수신 시각과 운동 시작 후 첫 경로점 채택 시각을 구별한다. 요청 ID가 일치할 때만 기존 응답에 시각을 담는다. [아이폰 시작 지연 로그](../../src/features/watchSync/README.md#apple-watch-start-diagnostics)에서 같은 기기의 구간과 기기 간 추정 시간을 구분한다.

`RunRecorder`의 거리 원본은 HealthKit의 `distanceWalkingRunning` 누적 합계다. 경로의 좌표 유효성과 속도 유효성은 따로 검사한다. Core Location 속도 또는 속도 정확도가 음수이거나 유한하지 않으면 유효한 좌표를 유지하고 완료 파일의 필수 속도 필드에 결측값 0을 쓴다. 측정한 거리 0m는 전송할 수 있고, 거리 미측정은 좌표가 있어도 `.unmeasured`로 보관한다.

[WatchMetricValues.currentSpeed](../RunTaehoWatch/WatchDisplaySettings.swift)는 화면과 폰 실시간 전송에 함께 쓰인다. 속도는 측정 후 5초부터 만료되고 10m/s 초과 시 현재 속도·페이스 표시에서 제외한다. 경로에는 유효한 측정 속도를 보존한다. 정지 속도 0은 유효하고 현재 페이스는 표시하지 않는다. 심박·케이던스의 유효 시간은 30초다. 유효한 GPS 표본을 다시 받거나 운동을 저장하면 GPS 수신 안내를 지운다. GPS 상태 변화는 별도의 저장·전송 오류를 지우지 않는다.

[페이스 강조형 원본](../../../docs/04-design-rules.md)과 대조할 때 `RunView`의 홈·러닝·결과는 스크롤하지 않는다. 페이스의 단위는 min/km 또는 min/mi다. `WatchMetricGrid`와 설정 미리보기는 저장된 `top`을 크게, `middle`·`bottomLeft`·`bottomRight`를 그 아래 왼쪽부터 표시한다.

## Verification Map

작업 폴더는 `runtaeho_app/watchos/`이며 Xcode의 Swift compiler·SDK·대상을 사용한다. 실행 명령은 기존 README가 소유한다.

| 대상 | 명령·조건 원본 | 검증 범위 |
| --- | --- | --- |
| 독립 빌드·프로필 | [README — Build and open](../README.md#build-and-open) / [프로필 확인 스크립트](../Tests/verify-built-profile.py) | scheme·SDK·산출물 Info.plist와 공통 프로필 대응 |
| Swift 호스트 프로그램 | [README — Host regressions](../README.md#host-regressions) | [운동 준비·실행 순서와 중복 요청](../Tests/WorkoutStartTests.swift), RunCheckpoint의 거리·경로 독립성·복구, WatchDisplaySettings의 권한 판정·속도 오류·만료·정지·복귀, 카운트다운 초 경계와 확대·축소·동작 줄이기, 아바타 프레임 순서·재생 시간 |
| 러닝 화면 | 40mm 시뮬레이터에서 홈·카운트다운·러닝 중·일시정지·결과·폰 러닝·복구 안내 확인 | 카운트다운은 화면 중앙에 숫자만 보인다. 시작과 종료가 해당 상태의 첫 화면에 44pt 높이로 온전히 보이고 긴 운동 시간이 하단 버튼과 겹치지 않는다. |
| 폰 참조·버전 연계 | [README — Companion integration](../README.md#companion-integration) | 폰 프로젝트 참조·버전 설정 |

## 생성물과 환경 경로

[공유 AppIcon](../../ios/app/Images.xcassets/AppIcon.appiconset/Contents.json)은 앱 루트의 `node tools/sprout/brand.cjs --verify`로 확인한다. 운동 중 캐릭터는 폰에서 [36프레임 시트](../../src/features/character/skia/avatarImages.ts)를 받는다.

Xcode DerivedData와 빌드 산출물은 해당 도구가 소유한다. 앱·프로젝트·권한 소스는 위 Module Map, 서명·배포와 폰 참조 조건은 원본 README와 폰 배포 가이드를 따른다.
