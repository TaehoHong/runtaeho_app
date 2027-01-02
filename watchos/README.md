# RunTaehoWatch

Independent native watchOS development project in the mobile repository.
`RunTaehoWatch/` owns the application sources, Info.plist and entitlements;
`Tests/` contains the Swift host regressions.
The watch project builds directly with Xcode and Apple SDKs, without Pods,
node_modules, Expo, Unity or a Node runtime.

## Build and open

From `runtaeho_app/watchos/`:

```sh
open RunTaehoWatch.xcodeproj
xcodebuild -project RunTaehoWatch.xcodeproj -scheme RunTaehoWatch -configuration Debug -sdk watchsimulator -derivedDataPath /tmp/runtaeho-watch-derived CODE_SIGNING_ALLOWED=NO build
```

Profile-specific shared schemes follow `../scripts/app-profiles.json`:

| Profile | Watch scheme | Configuration | Watch bundle ID | Companion ID / display name |
| --- | --- | --- | --- | --- |
| local | `WatchLocal` | Debug | `com.runtaeho.runtaeho.dev.watchkitapp` | `com.runtaeho.runtaeho.dev` / `[L]달려라 태호군` |
| development | `WatchDevelopment` | Development | `com.runtaeho.runtaeho.dev.watchkitapp` | `com.runtaeho.runtaeho.dev` / `[D]달려라 태호군` |
| production | `WatchProduction` | Release | `com.runtaeho.runtaeho.watchkitapp` | `com.runtaeho.runtaeho` / `달려라 태호군` |

`WatchLocal` uses DEBUG compilation and unoptimized Swift for debugging.
`WatchDevelopment` uses Release semantics for development testers; production
also uses Release semantics. The legacy `RunTaehoWatch` scheme remains available
(Debug for Run/Test, Release for Archive). Scheme prefixes avoid collision with
phone schemes in the companion workspace.

```sh
xcodebuild -project RunTaehoWatch.xcodeproj -scheme WatchLocal -sdk watchsimulator -derivedDataPath /tmp/watch-local CODE_SIGNING_ALLOWED=NO build
xcodebuild -project RunTaehoWatch.xcodeproj -scheme WatchDevelopment -sdk watchsimulator -derivedDataPath /tmp/watch-development CODE_SIGNING_ALLOWED=NO build
xcodebuild -project RunTaehoWatch.xcodeproj -scheme WatchProduction -sdk watchsimulator -derivedDataPath /tmp/watch-production CODE_SIGNING_ALLOWED=NO build
python3 Tests/verify-built-profile.py local /tmp/watch-local/Build/Products/Debug-watchsimulator/RunTaehoWatch.app
python3 Tests/verify-built-profile.py develop /tmp/watch-development/Build/Products/Development-watchsimulator/RunTaehoWatch.app
python3 Tests/verify-built-profile.py production /tmp/watch-production/Build/Products/Release-watchsimulator/RunTaehoWatch.app
```

The optional Python checks inspect built Info.plist metadata against the shared
profile source; no profile script is required to build with Xcode. Standard
UserDefaults and app-private recording files are isolated by bundle ID, so
production and development have separate preferences, ownership and outboxes.
Local and development intentionally share the same development identity/storage.
The watch uses its matching companion phone for server access; it has no separate
backend URL or credentials. Phone configuration names Debug/Development/Release
select the identically named remote watch configuration when embedded.

A signed device build requires the existing team/provisioning configuration and
a compatible watch. Minimum watchOS is 9.0; team remains `3F893P33SC`.
HealthKit entitlements and health, location and motion usage descriptions remain
with the watch app.

## Watch avatar

The iPhone sends the current owner and a transparent PNG together in the latest
WatchConnectivity application context. Both devices cache the snapshot. Logging
out or switching accounts clears the prior image. Activation and pairing or
installation changes republish the current snapshot. The watch can animate its
cached sheet offline. It hides the image during a run owned by another account.

The sheet contains 4 columns × 9 rows of 128 px cells. Each motion uses 12
consecutive cells in row-major order. Home and pause loop IDLE in 2.56 seconds,
running samples eight MOVE steps in 0.64 seconds, and finishing a locally stored run plays
ATTACK once for 1.28 seconds. Inactive or dimmed screens and Reduce Motion use a
still frame. Missing images keep the existing controls and metrics usable.

For paired Simulator checks, include the matching WatchLocal app under
`Watch/` in a local copy of the iOS app installed on the paired phone. Installing
just the independent watch target can leave the phone reporting that the watch
app is absent.

### Paired Simulator check

Boot a paired iPhone and Apple Watch. From the mobile repository root, set
`PHONE_UDID` and `WATCH_UDID` to their identifiers from `xcrun simctl list pairs`.
Use the Local and WatchLocal schemes. This temporary embedding applies only to
the simulator copy. The phone target and distribution settings stay as configured.

