# 07. Wear OS 코드 가이드

## 읽기와 근거 확인

[Wear OS 계약](../AGENTS.md)에서 시작한다. 각 행의 소유 소스·대표 구현·검증 자료가 근거 경로다. `runtaeho_app` Git 저장소의 관련 변경을 확인하고 현재 호출자·공유 소유자와 함께 읽는다.

## Module Map

| 영역 | 소유 경로·진입점 | 대표 구현/심볼 | 관련 검증 근거 | 연결/책임 |
| --- | --- | --- | --- | --- |
| 운동·실행 | [RunService](../app/src/main/java/com/runtaeho/wear/RunService.kt) | [운동 종료 사유](../app/src/main/java/com/runtaeho/wear/ExerciseCompletion.java) | [실행·측정 원본](../README.md) | Health Services·위치·foreground 실행·세션 |
| 전송 이벤트 | [WatchDataService](../app/src/main/java/com/runtaeho/wear/WatchDataService.kt) | [WatchDataService](../app/src/main/java/com/runtaeho/wear/WatchDataService.kt) | [연동 계약](../../src/features/watchSync/README.md) | 폰 연결·Data Layer·서버 확인 연계 |
| 워치 직접 시작 | [RunActivity](../app/src/main/java/com/runtaeho/wear/RunActivity.kt) / [LocalRunStart](../app/src/main/java/com/runtaeho/wear/LocalRunStart.kt) | [RunCountdownView](../app/src/main/java/com/runtaeho/wear/RunCountdownView.kt) | [준비·카운트다운 경계 검사](../app/src/testStandalone/java/com/runtaeho/wear/DisplayRegressionTests.java) | 신체 활동 권한과 다른 운동의 소유권을 확인하고 3·2·1을 각 1초씩 표시한다. 직접 시작을 확인한 첫 ACTIVE에서만 워치가 한 번 진동한다. 폰의 원격 시작과 일시정지 후 재개에는 워치 카운트다운이 없다. |
| 화면·표시 | [RunActivity](../app/src/main/java/com/runtaeho/wear/RunActivity.kt) / [RunDisplayPreferences](../app/src/main/java/com/runtaeho/wear/RunDisplayPreferences.kt) / [RunMetricDisplay](../app/src/main/java/com/runtaeho/wear/RunMetricDisplay.kt) / [LiveMetricSamples](../app/src/main/java/com/runtaeho/wear/LiveMetricSamples.kt) | [RunDisplayPreferences](../app/src/main/java/com/runtaeho/wear/RunDisplayPreferences.kt) | [표시·설정 호스트 테스트](../app/src/testStandalone/java/com/runtaeho/wear/DisplayRegressionTests.java) | Android Views·저장 설정·지표 표시 |
| 아바타 | [RunAvatarDrawable](../app/src/main/java/com/runtaeho/wear/RunAvatarDrawable.kt) / [WatchDataService](../app/src/main/java/com/runtaeho/wear/WatchDataService.kt) | [시트 형식](../../shared/watchsync-android/src/main/java/com/runtaeho/watchsync/AvatarSheet.kt) / [검증](../README.md#verification) | 소유자와 함께 저장한 PNG를 홈과 대표 지표 옆에 표시한다. 운동 소유자가 다르면 숨긴다. [폰 시트 규약](../../src/features/watchSync/README.md#avatar-delivery)에 따라 달리기는 12칸에서 8단계를 80ms 간격으로 재생한다. |
| 활동 시간·운동 점유 상태 | [ActiveTime](../app/src/main/java/com/runtaeho/wear/ActiveTime.java) / [ExerciseOwnership](../app/src/main/java/com/runtaeho/wear/ExerciseOwnership.java) | [ActiveTime](../app/src/main/java/com/runtaeho/wear/ActiveTime.java) | [기록 호스트 테스트](../app/src/testStandalone/java/com/runtaeho/wear/WatchRegressionTests.java) | 활동 시간 계산·Health Services에서 이 앱/다른 앱의 운동 점유 상태 판별 |
| 공통 저장·전송 | [WatchStore](../../shared/watchsync-android/src/main/java/com/runtaeho/watchsync/WatchStore.kt) / [WatchTransport](../../shared/watchsync-android/src/main/java/com/runtaeho/watchsync/WatchTransport.kt) / [WatchRecords](../../shared/watchsync-android/src/main/java/com/runtaeho/watchsync/WatchRecords.kt) | [WatchStore](../../shared/watchsync-android/src/main/java/com/runtaeho/watchsync/WatchStore.kt) | [호스트 하네스](../run-host-regressions.sh) | Android 폰·워치가 같은 소스 사용 |
| 빌드·프로필 | [settings.gradle](../settings.gradle) / [app/build.gradle](../app/build.gradle) | [app-profiles.json](../../scripts/app-profiles.json) | [빌드·서명 원본](../README.md) | 독립 :app root·variant·공유 sourceSets |

## Shared Capability Catalog

[WatchStore.recoverActive](../../shared/watchsync-android/src/main/java/com/runtaeho/watchsync/WatchStore.kt)는 같은 운동의 전송 대기 기록이나 서버 확인이 있으면 이전 진행본을 다시 열지 않는다. [RunService](../app/src/main/java/com/runtaeho/wear/RunService.kt)는 살아 있는 운동에 다시 연결한다. 운동이 사라졌다면 마지막 측정분을 일시정지 상태로 전송한다. [RunRecovery](../app/src/main/java/com/runtaeho/wear/RunRecovery.kt)는 계정 변경 시 측정을 중단하고 원래 계정이 이어 달릴 때 새 운동의 누적치만 기존 거리·시간·칼로리에 더한다. 시작 시각·세션·경로·구간을 유지한다. 종료하면 완료 기록과 요약을 저장한 뒤 진행본을 정리하고 서버 확인 뒤 전송 대기 기록과 요약을 지운다.

활동 중 운동이 사라지면 일시정지 메시지에 마지막 실측 시각 `interruptedAtMs`를 담는다. 이어 달리기가 실제로 시작되면 `recoveryGaps`에 공백을 누적해 실시간 메시지와 완료 파일에 함께 보낸다. 재개 없이 종료하면 `interruptedFinishMs`로 종료 조작 시각을 구분한다. 이 시각은 모두 Unix 밀리초다. 폰은 같은 세션에서 별도로 측정한 구간만 보충할 수 있다. 단순 연결 해제·수동 일시정지·계정 전환은 보충 구간을 만들지 않는다. [RunMetricDisplay](../app/src/main/java/com/runtaeho/wear/RunMetricDisplay.kt)는 거리 표본이 없으면 `distanceMeasured: false`를 보낸다.

워치 직접 측정과 폰 운동 제어는 [RunActivity](../app/src/main/java/com/runtaeho/wear/RunActivity.kt)의 같은 종료 버튼과 [FinishHold](../app/src/main/java/com/runtaeho/wear/RunCountdownView.kt)를 쓴다. 3초 동안 누르면 한 번만 종료하고, 손을 떼거나 화면을 벗어나거나 세션이 바뀌면 취소한다. 폰이 먼저 확정한 뒤 같은 계정·세션의 종료 요청이 도착하면 [WatchDataService](../app/src/main/java/com/runtaeho/wear/WatchDataService.kt)가 서비스 복구 전에도 요청을 저장한다. 재연결 시 복구를 시도하고 Android가 백그라운드 실행을 막으면 워치 앱을 열 때 재시도한다. [복구 및 종료 검증](../README.md#ending-and-recovering-a-run)을 따른다.

기존 운동에 다시 연결할 때 `RunRecovery.applyExerciseState`는 Health Services가 상태 전환 중이면 복구 상태를 유지한다. 처음으로 활동 중이거나 일시정지 상태임이 확인되면 저장한 종료 요청을 한 번 처리한다.

| 공유 기능 | 소유 구현/원본 | 사용·경계 |
| --- | --- | --- |
| Android 기록·저장·전송 | [watchsync-android](../../shared/watchsync-android/src/main/java/com/runtaeho/watchsync) / [Wear sourceSets](../app/build.gradle) / [폰 sourceSets](../../android/app/build.gradle) | 같은 공통 소스를 폰과 워치가 함께 컴파일 |
| 구간 센서 | [WatchRecords.captureInterval](../../shared/watchsync-android/src/main/java/com/runtaeho/watchsync/WatchRecords.kt) / [RunService](../app/src/main/java/com/runtaeho/wear/RunService.kt) | 누적 거리·활동 시간과 센서 sum/count의 구간 변화량을 items로 보존한다. 이전 체크포인트에는 상세를 만들어 넣지 않으며, 같은 전송/ACK 경로를 사용한다. host 회귀는 구간마다 다른 센서 값과 재시작 보관을 확인한다. 공통 기록 검사는 종료 시 누적 활동 시간과 전체 길이가 맞는 연속 구간의 내부 경계만 최대 1초 조정한다. 역행·합계 불일치는 보정하지 않는다. |
| 폰 중계 | [폰 네이티브 bridge](../../android/app/src/main/java/com/hongtaeho/app/watch) / [syncWatchRecords](../../src/features/watchSync/watchSyncService.ts) / [전송 계약](../../src/features/watchSync/README.md) | 워치 기록·폰 보관·인증 서버 업로드 |
| 공개 프로필 | [app-profiles.json](../../scripts/app-profiles.json) | 앱 ID·프로필·서명 정합의 공통 입력 |

## Conventions and Dependency Rules

`RunService`는 Health Services의 `ListenableFuture<Void>`가 `null`로 완료되면 명령 성공으로 처리한다. 운동 상태는 Health Services의 업데이트에서 반영한다.

새 운동의 거리·속도는 Health Services의 `DISTANCE_TOTAL`과 `SPEED`에서 얻는다. `RunService.onRegistered`에서 정밀 위치 권한·위치 포그라운드 서비스·GPS 제공자를 모두 사용할 수 있을 때 운동 GPS를 켠다. 그 외에는 워치 센서로 시작한다. 경로는 운동 중 Android GPS 제공자에서 별도로 수집하며 위치를 나중에 켜도 운동을 새로 시작하지 않는다. Health Services가 운동을 종료하면 기존 세션의 측정분을 저장하고 같은 계정의 폰에 종료 상태를 보낸다. 이전 빌드의 운동은 기존 Health Services 경로 표본을 계속 수집한다. 전환 재현 조건은 [README 검증 절차](../README.md#verification)를 따른다.

`RunActivity`는 직접 시작할 때 신체 활동 권한을 요청한다. 위치·심박·알림 허용은 설정에서 시작한다. `RunMetricDisplay`는 일시정지 시점을 기준으로 표본 유효성을 검사한다. `RunService`의 로컬 완료 요약은 서버 확인과 독립적으로 표시한다. 전송 대기·완료 문구는 숨기며 오류는 유지한다.

폰·워치에서 요청한 준비는 `RunService`가 함께 처리한다. 워치 홈에 직접 진입하면 연결된 계정과 이미 허용된 신체 활동·정밀 위치 권한으로 최대 10초 준비한다. START를 누르면 준비를 인계하고 기존 만료 시각을 넘겨도 카운트다운을 이어간다. 운동 소유권과 위치 사용 가능 여부를 확인한 뒤 `prepareExerciseAsync`에 `LOCATION`을 요청한다. 예열 중에는 시간·거리·경로를 저장하지 않는다. 위치를 얻지 못해도 센서로 시작할 수 있다. 시작 직전에 소유권을 재확인하며 ACTIVE를 받기 전에는 지표를 `--`로 표시한다. 계정 변경·취소·만료·화면 이탈은 사용하지 않은 준비만 해제한다.

[폰에서 시작한 운동](../../src/features/watchSync/README.md#phone-run-display)은 `WatchDataService`가 [RemoteRunStart](../app/src/main/java/com/runtaeho/wear/RemoteRunStart.kt)에 준비 요청을 보관하고 `RunService`를 미리 실행한다. Android가 백그라운드 실행을 제한하면 `RunActivity.onResume`에서 유효한 준비 요청만 다시 시도한다. 포그라운드 서비스가 준비되면 화면이 꺼져도 같은 폰·계정·세션의 시작 명령을 한 번만 처리한다. 준비 취소·만료·프로세스 재시작은 [기록 호스트 테스트](../app/src/testStandalone/java/com/runtaeho/wear/WatchRegressionTests.java)에서 검증한다. 운동 중 서비스가 상태와 측정값을 매초 전송하고 일시정지·재개·종료를 처리한다. 폰이 측정할 때만 같은 지표 화면에서 폰으로 조작을 전달한다.

`RunMetricDisplay.live`는 속도 표시·현재 페이스·폰 전송에 5초 미만인 0~10m/s 표본을 사용한다. 속도가 0이면 현재 페이스는 표시하지 않는다. 심박·케이던스는 30초까지 유효하다. 일시정지 중에는 정지 시각을 기준으로 판정한다. 누적 거리와 평균 페이스는 이 판정과 독립적이다.

현재 Kotlin/Java·Android Views 구조와 가까운 구현 스타일을 따른다. `RunService`의 측정 상태, 표시 클래스의 화면 값, 공통 저장/전송의 원본 기록을 구분한다. 공유 코드는 `shared/watchsync-android/`에서 소유하고 각 앱은 해당 소스·기존 계약에 연결한다.

독립 Gradle 설정은 `settings.gradle`과 `app/build.gradle`, 폰과의 식별자/서명 관계는 [README의 Signing identity](../README.md)를 따른다. [개발 배포](../../scripts/deploy-store.sh)에서만 폰 버전과 코드를 전달해 Firebase용 워치 APK를 별도로 만든다. 화면 원본은 [워치 Figma 원본](../../../docs/04-design-rules.md)에서 작업 대상 프레임을 확인한다.

## Verification Map

작업 폴더는 `runtaeho_app/wearos/`이다. JDK 17·Android SDK·선택 variant의 서명 자산을 사용한다.

| 대상 | 명령·조건 원본 | 검증 범위 |
| --- | --- | --- |
| 독립 프로젝트·variant 빌드/린트 | [README — Verification](../README.md#verification) / [앱 Gradle](../app/build.gradle) | 독립 :app·프로필·공유 sourceSets |
| 기록·표시 호스트 프로그램 | [run-host-regressions.sh](../run-host-regressions.sh) / [README의 입력 안내](../README.md#verification) | 컴파일 결과와 명시적 Android/Kotlin/org.json jar 경로 |
| 카운트다운 | 원형 워치에서 직접 시작·연속 탭·뒤로 가기·앱 이탈·권한 거부를 확인한다. | 검은 배경에 Cafe24PROUP 그라데이션 숫자만 표시한다. 애니메이션을 끄면 크기를 고정한다. 3초 전이나 취소 후에는 측정을 시작하지 않는다. |
| 러닝 화면 | 원형 180·192dp 에뮬레이터에서 홈·러닝 중·일시정지·결과·폰 러닝·설정 미리보기 확인 | 시작과 종료가 해당 상태의 첫 화면에 48dp 높이로 온전히 보인다. 대표 지표와 그 아래 세 지표를 각각 눌러 전환한다. |

호스트 하네스는 기본 `localDebug` 또는 `WATCH_TEST_VARIANT`가 가리키는 컴파일 결과를 참조한다. 입력·준비 명령은 위 원본을 따른다.

## 생성물과 환경 경로

[런처 아이콘](../app/src/main/AndroidManifest.xml)은 [공통 생성기](../../tools/sprout/brand.cjs)의 원형 PNG다. 기기 언어에 따라 한국어는 로그인 로고, 일본어는 [일본 스토어의 기존 로고](../../tools/sprout/wear-title-ja.png), 기본은 글자 없는 전신을 사용한다. 같은 `@mipmap/ic_launcher`에 기본·ko·ja별로 mdpi부터 xxxhdpi까지 96·144·192·288·384px를 제공한다. 시스템 앱 이름은 별도로 관리한다. 운동 중 캐릭터는 폰에서 [36프레임 시트](../../src/features/character/skia/avatarImages.ts)를 받는다. 앱 루트에서 `node tools/sprout/brand.cjs --verify`로 아이콘을 확인한다.

`app/build/`, `build/`, `.gradle/`, `.kotlin/`은 빌드·도구 산출물이다. 실제 프로젝트·소스 연결은 `settings.gradle`과 `sourceSets`를 기준으로 찾는다. 프로필·서명 파일의 위치와 상대 경로는 원본 Gradle과 README를 따른다.
