# Unity Character System to JavaScript Migration Plan

> Historical plan for the original Expo 54 migration. For the current Expo 56 integration, see the [replacement inventory](avatar-js-replacement-inventory.md). Screen wiring, script names and verification results below refer to the earlier checkout.

Referenced section: `/Users/hongtaeho/running/AGENT_TASK_PROMPTS.en.md` - `Mode: Initial Feature Development`.

## Status

이 문서는 조사, 승인, 구현 진행 상황을 함께 추적하는 마이그레이션 문서다.

현재 목표는 Unity opt-in 병행이 아니라 JavaScript/React Native Skia 캐릭터 런타임으로 기능을 완전히 대체하는 것이다. 앱 runtime accessor/root host는 이제 runtime selector/env flag 없이 JS Skia 경로만 사용한다. Unity native bridge와 iOS/Android app project wiring은 제거됐고, `/unity/RunTaehoUnity`는 보존 대상이며 이번 범위에서 수정/삭제하지 않는다. 남은 명칭 이슈는 API 계약에 묶인 `unityFilePath`뿐이며, 별도 승인 전에는 바꾸지 않는다. 기능별 대체 인벤토리는 `docs/avatar-js-replacement-inventory.md`에서 추적한다.

현재 완료된 구현 범위:
- retired 런타임 selector/env flag 제거
- Unity 기본 runtime adapter 추가 후 제거 완료
- Headless JS runtime shell 추가
- JS Skia runtime 등록을 위한 registry 추가
- JS Skia 단일 runtime registry/accessor 테스트 추가
- 앱 코드가 사용할 기본 runtime accessor 추가
- 러닝 속도/정지 제어 hook을 `useCharacterRuntimeControl`로 교체하고 runtime accessor 호출로 전환
- `useUnityReadiness`의 ready polling/wait 경로를 runtime accessor 호출로 전환
- `useUnityBootstrap`의 initial avatar sync/reattach resync 경로를 runtime accessor 호출로 전환
- `AvatarPreview`의 변경분 avatar sync를 runtime accessor 호출로 전환
- `useLeagueResultAnimation`의 결과 motion trigger를 runtime accessor 호출로 전환
- `AppStateProvider`의 foreground recovery/reset/resync 경로를 runtime accessor 호출로 전환
- `RunningView`의 focus sync, foreground recovery, 초기 stop 적용 경로를 runtime accessor 호출로 전환
- `useShareCharacterSync`의 share editor background/pose/time/transform/restore 명령을 character runtime accessor 호출로 전환
- `UnityView`의 ready reset fallback을 runtime accessor 호출로 전환
- `useAvatarViewModel`의 cancel restore sync를 runtime accessor 호출로 전환
- legacy `UnityViewModel`의 speed/stop/motion/avatar 명령을 runtime accessor 호출로 전환
- Android bridge README의 TypeScript 사용 예시를 runtime accessor 기준으로 갱신
- Unity/SPUM asset extraction read-only spike 추가
- 필수 SPUM motion 5개, unit prefab 2개, item sprite meta 115개를 검증하는 CLI 추가
- JS runtime용 SPUM manifest 생성 CLI 초안 추가. 생성물은 명시 out dir에만 쓰며 repo에는 커밋하지 않음
- JS runtime용 SPUM animation curve evaluator 추가
- JS renderer용 SPUM hierarchy world transform/render list builder 추가
- Unity sprite importer의 multi-sprite `internalID`, rect, pivot metadata 추출 추가
- Unity prefab의 `SPUM_MatchingList.matchingTables` 추출 추가. JS slot matching은 path 추측이 아니라 Unity의 `PartType`/`Structure`/renderer fileID를 기준으로 한다
- avatar item payload를 SPUM item sprite metadata와 연결하는 resolver 추가
- resolved avatar sprite를 SPUM render list에 적용하는 순수 TS 단계 추가
- 실제 Unity-derived manifest로 Hair/Cloth/Pant가 matching slot에 적용되는 통합 테스트 추가
- SPUM manifest, motion, normalized time, avatar items를 한 번에 평가해 JS renderer가 소비할 frame model을 만드는 builder 추가
- `JsCharacterRuntime` shell이 optional SPUM manifest를 주입받아 current frame model을 계산할 수 있게 연결
- `JsCharacterRuntime` shell이 optional asset manifest를 주입받아 current render layer model을 계산할 수 있게 연결
- `JsCharacterRuntime` shell이 JS renderer capture provider를 주입받으면 `captureAvatar()`에서 JS 캡처 결과를 반환할 수 있게 연결
- `--verify`가 generated runtime manifest의 JS frame runtime readiness까지 검사하도록 확장. Hair/Cloth/Pant slot, category-level sub-sprite support, partial item count를 리포트한다
- JS frame model이 missing sub-sprite slot을 unresolved로 보고하면서, 기본적으로 해당 slot sprite를 `null`로 비우도록 확정
- renderer-independent draw command 변환 계층 추가. `SpumCharacterFrame`을 image, source rect, pivot, transform, skip reason이 포함된 command/report로 변환한다
- generated asset manifest를 renderer-independent draw command와 연결하는 binding 계층 추가. draw command의 Unity image path가 output bundle path로 매핑되는지 검증한다
- generated atlas manifest를 renderer-independent draw command와 연결하는 binding 계층 추가. draw command의 Unity image path와 source rect가 atlas PNG path와 atlas 내부 source rect로 매핑되는지 검증한다
- bound draw command를 renderer layer geometry로 변환하는 계층 추가. source size, pivot, pixels-per-unit, world transform을 renderer가 소비할 layer model로 정리한다
- renderer layer geometry를 canvas-space scene sprite model로 투영하는 순수 TS 계층 추가. origin과 pixels-per-unit은 호출자가 제공한다
- Unity 전체 PNG meta를 `spriteAssets` catalog로 추출하고, prefab sprite guid가 image source로 매핑되는지 readiness verify에서 검사한다
- JS runtime image asset plan 추가. Unity PNG를 복사하거나 커밋하지 않고, item sprite와 prefab sprite ref가 필요로 하는 image 목록, 실제 파일 존재 여부, unmapped prefab sprite ref를 dry-run으로 검증한다
- JS runtime image asset writer 추가. `--write-assets --out-dir <dir>`가 명시된 경우에만 필요한 PNG 119개와 `spum-runtime-assets.generated.json`을 output directory에 쓴다
- JS runtime image asset manifest에 category grouping을 추가했다. category별 atlas packer는 이 grouping을 입력으로 사용한다
- category별 atlas writer 추가. `--write-atlases --out-dir <dir>`가 명시된 경우에만 category atlas PNG와 `spum-runtime-atlases.generated.json`을 output directory에 쓴다
- React Native Skia production dependency 설치 및 iOS Pod 반영 완료
- generated runtime bundle output 위치 확정 및 적용. metadata는 `src/features/character/generated/`, atlas PNG는 `assets/character/generated/spum/atlases/`에 둔다
- generated atlas asset map 추가. `SPUM_RUNTIME_ATLAS_ASSETS`가 atlas PNG를 정적 `require`로 노출한다
- 기본 runtime을 `js-skia` 단일 경로로 전환하고 `EXPO_PUBLIC_CHARACTER_RUNTIME` selector/env flag API를 제거했다
- runtime accessor는 더 이상 `UnityService`를 lazy-load하지 않고 generated JS Skia runtime만 자동 등록한다
- character runtime interface에서 retired `showUnity`/`hideUnity` display methods를 제거했다
- generated JS Skia runtime을 자동 등록한다. 수동 등록 runtime이 있으면 수동 등록 runtime을 우선한다
- `GlobalCharacterHost` 추가. 현재는 `GlobalJsCharacterHost`만 lazy-load하며 `GlobalUnityHost` branch를 갖지 않는다
- 앱 root는 직접 `GlobalUnityHost`가 아니라 `GlobalCharacterHost`를 mount한다. 루트 route transparency 테스트도 global character host 기준으로 갱신했다
- `GlobalJsCharacterHost` 추가. character viewport store의 active viewport 좌표를 사용해 같은 화면 영역에 JS Skia surface를 표시한다
- 러닝 화면은 `useCharacterBootstrap`, `useCharacterViewportStore`, `CharacterLoadingState`를 사용한다. 화면 코드와 러닝 테스트는 더 이상 `useUnityBootstrap`, `useUnityStore`, `UnityLoadingState`를 직접 사용하지 않는다
- `GlobalJsCharacterHost`의 overlay와 viewport에 실제 기기 UI hierarchy 검증용 stable `testID`/`nativeID`를 추가했다. overlay는 `global-js-character-host-overlay`, viewport는 `global-js-character-host-viewport`/`global-js-character-host-viewport-<owner>`로 식별한다. Android 측정 안정성을 위해 실제 `measureInWindow` 대상인 viewport host도 `collapsable={false}`로 native hierarchy에 유지한다
- `SpumSkiaCharacterSurface` 추가. generated atlas, SPUM render layer, canvas scene projection, Skia atlas draw batch를 연결한다. 실제 기기 UI hierarchy 검증을 위해 wrapper view가 `spum-skia-character-surface` `testID`/`nativeID`를 노출한다. Skia `Canvas`의 내부 native id는 draw tree와 native view 연결에 쓰이므로 app 검증용 `nativeID`로 덮어쓰지 않는다
- JS Skia surface가 mount되면 `JsCharacterRuntime.captureAvatar()`가 Skia canvas snapshot provider를 통해 JS 캐릭터 캡처를 사용할 수 있게 연결했다
- 공유 export canvas는 항상 inline JS Skia character surface를 포함한다. 이 inline surface는 전역 capture provider를 덮어쓰지 않고, export capture가 normalized time으로 제어한 정지 프레임을 캡처하도록 자체 30fps auto-advance polling도 끈다. 실제 기기 공유 캡처 검증을 위해 wrapper는 `share-inline-js-character-surface` `testID`/`nativeID`를 노출하고 `collapsable={false}`로 native hierarchy에 유지한다
- 공유 export 서비스는 runtime/platform 분기 없이 export stage `captureRef` 결과를 공유 이미지 URI로 사용한다. Android Unity native composition fallback은 production share service에서 제거했다
- 공유 editor background option은 `unity`/`unityBackgroundId`가 아니라 `scene`/`sceneBackgroundId`를 사용한다. preview viewport style도 `characterViewport`로 전환했다
- 공유 캡처 직전에는 editor의 최신 background, pose, normalized time, position, scale, rotation, visibility를 runtime에 다시 flush한다. slider/live update throttle 때문에 runtime에 마지막 값이 아직 반영되지 않은 경우에도 export는 React state의 최신 값을 기준으로 한다
- 공유 편집기 pose/timeline device 검증을 위해 `PoseSelector`가 각 필수 모션 버튼을 `share-pose-option-<MOTION>` `testID`/`nativeID`로 노출하고, normalized time slider를 `share-pose-timeline-slider`로 노출한다. 대상 모션은 `IDLE`, `MOVE`, `ATTACK`, `DAMAGED`, `DEATH`다
- `JsCharacterRuntime`은 state 변경 listener를 제공하고, `SpumSkiaCharacterSurface`는 이 이벤트를 구독해 auto-advance polling이 꺼져 있어도 최신 runtime state로 다시 렌더한다. listener 오류는 warning으로 격리해 캐릭터 명령과 다른 listener 호출을 막지 않는다. 공유 export는 pre-capture flush 후 한 animation frame을 기다린 다음 `captureRef`를 호출한다
- 공유 편집기 loading 판정은 native Unity rendered viewport를 기다리지 않고 JS runtime initialization 완료를 기준으로 풀린다
- 공유 export surface 준비는 native Unity rendered viewport settle을 기다리지 않고 React Native export stage bounds를 기준으로 resolve한다
- 공유 편집기 sync hook은 `useShareCharacterSync`로 전환했다. production share editor/export 경로는 `useCharacterBootstrap`, `useCharacterViewportStore`를 사용하며, native Unity rendered viewport settle helper였던 `shareCharacterSurfaceReady`는 삭제했다. boundary test는 production TS/TSX 코드가 retired Unity feature/store 모듈을 다시 import하지 못하도록 막는다
- `useCharacterBootstrap`을 standalone hook으로 전환했다. 더 이상 `useUnityBootstrap`/`UnityBridge`를 감싸지 않고, character runtime accessor의 `waitForReady()`와 `syncAvatar()`로 ready 및 initial avatar sync를 처리한다
- `JsCharacterRuntime.advanceAnimationTime()` 추가. JS surface polling이 speed와 motion duration을 기준으로 normalized time을 진행해 running MOVE 애니메이션이 자동 재생될 수 있게 했다
- `CharacterLoadingState`를 standalone character 컴포넌트로 전환했다. 더 이상 `UnityLoadingState`/`UnityPlaceholder`를 감싸지 않으며, running/avatar/league 화면은 동일 props 계약으로 character loading placeholder를 사용한다
- `useCharacterViewportStore`를 standalone Zustand store로 전환했다. 더 이상 `useUnityStore`를 re-export하지 않으며, `GlobalJsCharacterHost`도 Unity store/layout helper import 없이 character viewport store와 character viewport util만 사용한다
- `AppResetService`와 test reset helper는 더 이상 `useUnityStore.resetUnityState()`를 호출하지 않고 `useCharacterViewportStore.resetCharacterViewportState()`를 호출한다. character viewport store의 legacy `resetUnityState` alias도 제거했다
- `src/features/unity`의 TS/TSX Unity service/hooks/components/viewmodels/TS bridge facade와 `src/stores/unity`를 삭제했다
- iOS Swift/Obj-C/C++ Unity bridge files, Xcode UnityFramework/workspace/project references, Android Unity bridge package/module files, Gradle `unityLibrary` wiring, and Unity ProGuard rules were removed
- `npm run assets:verify-spum-runtime`는 더 이상 `/unity/RunTaehoUnity`를 읽어 재생성 비교하지 않고, committed generated manifest/atlas/assets의 자체 일관성을 검증한다
- `assets:generate-spum-runtime`의 Unity source-project generation 경로를 은퇴시켰다. 이 스크립트는 더 이상 기본값으로 `/unity/RunTaehoUnity`를 읽지 않고 은퇴 메시지로 종료한다
- `tools/extract-spum-metadata.cjs`는 더 이상 기본 Unity source path를 갖지 않는다. legacy SPUM metadata inspection은 명시 `--unity-root`가 있을 때만 가능하다
- `CharacterMotion` 타입을 UnityTypes에서 분리해 character runtime package 내부 타입으로 옮겼다. `characterUnityBoundary.test.ts`가 character feature 내부의 `~/features/unity/types/UnityTypes` import를 금지한다
- 아바타 프리뷰는 `useCharacterBootstrap`, `useCharacterViewportStore`, `CharacterLoadingState`를 사용한다. `AvatarPreview` production 경로는 더 이상 `useUnityBootstrap`, `useUnityStore`, `UnityLoadingState`를 직접 import하지 않는다
- 아바타 내부 helper 명칭은 `getSpumPartName`, `getCategorySpumPartName`, `CHARACTER_PREVIEW`로 전환했다. 서버/API field인 `unityFilePath`는 계약 변경 승인 전까지 유지한다
- 리그 결과 hook/view는 `useCharacterBootstrap`, `useCharacterViewportStore`, `CharacterLoadingState`를 사용한다. 리그 결과 production 경로는 더 이상 `useUnityBootstrap`, `useUnityStore`, `UnityLoadingState`를 직접 import하지 않는다
- Unity의 Hair renderer color tint 동작에 맞춰 JS render layer/Skia atlas batch가 hairColor를 sprite별 tint로 전달한다
- SPUM prefab node path가 `UnitRoot/Root/...`이고 animation clip path가 `Root/...`인 구조를 반영해, renderer pose lookup이 prefab wrapper root를 한 단계 벗긴 path도 매칭하도록 수정했다. 이 수정 후 generated JS Skia runtime은 `ATTACK` normalized time 변화에 따라 다른 render layer transform을 만든다
- Android Skia `Atlas`의 transform update가 화면에 정지 상태로 남는 문제를 피하기 위해 `SpumSkiaCharacterSurface`가 frame revision을 Skia `Group` key에 반영한다. 추후 성능 검증 후 worklet/UI-thread update 방식으로 최적화해야 한다
- dev-only smoke overlay는 자체 keyframe timer로 animation proof를 만들기 때문에 `SpumSkiaCharacterSurface`의 30fps auto-advance polling을 끄도록 분리했다. Android emulator에서 smoke overlay와 surface가 동시에 polling하며 ANR dialog를 유발하던 상태를 줄이기 위한 안정화다. 최신 smoke overlay는 `New_Hair_01`, `New_Cloth_10`, `New_Pant_10` 샘플 장착과 `IDLE`, `MOVE`, `ATTACK`, `DAMAGED`, `DEATH` 5개 필수 모션 keyframe 순환을 함께 실행한다. overlay `nativeID`는 `character-runtime-smoke-overlay-<MOTION>-<revision>` 형태라 실제 기기 스크린샷 자동화가 특정 모션 프레임을 기다릴 수 있다. smoke overlay는 singleton generated runtime을 공유하지 않고 isolated generated runtime을 생성하며, global JS capture provider도 등록하지 않는다
- generated JS Skia runtime은 `IDLE`, `MOVE`, `ATTACK`, `DAMAGED`, `DEATH` 모든 required SPUM motion에서 atlas-backed render layer를 생성하고 missing asset/geometry 없이 통과하는 테스트를 추가했다
- Android native `assembleDebug` 검증 완료. Skia Gradle/CMake, Unity Android library, app CMake, APK packaging까지 통과했다
- Android emulator dev-client에서 `EXPO_PUBLIC_CHARACTER_RUNTIME=js-skia` Metro bundle 로딩을 확인했다. `exp+app://expo-development-client?url=http%3A%2F%2Flocalhost%3A8081` 딥링크로 앱을 실행했고 로그인 화면까지 진입했다. 이 검증 중 Sentry console breadcrumb가 non-string argument에서 throw하던 기존 방어 코드 문제를 수정했다
- Android emulator dev-client에서 `EXPO_PUBLIC_CHARACTER_RUNTIME=js-skia EXPO_PUBLIC_CHARACTER_SMOKE=1` smoke overlay를 확인했다. 로그인 전 화면에서 generated SPUM atlas 기반 JS Skia 캐릭터가 표시됐다. 이 smoke path는 `__DEV__` + explicit smoke flag에서 mount된다
- Android emulator smoke overlay에서 animation screenshot pixel-diff를 확인했다. `/private/tmp/runtaeho-js-skia-remount-anim-a.png`와 `/private/tmp/runtaeho-js-skia-remount-anim-b.png` 비교 결과 overlay 포함 영역 `{x:880,y:450,w:260,h:260}`에서 5,470 pixels changed, changedRatio 0.08091715976331361로 측정됐다
- Android emulator post-fix smoke에서 `Pixel_9_Pro_XL` AVD를 data wipe + `-partition-size 8192`로 재부팅하고 debug APK를 설치했다. `EXPO_PUBLIC_CHARACTER_RUNTIME=js-skia EXPO_PUBLIC_CHARACTER_SMOKE=1` Metro bundle을 `exp+app://expo-development-client?url=http%3A%2F%2F10.0.2.2%3A8081`로 로드했고, 로그인 화면 위 `character-runtime-smoke-overlay`/`spum-skia-character-surface` mount를 UI hierarchy에서 확인했다. `/tmp/runtaeho-js-skia-smoke-after-fix-anim-a.png`와 `/tmp/runtaeho-js-skia-smoke-after-fix-anim-b.png` 비교 결과 overlay bounds `{x:648,y:360,w:660,h:660}`에서 5,470 pixels changed, changedRatio 0.012557392102846648였다. 같은 post-fix logcat sample에서 ANR row는 0개였다
- iOS generic simulator build는 UnityFramework 제거 후 `xcodebuild -quiet -workspace ios/app.xcworkspace -scheme app -configuration Debug -destination generic/platform=iOS\ Simulator CODE_SIGNING_ALLOWED=NO build`로 통과했다
- iOS simulator dev-client smoke에서 `Canvas.nativeID` override를 제거한 뒤 JS Skia 캐릭터 렌더링을 확인했다. `xcrun simctl launch booted com.runtaeho.runtaeho --initialUrl http://localhost:8081`로 실행했고, `/private/tmp/runtaeho-ios-js-skia-smoke-scale-2.png`와 `/private/tmp/runtaeho-ios-js-skia-smoke-scale-2-b.png` 비교 결과 smoke overlay 내부 `{x:514,y:364,w:652,h:652}`에서 non-white pixels 12,722개, changed pixels 12,627개, changedRatio 0.029703319658248333였다. 이 과정에서 Skia `Canvas`에 app용 `nativeID`를 넘기면 내부 Skia native id가 덮여 blank surface가 되는 원인을 수정했고, atlas `sourceRect.x/y`가 destination transform을 밀어내지 않도록 local sprite transform 계산을 복구했다
- rendering integration tests는 더 이상 `/unity/RunTaehoUnity` source project를 직접 읽지 않는다. `spumCharacterFrame.test.ts`, `spumRenderList.test.ts`, `spumAvatarRenderList.test.ts`, `spumFrameDrawCommands.test.ts`는 committed generated manifest/atlas bundle인 `SPUM_RUNTIME_MANIFEST`와 `SPUM_RUNTIME_ATLAS_MANIFEST`를 검증 source로 사용한다
- 삭제된 Unity JS/store 모듈을 가짜로 되살리던 virtual Jest mocks를 핵심 화면/runtime 테스트에서 제거했다. `characterUnityBoundary.test.ts`는 production `src`/`app` TS/TSX 전체에서 `~/features/unity`와 `~/stores/unity` import 재도입을 차단한다
- Android `adb devices -l`에는 연결된 device가 없다. `xcrun devicectl list devices` 기준 iOS physical devices는 모두 `unavailable`이라 앱 설치/런타임 smoke는 실행하지 않았다. 이후 사용자가 이번 범위의 실기기 검증은 패스한다고 결정했다

