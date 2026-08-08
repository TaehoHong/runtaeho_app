#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_MANIFEST_PATH = path.join(
  APP_ROOT,
  'artifacts',
  'avatar-js-parity',
  'unity-reference-manifest.json'
);
const DEFAULT_MATRIX_PATH = path.join(APP_ROOT, 'docs', 'avatar-js-parity-matrix.json');
const DEFAULT_OUT_PATH = path.join(
  APP_ROOT,
  'artifacts',
  'avatar-js-parity',
  'app-surface-contract-report.json'
);

const APP_SURFACE_CONTRACTS = [
  {
    screen: 'AvatarPreview',
    requiredBehavior: 'Equipped items and hair color changes are sent to the JS avatar runtime.',
    sourceEvidence: [
      {
        path: 'src/features/avatar/views/components/AvatarPreview.tsx',
        snippets: ['syncAvatar(items, hairColor'],
      },
    ],
    testEvidence: [
      {
        path: 'src/features/avatar/__tests__/AvatarPreview.initialSync.test.tsx',
        snippets: ['#8B4513', 'waitForReady: false'],
      },
    ],
    remainingEvidence: [
      'Unity-vs-JS visual screenshot for AvatarPreview after Unity reference capture is available.',
    ],
  },
  {
    screen: 'RunningView',
    requiredBehavior: 'Running state drives MOVE playback through speed changes and stopCharacter.',
    sourceEvidence: [
      {
        path: 'src/features/running/viewmodels/hooks/useCharacterRuntimeControl.ts',
        snippets: ['setCharacterSpeed(speed)', 'stopCharacter()'],
      },
    ],
    testEvidence: [
      {
        path: 'src/features/running/__tests__/useCharacterRuntimeControl.test.tsx',
        snippets: ['setCharacterSpeed', 'stopCharacter', '6.7', '5.2'],
      },
      {
        path: 'src/features/character/runtime/__tests__/JsCharacterRuntime.test.ts',
        snippets: ['matches Unity speed-driven MOVE bool behavior for RunningView control'],
      },
    ],
    remainingEvidence: [
      'Unity-vs-JS visual screenshot for RunningView MOVE at representative speeds after Unity reference capture is available.',
    ],
  },
  {
    screen: 'ShareEditor',
    requiredBehavior:
      'Pose buttons, timeline slider, transform controls, and visibility update the JS avatar runtime state.',
    sourceEvidence: [
      {
        path: 'src/features/share/viewmodels/useShareCharacterSync.ts',
        snippets: [
          'setPoseForSlider(toCharacterMotion',
          'setAnimationNormalizedTime(animationTime)',
          'setCharacterPosition(',
          'setCharacterScale(characterTransform.scale)',
          'setCharacterRotation(characterTransform.rotation',
          'setCharacterVisible(avatarVisible)',
        ],
      },
    ],
    testEvidence: [
      {
        path: 'src/features/share/viewmodels/__tests__/useShareEditor.recovery.test.tsx',
        snippets: [
          'setSelectedPose(customPose)',
          'setAnimationTime(0.6)',
          'updateCharacterPosition(0.65, 0.75)',
          'updateCharacterScale(1.4)',
          'updateCharacterRotation(45)',
          'toggleAvatarVisibility()',
        ],
      },
    ],
    remainingEvidence: [
      'Unity-vs-JS visual screenshot for ShareEditor pose and timeline states after Unity reference capture is available.',
    ],
  },
  {
    screen: 'Share export',
    requiredBehavior:
      'Inline JS character surface is captured with background, text, and map overlays in the export stage.',
    sourceEvidence: [
      {
        path: 'src/features/share/views/ShareEditorScreen.tsx',
        snippets: [
          'prepareExportSurface()',
          'shareResult(exportStageRef, exportStageBounds)',
          'renderInlineJsCharacterSurface',
        ],
      },
      {
        path: 'src/features/share/views/components/SharePreviewCanvas.tsx',
        snippets: [
          'testID="share-inline-js-character-surface"',
          'registerCaptureProvider={false}',
        ],
      },
      {
        path: 'src/features/share/services/shareService.ts',
        snippets: ['captureRef(viewRef', "format: 'png'", 'width: CANVAS_SIZE.width'],
      },
    ],
    testEvidence: [
      {
        path: 'src/features/share/views/components/__tests__/SharePreviewCanvas.gesture.test.tsx',
        snippets: [
          'renders an inline JS character surface for export captures when requested',
          'share-inline-js-character-surface',
          'registerCaptureProvider: false',
        ],
      },
      {
        path: 'src/features/share/services/__tests__/shareService.captureViewAsImage.test.ts',
        snippets: ['captures the export stage directly on iOS', 'captures the export stage directly on Android'],
      },
      {
        path: 'src/features/share/viewmodels/__tests__/useShareEditor.recovery.test.tsx',
        snippets: ['flushes the latest editor runtime state before capture', 'waits one animation frame'],
      },
    ],
    remainingEvidence: [
      'actual iOS or Android capture screenshot proving the composed export is nonblank and unclipped.',
      'Unity-vs-JS visual screenshot for the export pose after Unity reference capture is available.',
    ],
  },
  {
    screen: 'LeagueResult',
    requiredBehavior: 'League result status maps to the JS runtime CharacterMotion displayed on the result screen.',
    sourceEvidence: [
      {
        path: 'src/features/league/hooks/useLeagueResultAnimation.ts',
        snippets: ['LeagueResultStatus.PROMOTED', "return 'ATTACK'", 'setCharacterMotion(motion)'],
      },
    ],
    testEvidence: [
      {
        path: 'src/features/league/hooks/useLeagueResultAnimation.test.ts',
        snippets: ['LeagueResultStatus.PROMOTED', "toHaveBeenCalledWith('ATTACK')"],
      },
    ],
    remainingEvidence: [
      'Unity-vs-JS visual screenshot for LeagueResult result motion after Unity reference capture is available.',
    ],
  },
];

