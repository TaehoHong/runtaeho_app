# Avatar JS Parity Verification

For a screen comparison, use the current `main` UI and the same device and fixture on both builds. The reference frame matrix below measures the SPUM character separately from screen layout. Earlier recordings from the Expo 54 branch use the previous UI. The [replacement inventory](avatar-js-replacement-inventory.md) lists the current engine and screen boundaries.

Referenced section: `/Users/hongtaeho/running/AGENT_TASK_PROMPTS.en.md` - `Mode: Bug Fixing`.

## Goal

Verify the JavaScript character runtime against the Unity/SPUM behavior that `runtaeho_app` actually used. This is not a feature-presence check. The pass condition is that the same app-facing avatar, motion, normalized time, canvas, position, scale, and background inputs produce matching output.

After each JS parity change, capture the affected Unity and JS frames again and share the generated visual report so the user can compare the Unity reference, JS candidate, and diff images by eye.

## Scope

In scope:
- single character rendering through `src/features/character/runtime/CharacterRuntime.ts`
- `syncAvatar(items, hairColor)` as used by AvatarPreview, RunningView, ShareEditor bootstrap, LeagueResult bootstrap, and app-state recovery
- `setCharacterSpeed(speed)` and `stopCharacter()` as used by RunningView
- `setCharacterMotion(motion)` as used by LeagueResult
- `setPoseForSlider(pose)` and `setAnimationNormalizedTime(time)` as used by ShareEditor
- `setCharacterPosition(x, y)`, `setCharacterScale(scale)`, `setCharacterRotation(rotation)`, and `setCharacterVisible(visible)` as used by ShareEditor and export
- ShareEditor background methods only where they affect the final app export surface
- default un-equipped SPUM avatar only; Hair/Cloth/Pant equipped avatars are deferred
- app-used motions: `IDLE`, `MOVE`, `ATTACK`, `DAMAGED`, `DEATH`
- normalized times: `0`, `0.25`, `0.5`, `0.75`, `1`
- AvatarPreview, RunningView, ShareEditor pose/timeline/export, and LeagueResult validation after frame parity is acceptable

Out of scope:
- Phaser migration
- multi-character renderer
- SPUM Editor windows, menus, preview tooling, and other Unity editor-only workflows
- Unity scene utilities, context-menu test helpers, native bridge code, or any Unity code not called by `runtaeho_app`
- backend/API field renames such as `unityFilePath`
- broad performance rewrites

## Frame Matrix

The authoritative frame matrix lives in `docs/avatar-js-parity-matrix.json`.

The matrix is intentionally app-facing. It covers inputs that flow through `CharacterRuntime` from production `runtaeho_app` screens, not every SPUM prefab/editor capability.

The upstream avatar package reference is Unity Asset Store `2D Pixel Unit Maker - SPUM`:
`https://assetstore.unity.com/packages/2d/characters/2d-pixel-unit-maker-spum-188715`.
When the old in-app Unity avatar reference is unavailable, use that Asset Store package/gallery as the visual reference family. The executable parity target still uses locally imported Unity/SPUM package assets, because normalized animation frames and sprite metadata must come from local SPUM runtime data.

Important scope boundary: this pass verifies the default un-equipped avatar first. Asset Store gallery characters and `runtaeho_app` Hair/Cloth/Pant item types remain useful references for a later equipped-avatar pass, but they are not required by the current executable parity matrix.

Default capture locations:
- Unity reference frames: `artifacts/avatar-js-parity/unity/<avatar>/<motion>/t0.00.png`
- Unity reference capture manifest: `artifacts/avatar-js-parity/unity-reference-manifest.json`
- Unity reference frame verification report: `artifacts/avatar-js-parity/unity-reference-frames-report.json`
- Unity capture attempt report: `artifacts/avatar-js-parity/unity-capture-attempt-report.json`
- Unity external capture handoff:
  - `artifacts/avatar-js-parity/unity-capture-request.json`
  - `artifacts/avatar-js-parity/unity-capture-request.md`
- JS candidate frames: `artifacts/avatar-js-parity/js/<avatar>/<motion>/t0.00.png`
- JS render metadata: `artifacts/avatar-js-parity/js-report.json`
- JS PNG contact sheets for quick review:
  - `artifacts/avatar-js-parity/js-contact-sheet.png`
  - `artifacts/avatar-js-parity/js-contact-sheet-default.png`