아직 하지 않은 범위:
- 실제 iOS/Android physical device에서 JS Skia surface 표시 검증. 이번 범위에서는 사용자 결정으로 패스한다
- 로그인 이후 화면에서 `GlobalJsCharacterHost`/`SpumSkiaCharacterSurface` end-to-end 표시 검증
- Android smoke overlay가 아닌 실제 로그인 이후 캐릭터 화면에서 animation visual proof 재검증
- Unity/SPUM 대비 visual parity 검증 및 보정
- running playback을 UI thread/worklet 기반으로 최적화
- 실제 공유 편집기 export flow에서 JS capture 결과가 배경/텍스트 overlay와 동일하게 합성되는지 end-to-end 검증
- `/unity/RunTaehoUnity` source project는 삭제/수정하지 않는다. app runtime/build verify, rendering tests, SPUM bundle verify는 더 이상 이 project를 필요로 하지 않는다
- backend/API item field `unityFilePath` 명칭 변경 여부 결정. API 계약 변경이므로 승인 없이 진행하지 않는다
- JS runtime은 이미 app default 단일 경로다. 남은 항목은 실제 device parity 검증이다

최근 검증:
- `npm test -- --runInBand --silent` passed: 100 suites, 424 tests.
- `npx tsc --noEmit --pretty false` passed.
- `npm run lint` passed.
- `npm run assets:verify-spum-runtime` passed with self-contained generated bundle verification.
- `git diff --check` passed.
- `./gradlew :app:compileDebugKotlin` passed: Android BUILD SUCCESSFUL.
- `xcodebuild -quiet -workspace ios/app.xcworkspace -scheme app -configuration Debug -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO -derivedDataPath /private/tmp/runtaeho-ios-js-build-latest build` passed with exit 0.
- `npm test -- SpumSkiaCharacterSurface.test.tsx spumSkiaAtlasBatches.test.ts CharacterRuntimeSmokeOverlay.test.tsx --runInBand --silent` passed: 3 suites, 10 tests.
- iOS simulator smoke after Skia native id fix passed visually and by pixel diff: `/private/tmp/runtaeho-ios-js-skia-smoke-scale-2.png` vs `/private/tmp/runtaeho-ios-js-skia-smoke-scale-2-b.png`, overlay region `{x:514,y:364,w:652,h:652}`, non-white pixels 12,722, changed pixels 12,627, changedRatio 0.029703319658248333.
- `npm test -- spumCharacterFrame.test.ts spumRenderList.test.ts spumAvatarRenderList.test.ts spumFrameDrawCommands.test.ts --runInBand --silent` passed: 4 suites, 22 tests, using committed generated bundle instead of `/unity/RunTaehoUnity`.
- `npm test -- spumMetadataExtractor.test.ts --runInBand --silent` passed: 1 suite, 21 tests.
- `npm test -- AppStateProvider.lifecycle.test.tsx AvatarPreview.initialSync.test.tsx useAvatarViewModel.test.ts useCharacterRuntimeControl.test.tsx RunningView.characterRecovery.test.tsx RunningView.androidBack.test.tsx useLeagueResultAnimation.test.ts LeagueResultCharacterView.test.tsx useShareEditor.recovery.test.tsx useShareExportSurface.test.tsx ShareEditorScreen.loading.test.tsx ShareEditorScreen.exitBehavior.test.tsx characterRuntime.test.ts GlobalCharacterHost.test.tsx GlobalJsCharacterHost.test.tsx CharacterLoadingState.test.tsx useCharacterBootstrap.test.tsx characterViewportStore.test.ts characterUnityBoundary.test.ts --runInBand --silent` passed: 21 suites, 92 tests.
- `adb devices -l` returned no attached Android devices.
- `xcrun devicectl list devices` showed iOS physical devices only in `unavailable` state; no app install/run validation was performed in this slice.
- `npm test -- characterUnityBoundary.test.ts JsCharacterRuntime.test.ts ShareEditorScreen.loading.test.tsx ShareEditorScreen.exitBehavior.test.tsx useShareEditor.recovery.test.tsx useShareExportSurface.test.tsx --runInBand --silent` passed: 6 suites, 47 tests.
- `npm test -- characterUnityBoundary.test.ts spumAvatarSpriteResolver.test.ts AvatarPreview.initialSync.test.tsx useAvatarViewModel.test.ts --runInBand --silent` passed: 4 suites, 14 tests.
- `npm test -- shareService.captureViewAsImage.test.ts --runInBand --silent` passed: 1 suite, 5 tests.
- `npm test -- spumMetadataExtractor.test.ts --runInBand --silent` passed: 1 suite, 21 tests.
- `npm test -- spumMetadataExtractor.test.ts characterUnityBoundary.test.ts --runInBand --silent` passed: 2 suites, 31 tests. This locks retired source generation and production Unity boundary checks.
- `npm run assets:verify-spum-runtime` passed.
- `npm test -- characterUnityBoundary.test.ts characterRuntime.test.ts generatedJsSkiaCharacterRuntime.test.ts characterRuntimeFactory.test.ts characterRuntimeRegistry.test.ts GlobalCharacterHost.test.tsx CharacterRuntimeSmokeOverlay.test.tsx shareService.captureViewAsImage.test.ts useShareExportSurface.test.tsx ShareEditorScreen.exitBehavior.test.tsx useShareEditor.recovery.test.tsx --runInBand --silent` passed: 12 suites, 57 tests.
- `npm test -- CharacterLoadingState.test.tsx AvatarPreview.initialSync.test.tsx RunningView.characterRecovery.test.tsx RunningView.androidBack.test.tsx LeagueResultCharacterView.test.tsx --runInBand --silent` passed: 5 suites, 16 tests.
- `npm test -- characterUnityBoundary.test.ts generatedJsSkiaCharacterRuntime.test.ts JsCharacterRuntime.test.ts spumCharacterFrame.test.ts CharacterRuntimeSmokeOverlay.test.tsx --runInBand --silent` passed: 5 suites, 26 tests.
- `npm test -- shareService.captureViewAsImage.test.ts ShareEditorScreen.exitBehavior.test.tsx useShareExportSurface.test.tsx useShareEditor.recovery.test.tsx --runInBand --silent` passed: 4 suites, 24 tests.
- `npm test -- characterUnityBoundary.test.ts characterRuntimeConfig.test.ts characterRuntimeFactory.test.ts characterRuntimeRegistry.test.ts characterRuntime.test.ts GlobalCharacterHost.test.tsx --runInBand --silent` passed: 8 suites, 43 tests.
- `npm test -- useShareExportSurface.test.tsx CharacterRuntimeSmokeOverlay.test.tsx useShareEditor.recovery.test.tsx ShareEditorScreen.exitBehavior.test.tsx --runInBand --silent` passed: 4 suites, 21 tests.
- `npm test -- AppResetService.characterBoundary.test.ts characterViewportStore.test.ts AppStateProvider.lifecycle.test.tsx authStore.test.ts useAuth.test.tsx LoginView.test.tsx --runInBand --silent` passed: 6 suites, 17 tests.
- `npm test -- characterViewportStore.test.ts useShareEditor.recovery.test.tsx AppResetService.characterBoundary.test.ts --runInBand --silent` passed: 3 suites, 14 tests.
- `npm test -- characterUnityBoundary.test.ts GlobalJsCharacterHost.test.tsx GlobalCharacterHost.test.tsx CharacterLoadingState.test.tsx useCharacterBootstrap.test.tsx characterRuntime.test.ts useCharacterRuntimeControl.test.tsx RunningView.characterRecovery.test.tsx RunningView.androidBack.test.tsx AvatarPreview.initialSync.test.tsx useAvatarViewModel.test.ts useLeagueResultAnimation.test.ts LeagueResultCharacterView.test.tsx ShareEditorScreen.exitBehavior.test.tsx ShareEditorScreen.loading.test.tsx useShareExportSurface.test.tsx useShareEditor.recovery.test.tsx AppStateProvider.lifecycle.test.tsx --runInBand --silent` passed: 20 suites, 84 tests.
- `npm test -- --runInBand --silent` passed: 100 suites, 424 tests.
- `npx tsc --noEmit --pretty false` passed.
- `npm run lint` passed.
- `npm run assets:verify-spum-runtime` passed.
- `git diff --check` passed.
- Older generic iOS device-target preflight failed at app target link with React Native Debug/new-arch/prebuilt core undefined symbols. That device-target path is outside the current user-approved acceptance scope; the current iOS simulator build passes.
- `adb devices -l` returned no attached Android devices. `xcrun xctrace list devices` showed only the Mac under `Devices`; available iPad/iPhone entries are under `Simulators`, and previously attached iPad/iPhone/Watch entries are under `Devices Offline`. No connected iOS physical device is currently available for app install/run.

