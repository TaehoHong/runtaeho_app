# Avatar JS Replacement Inventory

## Current mobile integration

The phone app follows the Expo 56 screens from `main`. The SPUM sprite atlases and animation data are shipped with the app. React Native Skia renders them on iOS and Android.

| Boundary | Implementation |
| --- | --- |
| Screen layout, loading and transition state | The existing running, avatar, share and league views continue to select their viewport, character and animation state. |
| Avatar commands | The TypeScript [bridge](../src/features/unity/bridge/UnityBridge.ts) and [service](../src/features/unity/services/UnityService.ts) preserve the screen-facing API and drive the [JS character runtime](../src/features/character/runtime). Legacy `Unity` names in these interfaces and the server's `unityFilePath` asset identifier predate the engine replacement. |
| Drawing | [UnityView](../src/features/unity/components/UnityView.tsx) presents the Skia character surface inside the existing host. |
| Share export | The [share service](../src/features/share/services/shareService.ts) captures the scene and statistics overlay. [composeShareImage](../src/features/share/services/composeShareImage.ts) draws both layers into the export PNG. |
| Native dependencies | [package.json](../package.json) pins the Skia version selected by Expo 56. The local and store builds use the installed Skia native libraries. |

`npm run assets:verify-spum-runtime` verifies the committed SPUM data. `npm run avatar:parity:app-surfaces` inventories source and test evidence. Visible character position, motion and screen transitions require recordings of the app with the same fixture and device on both builds.

## Historical Expo 54 implementation

The inventory below describes the original JS prototype before the merge from `main`. Paths, UI wiring and build observations in this section belong to that checkout.

## Goal

Replace the Unity/SPUM character implementation with the JavaScript/React Native Skia character runtime feature by feature, then remove Unity-specific app, native, and project code.

Unity is no longer the target default. The current migration target is:

- default runtime: `js-skia`
- retired switchback flag: app code no longer reads `EXPO_PUBLIC_CHARACTER_RUNTIME`
- current app state: no Unity runtime selector, no React Native Unity JS modules, no Unity native bridge/project wiring
- latest simulator proof: iOS dev-client smoke renders and animates JS Skia character without Unity
- source-project policy: keep `/unity/RunTaehoUnity` untouched; remove/retire only Unity functionality inside `runtaeho_app`
- remaining cleanup: backend/API asset provenance fields only when an API-contract rename is explicitly approved

## Acceptance Criteria

- Running screen character renders through JS Skia and never starts `UnityFramework`.
- Running speed changes drive JS character motion/time progression.
- Avatar customization preview and item changes render through JS Skia.
- Share editor pose buttons and normalized-time slider drive JS Skia.
- Share export uses JS/RN capture, not Android Unity composition.
- League result character animation uses JS runtime motion commands.
- App lifecycle recovery uses generic character runtime semantics, not Unity reconnect semantics.
- iOS simulator and Android emulator/build checks verify display, animation, customization, performance-sensitive paths, and share capture. Physical-device validation is intentionally skipped for this slice by user decision.
- Unity bridge/native code and app project references are removed without breaking local app builds.

## Feature Inventory