- JS HTML contact sheet, only as a secondary local artifact: `artifacts/avatar-js-parity/js-contact-sheet.html`
- app surface contract report: `artifacts/avatar-js-parity/app-surface-contract-report.json`
- JS app-surface visual contact sheet: `artifacts/avatar-js-parity/app-surface-js-contact-sheet.png`
- JS app-surface visual report: `artifacts/avatar-js-parity/app-surface-js-visual-report.json`
- JS share export fixture PNG: `artifacts/avatar-js-parity/share-export-fixture.png`
- JS share export fixture report: `artifacts/avatar-js-parity/share-export-fixture-report.json`
- actual share export capture screenshots, when available:
  - `artifacts/avatar-js-parity/share-export-device-ios.png`
  - `artifacts/avatar-js-parity/share-export-device-android.png`
- actual share export capture report: `artifacts/avatar-js-parity/share-export-device-capture-report.json`
- actual share export capture handoff:
  - `artifacts/avatar-js-parity/share-export-device-capture-request.json`
  - `artifacts/avatar-js-parity/share-export-device-capture-request.md`
- screenshot review index: `artifacts/avatar-js-parity/screenshots-report.json`
- screenshot review bundle:
  - `artifacts/avatar-js-parity/review-board.png`
  - `artifacts/avatar-js-parity/review-bundle.json`
  - `artifacts/avatar-js-parity/review-bundle.md`
- validation command report: `artifacts/avatar-js-parity/validation-report.json`
- goal audit report: `artifacts/avatar-js-parity/goal-audit-report.json`
- remaining-diff classifications: `artifacts/avatar-js-parity/diff-classifications.json`
- reports and diff images: `artifacts/avatar-js-parity/report/`
- Unity/JS/Diff PNG comparison sheet: `artifacts/avatar-js-parity/report/comparison-contact-sheet.png`
- visual comparison page: `artifacts/avatar-js-parity/report/report.html`

These capture artifacts are local outputs and are intentionally gitignored.

## Required Capture Conditions

Every Unity reference and JS candidate frame must use the matrix render config:
- same canvas width and height
- same background color
- same character position
- same scale
- same rotation
- same avatar item payload
- same hair color
- same motion and normalized time

If any condition cannot be reproduced exactly, record it in the report notes before comparing pixels. A frame with uncertain capture conditions does not prove parity.

Unity references must be captured from the app-facing behavior above. Do not expand the migration target to SPUM Editor tooling or unrelated Unity-only features just because they exist in the Unity project.

## Unity Reference Capture Contract

Generate the Unity reference capture manifest:

```bash
npm run avatar:parity:unity-manifest
```

This writes `artifacts/avatar-js-parity/unity-reference-manifest.json`. The manifest is the contract for Unity reference capture:
- each frame has the exact expected Unity reference path and JS candidate path
- each frame lists the matching `CharacterRuntime` calls from `runtaeho_app`
- each frame lists the corresponding app-facing Unity `CharactorManager` public method calls
- `SetSprites` payloads include `part`, `itemPath`, `name`, and Hair `hairColor`
- SPUM Editor menus/windows, Unity editor preview tooling, scene utilities, and native bridge internals are explicitly excluded

Unity reference capture is valid only if it follows this manifest. Capturing from a SPUM Editor preview or another Unity-only workflow does not prove `runtaeho_app` parity.

Important capture constraint: Unity `SetSprites` is async. Capture the frame only after avatar sprite application is complete and the requested `SetPoseForSlider` + `SetAnimationNormalizedTime` state has rendered.

Capture the Unity reference frames from that manifest:

```bash
npm run avatar:parity:capture-unity
```

This command temporarily injects a Unity play-mode capture runner, opens the app-facing sample scene, calls only the manifest-listed `CharactorManager` public methods, renders `Camera.main`, and removes the injected scripts when Unity exits. It does not use SPUM Editor windows, preview tools, or SPUM internal matching tables as the source of truth.

The command writes `artifacts/avatar-js-parity/unity-capture-attempt-report.json` for both success and failure. On failure, the report records the Unity command, log path, expected frame count, captured frame count, and classified failure type when possible.