## Fixed User Decisions

- Unity 런타임/브리지/프로젝트 연결은 `runtaeho_app` 안에서 최종적으로 제거한다. `/unity/RunTaehoUnity` 프로젝트 자체는 보존한다.
- 기본 캐릭터 런타임은 JS Skia다.
- `EXPO_PUBLIC_CHARACTER_RUNTIME=unity`는 retired switchback flag이며 앱 runtime/root host 선택에서 무시된다.
- 아바타/캐릭터 관련 기능을 전수 조사하고, 기능별로 JS parity를 검증한 뒤 Unity 관련 코드와 native bridge를 제거한다.
- 목표 품질은 기존 Unity/SPUM과 거의 동일한 시각 및 동작 재현이다.
- JavaScript 런타임은 `IDLE`, `MOVE`, `ATTACK`, `DAMAGED`, `DEATH`, 공유 편집기 포즈, timeline/normalized time 제어를 지원해야 한다.
- Unity 에셋은 JS용으로 변환, 복사, 정리한다.
- atlas packing은 category별로 진행한다.
- partial item에서 targeted sub-sprite가 없으면 빈 슬롯으로 처리한다.
- Android 공유 이미지 캡처의 앱 경로는 JS/RN export-stage capture다. Unity native composition 경로는 share service에서 제거됐다.
- JS animation system을 사용하는 경로에서는 JS 캡처를 사용한다.
- React Native Skia production dependency 도입은 승인됐고 `@shopify/react-native-skia@2.6.6`이 설치됐다.
- generated asset 위치는 Option B로 확정했다. metadata는 feature module 아래, binary atlas는 Expo asset tree 아래에 둔다.
- `/unity/RunTaehoUnity`는 삭제하거나 수정하지 않는다. 이번 범위는 `runtaeho_app` 내부 Unity 기능 제거/은퇴로 제한한다.
- 이번 범위의 실기기 검증은 사용자 결정으로 패스한다. 완료 검증은 iOS simulator, Android emulator/native build, 테스트, 타입체크, 린트, 에셋 검증 기준으로 판단한다.

## Existing System Facts

- React Native 앱은 `/runtaeho_app`에 있다.
- Unity 프로젝트는 `/unity/RunTaehoUnity`에 있으며, 이번 마이그레이션 작업에서는 이 디렉터리를 건드리지 않는다.
- React Native는 `GlobalCharacterHost`로 앱 전체 캐릭터 surface를 유지한다. 현재 앱 root host는 `GlobalJsCharacterHost`만 로드한다.
- 주요 Unity 명령 표면은 `UnityService`다.
- 현재 명령은 avatar sync, speed, motion trigger, pose for slider, animation normalized time, background, position, scale, rotation, visibility, capture를 포함한다.
- 앱 코드의 캐릭터 명령 호출은 `CharacterRuntime` 경유로 전환됐다. `characterRuntimeAccessor.ts`는 더 이상 Unity 기본 runtime adapter나 `UnityService`를 생성하지 않는다.
- 앱 root host는 `GlobalCharacterHost`를 사용한다. `EXPO_PUBLIC_CHARACTER_RUNTIME=unity`를 설정해도 `GlobalUnityHost`는 로드되지 않는다.
- Unity 쪽 `CharactorManager.cs`는 `SetSpeed`, `SetTrigger`, `SetPoseForSlider`, `SetAnimationNormalizedTime`, `SetSprites`, capture 관련 명령을 제공한다.
- SPUM 애니메이션 파일은 Unity `.anim` YAML이며 `m_EulerCurves`, `m_FloatCurves`, transform path, local position, local rotation, local scale, active state를 포함한다.
- 현재 SPUM 구조는 단일 완성 spritesheet 재생이 아니라 여러 파츠의 transform timeline과 sprite 교체를 조합하는 방식이다.

## Reference Findings

References rechecked on 2026-06-23 against official/project documentation.

### Frame-based spritesheet

Aseprite 문서는 sprite sheet를 여러 프레임이 들어간 큰 이미지로 설명하고, export 시 visible layer 또는 특정 layer와 tag 기반 frame 선택을 지원한다. CLI도 texture와 JSON metadata export, split layers, split tags, frame tag, packed sheet 옵션을 제공한다.

Implication:
- 도트 애니메이션에서 널리 쓰이는 기본 방식이다.
- 정적인 캐릭터나 장비 조합이 적은 게임에는 단순하고 검증된 방식이다.
- 하지만 이 프로젝트처럼 hair, cloth, pant 등 장착 파츠를 런타임에 바꾸고 Unity/SPUM 포즈와 timeline을 맞춰야 하는 경우, 모든 장비 조합을 완성 프레임으로 bake하면 조합 폭발이 생긴다.

Sources:
- https://www.aseprite.org/docs/sprite-sheet/
- https://www.aseprite.org/docs/cli/

### Texture atlas metadata

TexturePacker 문서는 sprite sheet data file에 sprite position, name, trimming, pivot point 등이 들어가며 PixiJS, Phaser, Spine, Unity 등 여러 engine exporter 또는 generic JSON format을 지원한다고 설명한다.

Implication:
- JS 런타임은 개별 PNG를 매 프레임 교체하는 방식보다 atlas image + metadata를 기준으로 설계하는 것이 맞다.
- pivot point와 trim 정보는 SPUM 파츠 회전 중심을 맞추는 데 필요하다.

Source:
- https://www.codeandweb.com/texturepacker/documentation

### Animated sprite playback

PixiJS `AnimatedSprite`는 texture list로 애니메이션을 표시하는 단순 모델을 제공한다.

Implication:
- 프레임 기반 애니메이션의 표준적인 런타임 모델이다.
- 다만 이 모델만으로는 SPUM의 파츠별 transform curve, attachment 교체, draw order, pose scrub을 거의 동일하게 재현하기 어렵다.

Source:
- https://pixijs.download/dev/docs/scene.AnimatedSprite.html

### Skeletal / part-transform animation

Spine runtime은 skeleton data를 로드해 Spine에서 보이는 애니메이션을 런타임에서 재현하고, export format은 JSON 또는 binary skeleton data와 texture atlas를 사용한다.

Implication:
- 장착 파츠와 transform timeline을 가진 캐릭터에는 skeletal/part-transform runtime이 검증된 패턴이다.
- 하지만 현재 원본은 Spine 프로젝트가 아니라 Unity/SPUM `.prefab`과 `.anim`이다. Spine을 쓰려면 SPUM을 Spine으로 재저작하거나 별도 변환기를 만들어야 한다.

Source:
- https://esotericsoftware.com/spine-runtimes

### React Native Skia atlas rendering

React Native Skia `Atlas`는 같은 texture/image의 여러 sprite 또는 tile instance를 transform과 함께 효율적으로 그리는 컴포넌트다. 문서상 worklet 기반 transform animation에 적합하고, image sampling에서 `FilterMode.Nearest`와 `MipmapMode.Nearest`를 사용할 수 있다.
React Native Skia 설치 문서는 `react-native@>=0.79`, `react@>=19`, iOS 14 이상, Android API 21 이상을 요구하며, iOS는 CocoaPods, Android는 Gradle이 prebuilt binary를 해석한다고 설명한다. 이 프로젝트는 Expo 54, React Native 0.81.5, React 19 계열이므로 version compatibility 범위 안에 있다. 공식 bundle size 문서는 download size 증가를 Apple 약 6 MB, Android 약 4 MB로 제시한다.

Implication:
- SPUM의 여러 파츠 sprite를 하나 또는 여러 atlas에서 잘라 draw order대로 그리고, 각 파츠 transform을 timeline에서 평가하는 방식과 맞는다.
- nearest sampling은 pixel/dot art가 흐려지는 문제를 줄인다.
- Reanimated/worklet과 결합하면 timeline scrub과 running animation을 UI thread 쪽에서 처리할 여지가 있다.
- native dependency 추가 비용은 있다. Android native `assembleDebug`는 통과했지만, iOS generic device-target Debug build는 React Native Debug/new-arch/prebuilt core link 단계에서 별도 실패가 남아 있다. 이 실패는 Skia 심볼이 아니라 app target의 React Native debug/prebuilt core link 구성 문제로 분리해 추적한다.
- Jest는 Skia 자체 환경 대신 existing Jest mock 경로에서 surface/adapter 단위로 검증하고 있다. 실제 Skia rendering parity는 device/screenshot 검증으로 닫아야 한다.

Sources:
- https://shopify.github.io/react-native-skia/docs/shapes/atlas/
- https://shopify.github.io/react-native-skia/docs/images/
- https://shopify.github.io/react-native-skia/docs/getting-started/installation/
- https://shopify.github.io/react-native-skia/docs/getting-started/bundle-size/

### Unity animation structure

Unity animation clip은 Idle, Walk, Run 같은 motion unit이며 GameObject position, rotation, scale과 component property를 animate할 수 있다.

Implication:
- 현재 SPUM `.anim` 파일의 local transform curves와 active state curves는 JS runtime metadata로 추출해야 한다.
- JS 구현은 Unity와 같은 normalized time 기준으로 curve를 평가해야 공유 편집기 timeline과 비교가 가능하다.

Source:
- https://docs.unity3d.com/Manual/AnimationClips.html

## Option Comparison

### Option A: Bake full character frames per animation

완성 캐릭터를 animation frame sheet로 bake하고 JS에서 frame index만 바꾼다.

Pros:
- JS renderer가 가장 단순하다.
- Unity visual과 같은 결과를 캡처해 쓰면 단일 조합 기준으로는 parity가 높다.

Cons:
- 장비, 헤어색, 파츠 조합마다 모든 animation frame을 다시 만들어야 한다.
- 공유 편집기 normalized time은 가능하지만 장착 변경이 많은 현재 avatar 구조와 맞지 않는다.
- asset size와 generation 시간이 커진다.

Decision:
- 현재 요구사항에는 부적합하다.

### Option B: Layered per-part frame sheets

파츠별로 animation frame sheet를 만들고 JS에서 같은 frame index의 파츠를 레이어 합성한다.

Pros:
- 장착 파츠 조합 폭발을 줄인다.
- 도트 애니메이션 파이프라인과 비교적 친숙하다.

Cons:
- SPUM의 파츠별 pivot, rotation, position curve를 frame sheet만으로 정확히 표현하기 어렵다.
- draw order와 attachment 교체가 단순 레이어 모델보다 복잡하다.
- Unity/SPUM과 거의 동일한 parity를 목표로 하면 결국 transform metadata가 필요하다.

Decision:
- 중간 단계 prototype에는 가능하지만 최종 목표에는 부족하다.

### Option C: Standard skeletal runtime such as Spine

Spine/Rive 같은 표준 skeletal runtime으로 캐릭터를 재저작하거나 변환한다.

Pros:
- 장착 파츠, attachment, timeline runtime이 검증되어 있다.
- exporter와 runtime 생태계가 있다.

Cons:
- 현재 source of truth가 SPUM/Unity라서 직접 연결되지 않는다.
- Spine 프로젝트 또는 변환기를 별도로 유지해야 한다.
- Unity/SPUM과의 near-identical parity를 검증하려면 asset 재저작 비용이 크다.

Decision:
- 장기적으로 검토 가능하지만, 현재 migration의 가장 작은 경로는 아니다.

### Option D: SPUM-derived JS runtime with Skia atlas

Unity/SPUM prefab, `.anim`, sprite asset을 JS용 metadata와 atlas로 추출하고, React Native Skia로 파츠를 draw order대로 렌더링한다.

Pros:
- 현재 SPUM 구조와 가장 직접적으로 맞는다.
- Unity와 JS가 같은 원본 asset/animation metadata를 공유할 수 있다.
- runtime switching을 유지하면서 Unity parity를 단계적으로 검증하기 좋다.
- `SetPoseForSlider`와 `SetAnimationNormalizedTime` 요구사항을 JS evaluator로 대응할 수 있다.

Cons:
- Unity `.anim` YAML과 prefab hierarchy를 해석하는 extraction pipeline이 필요하다.
- Skia production dependency 도입과 native build 영향 검증이 필요하다. Android compile은 통과했고, iOS Debug device-target link preflight는 별도 RN link blocker가 남아 있다.
- Unity와 동일한 curve interpolation, pivot, unit scale, sorting order 재현 검증이 어렵다.

Recommendation:
- Option D를 승인 후보로 둔다.
- 아직 최종 확정은 아니며, 아래 승인 포인트가 확인되어야 implementation으로 넘어간다.

## Proposed Architecture

### Runtime selection

현재 runtime selector는 기본값을 `js-skia`로 둔다.

Candidate values:
- `unity`
- `js-skia`

Rules:
- production 기본값은 `js-skia`.
- `unity` flag는 retired switchback 값으로 취급하며 선택 결과는 `js-skia`다.
- flag가 없거나 invalid하면 `js-skia`로 fallback.
- 앱 runtime accessor는 generated JS Skia runtime을 자동 등록한다.
- factory/registry 단위에서는 JS runtime이 없을 때 조용히 Unity로 속이지 않고 명시적으로 실패하는 계약을 유지한다.
- 최종 목표는 Unity runtime, native bridge, build/project wiring 제거다. Android Unity share capture fallback은 production share service에서 제거됐다.

