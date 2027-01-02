# Wear OS standalone Android project

Open this `wearos/` directory directly in Android Studio. It is an independent
Gradle root containing only `:app`; building it does not configure Expo, React
Native, the phone Gradle project or Unity, and does not require Node/npm or
`node_modules`. It remains part of the existing mobile Git repository.
The public `../scripts/app-profiles.json` is the single profile owner shared with
the phone; include that file alongside `wearos/` and `shared/` in a standalone
checkout. It is parsed directly by Gradle without running the Node profile script.

Requirements: Java 17, Android SDK 36, and the matching signing keystore described
below. Set `ANDROID_HOME`/`ANDROID_SDK_ROOT` or an ignored `local.properties` SDK path.
Versions are preserved from the resolved original project: Gradle 8.14.3, Android
Gradle Plugin 8.13.2, Kotlin Gradle plugin 2.1.20; compile/target SDK 36, min SDK 30.

The app sources/tests live in `app/`. Both this app and the Android phone consume
one shared source owner at `../shared/watchsync-android/src/main/java`; it contains
record validation, the atomic private store and Data Layer transport.
There is no duplicate transport or extra library module.

Native Android Views + Health Services ExerciseClient, Wear OS 3 / API 30 minimum.
The standalone watch requires initial owner linkage from the logged-in paired
Android phone. Each run snapshots that owner; the watch stores no access token.

The phone publishes the equipped SPUM avatar as an optional PNG Asset on the
existing `/runtaeho/watch/v1/owner` DataItem. Its JSON still carries only the owner.
The private owner snapshot caches the sheet for offline starts. Signing out or
changing accounts clears it, and an active workout displays only its own owner's
avatar. An older phone without a sheet uses the original text-only layout.

`RunAvatarDrawable` selects 128 px cells from the 512 × 1152 sheet, four columns
in row-major order. Each motion has 12 cells. Home and pause use IDLE (2.56 s),
active running uses eight MOVE steps (0.64 s), and a successfully saved session plays ATTACK
once (1.28 s) on the result screen. The activity stops frame scheduling on pause, loss of
focus or a noninteractive display. All four metric slots remain tappable.

For a phone start, `WatchDataService` retains only a short-lived preparation
request in memory. It requests the foreground service immediately. If Android
[restricts background launch](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start),
`RunActivity.onResume` retries the pending preparation. Once `RunService`
acknowledges readiness, the same phone, owner and session can start the exercise
once even if the activity has paused. Expiry, cancellation and an owner change
invalidate preparation. A restarted watch process requests fresh preparation.
The service reports running only on an ACTIVE Health Services update.

Opening the watch home screen with activity and precise location permissions
starts up to ten seconds of preparation for the linked account. Pressing Start
transfers this preparation to the countdown. Both phone and direct starts check
exercise ownership before requesting Health Services `prepareExerciseAsync`
with `DataType.LOCATION`. The warm-up does not wait for a fix or persist samples.
An unavailable GPS sensor or rejected warm-up still permits a sensor-only run.
Leaving home, cancelling the countdown and changing accounts discard unused
preparation. An accepted start checks ownership again. The watch displays
`--` until ACTIVE and gives one confirmation vibration for a direct start.
For a phone start, the phone provides the confirmation.