Unity capture requires an active local Unity Editor license for the installed project version. If Unity exits before Play Mode with a licensing error, the attempt report is evidence of the blocker, not evidence of parity; no Unity reference frame proves parity until activation is fixed and this command captures the required PNG set.

If local Unity capture is unavailable, export the external capture handoff:

```bash
npm run avatar:parity:capture-request
```

This writes `artifacts/avatar-js-parity/unity-capture-request.json` and `artifacts/avatar-js-parity/unity-capture-request.md`. The handoff restates the manifest-listed PNG placement contract, current Unity capture/verification blockers, required canvas/background/position/scale/rotation, and the follow-up commands to run after reference PNGs are supplied. It is not parity evidence by itself. It exists so an externally captured Unity frame set can be placed exactly under `artifacts/avatar-js-parity/unity/` and then verified with `npm run avatar:parity:verify-unity`.

Verify the Unity reference frame set:

```bash
npm run avatar:parity:verify-unity
```

This writes `artifacts/avatar-js-parity/unity-reference-frames-report.json`. It checks every manifest-listed Unity PNG for presence, valid PNG format, nonblank content, minimum content ratio, enough distinct colors for visual review, and the exact canvas size from the frame render config. This command is also the validation path for manually imported Unity reference frames: place externally captured PNGs at the manifest paths under `artifacts/avatar-js-parity/unity/`, then run this verifier before comparing against JS. A failed verification report is useful blocker evidence, but it does not satisfy the reference-frame requirement.

## Compare Command

List the required frame files:

```bash
npm run avatar:parity:list
```

Generate the JS candidate frame set:

```bash
npm run avatar:parity:render-js
```

Verify that the JS frame PNGs and PNG contact sheets exist and are reviewable:

```bash
npm run avatar:parity:verify-js
```

This checks every generated JS frame for valid PNG content, nonblank pixels, minimum content ratio, enough distinct colors for visual review, parity metadata, hair tint evidence, draw order/geometry metadata, and normalized-time pose coverage.

Verify that the app surfaces in the migration goal are still wired to the JS character runtime entrypoints and have source/test evidence:

```bash
npm run avatar:parity:app-surfaces
```

This writes `artifacts/avatar-js-parity/app-surface-contract-report.json`. It verifies the contract evidence for AvatarPreview, RunningView, ShareEditor, Share export, and LeagueResult, and it also records the remaining visual/device evidence that is not proven by source-level checks. A passing app-surface contract report does not replace Unity-vs-JS screenshots or actual share-export capture screenshots.

Render a JS visual contact sheet for the app-surface states:

```bash
npm run avatar:parity:app-visuals
```

This writes `artifacts/avatar-js-parity/app-surface-js-contact-sheet.png` and `artifacts/avatar-js-parity/app-surface-js-visual-report.json`. The sheet covers AvatarPreview, RunningView, ShareEditor, Share export, and LeagueResult using deterministic JS candidate frames. It is the chat-friendly screenshot for JS app-surface state review, but it does not replace Unity-vs-JS screen parity screenshots.

Render a deterministic JS export composition fixture:

```bash
npm run avatar:parity:share-export
```

This writes `artifacts/avatar-js-parity/share-export-fixture.png` and `artifacts/avatar-js-parity/share-export-fixture-report.json`. The fixture composites the JS avatar frame with background, map, text, and watermark layers and fails if the character is blank or clipped. This is useful for chat-visible review while device capture is unavailable, but it does not replace an actual iOS/Android `react-native-view-shot` capture.

Verify actual share export device capture evidence:

```bash
npm run avatar:parity:share-export-device
```

This writes `artifacts/avatar-js-parity/share-export-device-capture-report.json`. If `share-export-device-ios.png` or `share-export-device-android.png` exists, the command verifies that the PNG is valid, nonblank, meets the minimum non-white pixel ratio, and contains enough distinct colors to be useful review evidence. If no actual capture PNG exists, the report records the missing screenshot and current adb/xcrun device availability. A missing-device report is useful evidence for why the goal is still incomplete, but it does not satisfy the actual iOS/Android capture requirement.

Export the actual device capture handoff:

```bash
npm run avatar:parity:share-export-device-request
```