### Runtime interface

UnityService의 현재 명령 표면을 기준으로 `CharacterRuntime` interface를 정의한다.

Required methods:
- readiness: `isReady`, `waitForReady`, `onReady`, `onAvatarReady`
- avatar: `syncAvatar`, `changeAvatar`, `initCharacter`
- animation: `setCharacterSpeed`, `stopCharacter`, `setCharacterMotion`, `setPoseForSlider`, `setAnimationNormalizedTime`
- share editor: `setBackground`, `setBackgroundColor`, `setBackgroundFromPhoto`, `setCharacterPosition`, `setCharacterScale`, `setCharacterRotation`, `setCharacterVisible`
- capture: app share export uses JS/RN export-stage capture. Device parity validation is still required.

Initial adapters:
- `JsCharacterRuntime`: JavaScript runtime that stores avatar, animation, background, transform state, and generated SPUM frame state.
- `UnityCharacterRuntime` was removed after the app selector/root host became JS-only.

Current implementation files:
- `src/features/character/runtime/characterRuntimeAccessor.ts`
- `src/features/character/runtime/characterRuntimeConfig.ts`
- `src/features/character/runtime/CharacterRuntime.ts`
- `src/features/character/runtime/JsCharacterRuntime.ts`
- `src/features/character/runtime/characterRuntimeFactory.ts`
- `src/features/character/runtime/characterRuntimeRegistry.ts`
- `src/features/character/runtime/index.ts`

### Renderer

`SpumSkiaRenderer` should:
- load atlas image and generated metadata.
- resolve equipped item sprites by current avatar items and hair color.
- evaluate animation curves at current time or normalized time.
- compute local-to-world transforms through the SPUM hierarchy.
- draw visible parts in Unity/SPUM-compatible order.
- use nearest sampling for pixel-art rendering.
- expose viewport sizing compatible with `AvatarPreview`, `RunningView`, share editor, and league result surfaces.

### Asset pipeline

Extraction output should be generated and reviewable:
- `spum-character-manifest.generated.json`
- `spum-animation-curves.generated.json`
- one or more atlas PNG files
- `spum-atlas.generated.json`
- optional TypeScript wrapper for typed asset access

Extraction input:
- Unity prefab hierarchy from `/unity/RunTaehoUnity/Assets/SPUM/Resources/Units/*.prefab`
- animation clips from `/unity/RunTaehoUnity/Assets/SPUM/Basic_Resources/Animator/Unit/*.anim`
- item sprites from Unity `Assets/05.Resource/**` and existing RN `assets/items/**`

Pipeline requirements:
- do not modify original Unity assets.
- generated files should be clearly separated.
- verify mode must fail if generated metadata is stale.
- hair color behavior must match existing contract tests.

### Rollout phases

1. Research and design approval
   - status: done
   - artifact: this document
   - selected direction: Option D, SPUM-derived JS runtime with Skia atlas

2. Runtime abstraction with JS-only app selection
   - status: done for current migration slice
   - introduced `CharacterRuntime` and selector.
   - introduced `UnityCharacterRuntime` adapter during the bridge phase, then removed it after JS-only app selection was locked.
   - introduced headless `JsCharacterRuntime` shell for future renderer integration.
   - introduced runtime factory and registry for future JS Skia registration.
   - introduced `getCharacterRuntime`, `registerJsSkiaCharacterRuntime`, and `clearJsSkiaCharacterRuntime`.
   - replaced `useUnityCharacterControl` with `useCharacterRuntimeControl`, which uses `getCharacterRuntime`.
   - migrated `useUnityReadiness` to use `getCharacterRuntime` for `waitForReady` and `syncReady`.
   - migrated `useUnityBootstrap` to use `getCharacterRuntime` for initial avatar sync and reattach resync.
   - migrated `AvatarPreview`, `useLeagueResultAnimation`, `AppStateProvider`, `RunningView`, `useShareCharacterSync`, `UnityView` reset fallback, `useAvatarViewModel`, and legacy `UnityViewModel` to use `getCharacterRuntime`.
   - tests prove default runtime is JS Skia, invalid and retired `unity` flags resolve to JS Skia, and the app accessor auto-registers the generated JS runtime without calling UnityService.
   - generated JS runtime is auto-registered for the default JS Skia runtime.
   - manually registered JS runtime still takes precedence over generated auto-registration.
   - remaining: no app call site uses `unityService` directly for character commands; app-side Unity native/project wiring has been removed while `/unity/RunTaehoUnity` remains untouched.

3. Asset extraction prototype
   - status: done for current migration slice
   - read-only parser implemented in `tools/extract-spum-metadata.cjs`.
   - parses required motion curves, prefab hierarchy/draw metadata, item sprite importer metadata, multi-sprite internal IDs, and SPUM matching tables.
   - writes a draft JS runtime manifest only when `--write-manifest --out-dir <dir>` is explicitly provided.
   - verifies source Unity assets without changing screens or generating committed artifacts.
   - generated output is now committed under `src/features/character/generated/` and `assets/character/generated/spum/atlases/`.
   - remaining: visual parity tuning and future stale-output CI gate.

4. JS renderer debug surface
   - status: initial opt-in app host implemented.
   - `GlobalCharacterHost` switches between Unity and JS Skia host.
- `SpumSkiaCharacterSurface` renders generated SPUM atlas batches through React Native Skia.
- `SpumSkiaCharacterSurface` advances `JsCharacterRuntime` normalized time while speed is greater than zero.
   - `useUnityReadiness` publishes ready state immediately for `js-skia`, so existing screens can leave loading state without a native Unity ready event.
   - remaining: side-by-side Unity/JS comparison tooling and real device visual verification.

5. Full animation parity
   - add ATTACK, DAMAGED, DEATH.
   - implement speed playback and normalized time scrubbing.

6. Screen replacement
   - status: first app-wide JS default path implemented.
   - existing screen viewport publishing is reused through `unityStore.activeViewport`.
   - `EXPO_PUBLIC_CHARACTER_RUNTIME=unity` is ignored by the app runtime selector/root host. App-side Unity runtime/native bridge files have been removed; `/unity/RunTaehoUnity` is retained untouched.

7. Device validation
   - iOS simulator, Android emulator/build checks, tests, and share capture behavior are the validation target for this slice.
   - Physical iOS/Android device validation is skipped by user decision.

8. Removal
   - Unity bridge/native app project wiring has been removed.
   - Do not delete or edit `/unity/RunTaehoUnity`; app verification no longer depends on it.

## Test Strategy

Unit tests:
- runtime selector defaults to JS Skia. Implemented in `characterRuntimeConfig.test.ts`.
- invalid runtime flag falls back to JS Skia. Implemented in `characterRuntimeConfig.test.ts` and `characterRuntimeFactory.test.ts`.
- retired `unity` flags resolve to JS Skia. Implemented in `characterRuntimeConfig.test.ts`, `characterRuntimeFactory.test.ts`, and `characterRuntimeRegistry.test.ts`.
- explicit `js-skia` selects registered JS runtime. Implemented in `characterRuntimeFactory.test.ts` and `characterRuntimeRegistry.test.ts`.
- direct factory/registry `js-skia` without registered runtime fails loudly. Implemented in `characterRuntimeFactory.test.ts` and `characterRuntimeRegistry.test.ts`.
- `CharacterRuntime` no longer exports a Unity adapter; boundary tests reject Unity runtime adapters in production character code. Implemented in `characterUnityBoundary.test.ts`.
- headless JS runtime stores avatar, animation, background, and transform state. Implemented in `JsCharacterRuntime.test.ts`.
- app-level runtime accessor defaults to generated JS Skia and no longer lazy-loads UnityService for retired Unity switchback values. Implemented in `characterRuntime.test.ts`.
- `useCharacterRuntimeControl` routes speed and stop commands through the runtime accessor. Implemented in `useCharacterRuntimeControl.test.tsx`.
- `useUnityReadiness` routes `waitForReady` and `syncReady` through the runtime accessor. Implemented in `useUnityReadiness.test.ts`.
- `useUnityBootstrap` routes initial avatar sync and reattach resync through the runtime accessor without directly calling `unityService.syncAvatar`. Implemented in `useUnityBootstrap.test.ts`.
- `AvatarPreview` routes post-bootstrap avatar sync through the runtime accessor. Implemented in `AvatarPreview.initialSync.test.tsx`.
- `useLeagueResultAnimation` routes result motion playback through the runtime accessor. Implemented in `useLeagueResultAnimation.test.ts`.
- `AppStateProvider` routes foreground Unity recovery/reset/avatar resync through the runtime accessor. Implemented in `AppStateProvider.lifecycle.test.tsx`.
- `RunningView` routes focus sync, foreground recovery, and initial stop through the runtime accessor. Implemented in `RunningView.characterRecovery.test.tsx` with Android back handler regression coverage in `RunningView.androidBack.test.tsx`.
- `useShareCharacterSync` routes share editor background, pose, time, transform, visibility, and restore commands through the character runtime accessor. Implemented in `useShareEditor.recovery.test.tsx`.
- `UnityView` routes ready reset fallback through the runtime accessor. Covered by the UnityView mount initialization tests inside `useUnityBootstrap.test.ts` and `UnityView.command.test.tsx`.
- `useAvatarViewModel` routes cancel restore sync through the runtime accessor. Implemented in `useAvatarViewModel.test.ts`.
- legacy `UnityViewModel` routes speed, stop, motion, and avatar change commands through the runtime accessor. Implemented in `UnityViewModel.test.ts`.
- read-only SPUM extractor parses Unity `.anim`, prefab hierarchy/sprite renderer metadata, and sprite importer pivot/PPU metadata. Implemented in `spumMetadataExtractor.test.ts`.
- JS runtime manifest readiness verifies required motions, Hair/Cloth/Pant matching slots, category-level sub-sprite coverage, and partial item reporting. Implemented in `spumMetadataExtractor.test.ts`.
- animation curve evaluator returns expected values for known keyframes.
- SPUM extractor parses Unity multi-sprite sheet entries and `SPUM_MatchingList.matchingTables`. Implemented in `spumMetadataExtractor.test.ts`.
- render list preserves Unity matching metadata for avatar sprite application. Implemented in `spumRenderList.test.ts`.
- avatar item mapping resolves `Item` payloads to SPUM sprite metadata without silently substituting missing assets. Implemented in `spumAvatarSpriteResolver.test.ts`.
- avatar sprite application uses Unity `PartType` + `Structure` matching and reports missing sub-sprites. Implemented in `spumAvatarRenderList.test.ts`.
- actual Unity-derived manifest integration proves Hair, Cloth, and Pant items apply to real SPUM matching slots. Implemented in `spumAvatarRenderList.test.ts`.
- SPUM character frame builder combines motion evaluation, hierarchy render list creation, avatar sprite resolution, and slot application. Implemented in `spumCharacterFrame.test.ts`.
- SPUM frame builder and JS runtime can opt into clearing missing sub-sprite slots while preserving the default keep-existing-sprite behavior. Implemented in `spumAvatarRenderList.test.ts`, `spumCharacterFrame.test.ts`, and `JsCharacterRuntime.test.ts`.
- SPUM frame draw command conversion produces renderer-independent draw commands and skip reports from synthetic and real Unity-derived frames, including spriteAssets-based base prefab image lookup. Implemented in `spumFrameDrawCommands.test.ts`.
- JS runtime can expose the current SPUM frame as asset-bound renderer layers when both SPUM manifest and generated asset manifest are supplied, including base prefab layers from the generated manifest's embedded `spriteAssets` catalog. Implemented in `JsCharacterRuntime.test.ts`.
- JS runtime can delegate `captureAvatar()` to an injected JS renderer capture provider. Implemented in `JsCharacterRuntime.test.ts`.
- renderer layers can be projected into canvas-space scene sprites with explicit origin and pixels-per-unit. Implemented in `spumFrameScene.test.ts`.
- generated runtime bundle exports typed runtime manifest, typed atlas manifest, and static atlas asset map. Implemented in `spumRuntimeBundle.test.ts`.
- generated JS runtime auto-registers for the default JS Skia runtime, while a manually registered JS runtime remains higher priority. Implemented in `characterRuntime.test.ts` and `generatedJsSkiaCharacterRuntime.test.ts`.
- generated JS runtime builds atlas-backed render layers for every required SPUM motion: `IDLE`, `MOVE`, `ATTACK`, `DAMAGED`, `DEATH`. Implemented in `generatedJsSkiaCharacterRuntime.test.ts`.
- JS runtime readiness is published without a native Unity ready event when `js-skia` is configured. Implemented in `useUnityReadiness.test.ts`.
- root character host mounts only the JS Skia host and does not load `GlobalUnityHost` for retired Unity switchback values. Implemented in `GlobalCharacterHost.test.tsx`.
- JS Skia global host exposes stable overlay/viewport identifiers for device UI hierarchy verification and keeps the measured viewport host non-collapsible. Implemented in `GlobalJsCharacterHost.test.tsx`.
- app root mounts `GlobalCharacterHost`, preserving the single global character surface abstraction through transparent child screens. Implemented in `RootLayout.transparentUserRoute.test.tsx`.
- Skia scene batches group sprites by atlas path and convert source rect/pivot/rotation into Skia atlas transforms. Implemented in `spumSkiaAtlasBatches.test.ts`.
- Skia surface registers a JS capture provider backed by `Canvas.makeImageSnapshotAsync()` and exposes a stable native surface identifier for device hierarchy verification. Implemented in `SpumSkiaCharacterSurface.test.tsx`.
- dev-only smoke overlay drives explicit keyframes and disables `SpumSkiaCharacterSurface` auto-advance polling to avoid double-driving Skia updates during smoke verification. Implemented in `CharacterRuntimeSmokeOverlay.test.tsx`.
- dev-only smoke overlay syncs representative Hair/Cloth/Pant items and cycles every required motion (`IDLE`, `MOVE`, `ATTACK`, `DAMAGED`, `DEATH`) for local/device smoke validation. Its native ID includes the current motion and revision for deterministic screenshot waits. The overlay uses an isolated generated runtime and does not register the global JS capture provider, so it cannot overwrite the app/share JS runtime state while smoke mode is enabled. Implemented in `CharacterRuntimeSmokeOverlay.test.tsx`.
- share service captures the full export stage through JS/RN `captureRef` on all runtime/platform paths and does not call Android Unity native composition. Implemented in `shareService.captureViewAsImage.test.ts`.
- share export canvas always renders an inline JS Skia character surface, and that inline surface does not register the global JS capture provider or run its own auto-advance polling. Implemented in `ShareEditorScreen.exitBehavior.test.tsx`, `SharePreviewCanvas.gesture.test.tsx`, and `SpumSkiaCharacterSurface.test.tsx`.
- share export inline JS surface exposes a stable native identifier and stays non-collapsible for device hierarchy/capture validation. Implemented in `SharePreviewCanvas.gesture.test.tsx`.
- share capture flushes the latest editor runtime state before invoking capture, so export does not depend on live update throttling. Implemented in `useShareEditor.recovery.test.tsx`.
- share pose controls expose stable native identifiers for every required JS motion and for the normalized timeline slider. Implemented in `PoseSelector.test.tsx`.
- JS runtime surfaces rerender from runtime state-change notifications, listener failures do not break runtime commands or other listeners, and share capture waits one animation frame after pre-capture flush before invoking capture. Implemented in `JsCharacterRuntime.test.ts`, `SpumSkiaCharacterSurface.test.tsx`, and `useShareEditor.recovery.test.tsx`.
- share editor readiness does not wait for a native Unity rendered viewport. Implemented in `useShareEditor.recovery.test.tsx`.
- share export surface preparation does not wait for a native Unity rendered viewport. Implemented in `useShareExportSurface.test.tsx`.
- JS runtime advances normalized animation time from speed and animation duration. Implemented in `JsCharacterRuntime.test.ts`.