function parseArgs(argv) {
  const options = {
    appRoot: APP_ROOT,
    manifestPath: DEFAULT_MANIFEST_PATH,
    matrixPath: DEFAULT_MATRIX_PATH,
    outPath: DEFAULT_OUT_PATH,
    help: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--app-root') {
      options.appRoot = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--manifest') {
      options.manifestPath = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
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
  node ./tools/verify-avatar-app-surface-contracts.cjs [options]

Options:
  --app-root <path>  runtaeho_app root. Default: current app root
  --manifest <path>  Unity reference manifest. Default: artifacts/avatar-js-parity/unity-reference-manifest.json
  --matrix <path>    Parity matrix fallback if the manifest does not exist.
  --out <path>       JSON report output path. Default: artifacts/avatar-js-parity/app-surface-contract-report.json
`);
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function loadManifest(options) {
  if (fs.existsSync(options.manifestPath)) {
    return readJsonFile(options.manifestPath);
  }

  const { buildUnityReferenceManifest } = require('./generate-avatar-unity-reference-manifest.cjs');
  const matrix = readJsonFile(options.matrixPath);
  return buildUnityReferenceManifest(matrix, {
    matrixPath: options.matrixPath,
    unityDir: path.join(options.appRoot, 'artifacts', 'avatar-js-parity', 'unity'),
    jsDir: path.join(options.appRoot, 'artifacts', 'avatar-js-parity', 'js'),
  });
}

function checkEvidenceEntry(appRoot, entry) {
  const absolutePath = path.join(appRoot, entry.path);
  const result = {
    path: entry.path,
    matchedSnippets: [],
    missingSnippets: [],
  };

  if (!fs.existsSync(absolutePath)) {
    return {
      ...result,
      missingFile: true,
      missingSnippets: entry.snippets,
    };
  }

  const contents = fs.readFileSync(absolutePath, 'utf8');
  for (const snippet of entry.snippets) {
    if (contents.includes(snippet)) {
      result.matchedSnippets.push(snippet);
    } else {
      result.missingSnippets.push(snippet);
    }
  }

  return result;
}

function collectIssues(surface, evidenceType, evidenceEntries) {
  const issues = [];
  for (const entry of evidenceEntries) {
    if (entry.missingFile) {
      issues.push({
        screen: surface.screen,
        issue: `missing-${evidenceType}-file`,
        path: entry.path,
      });
    }
    for (const snippet of entry.missingSnippets) {
      issues.push({
        screen: surface.screen,
        issue: `missing-${evidenceType}-snippet`,
        path: entry.path,
        snippet,
      });
    }
  }
  return issues;
}

function buildAvatarAppSurfaceContractReport(rawOptions = {}) {
  const options = {
    appRoot: rawOptions.appRoot ?? APP_ROOT,
    manifestPath: rawOptions.manifestPath ?? DEFAULT_MANIFEST_PATH,
    matrixPath: rawOptions.matrixPath ?? DEFAULT_MATRIX_PATH,
  };
  const manifest = loadManifest(options);
  const manifestScreens = new Set(
    (manifest.screenValidationScenarios ?? []).map((scenario) => scenario.screen)
  );
  const issues = [];
  const surfaces = APP_SURFACE_CONTRACTS.map((contract) => {
    const sourceEvidence = contract.sourceEvidence.map((entry) =>
      checkEvidenceEntry(options.appRoot, entry)
    );
    const testEvidence = contract.testEvidence.map((entry) =>
      checkEvidenceEntry(options.appRoot, entry)
    );
    const manifestScenarioMatched = manifestScreens.has(contract.screen);

    issues.push(...collectIssues(contract, 'source', sourceEvidence));
    issues.push(...collectIssues(contract, 'test', testEvidence));
    if (!manifestScenarioMatched) {
      issues.push({
        screen: contract.screen,
        issue: 'missing-manifest-screen-validation-scenario',
      });
    }

    const hasEvidenceIssues =
      !manifestScenarioMatched
      || sourceEvidence.some((entry) => entry.missingFile || entry.missingSnippets.length > 0)
      || testEvidence.some((entry) => entry.missingFile || entry.missingSnippets.length > 0);

    return {
      screen: contract.screen,
      requiredBehavior: contract.requiredBehavior,
      contractStatus: hasEvidenceIssues ? 'failed' : 'verified',
      manifestScenarioMatched,
      sourceEvidence,
      testEvidence,
      remainingEvidence: contract.remainingEvidence,
    };
  });
  const screensRequiringManualVisualVerification = surfaces
    .filter((surface) => surface.remainingEvidence.length > 0)
    .map((surface) => surface.screen);

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    manifestPath: options.manifestPath,
    summary: {
      totalSurfaces: surfaces.length,
      contractVerifiedSurfaces: surfaces.filter((surface) => surface.contractStatus === 'verified').length,
      failed: issues.length,
      screensRequiringManualVisualVerification,
    },
    surfaces,
    issues,
  };
}

function writeAvatarAppSurfaceContractReport(rawOptions = {}) {
  const options = {
    ...rawOptions,
    outPath: rawOptions.outPath ?? DEFAULT_OUT_PATH,
  };
  const report = buildAvatarAppSurfaceContractReport(options);
  fs.mkdirSync(path.dirname(options.outPath), { recursive: true });
  fs.writeFileSync(options.outPath, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

function main() {
  const options = parseArgs(process.argv);
  if (options.help) {
    printHelp();
    return;
  }

  const report = writeAvatarAppSurfaceContractReport(options);
  console.log(
    `[avatar-app-surfaces] verified=${report.summary.contractVerifiedSurfaces}/${report.summary.totalSurfaces} `
    + `failed=${report.summary.failed}`
  );
  console.log(`[avatar-app-surfaces] out=${options.outPath}`);

  for (const issue of report.issues) {
    console.error(
      `[avatar-app-surfaces] ${issue.issue}: ${issue.screen}`
      + `${issue.path ? ` ${issue.path}` : ''}`
    );
  }

  if (report.summary.failed > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[avatar-app-surfaces] ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  APP_SURFACE_CONTRACTS,
  buildAvatarAppSurfaceContractReport,
  parseArgs,
  writeAvatarAppSurfaceContractReport,
};