This writes `artifacts/avatar-js-parity/share-export-device-capture-request.json` and `artifacts/avatar-js-parity/share-export-device-capture-request.md`. The handoff lists the exact accepted PNG paths, current adb/xcrun availability, current missing evidence, the reviewable-content acceptance checklist, and follow-up commands. It requires an actual app share export captured through `react-native-view-shot`; the deterministic JS fixture must not be used as the actual device screenshot.

Persist the available command validation evidence:

```bash
npm run avatar:parity:validate
```

This writes `artifacts/avatar-js-parity/validation-report.json`. It records the relevant unit tests, typecheck, lint, SPUM asset verification, JS parity frame rendering, JS parity artifact verification, app-surface contract verification, share-export fixture verification, actual share-export capture evidence check, and whitespace diff check with command lines and pass/fail status. It also records simulator/emulator smoke as skipped when no booted simulator or connected emulator is available. A clean validation report improves completion-condition evidence, but skipped device smoke and missing actual share capture remain unresolved until a real iOS or Android capture is produced.

Verify the chat-visible screenshot artifacts:

```bash
npm run avatar:parity:screenshots
```

This writes `artifacts/avatar-js-parity/screenshots-report.json`. It verifies that the latest JS contact sheets, Unity/JS/Diff comparison sheet, JS app-surface visual sheet, and share export fixture PNG exist, are valid PNGs, are not blank, meet the minimum non-white pixel ratio, and contain enough distinct colors to be useful review screenshots. This report is for sharing and visual review hygiene; it does not prove Unity parity by itself.

Generate a single chat-friendly screenshot review bundle:

```bash
npm run avatar:parity:review-bundle
```

This writes `artifacts/avatar-js-parity/review-board.png`, `artifacts/avatar-js-parity/review-bundle.json`, and `artifacts/avatar-js-parity/review-bundle.md`. The PNG board composites the verified screenshot artifacts into one nonblank image, while the Markdown/JSON files map each tile back to the source PNG and include the current goal blockers. This is a sharing aid only; missing Unity reference frames or missing actual device share capture still keep the goal incomplete.

Write a goal-level audit report:

```bash
npm run avatar:parity:audit
```

This writes `artifacts/avatar-js-parity/goal-audit-report.json`. The audit maps the eight completion conditions to current evidence, including the Unity capture attempt report, JS artifact verification thresholds, and persisted validation report when present, and explicitly marks missing Unity reference frames, missing real Unity-vs-JS comparison, missing actual iOS/Android share capture, skipped device smoke, and unclassified diff status. It does not redefine completion; `complete` is true only when every original condition has evidence. Use `node ./tools/audit-avatar-parity-goal.cjs --strict` when the report should fail the command until the full goal is complete.

Compare the captured Unity and JS frame sets:

```bash
npm run avatar:parity:compare
```

Refresh the remaining-difference classification scaffold:

```bash
npm run avatar:parity:classifications
```

This writes `artifacts/avatar-js-parity/diff-classifications.json`. It preserves any existing manual `classifications` entries and refreshes `reviewQueue` from the latest compare report. The tool does not auto-classify diffs. A reviewer must fill each real diff with one of `fixed`, `intentional difference`, or `follow-up parity issue`. Missing Unity/JS frames, invalid PNGs, blank renders, and dimension mismatches are recorded as `nonDiffBlockers`, not as resolved classifications.

Useful overrides:

```bash
node ./tools/compare-avatar-parity-frames.cjs \
  --unity-dir /path/to/unity/reference \
  --js-dir /path/to/js/candidate \
  --out-dir /path/to/report \
  --classifications /path/to/diff-classifications.json \
  --max-diff-ratio 0.01 \
  --pixel-threshold 12
```

The JS render command writes matrix-matched PNGs under `artifacts/avatar-js-parity/js/`, records per-frame render metadata in `artifacts/avatar-js-parity/js-report.json`, and creates PNG contact sheets under `artifacts/avatar-js-parity/js-contact-sheet*.png` for quick visual review after each JS parity change. Use the PNG contact sheets as the screenshot surface in chat; the HTML contact sheet is only a secondary local artifact. The JS verify command fails if generated frames or contact sheets are missing, invalid, or visually blank. This output is the candidate screenshot set to compare visually against Unity.