Golden tests:
- generate Unity baseline captures for representative avatar combinations.
- compare JS Skia output per motion and normalized time.
- include hair color variants and at least one item per major part.

Integration tests:
- AvatarPreview initial sync and item change.
- Running speed to animation playback.
- Share editor pose/time/transform controls.
- League result animation startup.

Device validation:
- Physical iOS/Android device validation is skipped for this slice by user decision.
- iOS simulator and Android emulator/build validation cover display, animation smoke, app lifecycle boundaries, and JS/RN share capture behavior.
- JS host hierarchy check: when a screen publishes a character viewport, UI hierarchy should include `global-js-character-host-overlay`, `global-js-character-host-viewport`, owner-specific native ID such as `global-js-character-host-viewport-share`, and `spum-skia-character-surface`. The viewport host should remain measurable as a native view because it is explicitly non-collapsible.
- JS share pose/timeline check: in share editor, UI hierarchy should expose `share-pose-option-IDLE`, `share-pose-option-MOVE`, `share-pose-option-ATTACK`, `share-pose-option-DAMAGED`, `share-pose-option-DEATH`, and `share-pose-timeline-slider`. Use these to drive each required motion and normalized-time scrub before capturing visual evidence.
- JS share export hierarchy check: the export stage should include `share-inline-js-character-surface` as a stable native view, with the inline `SpumSkiaCharacterSurface` below it and `autoAdvanceAnimation={false}`.
- JS smoke overlay check: with `EXPO_PUBLIC_CHARACTER_SMOKE=1`, the login/pre-auth overlay should visibly cycle representative equipped Hair/Cloth/Pant parts through `IDLE`, `MOVE`, `ATTACK`, `DAMAGED`, and `DEATH`. UI hierarchy can wait for native IDs like `character-runtime-smoke-overlay-IDLE-1`, `character-runtime-smoke-overlay-MOVE-2`, and `character-runtime-smoke-overlay-DEATH-5` before capturing screenshots.
- Android native build preflight: `cd android && ./gradlew assembleDebug` passed with Skia native build, Unity library, app CMake, and APK package.
- iOS simulator preflight: `EXPO_PUBLIC_CHARACTER_RUNTIME=js-skia npx expo run:ios --no-bundler --device "iPhone 17"` failed at existing Unity native bridge compile because `UnityFramework` is not available for simulator; exported Unity `UnityFramework` scheme only lists generic iOS device destinations.
- Capture path: share export now uses JS/RN export-stage capture without Android Unity native composition.
- Capture path update: JS runtime captures the RN export stage with an inline JS Skia character surface; physical-device parity is outside this slice.

## Risks

- Unity `.anim` interpolation may not match JS evaluator exactly.
- Sprite pivot, pixels-per-unit, sorting order, and nested transform math can cause visual drift.
- Skia introduces native build and test configuration cost.
- Atlas packing must preserve pixel-perfect sampling and avoid bleeding.
- Generated asset size can grow if atlas grouping is not planned.
- Share capture behavior can diverge if JS capture is introduced too early.

## Approval Needed Before Implementation

다음 항목은 구현 전에 명시 승인이 필요하다.

- Option D, 즉 SPUM-derived JS runtime with Skia atlas를 1차 구현 방향으로 삼아도 되는지. Status: approved by user.
- 첫 구현 범위를 runtime abstraction + Unity default selector + tests로 제한해도 되는지. Status: approved by user and in progress.
- React Native Skia를 production dependency 후보로 설치 검토까지 진행해도 되는지. Status: approved by user; official install/build/bundle-size docs reviewed and summarized above.
- React Native Skia 실제 설치. Status: approved by user and installed as `@shopify/react-native-skia@2.6.6`.
- JS renderer는 바로 화면 교체하지 않고 debug/local surface에서 검증한 뒤 배포 시 JS로 완전 전환하는 순서로 진행해도 되는지. Status: approved by user direction.
- generated manifest/assets의 repo/app bundle 위치. Status: approved by user direction and implemented as Option B.
- category별 atlas packing. Status: approved by user; writer and app bundle output implemented.
- partial item 빈슬롯 처리. Status: approved by user and JS frame default updated.
- JS animation system 사용 시 JS capture 사용. Status: approved by user; runtime provider hook, Skia canvas provider, and share export stage capture path implemented. End-to-end device verification pending.

## Current Recommendation

현재 요구사항과 코드 구조를 기준으로는 Option D가 가장 타당하다. 이유는 기존 Unity/SPUM이 이미 파츠 hierarchy, transform curve, sprite replacement를 중심으로 동작하고 있으며, 단순 spritesheet나 layered frame sheet만으로는 near-identical parity와 timeline scrub 요구사항을 동시에 만족하기 어렵기 때문이다.

### Asset Location Recommendation

비교 대상:
- Option A: generated JSON manifest와 PNG/atlas asset을 모두 `assets/character/generated/spum/` 아래에 둔다.
- Option B: generated JSON manifest는 `src/features/character/generated/` 아래에 두고, PNG/atlas binary asset은 `assets/character/generated/spum/` 아래에 둔다.

Option A 장점:
- 생성 산출물이 한 곳에 모인다.
- Expo `assetBundlePatterns: ["**/*"]` 기준으로 binary asset 포함 경로가 단순하다.

Option A 단점:
- TypeScript runtime에서 manifest를 import/typing하기가 불편하다.
- JSON metadata와 binary asset이 섞여 코드 리뷰와 stale manifest 검증 경계가 흐려진다.

Option B 장점:
- renderer/runtime metadata는 feature module 근처에서 typed import로 다룰 수 있다.
- PNG/atlas binary는 Expo asset bundle 경로에 자연스럽게 남는다.
- 코드 리뷰에서 logic metadata 변경과 binary asset 변경을 분리해 보기 쉽다.

Option B 단점:
- 생성기가 두 output root를 관리해야 한다.
- manifest 내부 `bundledPath`와 actual asset path 동기화 검증이 필수다.

Recommendation:
- Option B를 추천한다.
- 구체 경로는 `src/features/character/generated/spum-runtime-manifest.generated.json`, `src/features/character/generated/spum-runtime-atlases.generated.json`, `src/features/character/generated/spum-runtime-atlas-assets.generated.ts`, `assets/character/generated/spum/atlases/<category>.png`로 확정했다.
- atlas 산출물은 category별로 `assets/character/generated/spum/atlases/<category>.png`에 두고, metadata는 `src/features/character/generated/spum-runtime-atlases.generated.json`에 기록한다.
- 이유: JS 완전 전환 시 runtime metadata는 code boundary 안에 있어야 하고, binary asset은 Expo bundle/OTA asset 처리 경로에 있어야 한다.

### Full JS Cutover Recommendation

로컬 검증 후 배포 시 JS로 완전 전환한다는 사용자 방향을 기준으로 추천하는 순서:
1. 기본 runtime은 이미 `js-skia`로 전환됐고, retired Unity switchback flag는 앱 선택에서 무시된다.
2. AvatarPreview, RunningView, share editor, league result를 JS runtime으로 한 화면씩 local 검증한다.
3. Unity capture와 JS capture를 같은 avatar/background/pose/normalized time 입력으로 비교한다.
4. 배포 후보에서 Unity switchback을 제거하기 전에 실제 iOS/Android device에서 표시, animation, performance, customization, capture를 확인한다.
5. parity가 확인되면 Unity runtime adapter, native bridge, project wiring, Unity 프로젝트 의존성을 제거한다.

이 순서를 추천하는 이유:
- 배포 목표는 JS 완전 전환이며, 앱 runtime/root host의 Unity switchback은 이미 제거됐다.
- Android share capture는 더 이상 Unity 합성 fallback을 사용하지 않는다. 공유 캡처 검증은 JS/RN export-stage capture 기준으로 닫는다.
- JS renderer와 asset bundle은 native dependency, generated assets, animation evaluator가 동시에 맞아야 하므로 기능 단위로 검증하면서 Unity 의존성을 제거한다.

### JS Capture Recommendation

- JS animation system 경로에서는 전역 JS Skia renderer가 `JsCharacterRuntime.captureAvatar()` provider를 제공할 수 있게 유지한다.
- renderer surface가 mount되기 전에는 provider가 없으므로 명시 error를 던지고, 기본 `SpumSkiaCharacterSurface`가 mount되면 `Canvas.makeImageSnapshotAsync()` 기반 provider를 등록한다.
- 공유 편집기 export에서는 JS runtime 선택 시 export canvas 내부에 inline JS Skia character surface를 렌더링하고, `captureRef(exportStageRef)`로 캐릭터와 RN overlay를 함께 캡처한다. 이 inline surface는 `registerCaptureProvider={false}`로 전역 provider를 덮어쓰지 않고 `autoAdvanceAnimation={false}`로 export pose/time이 정한 프레임을 그대로 캡처한다.
- export capture 호출 직전에는 현재 editor state를 runtime에 다시 flush한다. 따라서 slider/drag live update가 throttle 중이어도 실제 공유 이미지는 최신 React state의 pose/time/transform/visibility를 사용한다.
- `SpumSkiaCharacterSurface`는 `JsCharacterRuntime.onStateChange()`를 구독한다. 이 때문에 export용 static surface도 runtime flush 후 다시 렌더할 수 있으며, `shareResult()`는 flush 이후 animation frame 1회를 기다려 React commit 기회를 준 뒤 capture를 호출한다.
- share service는 Android Unity native composition을 호출하지 않는다. 공유 캡처 기준은 JS/RN export-stage capture다.
- 현재 구현은 JS 공유 캡처 경로를 서비스와 export canvas에 연결한 단계다. background/photo/color 합성과 실제 device 출력 parity는 device/e2e 검증이 필요하다.
- Skia 공식 headless/offscreen API도 image encoding을 지원하므로 장기적으로는 화면 캡처와 headless export 중 더 안정적인 쪽을 device 검증 후 선택한다.

## Implementation Notes

이 섹션은 시간순 구현 기록이다. 각 step의 "이번 slice에서 의도적으로 하지 않은 일"과 dependency 메모는 해당 step 당시 기준이며, 현재 상태는 상단 `Status`와 `Fixed User Decisions`가 우선한다.

### Step 1: Runtime switching foundation

사용 기술:
- TypeScript
- existing `UnityService`
- Zustand state는 이번 slice에서 수정하지 않음
- 신규 production dependency 없음

처리 과정:
1. `EXPO_PUBLIC_CHARACTER_RUNTIME` 값을 해석하는 selector를 만들었다.
2. selector는 retired `unity` flag를 포함한 모든 값을 `js-skia`로 해석한다.
3. 값이 없거나 알 수 없는 값이면 `js-skia`로 fallback한다.
4. `CharacterRuntime` interface는 현재 `UnityService` 공개 명령 표면을 기준으로 정의했다.
5. `UnityCharacterRuntime`은 실제 로직을 추가하지 않고 주입된 기존 Unity service contract에 위임한다.
6. `characterRuntimeFactory`는 resolved runtime kind에 따라 Unity 또는 JS Skia runtime을 선택한다.
7. `characterRuntimeRegistry`는 향후 JS Skia runtime 구현체를 등록할 수 있게 한다.
8. `js-skia`가 명시됐는데 구현체가 등록되지 않은 경우 조용히 Unity로 돌아가지 않고 error를 던진다. 이는 실험 flag의 오동작을 숨기지 않기 위한 선택이다.
9. 앱 코드에서 직접 사용할 `getCharacterRuntime()` accessor를 추가했다.
10. JS Skia runtime은 generated runtime이 자동 등록되며, `registerJsSkiaCharacterRuntime()`으로 수동 등록된 runtime이 있으면 그 runtime을 우선한다.
11. 첫 사용처로 러닝 speed/stop 명령을 `useCharacterRuntimeControl`과 `getCharacterRuntime()` 경유로 전환했다.
12. `JsCharacterRuntime` shell을 추가해 JS에서 avatar, motion, pose, normalized time, background, transform state를 받을 수 있게 했다.
13. `JsCharacterRuntime`은 아직 renderer가 없으므로 자동 등록하지 않는다.
14. 당시 renderer가 없던 JS shell의 `captureAvatar()`는 명시적으로 `JS character capture is not implemented` 에러를 던진다. 이후 Skia capture provider가 연결됐다.
15. `useUnityReadiness`의 `waitForReady`, `syncReady` 호출을 `getCharacterRuntime()` 경유로 전환했다.
16. `useUnityBootstrap`의 initial avatar sync와 reattach resync 호출을 `getCharacterRuntime()` 경유로 전환했다.
17. `AvatarPreview`, `useLeagueResultAnimation`, `AppStateProvider`, `RunningView`, `useShareCharacterSync`, `UnityView`의 직접 UnityService 호출을 runtime accessor 경유로 전환했다.
18. `useAvatarViewModel`과 legacy `UnityViewModel`의 남은 직접 UnityService 호출을 runtime accessor 경유로 전환했다.
19. Android bridge README의 TypeScript 예시를 `getCharacterRuntime()` 사용 방식으로 갱신했다.

이번 slice에서 의도적으로 하지 않은 일:
- 모든 기존 화면 import 일괄 교체
- Skia 설치
- JS renderer 구현 완료. 남은 범위는 실제 device parity 검증과 Unity 코드 제거다.
- Unity asset 변환
- JS capture 경로 구현 완료. 남은 범위는 실제 share export device 검증이다.

