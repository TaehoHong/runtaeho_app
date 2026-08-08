#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_MATRIX_PATH = path.join(APP_ROOT, 'docs', 'avatar-js-parity-matrix.json');
const DEFAULT_PARITY_ROOT = path.join(APP_ROOT, 'artifacts', 'avatar-js-parity');
const DEFAULT_OUT_PATH = path.join(DEFAULT_PARITY_ROOT, 'unity-reference-manifest.json');
const DEFAULT_UNITY_DIR = path.join(DEFAULT_PARITY_ROOT, 'unity');
const DEFAULT_JS_DIR = path.join(DEFAULT_PARITY_ROOT, 'js');

const APP_FACING_UNITY_METHODS = [
  'SetSprites',
  'SetCharacterPosition',
  'SetCharacterScale',
  'SetCharacterRotation',
  'SetCharacterVisible',
  'SetPoseForSlider',
  'SetAnimationNormalizedTime',
];

function parseArgs(argv) {
  const options = {
    matrixPath: DEFAULT_MATRIX_PATH,
    outPath: DEFAULT_OUT_PATH,
    unityDir: DEFAULT_UNITY_DIR,
    jsDir: DEFAULT_JS_DIR,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--matrix') {
      options.matrixPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--out') {
      options.outPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--unity-dir') {
      options.unityDir = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--js-dir') {
      options.jsDir = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  return options;
}

function printHelp() {
  console.log(`Usage:
  node ./tools/generate-avatar-unity-reference-manifest.cjs [options]

Options:
  --matrix <path>     Parity matrix JSON. Default: docs/avatar-js-parity-matrix.json
  --out <path>        Output manifest path. Default: artifacts/avatar-js-parity/unity-reference-manifest.json
  --unity-dir <path>  Expected Unity reference frame root.
  --js-dir <path>     Expected JS candidate frame root.
`);
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function validateMatrix(matrix) {
  const errors = [];
  if (!matrix || typeof matrix !== 'object') {
    errors.push('matrix must be an object');
  }
  if (matrix.schemaVersion !== 1) {
    errors.push('schemaVersion must be 1');
  }
  if (!Array.isArray(matrix.avatars) || matrix.avatars.length === 0) {
    errors.push('avatars must be a non-empty array');
  }
  if (!Array.isArray(matrix.motions) || matrix.motions.length === 0) {
    errors.push('motions must be a non-empty array');
  }
  if (!Array.isArray(matrix.normalizedTimes) || matrix.normalizedTimes.length === 0) {
    errors.push('normalizedTimes must be a non-empty array');
  }
  if (
    !matrix.renderConfig
    || !matrix.renderConfig.canvas
    || !Number.isFinite(matrix.renderConfig.canvas.width)
    || !Number.isFinite(matrix.renderConfig.canvas.height)
  ) {
    errors.push('renderConfig.canvas.width and height are required');
  }

  for (const avatar of matrix.avatars ?? []) {
    if (!avatar.id || typeof avatar.id !== 'string') {
      errors.push('avatar.id must be a string');
    }
    if (!Array.isArray(avatar.items)) {
      errors.push(`avatar ${avatar.id ?? '<missing>'} items must be an array`);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid parity matrix:\n${errors.map((error) => `- ${error}`).join('\n')}`);
  }
}

function formatTimeKey(normalizedTime) {
  return `t${normalizedTime.toFixed(2)}`;
}

function normalizeFramePath(filePath) {
  return filePath.split(path.sep).join('/');
}

function toUnitySpritePayloadItem(item, hairColor) {
  const part = item.itemType?.name;
  const itemPath = `${item.unityFilePath}${item.name}`;
  return {
    part,
    itemPath,
    name: item.name,
    ...(part === 'Hair' && hairColor ? { hairColor } : {}),
  };
}

function buildUnitySetSpritesPayload(avatar) {
  return {
    list: (avatar.items ?? []).map((item) =>
      toUnitySpritePayloadItem(item, avatar.hairColor)
    ),
  };
}

function buildCharacterRuntimeCalls(frameCase) {
  const { avatar, renderConfig } = frameCase;
  return [
    {
      method: 'syncAvatar',
      args: [avatar.items ?? [], avatar.hairColor ?? undefined],
      sourceScreens: [
        'AvatarPreview',
        'RunningView',
        'ShareEditor bootstrap',
        'LeagueResult bootstrap',
        'AppStateProvider recovery',
      ],
    },
    { method: 'setCharacterPosition', args: [renderConfig.position.x, renderConfig.position.y] },
    { method: 'setCharacterScale', args: [renderConfig.scale] },
    { method: 'setCharacterRotation', args: [renderConfig.rotation] },
    { method: 'setCharacterVisible', args: [true] },
    { method: 'setPoseForSlider', args: [frameCase.motion], sourceScreens: ['ShareEditor'] },
    {
      method: 'setAnimationNormalizedTime',
      args: [frameCase.normalizedTime],
      sourceScreens: ['ShareEditor'],
    },
  ];
}

function buildUnityPublicMethodCalls(frameCase) {
  const { avatar, renderConfig } = frameCase;
  const calls = [];
  if ((avatar.items ?? []).length > 0) {
    calls.push({
      method: 'SetSprites',
      payload: JSON.stringify(buildUnitySetSpritesPayload(avatar)),
      note: 'SetSprites is async on the Unity side; capture only after the avatar-ready/render-stable signal.',
    });
  }

  calls.push(
    {
      method: 'SetCharacterPosition',
      payload: JSON.stringify({
        x: renderConfig.position.x,
        y: renderConfig.position.y,
      }),
    },
    { method: 'SetCharacterScale', payload: String(renderConfig.scale) },
    { method: 'SetCharacterRotation', payload: String(renderConfig.rotation) },
    { method: 'SetCharacterVisible', payload: 'true' },
    { method: 'SetPoseForSlider', payload: frameCase.motion },
    { method: 'SetAnimationNormalizedTime', payload: String(frameCase.normalizedTime) }
  );

  return calls;
}

function buildFrameCases(matrix, options) {
  const frameCases = [];
  for (const avatar of matrix.avatars) {
    for (const motion of matrix.motions) {
      for (const normalizedTime of matrix.normalizedTimes) {
        const timeKey = formatTimeKey(normalizedTime);
        const relativePath = normalizeFramePath(path.join(avatar.id, motion, `${timeKey}.png`));
        const frameCase = {
          id: `${avatar.id}:${motion}:${timeKey}`,
          avatar,
          motion,
          normalizedTime,
          timeKey,
          relativePath,
          renderConfig: matrix.renderConfig,
        };

        frameCases.push({
          id: frameCase.id,
          relativePath,
          unityReferencePath: normalizeFramePath(path.join(options.unityDir, relativePath)),
          jsCandidatePath: normalizeFramePath(path.join(options.jsDir, relativePath)),
          avatar: {
            id: avatar.id,
            label: avatar.label ?? avatar.id,
            ...(avatar.referenceSource ? { referenceSource: avatar.referenceSource } : {}),
            hairColor: avatar.hairColor ?? null,
            items: avatar.items ?? [],
          },
          motion,
          normalizedTime,
          renderConfig: matrix.renderConfig,
          characterRuntimeCalls: buildCharacterRuntimeCalls(frameCase),
          unityPublicMethodCalls: buildUnityPublicMethodCalls(frameCase),
        });
      }
    }
  }

  return frameCases;
}

function buildScreenValidationScenarios(matrix) {
  const equippedAvatar = matrix.avatars.find((avatar) => (avatar.items ?? []).length > 0)
    ?? matrix.avatars[0];
  const hasEquippedAvatar = matrix.avatars.some((avatar) => (avatar.items ?? []).length > 0);

  return [
    {
      screen: 'AvatarPreview',
      requiredBehavior: hasEquippedAvatar
        ? 'Equipped items and hairColor updates appear in the active character viewport.'
        : 'Default avatar appears in the active character viewport without required equipped parts.',
      appFacingCalls: ['syncAvatar(items, hairColor)'],
      avatarIds: matrix.avatars.map((avatar) => avatar.id),
    },
    {
      screen: 'RunningView',
      requiredBehavior: 'Running state drives MOVE playback and speed changes without losing the synced avatar.',
      appFacingCalls: ['syncAvatar(items, hairColor)', 'setCharacterSpeed(speed)', 'stopCharacter()'],
      avatarId: equippedAvatar?.id,
      speedSamples: [3, 5, 7],
    },
    {
      screen: 'ShareEditor',
      requiredBehavior: 'Pose buttons, timeline slider, transform controls, and visibility update the same frame state used for export.',
      appFacingCalls: [
        'setPoseForSlider(pose)',
        'setAnimationNormalizedTime(time)',
        'setCharacterPosition(x, y)',
        'setCharacterScale(scale)',
        'setCharacterRotation(rotation)',
        'setCharacterVisible(visible)',
      ],
      motions: matrix.motions,
      normalizedTimes: matrix.normalizedTimes,
    },
    {
      screen: 'Share export',
      requiredBehavior: 'Inline JS character surface is captured with background, text, and map overlays without blank, clipping, or z-order issues.',
      appFacingCalls: ['SharePreviewCanvas renderInlineJsCharacterSurface'],
      avatarId: equippedAvatar?.id,
    },
    {
      screen: 'LeagueResult',
      requiredBehavior: 'Result status maps to the same CharacterMotion displayed by the JS runtime.',
      appFacingCalls: ['setCharacterMotion(motion)'],
      statusToMotion: {
        PROMOTED: 'ATTACK',
        MAINTAINED: 'IDLE',
        RELEGATED: 'DAMAGED',
        REBIRTH: 'MOVE',
      },
    },
  ];
}

function buildUnityReferenceManifest(matrix, options) {
  validateMatrix(matrix);
  const frames = buildFrameCases(matrix, options);
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    matrixPath: options.matrixPath,
    sourceAssets: matrix.sourceAssets ?? [],
    unityReferenceDir: options.unityDir,
    jsCandidateDir: options.jsDir,
    captureContract: {
      sourceOfTruth: 'runtaeho_app CharacterRuntime app-facing behavior',
      unityObject: 'CharactorManager',
      allowedUnityPublicMethods: APP_FACING_UNITY_METHODS,
      excludedUnityAreas: [
        'SPUM Editor windows and menus',
        'Unity editor-only preview tooling',
        'Unity scene utilities not called by runtaeho_app',
        'native bridge implementation details',
      ],
      renderStabilityRequirement:
        'Capture each Unity frame only after SetSprites has completed and the requested pose/time has rendered.',
    },
    frameCount: frames.length,
    frames,
    screenValidationScenarios: buildScreenValidationScenarios(matrix),
  };
}

function writeUnityReferenceManifest(matrix, options) {
  const manifest = buildUnityReferenceManifest(matrix, options);
  ensureDir(path.dirname(options.outPath));
  fs.writeFileSync(options.outPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }

  const matrix = readJsonFile(options.matrixPath);
  const manifest = writeUnityReferenceManifest(matrix, options);
  console.log(`[avatar-parity-unity-manifest] frames=${manifest.frameCount}`);
  console.log(`[avatar-parity-unity-manifest] out=${options.outPath}`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-parity-unity-manifest] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  APP_FACING_UNITY_METHODS,
  buildUnityReferenceManifest,
  buildUnitySetSpritesPayload,
  parseArgs,
  validateMatrix,
};