Each JS frame report also includes `parityMetadata` for root-cause review when Unity and JS differ:
- poseSignature for normalized-time pose coverage
- requested avatar item parts; empty for the current default-avatar-only matrix
- rendered avatar parts and sprite counts
- hair tint requested/rendered/matched status; null/empty for the current default-avatar-only matrix
- global draw order by sprite index
- sourceRect, sourceSize, pivot, canvasAnchor, destinationRect
- rotation, flipX, flipY, atlas path, and Unity hierarchy path
- y-axis convention: `unity-y-up-canvas-y-down`

`npm run avatar:parity:verify-js` fails if this metadata is missing, if a requested avatar part is not represented in the rendered sprites, if hair tint does not match for an equipped matrix, or if draw order/geometry metadata is incomplete. These metadata checks do not prove visual parity by themselves; they make Unity-vs-JS differences diagnosable and prevent silent loss of the fields required by the parity checklist.

The same verification also checks normalized-time pose coverage. For every avatar/motion with multiple sampled times, all frames must carry `poseSignature`, and the group must contain at least two distinct signatures. A static signature across all sampled times is recorded as `static-normalized-time-pose`.

## Failure Categories

The compare script fails a frame when it detects:
- missing Unity reference frame
- missing JS candidate frame
- invalid PNG
- dimension mismatch
- blank Unity reference
- blank JS candidate
- pixel diff ratio above the configured threshold

When the pixel diff threshold is exceeded, the JSON report also records `paritySignals` for the visual categories that the frame may violate:
- wrong part or slot
- wrong draw order
- wrong pivot, sourceRect, scale, rotation, or y-axis direction
- wrong hair tint
- wrong normalized-time pose
- clipping or z-order mismatch

The JSON report also includes `failureCategoryCatalog`, which maps the completion-condition language to either automatic issue statuses or explicit review signals. Per-frame `parityFailureCategories` records the objective-level categories that need review, including `blank-render`, `missing-part`, `wrong-part`, `wrong-draw-order`, `clipping`, and `wrong-hair-tint`.

These signals are intentionally conservative. They identify which parity classes require review; the remaining-difference classification must still say whether the observed difference is `fixed`, `intentional difference`, or `follow-up parity issue`.

The script also writes `report.html`, which displays the Unity frame, JS frame, and diff image side by side for every matrix entry. Use it as a secondary local drill-down view, not as the chat screenshot surface.

The compare command also writes `comparison-contact-sheet.png`, a single PNG sheet with Unity, JS, and Diff thumbnails for every matrix frame. Use this PNG as the default chat screenshot when Unity reference frames are available; the HTML report remains a secondary local artifact.

## Remaining Difference Classification

When a frame exceeds the diff threshold, the compare script adds `unclassified-diff` unless that frame has a review classification. The default classification file is `artifacts/avatar-js-parity/diff-classifications.json`.

Generate or refresh the file after every compare run:

```bash
npm run avatar:parity:classifications
```

The command creates:
- `classifications`: manual review entries consumed by `npm run avatar:parity:compare`
- `reviewQueue`: current real `unclassified-diff` frames that need manual classification
- `nonDiffBlockers`: missing/invalid/blank/dimension issues that block real comparison and must be fixed before final parity

Use either the frame id (`default:ATTACK:t0.50`) or the relative frame path (`default/ATTACK/t0.50.png`) as the key:

```json
{
  "schemaVersion": 1,
  "classifications": {
    "default:ATTACK:t0.50": {
      "classification": "follow-up parity issue",
      "category": "draw order",
      "note": "Upper arm draw order differs in JS candidate.",
      "reviewedAt": "2026-07-02"
    }
  }
}
```

Allowed classifications:
- `fixed`
- `intentional difference`
- `follow-up parity issue`

If a frame is marked `fixed` but still exceeds the diff threshold, the compare script records `stale-fixed-classification`. That means the classification is out of date or the fix did not actually resolve the current frame.

Unclassified differences mean the migration is not complete.

## Parity Checklist

Frame-level parity must cover:
- part selection
- slot matching
- draw order
- pivot
- sourceRect
- scale
- rotation
- y-axis direction
- hair tint
- missing slot behavior
- normalized-time pose

Screen-level parity must cover:
- AvatarPreview item and hair color changes
- RunningView `MOVE` motion and speed changes
- ShareEditor pose buttons and timeline slider
- Share export final image composition
- LeagueResult result motion display