검증:
- `npm test -- --runInBand src/features/character/runtime/__tests__/characterRuntimeConfig.test.ts`
- `npm test -- --runInBand src/features/character/runtime/__tests__/UnityCharacterRuntime.test.ts`
- `npm test -- --runInBand src/features/character/runtime/__tests__/characterRuntimeFactory.test.ts`
- `npm test -- --runInBand src/features/character/runtime/__tests__/characterRuntimeRegistry.test.ts`
- `npm test -- --runInBand src/features/character/runtime/__tests__/JsCharacterRuntime.test.ts`
- `npm test -- --runInBand src/features/character/runtime/__tests__/characterRuntime.test.ts`
- `npm test -- --runInBand src/features/running/__tests__/useCharacterRuntimeControl.test.tsx`
- `npm test -- --runInBand src/features/unity/hooks/useUnityReadiness.test.ts`
- `npm test -- --runInBand src/features/unity/hooks/useUnityBootstrap.test.ts`
- `npm test -- --runInBand src/features/avatar/__tests__/AvatarPreview.initialSync.test.tsx`
- `npm test -- --runInBand src/features/league/hooks/useLeagueResultAnimation.test.ts`
- `npm test -- --runInBand src/providers/__tests__/AppStateProvider.lifecycle.test.tsx`
- `npm test -- --runInBand src/features/running/__tests__/RunningView.characterRecovery.test.tsx`
- `npm test -- --runInBand src/features/running/__tests__/RunningView.androidBack.test.tsx`
- `npm test -- --runInBand src/features/share/viewmodels/__tests__/useShareEditor.recovery.test.tsx`
- `npm test -- --runInBand src/features/unity/components/__tests__/UnityView.command.test.tsx`
- `npm test -- --runInBand src/features/avatar/viewmodels/useAvatarViewModel.test.ts`
- `npm test -- --runInBand src/features/unity/viewmodels/UnityViewModel.test.ts`
- `npm test -- --runInBand src/features/character/runtime src/features/running/__tests__/useCharacterRuntimeControl.test.tsx` passed in earlier targeted verification.
- `npm test -- --runInBand src/features/unity/hooks/useUnityReadiness.test.ts` passed: 1 suite, 5 tests.
- `npm test -- --runInBand src/features/unity/hooks/useUnityBootstrap.test.ts` passed: 1 suite, 16 tests.
- `npm test -- --runInBand src/features/avatar/__tests__/AvatarPreview.initialSync.test.tsx` passed: 1 suite, 2 tests.
- `npm test -- --runInBand src/features/league/hooks/useLeagueResultAnimation.test.ts` passed: 1 suite, 1 test.
- `npm test -- --runInBand src/providers/__tests__/AppStateProvider.lifecycle.test.tsx` passed: 1 suite, 5 tests.
- `npm test -- --runInBand src/features/running/__tests__/RunningView.characterRecovery.test.tsx` passed: 1 suite, 6 tests.
- `npm test -- --runInBand src/features/running/__tests__/RunningView.androidBack.test.tsx` passed: 1 suite, 5 tests.
- `npm test -- --runInBand src/features/share/viewmodels/__tests__/useShareEditor.recovery.test.tsx` passed: 1 suite, 6 tests.
- `npm test -- --runInBand src/features/unity/components/__tests__/UnityView.command.test.tsx` passed: 1 suite, 1 test.
- `npm test -- --runInBand src/features/avatar/viewmodels/useAvatarViewModel.test.ts` passed: 1 suite, 1 test.
- `npm test -- --runInBand src/features/unity/viewmodels/UnityViewModel.test.ts` passed: 1 suite, 1 test.
- Combined verification command passed: `npm test -- --runInBand src/features/character/runtime src/features/running/__tests__/useCharacterRuntimeControl.test.tsx src/features/unity/hooks/useUnityReadiness.test.ts src/features/unity/hooks/useUnityBootstrap.test.ts src/features/avatar/__tests__/AvatarPreview.initialSync.test.tsx src/features/avatar/viewmodels/useAvatarViewModel.test.ts src/features/league/hooks/useLeagueResultAnimation.test.ts src/providers/__tests__/AppStateProvider.lifecycle.test.tsx src/features/running/__tests__/RunningView.characterRecovery.test.tsx src/features/running/__tests__/RunningView.androidBack.test.tsx src/features/share/viewmodels/__tests__/useShareEditor.recovery.test.tsx src/features/unity/components/__tests__/UnityView.command.test.tsx src/features/unity/viewmodels/UnityViewModel.test.ts`
- Combined result: 18 suites passed, 75 tests passed.
- `npm run lint` passed.
- `npx tsc --noEmit --pretty false` now passes after the current migration fixes and local patch coverage.

### Step 2: SPUM extraction read-only spike

사용 기술:
- Node.js standard library
- Unity YAML text parsing
- 신규 production dependency 없음

처리 과정:
1. `tools/extract-spum-metadata.cjs`를 추가했다.
2. Unity 원본 asset은 수정하지 않고 read-only로 파싱한다.
3. `Assets/SPUM/Basic_Resources/Animator/Unit/{IDLE,MOVE,ATTACK,DAMAGED,DEATH}.anim`의 transform curve 요약을 읽는다.
4. `Assets/SPUM/Resources/Units/*.prefab`의 hierarchy, `SpriteRenderer`, sorting order, sprite reference를 읽는다.
5. `Assets/05.Resource/**/*.png.meta`의 sprite guid, pivot, pixels-per-unit을 읽는다.
6. Unity sprite importer의 multi-sprite `internalID`, rect, pivot을 읽어 `Body`, `Left`, `Right` 같은 sub-sprite reference를 JS manifest에 보존한다.
7. prefab의 `SPUM_MatchingList.matchingTables`를 읽고 SpriteRenderer component fileID와 조인한다.
8. `--verify`는 필수 motion 누락, curve 없는 motion, prefab 누락, item sprite meta 누락을 실패로 처리한다.
9. 검증 모드는 긴 JSON 대신 사람이 보기 쉬운 한 줄 리포트를 출력한다.
10. `buildSpumRuntimeManifest()`는 JS 런타임용 draft manifest를 만든다.
11. `writeSpumRuntimeManifest()`와 CLI `--write-manifest --out-dir <dir>`은 명시한 output directory에만 `spum-runtime-manifest.generated.json`을 쓴다.
12. manifest에는 timestamp와 absolute path를 넣지 않아 deterministic diff가 가능하게 한다.
13. Unity의 serialized float curve 형태를 파싱하고, `Infinity` slope는 generated JSON에서 `"Infinity"` 문자열로 보존한다.
14. `verifySpumRuntimeManifestReadiness()`는 generated runtime manifest가 JS frame builder에 필요한 필수 motion, prefab matching slot, Hair/Cloth/Pant item category, Cloth/Pant sub-sprite coverage를 만족하는지 검사한다.
15. 모든 item이 모든 sub-sprite를 가져야 한다고 가정하지 않는다. 실제 asset catalog에 `New_Cloth_04`처럼 Body만 있는 partial item이 있으므로, category 전체 coverage가 있으면 hard failure가 아니라 `partialItems` metric/warning으로 기록한다.
16. `buildSpumRuntimeAssetPlan()`은 runtime manifest의 `itemSprites`와 prefab sprite refs를 합쳐 JS runtime이 필요로 하는 image 목록을 만든다.
17. asset plan은 동일 image에 대한 usage를 de-dup하고, `unityRoot` 기준 실제 PNG 존재 여부를 검사한다.
18. CLI `--asset-plan`은 read-only JSON plan을 출력한다. PNG 복사, atlas packing, generated asset commit은 하지 않는다.
19. CLI `--verify`는 runtime readiness와 함께 asset plan도 검사해 missing image 또는 unmapped sprite ref가 있으면 실패한다.
20. `writeSpumRuntimeAssets()`와 CLI `--write-assets --out-dir <dir>`를 추가했다.
21. asset writer는 `outDir` 없이는 실패한다. Unity 원본은 수정하지 않고, 명시된 output directory 아래에만 PNG와 `spum-runtime-assets.generated.json`을 쓴다.
22. bundle path는 `Assets/05.Resource/Hair/New_Hair_01.png`처럼 Unity 경로를 `assets/05-resource/hair/new-hair-01.png`처럼 deterministic lowercase path로 변환한다.
23. `--write-manifest --write-assets --out-dir <dir>`를 같이 쓰면 runtime manifest와 asset manifest를 같은 output directory에 생성한다.

이번 slice에서 의도적으로 하지 않은 일:
- generated JSON 파일 commit
- atlas packing
- Skia 설치
- renderer 구현
- Unity asset 수정

실제 Unity asset 검증 결과:
- required motions: 5개 모두 존재
- motion curve counts:
  - `IDLE`: euler 9, position 12, scale 3, float 2
  - `MOVE`: euler 11, position 13, scale 3, float 2
  - `ATTACK`: euler 8, position 9, scale 1, float 0
  - `DAMAGED`: euler 13, position 15, scale 3, float 4
  - `DEATH`: euler 11, position 13, scale 3, float 4
- unit prefabs: 2개
  - `Assets/SPUM/Resources/Units/SPUM_20241224155507762.prefab`: nodes 217, sprite renderers 89, root `UnitRoot`, sorting order -100..25
  - `Assets/SPUM/Resources/Units/SPUM_20250518141313488.prefab`: nodes 161, sprite renderers 68, root `UnitRoot`, sorting order -100..25
- matching table join:
  - `SPUM_20241224155507762.prefab`: sprite renderers 89, matched renderers 81
  - `SPUM_20250518141313488.prefab`: sprite renderers 68, matched renderers 62
- item sprite meta: 115개
  - Armor 12, Cloth 13, Hair 33, Helmet 13, Pant 12, shield 9, weapon 23
- multi-sprite item meta:
  - multi-sprite items 37개
  - sub-sprites 92개
- JS runtime readiness:
  - `runtimeReady=true`
  - avatar slot coverage: 12 matched required slots across 2 prefabs
  - spriteAssets catalog: 124 PNG metas
  - prefab sprite ref mapping: 6/6 mapped
  - partial item count: 1
  - partial item detail: `New_Cloth_04` has `Body` but no `Left`/`Right`; Unity-equivalent render behavior needs confirmation before JS renderer rollout
- JS runtime image asset plan:
  - runtimeImages: 119개
  - existing images: 119개
  - missing images: 0개
  - avatar item images: 115개
  - prefab sprite images: 6개
  - unmapped sprite refs: 0개
- JS runtime image asset writer dry-run:
  - `/private/tmp/runtaeho-spum-assets/spum-runtime-assets.generated.json`
  - copied images: 119개
  - skipped images: 0개
  - generated files: 120개 (`119 PNG + 1 asset manifest`)
  - first bundled path: `assets/05-resource/armor/new-armor-01.png`
- `/private/tmp/runtaeho-spum-manifest/spum-runtime-manifest.generated.json` dry-run 생성 결과:
  - schemaVersion 1
  - source unityProject `RunTaehoUnity`
  - animations: `IDLE`, `MOVE`, `ATTACK`, `DAMAGED`, `DEATH`
  - prefabs: 2개
  - spriteAssets: 124개
  - itemSprites: 115개
  - file size: 846,378 bytes
  - serialized `"Infinity"` slope count: 48

검증:
- `npm test -- --runInBand src/features/character/extraction/spumMetadataExtractor.test.ts` passed: 1 suite, 18 tests.
- `node tools/extract-spum-metadata.cjs --unity-root ../unity/RunTaehoUnity --verify` passed:
  - `[spum-extract] ok motions=5 prefabs=2 itemSpriteMeta=115 categories=Armor:12, Cloth:13, Hair:33, Helmet:13, Pant:12, shield:9, weapon:23 runtimeReady=true avatarSlots=12 multiSpriteItems=37 partialItems=1 subSprites=92 runtimeImages=119 missingImages=0 unmappedSpriteRefs=0`
- `node tools/extract-spum-metadata.cjs --unity-root ../unity/RunTaehoUnity --asset-plan` passed:
  - `ok=true`, `imageCount=119`, `existingImageCount=119`, `missingImageCount=0`, `avatarItemImageCount=115`, `prefabSpriteImageCount=6`, `unmappedSpriteRefCount=0`
- `node tools/extract-spum-metadata.cjs --unity-root ../unity/RunTaehoUnity --write-assets --out-dir /private/tmp/runtaeho-spum-assets` passed:
  - `[spum-extract] wrote /private/tmp/runtaeho-spum-assets/spum-runtime-assets.generated.json`
- `node tools/extract-spum-metadata.cjs --unity-root ../unity/RunTaehoUnity --write-manifest --write-assets --out-dir /private/tmp/runtaeho-spum-bundle` passed:
  - `[spum-extract] wrote /private/tmp/runtaeho-spum-bundle/spum-runtime-manifest.generated.json, /private/tmp/runtaeho-spum-bundle/spum-runtime-assets.generated.json`
- `node tools/extract-spum-metadata.cjs --unity-root ../unity/RunTaehoUnity --write-manifest --out-dir /private/tmp/runtaeho-spum-manifest` passed:
  - `[spum-extract] wrote /private/tmp/runtaeho-spum-manifest/spum-runtime-manifest.generated.json`
- `npm run lint` passed.
- `npx tsc --noEmit --pretty false` still fails due to existing project-wide type errors, including `expo-file-system`, `RootLayout.transparentUserRoute.test.tsx`, point/running lifecycle tests, `useOfflineSync.ts`, `RunningRecordList.tsx`, `UnityView.command.test.tsx`, and `GlobalUnityHost.tsx`. The extractor test helper type annotations were fixed; no new `spumMetadataExtractor.test.ts` type error remains.

다음 구현 단계:
1. Skia 설치 승인 여부를 사용자에게 확인한다.
2. generated manifest의 repo 내 출력 위치와 commit 정책은 승인 후 확정한다.
3. `New_Cloth_04` 같은 partial item의 Unity-equivalent render policy를 확인한다.
4. atlas packing 또는 app bundle asset reference 정책을 설계한다.
5. JS renderer debug surface 설계를 추가한다.

### Step 3: SPUM animation evaluator

사용 기술:
- TypeScript
- 신규 production dependency 없음