`RunService` owns the foreground service. Health Services supplies workout state,
active duration, cumulative distance and speed. Immediately before starting,
`RunService` enables [Health Services GPS](https://developer.android.com/health-and-fitness/health-services/active-data)
when precise location is granted, the service has foreground location access and
the GPS provider is enabled. Otherwise the workout starts with sensor estimates.
The Android GPS provider supplies the route independently while the workout is
active. Enabling location later can resume that route without starting another
exercise. If Health Services ends the workout after location access changes, the
watch saves the measured portion under the original session and sends a finished
snapshot to the linked owner. It does not start another workout. Fine location and heart rate
are optional. A workout with location off throughout has an empty route. Activity
recognition and running/distance capability
are required. Unknown metrics display `--`. A workout with no distance sample is
kept in private `unmeasured-*` storage and cannot become a fabricated zero-distance
server record. A measured zero-distance workout is valid. Timeline anomalies
(end before start, active duration beyond the wall-time interval, or route samples
outside/out of order within that interval) are retained privately as `clock-error-*`
with `CLOCK_ANOMALY` reason and a visible clock-error message. They never enter the
outbox; measured timestamps and metrics are not rewritten.

Atomic private snapshots use a same-directory temporary file, file descriptor
fsync, and Android POSIX `Os.rename` (API 21+); there is no non-atomic
fallback. Prior committed files survive an interrupted/failed replacement. This
covers process loss; sudden power loss and device filesystem behavior need real
device validation. GPS snapshots are capped at 100000 points. Beyond that cap,
distance/time recording continues and the route stops growing.

Finalized records remain in the watch outbox until an exact source/session/owner
server acknowledgement arrives. JSON is transferred as a durable DataItem Asset,
so routes are not constrained by DataItem's inline 100 KB payload limit. Phone
inbox and pending server acknowledgements survive process restarts and owner
switches. The native phone receiver schedules a persisted, network-constrained
JobScheduler job. Its `WatchSyncTaskService` JobService starts the existing ReactHost
and `WatchSyncUpload` Headless JS when Android permits the job to run. Existing JS
auth/session checks own uploads. The [phone relay contract](../src/features/watchSync/README.md#execution-and-recovery-limits)
owns attempt lifecycle, retry and recovery details. OS background restrictions, locked credential storage, force-stop,
and absent pairing can delay upload until eligible execution/reconnection.
No direct watch Wi-Fi or watch HTTP/JWT client is used.

## Signing identity

Profile IDs and app names come directly from `../scripts/app-profiles.json`:

| Flavor | Phone/Wear identity | Signing configuration |
| --- | --- | --- |
| `local` | Shared local/development applicationId | Existing development key |
| `development` | Shared local/development applicationId | Same existing development key |
| `production` | Shared production applicationId | Existing upload-key properties, or existing local debug fallback |

Each flavor supports `Debug` and `Release`. Local and development builds replace
each other because they deliberately share an ID and signing certificate;
production has a separate ID. For development distribution, [deploy-store.sh](../scripts/deploy-store.sh)
passes the phone version and code. The Wear APK uses the suffix `-wear` and
the phone code plus 10000 to distinguish it in Firebase. Install it separately
on the watch as described in [deployment](../docs/deployment.md).
Direct builds without those properties retain the standalone defaults.
Data Layer requires the exact same ID and signing certificate as the corresponding
phone environment. This project never evaluates or reads the phone Gradle build.

Both `localDebug` and `developmentRelease` consume the phone's existing ignored
`../../credentials/android-development.properties` in the workspace. Its `storeFile` is resolved
relative to that properties file, matching the phone. No development key is copied,
generated or replaced. Supply the existing properties file and matching key through
the established credential setup before building; missing keys fail explicitly.

Production keeps the existing `RUNTAEHO_UPLOAD_STORE_FILE`,
`RUNTAEHO_UPLOAD_STORE_PASSWORD`, `RUNTAEHO_UPLOAD_KEY_ALIAS`, and
`RUNTAEHO_UPLOAD_KEY_PASSWORD` Gradle properties. Supply them through user Gradle
properties or `ORG_GRADLE_PROJECT_*` environment variables, never project files.
Absolute store paths are recommended for a separate checkout; relative upload-key
paths retain the original `android/app` base. As in the phone, when upload-key
properties are absent, production uses the existing `../android/app/debug.keystore`
for local validation. `RUNTAEHO_DEBUG_STORE_FILE` can reference that exact matching
key by absolute path. Missing keys fail explicitly without generating an identity.
Verify actual Play App Signing certificates on both installed apps for distribution;
an upload certificate alone does not establish the installed Play signing identity.
The watch project contains no Unity framework or phone build dependency.

## Verification

From this `wearos/` directory:

```
./gradlew projects
./gradlew :app:assembleLocalDebug :app:lintLocalDebug
./gradlew :app:assembleDevelopmentRelease :app:lintDevelopmentRelease
./gradlew :app:assembleProductionDebug :app:lintProductionDebug
# Compile production release without pretending to validate distribution signing:
./gradlew :app:compileProductionReleaseKotlin
```

`./run-host-regressions.sh ANDROID_JAR KOTLIN_STDLIB_JAR ORG_JSON_JAR` runs real
production repository/rules and active-time assertions using the explicit host
filesystem adapter (`Files.move(ATOMIC_MOVE, REPLACE_EXISTING)`) on the host after Kotlin
compilation (`localDebug` by default, matching `:app:compileLocalDebugKotlin`).
Set `WATCH_TEST_VARIANT=developmentRelease` or another compiled variant when needed.
Supply existing local runtime jars; org.json is an external host test
runtime only, with no test or production dependency declaration. It checks restart,
interrupted/failed writes, owner switches, duplicates, stale/unknown acknowledgement,
no-measurement recovery, measured zero, pause timing, and the remote start
handshake including cancellation, service readiness, retry and expiry. It does not emulate Health
Services, Data Layer, foreground-service permissions or paired devices.

On a paired device, start from the phone with the watch app closed and the wrist
lowered. Repeat while lowering the wrist during the countdown, with Bluetooth
interrupted after readiness, and with activity permission revoked. Confirm a
single session starts after the countdown when permitted. Cancellation and
failed preparation must leave no recorded workout or lingering service.

On a watch with location access, leave home idle for ten seconds and check that
the preparation notification disappears without a checkpoint. Press Start just
before expiry and confirm the countdown completes. Repeat with Back during the
countdown, with a different account and with another workout already running.
These cases must not create a new exercise or end an existing one. Check that
the first ACTIVE update vibrates only for a direct start and resuming stays quiet.

For avatar QA, change the saved outfit on a paired phone and check the watch home,
active, paused and saved states. Restart offline to verify the last received sheet.
Switch accounts during a run and verify the other account's avatar stays hidden.
Sign out and check that the cached avatar disappears. Pair a watch after the
outfit change to check delivery of the retained owner DataItem.

On the emulator, deny Physical activity and tap Start. The home screen should
show the permission guidance without creating an active workout. Grant Physical
activity and tap Start again with location and heart rate still denied. The
workout should start without GPS or heart rate.

With precise location allowed and device location off, start a workout and confirm
sensor distance updates. Enable location, inject GPS points and verify the same
session collects a route. Pause and resume to check that paused fixes are ignored.
Repeat with location initially on. Turn it off after collecting a route. If Health
Services ends the workout, verify one pending record with the measured totals and
route, an appropriate result title and no restart when location returns. If the
workout stays active, confirm the route pauses and resumes under the same session.

Before release, test an actual paired watch and phone: initial linkage; denied and
revoked permissions; start/pause/resume/end; screen-off long run; GPS/sensor loss;
process kill/relaunch; reconnect without watch Wi-Fi; phone background and lock;
account switch; duplicated/lost transfer and acknowledgement. Confirm a single
server record/reward for each immutable session UUID. Host/compile/lint success is
not evidence of physical recording or background delivery success.

## Display settings and metrics

The native settings screens implement the approved Figma settings/metric-picker
reference. KPH is the default display system (km, min/km, km/h); MPH displays
mi, min/mi, mph. Sensor capture and server upload keep meters, seconds and m/s.
Four independently tappable slots persist one to three distinct favorite metrics
and the currently shown metric in private `display-settings` storage. Their order
is canonical, malformed/legacy settings recover defaults, and the last favorite
cannot be removed. Only the native view text refreshes each second.
Home, workout and result screens have fixed layouts. Settings previews use explicitly local sample data.

Current pace uses capability-gated Health Services SPEED samples. Both the watch
display and the live message accept speeds from 0 through 10 m/s that are less
than five seconds old. A measured zero remains visible as speed and has no
current pace. Average pace uses active elapsed time and measured distance. Local speed,
heart-rate and cadence caches are separate from aggregate upload sums/counts,
are cleared on active transitions/recovery, and reject samples preceding that
transition. Pausing freezes readings valid at the pause boundary. Heart rate and
cadence stay valid through thirty seconds. Missing or expired samples show `--`. Health Services can
batch samples with the screen off. Zero measured
speed/cadence/distance/calories remains distinct from missing values. No dependency,
permission, server schema or completed-record field was added for these screens.

### Ending and recovering a run

Hold the existing end control for three consecutive seconds. Its label counts
down during the hold. An early release, leaving the button, losing focus, or
a different session cancels it. The same gesture applies when controlling a
phone-owned run. On a round watch, verify cancellation and a single completion
from both active and paused screens.

When the service restarts, it attaches to a surviving Health Services exercise.
If that exercise is gone, the saved run appears paused to the linked phone.
The original account can resume it or finish at its last saved measurement.
Resuming starts another Health Services exercise under the same app session.
Its cumulative totals are added to the saved duration, distance and calories.
The original start, intervals, route and sensor aggregates survive. The gap
while powered down contributes no active time. [Health Services checkpoints](https://developer.android.com/reference/kotlin/androidx/health/services/client/data/ExerciseUpdate)
are state-transition anchors, so activity is measured through the delivered
update or last saved location. Data never delivered before power loss cannot
be reconstructed.

The phone can supplement a missing workout interval with GPS it recorded
under the same session. When an active exercise disappears, the paused live
message includes `interruptedAtMs`, the last durable measurement in Unix
milliseconds. A surviving exercise, a manual pause, an account change and an
already requested finish do not start an interval. Once Health Services
confirms the new exercise, live messages and the completion file carry
`recoveryGaps` as ordered pairs of `startMs` and `endMs`. A failed restart
keeps the interval open. Finishing instead sends both `interruptedAtMs` and
`interruptedFinishMs` in the file and finished message. The watch keeps
`endTimestamp` at its last measurement. Live messages set
`distanceMeasured: false` until Health Services supplies a distance sample.

Signing out or switching accounts freezes the original record and stops
collecting location and sensor readings for it. Losing the phone connection
alone does not change the owner. Only the original account can resume, finish
or receive the pending upload. A rejected end command clears the saved intent
so the next restart still offers recovery.

To test on a paired watch, restart the app during an exercise and repeat after
a reboot. Check both resume and finish without resuming. Disconnect the phone
before ending, reopen the watch and reconnect. The complete pending payload
takes precedence over a stale active copy. An exact server acknowledgement
clears the payload and its saved summary. The small receipt prevents replays.
Repeat with the phone finishing offline. On reconnection, the watch requests
recovery for the signed-in owner's saved run. If Android blocks foreground
service startup, opening the watch app retries recovery. The matching stop
command survives deferred service startup. A command for a different owner or
run must leave the current exercise untouched. Reboot twice and compare the
two gaps in the live and completed records. Verify that a manual pause before
reboot adds no gap.

The standalone host harness additionally checks slot independence, deterministic
cycles and selection bounds, persisted settings recovery, unit math without
canonical mutations, live-versus-average pace, rounding, missing/paused/stale/zero
values and sensor-cache boundaries. On round 180dp and 192dp emulators, check
the large first metric above the three remaining slots in both the run view
and the settings preview. The 48dp controls stay below the metrics.
Only the settings pages scroll. Verify haptics and screen-off
sensor freshness on paired hardware.