```sh
qa_dir="$(mktemp -d /tmp/runtaeho-watch-pair.XXXXXX)"
RUNTAEHO_PLATFORM=ios SENTRY_DISABLE_AUTO_UPLOAD=true xcodebuild -workspace ios/app.xcworkspace -scheme Local -configuration Debug -destination "id=$PHONE_UDID" -derivedDataPath build/local/ios build
xcodebuild -project watchos/RunTaehoWatch.xcodeproj -scheme WatchLocal -configuration Debug -destination "id=$WATCH_UDID" -derivedDataPath "$qa_dir/watch" build
phone_app="$qa_dir/RunTaeho.app"
watch_app="$qa_dir/watch/Build/Products/Debug-watchsimulator/RunTaehoWatch.app"
ditto build/local/ios/Build/Products/Debug-iphonesimulator/RunTaeho.app "$phone_app"
mkdir -p "$phone_app/Watch"
ditto "$watch_app" "$phone_app/Watch/RunTaehoWatch.app"
codesign --force --sign - --preserve-metadata=identifier,entitlements,flags "$phone_app"
xcrun simctl install "$PHONE_UDID" "$phone_app"
xcrun simctl install "$WATCH_UDID" "$watch_app"
xcrun simctl launch "$WATCH_UDID" com.runtaeho.runtaeho.dev.watchkitapp
```

Start Metro in a separate terminal from the repository root.

```sh
EXPO_PACKAGER_PROXY_URL=http://localhost:18752 EXPO_PUBLIC_UI_QA=1 RUNTAEHO_PLATFORM=ios npm start -- --localhost --port 18752
```

Open the development client, wait for it to load, then open the local fixture.

```sh
xcrun simctl openurl "$PHONE_UDID" 'runtaeho-dev://expo-development-client/?url=http%3A%2F%2Flocalhost%3A18752'
xcrun simctl openurl "$PHONE_UDID" 'runtaeho-dev://qa?scenario=populated'
```

Compare the watch with the saved phone outfit. Start, pause, resume and finish
on the watch, checking the avatar and all four metric slots. Relaunch the watch
with the phone offline to verify cached playback. Reconnect, open
`runtaeho-dev://qa?scenario=guest` on the phone and check the avatar disappears.
See [local UI QA](../docs/ui-qa.md) for fixture cleanup.

## Phone coverage after a watch interruption

An active checkpoint is checked against HealthKit before the watch reports a
measurement gap. A matching workout can continue through a process restart.
Manual pauses and connectivity loss alone do not start gaps.

The live snapshot and completion file use the same optional Unix millisecond
fields. A stopped recorder reports `interruptedAtMs` at its last measured
boundary. Resuming closes that interval in `recoveryGaps` as
`{startMs, endMs}`. Finishing without resuming preserves the open interval and
adds `interruptedFinishMs` for the end request. The original watch
`endTimestamp`, distance and duration still describe watch measurements.
Live messages mark a missing HealthKit distance sample with
`distanceMeasured: false`. A measured zero is valid.

Test a paused reboot, two interrupted running legs, a process restart with a
surviving HealthKit workout, and a phone stop arriving while recovery is in
progress. Check that the original owner and session remain unchanged and that
only a matching server acknowledgement removes the outbox file.

## Host regressions

From the same directory, using the Swift compiler shipped with Xcode:

```sh
swiftc -module-cache-path /tmp/runtaeho-watch-test-modules RunTaehoWatch/RunCheckpoint.swift Tests/RunCheckpointTests.swift -o /tmp/runtaeho-watch-checkpoint-tests
/tmp/runtaeho-watch-checkpoint-tests
swiftc -module-cache-path /tmp/runtaeho-watch-test-modules RunTaehoWatch/WatchDisplaySettings.swift RunTaehoWatch/RunCheckpoint.swift Tests/WatchDisplaySettingsTests.swift -o /tmp/runtaeho-watch-display-tests
/tmp/runtaeho-watch-display-tests
swiftc -module-cache-path /tmp/runtaeho-watch-test-modules RunTaehoWatch/WatchAvatar.swift Tests/WatchAvatarTests.swift -o /tmp/runtaeho-watch-avatar-tests
/tmp/runtaeho-watch-avatar-tests
swiftc -module-cache-path /tmp/runtaeho-watch-test-modules RunTaehoWatch/WorkoutStart.swift Tests/WorkoutStartTests.swift -o /tmp/runtaeho-watch-start-tests
/tmp/runtaeho-watch-start-tests
```

These exercise both orders of the local countdown and HealthKit preparation,
remote retries, [startup timing](../src/features/watchSync/README.md#apple-watch-start-diagnostics)
including warm-up, stale samples and a late first location, pending metrics, the device selected for start feedback,
pre-start GPS exclusion, the three-second finish hold, interrupted splits,
cumulative recovery after repeated restarts, matching receipts, wire validation, settings persistence,
metric cycling/conversion, live-value display rules, sprite ordering and animation timing. They do not emulate
HealthKit, CoreMotion, paired transfers, haptics or OS background execution.
Paired-device recording and delivery still need hardware validation.

## Companion integration

`../ios/app.xcodeproj` retains this external project reference for navigation.
The phone target has no Watch dependency or embed phase. For development
distribution only, [deploy-store.sh](../scripts/deploy-store.sh) archives
WatchDevelopment separately and embeds it before signing the IPA.
Production IPAs exclude Watch. See [signing](../docs/deployment.md).
Build this independent project using the schemes above. The phone project keeps
its existing CocoaPods setup and direct Xcode build requirements; do not run
`expo prebuild --clean` or EAS Build for that phone project.

Phone release tooling in `../scripts/version.js` synchronizes version/build
settings in both project files for an `ios` or `all` target. Android-only releases
leave this project unchanged. Run the existing release/version commands from
the mobile project when preparing a paired release; this tooling is separate from
independent watch development and is not needed for the Xcode build above.