처리 과정:
1. `src/features/character/animation/spumAnimationEvaluator.ts`를 추가했다.
2. `evaluateSpumCurveAtTime()`은 keyframe time/value/slope를 기준으로 curve 값을 평가한다.
3. transform vector curve는 Unity-style cubic Hermite interpolation을 사용한다.
4. `Infinity` slope 또는 tangentMode `103`은 `m_IsActive` 같은 discrete property를 위해 stepped curve로 처리한다.
5. `evaluateSpumAnimationClip()`은 normalized time을 0..1로 clamp하고, clip duration에 맞는 sample time을 계산한다.
6. path별 결과는 `localPosition`, `localEulerAngles`, `localScale`, `properties`로 모은다.
7. generated JSON에서 `"Infinity"` 문자열로 보존된 slope도 evaluator가 stepped tangent로 처리한다.

이번 slice에서 의도적으로 하지 않은 일:
- sprite attachment resolution
- renderer 연결
- weighted tangent interpolation. 현재 실제 필수 motion `.anim`에서 `weightedMode`가 0인 것을 확인했지만, 다른 asset에서 non-zero weighted tangent가 나오면 별도 구현이 필요하다.

검증:
- `npm test -- --runInBand src/features/character/animation/spumAnimationEvaluator.test.ts src/features/character/extraction/spumMetadataExtractor.test.ts` passed: 2 suites, 14 tests.
- `npm run lint` passed.
- `npx tsc --noEmit --pretty false` still fails due to existing project-wide type errors, including `expo-file-system`, `RootLayout.transparentUserRoute.test.tsx`, point/running lifecycle tests, `useOfflineSync.ts`, `RunningRecordList.tsx`, `UnityView.command.test.tsx`, and `GlobalUnityHost.tsx`. No `spumAnimationEvaluator.ts` or `spumMetadataExtractor.test.ts` type error remains.

다음 구현 단계:
1. generated manifest를 runtime에서 로드하는 위치와 commit 정책을 확정한다.
2. sprite attachment resolution을 추가한다.
3. JS renderer debug surface 설계를 추가한다.

### Step 4: SPUM hierarchy render list

사용 기술:
- TypeScript
- 신규 production dependency 없음

처리 과정:
1. `src/features/character/rendering/spumRenderList.ts`를 추가했다.
2. prefab node hierarchy와 evaluated animation pose를 합쳐 renderer가 사용할 수 있는 part list를 만든다.
3. local position은 parent scale을 적용한 뒤 parent rotation으로 회전시키고 parent world position에 더한다.
4. local scale은 parent scale과 곱해 world scale로 만든다.
5. local Euler z는 parent rotation에 더해 2D render rotation으로 만든다.
6. `m_IsActive` property가 0.5 미만이면 해당 part를 invisible로 표시한다.
7. parent가 invisible이면 child도 invisible로 계산한다.
8. `SpriteRenderer.sortingOrder` 오름차순으로 render list를 정렬한다.
9. 실제 SPUM prefab에는 sprite guid가 없는 placeholder `SpriteRenderer`도 있으므로 제거하지 않고 render list에 포함한다. 이후 avatar attachment resolution에서 실제 sprite를 대체할 수 있게 하기 위한 선택이다.
10. `SPUM_MatchingList.matchingTables`에서 온 matching metadata를 render part까지 보존한다.

실제 Unity asset smoke 결과:
- `Assets/SPUM/Resources/Units/SPUM_20241224155507762.prefab`
  - sprite renderers 89
  - drawable sprite guid 39
  - placeholder sprite 50
  - sorting order -100..25
- `Assets/SPUM/Resources/Units/SPUM_20250518141313488.prefab`
  - sprite renderers 68
  - drawable sprite guid 40
  - placeholder sprite 28
  - sorting order -100..25

이번 slice에서 의도적으로 하지 않은 일:
- avatar item to placeholder attachment resolution
- atlas packing
- Skia renderer 연결
- Unity와의 pixel-level visual diff

검증:
- `npm test -- --runInBand src/features/character/rendering/spumRenderList.test.ts src/features/character/animation/spumAnimationEvaluator.test.ts src/features/character/extraction/spumMetadataExtractor.test.ts` passed before avatar application update: 3 suites, 18 tests.
- `node tools/extract-spum-metadata.cjs --unity-root ../unity/RunTaehoUnity --verify` passed:
  - `[spum-extract] ok motions=5 prefabs=2 itemSpriteMeta=115 categories=Armor:12, Cloth:13, Hair:33, Helmet:13, Pant:12, shield:9, weapon:23`
- `npm run lint` passed.
- `npx tsc --noEmit --pretty false` still fails due to existing project-wide type errors, including `expo-file-system`, `RootLayout.transparentUserRoute.test.tsx`, point/running lifecycle tests, `useOfflineSync.ts`, `RunningRecordList.tsx`, `UnityView.command.test.tsx`, and `GlobalUnityHost.tsx`. No `spumRenderList.ts`, `spumAnimationEvaluator.ts`, or extractor type error remains.

다음 구현 단계:
1. generated manifest를 runtime에서 로드하는 위치와 commit 정책을 확정한다.
2. JS renderer debug surface 설계를 추가한다.
3. Skia 설치 승인 여부를 확인한다.

### Step 5: SPUM avatar sprite resolution and render-list application

사용 기술:
- TypeScript
- Unity-derived SPUM manifest metadata
- 신규 production dependency 없음

처리 과정:
1. `tools/extract-spum-metadata.cjs`가 Unity sprite importer의 multi-sprite entry를 추출하도록 확장했다.
2. 각 entry는 `name`, `internalID` 기반 `fileID`, `rect`, `pivot`을 포함한다.
3. `tools/extract-spum-metadata.cjs`가 prefab의 `SPUM_MatchingList.matchingTables`를 추출하도록 확장했다.
4. matching table의 `renderer: {fileID}`를 SpriteRenderer component fileID와 조인해 render part가 `PartType`, `Structure`, `PartSubType`, `Dir`, `MaskIndex`를 알 수 있게 했다.
5. `src/features/character/avatar/spumAvatarSpriteResolver.ts`를 추가했다.
6. resolver는 기존 Unity payload 계약과 동일하게 `itemType.id`로 Unity part를 결정한다.
7. sprite lookup category는 가능한 경우 `unityFilePath`의 `Assets/05.Resource/<Category>/`에서 가져온다. 이로써 `part`와 실제 asset folder가 다를 수 있는 경우도 데이터로 보존한다.
8. Hair item에는 기존 Unity 계약처럼 hairColor를 유지하고, non-Hair에는 적용하지 않는다.
9. 누락된 sprite나 invalid item type은 fallback 대체 없이 `unresolved`로 보고한다.
10. `src/features/character/rendering/spumAvatarRenderList.ts`를 추가했다.
11. avatar sprite application은 Unity `SetSprites`와 같은 기준을 쓴다.
    - Hair: `PartType = Hair`, `Structure = Hair`
    - Non-Hair: `PartType = dto.part`, `Structure = sprite.name`
12. render list의 matching part와 resolved avatar sprite의 part가 같을 때만 적용한다.
13. multi-sprite item은 matching `Structure`와 같은 sub-sprite를 찾아 `guid` + `fileID` reference로 바꾼다.
14. targeted slot에 맞는 sub-sprite가 없으면 기존 sprite를 유지하고 `unresolvedSlots`에 `missing-sub-sprite`로 보고한다.
15. 실제 Unity-derived manifest를 사용해 `New_Hair_01`, `New_Cloth_10`, `New_Pant_10`이 real SPUM matching slot에 적용되는 것을 테스트했다.

이번 slice에서 의도적으로 하지 않은 일:
- Skia renderer 구현
- generated manifest repo commit
- atlas packing
- real device visual parity 검증
- JS share capture 구현

검증:
- `npm test -- --runInBand src/features/character/avatar/spumAvatarSpriteResolver.test.ts` passed: 1 suite, 3 tests.
- `npm test -- --runInBand src/features/character/rendering/spumAvatarRenderList.test.ts` passed: 1 suite, 3 tests.
- `npm test -- --runInBand src/features/character/rendering/spumRenderList.test.ts` passed: 1 suite, 5 tests.
- `npm test -- --runInBand src/features/character/extraction/spumMetadataExtractor.test.ts` passed: 1 suite, 11 tests.
- `npm test -- --runInBand src/features/character/avatar/spumAvatarSpriteResolver.test.ts src/features/character/rendering/spumAvatarRenderList.test.ts src/features/character/rendering/spumRenderList.test.ts src/features/character/extraction/spumMetadataExtractor.test.ts src/features/character/animation/spumAnimationEvaluator.test.ts` passed: 5 suites, 26 tests.
- `node tools/extract-spum-metadata.cjs --unity-root ../unity/RunTaehoUnity --verify` passed:
  - `[spum-extract] ok motions=5 prefabs=2 itemSpriteMeta=115 categories=Armor:12, Cloth:13, Hair:33, Helmet:13, Pant:12, shield:9, weapon:23`
- `npm run lint` passed.
- `git diff --check` passed.
- `npx tsc --noEmit --pretty false` still fails due to existing project-wide type errors in `expo-file-system`, `RootLayout.transparentUserRoute.test.tsx`, point/running lifecycle tests, `useOfflineSync.ts`, `RunningRecordList.tsx`, `UnityView.command.test.tsx`, and `GlobalUnityHost.tsx`. After fixing the new test assertions, no error remains from `src/features/character/avatar` or `src/features/character/rendering` files.

다음 구현 단계:
1. generated manifest를 runtime에서 로드하는 위치와 commit 정책을 확정한다.
2. Step 6의 frame builder를 실제 runtime manifest 로딩 경로와 연결한다.
3. Skia 설치 승인 여부를 확인한다.

### Step 6: SPUM character frame builder

사용 기술:
- TypeScript
- 기존 SPUM evaluator/render list/avatar resolver
- 신규 production dependency 없음

처리 과정:
1. `src/features/character/rendering/spumCharacterFrame.ts`를 추가했다.
2. 입력은 generated manifest shape, motion, normalized time, avatar items, hairColor, optional prefabSource다.
3. requested motion이 manifest에 없으면 `SPUM motion not found: <motion>`으로 명시적으로 실패한다.
4. prefabSource가 없으면 manifest의 첫 prefab을 사용한다. 특정 prefabSource가 주어진 경우 exact source match만 허용한다.
5. `evaluateSpumAnimationClip()`으로 motion pose와 sample time을 계산한다.
6. `buildSpumRenderList()`로 prefab hierarchy와 pose를 결합한다.
7. `resolveSpumAvatarSprites()`로 장착 아이템을 SPUM item sprite metadata에 연결한다.
8. `applySpumAvatarSpritesToRenderList()`로 resolved avatar sprite를 Unity matching slot 기준 render list에 적용한다.
9. 반환값은 renderer가 직접 소비할 수 있게 `sampleTimeSeconds`, `renderList`, `avatarSprites`, `unresolvedAvatarSprites`, `unresolvedSlots`를 함께 제공한다.
10. 실제 Unity-derived manifest를 사용해 `MOVE` motion, normalized time, Hair/Cloth/Pant avatar items가 frame model로 조합되는 것을 테스트했다.
11. `clearMissingSubSpriteSlots` 옵션을 추가했다. 기본값은 `false`라 기존처럼 missing sub-sprite slot의 기존 sprite를 유지하고 `unresolvedSlots`만 보고한다. 옵션을 켜면 해당 slot의 `sprite`를 `null`로 비워 Unity reset/clear 계열 동작과 비교할 수 있다.

이번 slice에서 의도적으로 하지 않은 일:
- generated manifest를 app bundle에 넣는 위치 결정
- Skia renderer 구현
- JS runtime 자동 등록
- real device visual parity 검증
- JS share capture 구현

검증:
- `npm test -- --runInBand src/features/character/rendering/spumCharacterFrame.test.ts` passed: 1 suite, 4 tests.
- `npm test -- --runInBand src/features/character/rendering/spumAvatarRenderList.test.ts` passed: 1 suite, 4 tests.
- `npm test -- --runInBand src/features/character/rendering/spumCharacterFrame.test.ts src/features/character/avatar/spumAvatarSpriteResolver.test.ts src/features/character/rendering/spumAvatarRenderList.test.ts src/features/character/rendering/spumRenderList.test.ts src/features/character/extraction/spumMetadataExtractor.test.ts src/features/character/animation/spumAnimationEvaluator.test.ts` passed: 6 suites, 34 tests.
- `node tools/extract-spum-metadata.cjs --unity-root ../unity/RunTaehoUnity --verify` passed:
  - `[spum-extract] ok motions=5 prefabs=2 itemSpriteMeta=115 categories=Armor:12, Cloth:13, Hair:33, Helmet:13, Pant:12, shield:9, weapon:23`
- `npm run lint` passed.
- `git diff --check` passed.
- `npx tsc --noEmit --pretty false` still fails due to existing project-wide type errors in `expo-file-system`, `RootLayout.transparentUserRoute.test.tsx`, point/running lifecycle tests, `useOfflineSync.ts`, `RunningRecordList.tsx`, `UnityView.command.test.tsx`, and `GlobalUnityHost.tsx`. After fixing the new optional `hairColor` handling, no `src/features/character/rendering/spumCharacterFrame.ts` type error remains.

다음 구현 단계:
1. generated manifest를 runtime에서 로드하는 위치와 commit 정책을 확정한다.
2. Skia 설치 승인 여부를 확인한다.
3. JS runtime frame state를 renderer debug surface와 연결한다.

### Step 7: JS runtime shell current frame state

사용 기술:
- TypeScript
- 기존 `JsCharacterRuntime`
- 기존 `buildSpumCharacterFrame`
- 신규 production dependency 없음

처리 과정:
1. `JsCharacterRuntime` 생성자에 optional `spumManifest`와 `prefabSource`를 받을 수 있게 했다.
2. manifest를 제공하지 않은 runtime은 `getCurrentFrame()`이 `null`을 반환한다. 따라서 현재 기본 Unity runtime과 headless JS shell 동작은 변경되지 않는다.
3. manifest가 제공된 runtime은 현재 avatar items, hairColor, normalized time, active frame motion으로 `buildSpumCharacterFrame()`을 호출한다.
4. `setCharacterMotion()`은 running/league/result playback에서 볼 현재 frame motion을 갱신한다.
5. `setPoseForSlider()`는 share editor scrub에서 볼 현재 frame motion을 갱신한다.
6. `setAnimationNormalizedTime()`은 기존 state clamp를 유지하고, current frame sample time 계산에 사용된다.
7. `captureAvatar()`는 JS renderer capture provider가 있으면 provider 결과를 반환한다. provider가 없으면 `JS character capture is not implemented`를 던진다.
8. `clearMissingSubSpriteSlots` option을 runtime 생성자에 추가했다. 사용자 결정에 따라 default는 `true`이며, partial item의 missing sub-sprite slot은 빈 슬롯으로 처리한다.
9. `spumAssetManifest`와 optional `spriteAssets` option을 runtime 생성자에 추가했다. 명시 `spriteAssets`가 없으면 generated SPUM manifest에 포함된 `spriteAssets` catalog를 사용한다.
10. `getCurrentRenderLayers()`를 추가했다. manifest 또는 asset manifest가 없으면 `null`을 반환하고, 둘 다 있으면 current frame을 draw command, asset binding, renderer layer geometry 순서로 변환한다.