| Area | Current Unity dependency | JS replacement status | Next action |
| --- | --- | --- | --- |
| Runtime selection | `characterRuntimeConfig` previously defaulted to Unity and later allowed `unity` switchback | runtime selector/env flag API was removed; runtime accessor auto-registers the generated JS Skia runtime and no longer accepts configured values | keep boundary tests green |
| Runtime command types | character runtime reused `CharacterMotion` from Unity types and kept a Unity runtime adapter | `CharacterMotion` now lives in the character runtime package; `UnityCharacterRuntime` and retired `showUnity`/`hideUnity` display methods are removed; boundary tests prevent character production code from importing Unity types/adapters | keep runtime tests green |
| App root host | `GlobalCharacterHost` could render `GlobalUnityHost` for explicit switchback | `GlobalCharacterHost` now mounts only `GlobalJsCharacterHost`; there is no runtime flag branch back to `GlobalUnityHost` | keep host tests and native builds green |
| Running screen viewport | legacy running view used `useUnityBootstrap`, `useUnityStore`, `UnityLoadingState`, and Unity-named viewport refs directly | `RunningView` now uses standalone `useCharacterBootstrap`, standalone `useCharacterViewportStore`, standalone `CharacterLoadingState`, and character-named viewport refs | covered by running recovery/back-handler tests |
| Running speed/motion | legacy `useUnityCharacterControl` name | replaced with `useCharacterRuntimeControl`; routes speed/stop through `getCharacterRuntime()` and no longer references `UnityService` | covered by runtime control tests |
| Avatar preview | legacy preview used `useUnityBootstrap`, `useUnityStore`, `UnityLoadingState`, and Unity-named comments directly | `AvatarPreview` now uses standalone `useCharacterBootstrap`, standalone `useCharacterViewportStore`, standalone `CharacterLoadingState`, and direct runtime accessor for item/hair updates | covered by avatar preview/viewmodel tests |
| Share editor pose/time/transform | legacy share sync used Unity-specific hook/surface names and direct Unity bootstrap/store assumptions | `useShareCharacterSync` now uses character bootstrap, runtime accessor, character viewport facade, and neutral `scene` background options; boundary tests prevent production code from re-importing retired Unity feature/store modules | covered by share editor/export tests |
| Share export capture | legacy Android native `RNUnityBridge.composeShareExportFromUnityAndOverlay` fallback | app share export service now always uses JS/RN export-stage `captureRef`; it no longer branches on runtime or calls Android native composition; tests no longer mock `RNUnityBridge` | covered by share capture/export tests |
| League result character | legacy result hook/view used `useUnityBootstrap`, `useUnityStore`, `UnityLoadingState`, and Unity-ready return names | `useLeagueResultAnimation` and `LeagueResultCharacterView` now use standalone character bootstrap/loading/viewport state and runtime-backed motion commands | covered by league result tests |
| App lifecycle recovery | `AppStateProvider` modeled Unity recover/reset/resync | recovery now uses generic character runtime wording and accessor calls | covered by app lifecycle tests |
| Viewport store / reset | legacy `useUnityStore` stored active/rendered viewport and surface visibility together with Unity readiness; app reset also reset Unity store directly | `useCharacterViewportStore` is now a standalone character viewport store; JS host, running, avatar preview, share editor/export, league result, app reset, and test reset read/write/reset character viewport state through it; legacy `resetUnityState` alias and `src/stores/unity` were removed | keep native bridge/project boundary removed |
| React Native Unity JS modules | `src/features/unity` contained Unity service, hooks, components, view models, layout helpers, and TS bridge facade | Unity TS/TSX JS modules and their tests were removed; boundary tests prevent production imports and module resurrection | keep production import boundary |
| Native bridge | iOS `RNUnityBridge`, `UnityView`, `UnityViewManager`; Android `RNUnityBridgePackage`; Unity Framework links | removed from source files, Xcode workspace/project, Android Gradle settings, app package registration, and ProGuard rules | keep production import/build boundary |
| Unity project/source assets | `/unity/RunTaehoUnity` was used as the extraction source for SPUM data | generated JS assets/metadata are committed in RN app; `npm run assets:verify-spum-runtime` and rendering integration tests now verify the committed generated bundle without reading the Unity project; `assets:generate-spum-runtime` is retired and no longer reads `/unity/RunTaehoUnity` by default | keep `/unity/RunTaehoUnity` untouched; do not rename backend/API `unityFilePath` without separate approval |

## Latest Device/Simulator Evidence

- iOS simulator smoke: `xcrun simctl launch booted com.runtaeho.runtaeho --initialUrl http://localhost:8081` with `EXPO_PUBLIC_CHARACTER_SMOKE=1` rendered the JS Skia character inside the smoke overlay. Screenshot pair: `/private/tmp/runtaeho-ios-js-skia-smoke-scale-2.png`, `/private/tmp/runtaeho-ios-js-skia-smoke-scale-2-b.png`.
- iOS simulator animation proof: smoke overlay region `{x:514,y:364,w:652,h:652}` had 12,722 non-white pixels and 12,627 changed pixels between frames, changedRatio 0.029703319658248333.
- Root-cause fix for prior blank iOS surface: app verification `nativeID` now lives on a wrapper view. `SpumSkiaCharacterSurface` no longer passes `nativeID="spum-skia-character-surface"` to Skia `Canvas`, because Skia uses its own native id to attach the JS draw tree to the native view.
- Atlas transform correction: atlas `sourceRect.x/y` is source sampling metadata, not destination transform input. `spumSkiaAtlasBatches` keeps destination transforms in local sprite coordinates so atlas packing offsets do not move rendered parts.
- Source-project dependency reduction: rendering integration tests and `npm run assets:verify-spum-runtime` now use committed generated files instead of rebuilding from `/unity/RunTaehoUnity`. The Unity source-generation app script is retired.

## Replacement Order

1. Lock JS Skia as the only app runtime and remove the retired runtime switchback flag.
2. Make running screen start and render only the JS host by default.
3. Verify avatar customization preview against JS runtime.
4. Verify share editor pose/timeline/export through JS capture.
5. Verify league result character animation through JS runtime.
6. Replace Unity-specific store/hook names with character-runtime-neutral names.
7. Remove Unity native bridge and Unity project wiring. Completed for app/native build wiring. `/unity/RunTaehoUnity` is intentionally retained and is not modified by this migration slice.

## Current Risk

- Physical-device parity remains unproven by design in this slice; the user explicitly waived real-device validation. iOS simulator smoke, Android emulator smoke, native builds, and app tests cover the current acceptance target.
- `unityFilePath` is still a backend/API data field in item DTOs and should not be renamed without explicit API-contract approval.