이번 slice에서 의도적으로 하지 않은 일:
- JS runtime 자동 등록
- generated manifest bundle 로딩 경로 결정
- Skia renderer 구현
- 화면 교체
- JS share capture 구현

검증:
- `npm test -- --runInBand src/features/character/runtime/__tests__/JsCharacterRuntime.test.ts` passed: 1 suite, 11 tests.
- `npm test -- --runInBand src/features/character/runtime src/features/character/rendering/spumCharacterFrame.test.ts src/features/character/avatar/spumAvatarSpriteResolver.test.ts src/features/character/rendering/spumAvatarRenderList.test.ts src/features/character/rendering/spumRenderList.test.ts src/features/character/extraction/spumMetadataExtractor.test.ts src/features/character/animation/spumAnimationEvaluator.test.ts` passed: 12 suites, 64 tests.
- `npm run lint` passed.
- `git diff --check` passed.
- `npx tsc --noEmit --pretty false` still fails due to existing project-wide type errors in `expo-file-system`, `RootLayout.transparentUserRoute.test.tsx`, point/running lifecycle tests, `useOfflineSync.ts`, `RunningRecordList.tsx`, `UnityView.command.test.tsx`, and `GlobalUnityHost.tsx`. No new `JsCharacterRuntime.ts` or SPUM frame integration type error remains.

다음 구현 단계:
1. generated manifest를 runtime에서 로드하는 위치와 commit 정책을 확정한다.
2. Skia 설치 승인 여부를 확인한다.
3. JS renderer debug surface 설계를 추가한다.

### Step 8: Renderer-independent draw command model

사용 기술:
- TypeScript
- 기존 `SpumCharacterFrame`
- 신규 production dependency 없음

처리 과정:
1. `src/features/character/rendering/spumFrameDrawCommands.ts`를 추가했다.
2. `SpumCharacterFrame.renderList`를 renderer-independent draw command 배열로 변환한다.
3. draw command는 `image`, sprite guid/fileID, optional source rect, optional pivot, sorting order, world transform, avatar item metadata를 포함한다.
4. invisible part, `sprite: null`, guid 없는 placeholder sprite, image mapping 없는 sprite는 그리지 않고 skip report로 보낸다.
5. 실제 Unity-derived manifest로 `New_Hair_01`, `New_Cloth_10`, `New_Pant_10` avatar draw command가 만들어지는 것을 테스트했다.
6. `spriteAssets` catalog를 옵션으로 받아 avatar item이 아닌 base prefab sprite도 guid 기준으로 image source를 찾을 수 있게 했다.
7. 실제 Unity-derived manifest에서 prefab sprite refs 6개가 spriteAssets catalog에 모두 매핑되는 것을 verify했다.
8. `bindSpumFrameDrawCommandAssets()`를 추가했다.
9. generated asset manifest의 `assets[].image`와 draw command의 `image`를 매칭해 renderer가 사용할 `bundledPath`를 붙인다.
10. asset manifest에 없는 image는 조용히 누락하지 않고 `missingAssets` report로 반환한다.
11. 실제 Unity-derived frame draw commands와 `/tmp`에 생성한 `spum-runtime-assets.generated.json`을 바인딩해 missing asset이 0개인 것을 테스트했다.
11.0.1. `bindSpumFrameDrawCommandAtlases()`를 추가했다.
11.0.2. generated atlas manifest의 `atlases[].sprites[].image`와 draw command의 `image`를 매칭한다.
11.0.3. draw command가 sub-sprite `sourceRect`를 갖고 있으면 atlas sprite rect offset을 더해 atlas 내부 source rect로 변환한다.
11.0.4. 실제 Unity-derived frame draw commands와 `/tmp`에 생성한 `spum-runtime-atlases.generated.json`을 바인딩해 missing atlas asset이 0개인 것을 테스트했다.
11.1. generated asset manifest에 image별 `category`와 sorted `categories[]` grouping을 추가했다. category별 atlas packing 입력 계약이다.
11.2. 실제 Unity-derived asset plan은 9개 category로 정리된다: Armor 12, Base 3, Cloth 13, Ect 1, Hair 33, Helmet 13, Pant 12, shield 9, weapon 23.
11.3. `writeSpumRuntimeAtlases()`와 CLI `--write-atlases`를 추가했다.
11.4. atlas packing은 category별 horizontal shelf 방식이다. 각 category 내 이미지를 deterministic image path 순서로 왼쪽부터 배치하고, sprite 사이에는 1px transparent padding을 둔다.
11.5. atlas manifest는 `atlasPolicy`, `atlases[].category`, `bundledPath`, `size`, `sprites[].image`, `sprites[].rect`, `sprites[].sourceSize`, `usages`를 포함한다.
11.6. 실제 Unity-derived atlas dry-write 결과는 9 atlas / 119 packed images다: Armor 391x32, Base 28x31, Cloth 422x32, Ect 1024x1024, Hair 902x32, Helmet 397x32, Pant 395x32, shield 204x32, weapon 691x64.
12. `buildSpumFrameRenderLayers()`를 추가했다.
13. bound draw command의 `sourceSize`, `pixelsToUnits`, `pivot`, `worldTransform`을 renderer layer geometry로 변환한다.
14. sub-sprite command는 `sourceRect` 크기를 source size로 사용하고, `pixelsToUnits`로 Unity unit 크기를 계산한다.
15. source size 또는 pixels-per-unit이 없으면 조용히 그리지 않고 `missingGeometry` report로 반환한다.
16. 실제 Unity-derived frame + generated asset manifest에서 renderer layer가 생성되고 `New_Cloth_10` avatar layer가 포함되는 것을 테스트했다.

이번 slice에서 의도적으로 하지 않은 일:
- Skia renderer 구현
- generated asset bundle 위치 확정
- 화면 교체

검증:
- `npm test -- --runInBand src/features/character/rendering/spumFrameDrawCommands.test.ts` passed: 1 suite, 8 tests.
- `npm test -- --runInBand src/features/character/extraction/spumMetadataExtractor.test.ts` passed: 1 suite, 19 tests.
- `npm test -- --runInBand src/features/character/runtime src/features/character/rendering/spumCharacterFrame.test.ts src/features/character/rendering/spumFrameDrawCommands.test.ts src/features/character/rendering/spumFrameScene.test.ts src/features/character/avatar/spumAvatarSpriteResolver.test.ts src/features/character/rendering/spumAvatarRenderList.test.ts src/features/character/rendering/spumRenderList.test.ts src/features/character/extraction/spumMetadataExtractor.test.ts src/features/character/animation/spumAnimationEvaluator.test.ts` passed: 14 suites, 79 tests.
- `node tools/extract-spum-metadata.cjs --unity-root ../unity/RunTaehoUnity --verify` passed:
  - `[spum-extract] ok motions=5 prefabs=2 itemSpriteMeta=115 categories=Armor:12, Cloth:13, Hair:33, Helmet:13, Pant:12, shield:9, weapon:23 runtimeReady=true avatarSlots=12 multiSpriteItems=37 partialItems=1 subSprites=92`
- `node -e "...buildSpumRuntimeAssetPlan..."` passed: runtimeImages ok, categoryCount 9, no uncategorized image group.
- `node tools/extract-spum-metadata.cjs --unity-root ../unity/RunTaehoUnity --write-atlases --out-dir /tmp/spum-runtime-atlas-check` passed: wrote 9 category atlas PNGs and `spum-runtime-atlases.generated.json`.
- `npm run lint` passed.
- `git diff --check` passed.
- `npx tsc --noEmit --pretty false` still fails due to existing project-wide type errors in `expo-file-system`, `RootLayout.transparentUserRoute.test.tsx`, point/running lifecycle tests, `useOfflineSync.ts`, `RunningRecordList.tsx`, `UnityView.command.test.tsx`, and `GlobalUnityHost.tsx`. No new `spumFrameDrawCommands.ts` or `spumFrameDrawCommands.test.ts` type error appears in the output.

다음 구현 단계:
1. generated manifest/atlas 산출물을 recommended app bundle path에 생성하고 repo 포함 정책을 적용한다.
2. generated manifest를 runtime에서 로드하는 위치와 commit 정책을 확정한다.
3. Skia renderer surface를 `buildSpumFrameScene()` 출력과 연결한다.

### Step 8.5: Renderer scene projection model

사용 기술:
- TypeScript
- 기존 `SpumFrameRenderLayers`
- 신규 production dependency 없음

처리 과정:
1. `src/features/character/rendering/spumFrameScene.ts`를 추가했다.
2. renderer layer geometry를 canvas-space sprite instance로 투영한다.
3. 호출자가 `canvasSize`, `origin`, `pixelsPerUnit`을 명시해야 한다. 화면별 배치 정책을 이 계층에서 임의로 결정하지 않기 위한 선택이다.
4. Unity world y-up 좌표를 canvas y-down 좌표로 변환한다.
5. pivot을 사용해 destination rect를 계산한다.
6. negative world scale은 `flipX`/`flipY`로 노출한다.
7. pivot이 없는 layer는 추측하지 않고 `missingSceneGeometry` report로 반환한다.

이번 slice에서 의도적으로 하지 않은 일:
- 실제 Skia component 구현
- image loading 구현
- 화면별 origin/scale 정책 확정
- share capture surface 연결

검증:
- `npm test -- --runInBand src/features/character/rendering/spumFrameScene.test.ts` passed: 1 suite, 2 tests.
- `npm test -- --runInBand src/features/character/runtime src/features/character/rendering/spumCharacterFrame.test.ts src/features/character/rendering/spumFrameDrawCommands.test.ts src/features/character/rendering/spumFrameScene.test.ts src/features/character/avatar/spumAvatarSpriteResolver.test.ts src/features/character/rendering/spumAvatarRenderList.test.ts src/features/character/rendering/spumRenderList.test.ts src/features/character/extraction/spumMetadataExtractor.test.ts src/features/character/animation/spumAnimationEvaluator.test.ts` passed: 14 suites, 79 tests.

다음 구현 단계:
1. category별 atlas manifest shape를 확정하고 extractor writer를 확장한다.
2. Skia renderer component에서 scene sprite를 draw한다.
3. JS capture provider를 Skia renderer surface에 연결한다.

### Step 9: React Native Skia install impact report

상태:
- 보고 완료
- 사용자 승인 후 설치 완료
- `@shopify/react-native-skia@2.6.6` 추가
- `cd ios && pod install` 완료

공식 문서 기준 확인일:
- 2026-06-23

현재 프로젝트와의 호환성:
- 현재 앱: Expo 54.0.20, React 19.1.0, React Native 0.81.5, Reanimated 4.1.0
- React Native Skia 공식 요구사항: React Native 0.79 이상, React 19 이상
- iOS: 프로젝트 deployment target 15.1, Skia 요구사항 iOS 14 이상
- Android: Unity 설정상 minSdk 23 기록이 있고, Skia 요구사항 Android API 21 이상
- 결론: 버전 조건만 보면 설치 후보로는 가능하다. 실제 가능 여부는 native build 검증 전까지 `needs confirmation`.

설치 시 예상 변경:
- `@shopify/react-native-skia` production dependency 추가
- iOS `pod install` 필요
- Android native autolinking 및 Gradle build 영향 발생
- Android NDK/CMake 환경 확인 필요
- Android release minify 사용 시 `proguard-rules.pro`에 `-keep class com.shopify.reactnative.skia.** { *; }` 추가 필요
- Jest에서 Skia component test를 하려면 `transformIgnorePatterns`, `testEnvironment`, `setupFilesAfterEnv` 조정 필요
- Expo Web까지 지원하려면 CanvasKit WASM loading 또는 `setup-skia-web` 검토 필요

공식 문서상 비용:
- app download size 증가 예상: Apple 약 6 MB, Android 약 4 MB, Web 약 2.9 MB
- Android APK release 단위로 보면 여러 ABI가 포함되어 APK size 증가가 더 크게 보일 수 있고, App Bundle 배포 기준으로는 arm64 download size 증가가 약 4 MB 수준이라고 설명되어 있다.
- Web은 CanvasKit WASM을 비동기 로드해야 하며 gzipped WASM 크기가 약 2.9 MB다.

이 프로젝트에서 특히 확인해야 할 리스크:
- Unity native integration과 Skia native dependency가 동시에 들어가므로 iOS Pod/Xcode build, Android Gradle/NDK build를 실제로 확인해야 한다.
- 기존 AGENTS 제약상 `expo prebuild --clean`은 사용할 수 없다.
- EAS Build는 Unity Framework 통합 때문에 사용할 수 없고, iOS는 Xcode 직접 빌드 검증이 필요하다.
- 현재 `jest.config.ts`는 Skia 전용 Jest environment가 없으므로 renderer 테스트 도입 시 Jest 설정 변경이 필요하다.
- Android 공유 캡처는 JS/RN export-stage capture가 authoritative path다. 남은 리스크는 실제 device share/save 출력 parity 검증이다.

설치 승인 후 최소 검증 명령:
- `npm install @shopify/react-native-skia` passed
- `cd ios && pod install` passed
- `npm run lint` passed
- `npm test -- --runInBand src/features/character` passed as part of the related migration test suite
- `npm run ios` 또는 Xcode 직접 build
- `cd android && ./gradlew assembleDebug` passed
- Android release path 검증 시 `npm run android:release`

남은 결정/검증:
- Web 지원을 이번 범위에 포함할지 여부는 아직 별도 결정하지 않았다.
- Skia Jest environment는 실제 Skia component test가 생기는 시점에 전역 변경 대신 renderer 전용 Jest config 또는 targeted setup을 우선 검토한다.
- iOS real device native build와 Android real device install/run은 아직 실행 전이다.
- iOS simulator build는 현재 UnityFramework simulator 미지원으로 JS runtime smoke에도 사용할 수 없다. real device 또는 UnityFramework 없는 JS-only native build mode가 필요하다.

Sources:
- https://shopify.github.io/react-native-skia/docs/getting-started/installation/
- https://shopify.github.io/react-native-skia/docs/getting-started/bundle-size/
- https://shopify.github.io/react-native-skia/docs/getting-started/web/
- https://shopify.github.io/react-native-skia/docs/getting-started/headless/
