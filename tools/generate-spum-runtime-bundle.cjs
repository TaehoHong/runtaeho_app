#!/usr/bin/env node

/* eslint-disable no-console */

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  writeSpumRuntimeAtlases,
  writeSpumRuntimeManifest,
} = require('./extract-spum-metadata.cjs');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_UNITY_ROOT = path.resolve(APP_ROOT, '..', 'unity', 'RunTaehoUnity');
const DEFAULT_METADATA_DIR = path.join(
  APP_ROOT,
  'src',
  'features',
  'character',
  'generated'
);
const DEFAULT_ASSET_DIR = path.join(APP_ROOT, 'assets', 'character', 'generated', 'spum');
const RUNTIME_MANIFEST_FILENAME = 'spum-runtime-manifest.generated.json';
const ATLAS_MANIFEST_FILENAME = 'spum-runtime-atlases.generated.json';
const ATLAS_ASSETS_FILENAME = 'spum-runtime-atlas-assets.generated.ts';

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function listFiles(rootDir) {
  if (!fs.existsSync(rootDir)) {
    return [];
  }

  const files = [];
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const entryPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(entryPath);
      } else {
        files.push(entryPath);
      }
    }
  };

  visit(rootDir);
  return files.sort((left, right) => left.localeCompare(right));
}

function compareGeneratedTrees(expectedRoot, actualRoot) {
  const missing = [];
  const mismatched = [];
  const expectedFiles = listFiles(expectedRoot);

  for (const expectedFile of expectedFiles) {
    const relativePath = path.relative(expectedRoot, expectedFile);
    const actualFile = path.join(actualRoot, relativePath);
    if (!fs.existsSync(actualFile)) {
      missing.push(relativePath);
      continue;
    }
    if (sha256(expectedFile) !== sha256(actualFile)) {
      mismatched.push(relativePath);
    }
  }

  return { missing, mismatched };
}

function writeAtlasAssetMap({ atlasManifestPath, metadataDir }) {
  const atlasManifest = JSON.parse(fs.readFileSync(atlasManifestPath, 'utf8'));
  const outputPath = path.join(metadataDir, ATLAS_ASSETS_FILENAME);
  const lines = [];

  lines.push('/**');
  lines.push(' * AUTO-GENERATED FILE. DO NOT EDIT MANUALLY.');
  lines.push(' * Run: npm run assets:generate-spum-runtime');
  lines.push(' */');
  lines.push('');
  lines.push('export const SPUM_RUNTIME_ATLAS_ASSETS = {');
  for (const atlas of atlasManifest.atlases) {
    lines.push(
      `  '${atlas.bundledPath}': require('#/assets/character/generated/spum/${atlas.bundledPath}'),`
    );
  }
  lines.push('} as const;');
  lines.push('');
  lines.push('export type SpumRuntimeAtlasAssetPath = keyof typeof SPUM_RUNTIME_ATLAS_ASSETS;');
  lines.push('');

  fs.writeFileSync(outputPath, `${lines.join('\n')}\n`);
  return outputPath;
}

function generateSpumRuntimeBundle({
  unityRoot = DEFAULT_UNITY_ROOT,
  metadataDir = DEFAULT_METADATA_DIR,
  assetDir = DEFAULT_ASSET_DIR,
} = {}) {
  const runtimeManifestPath = writeSpumRuntimeManifest({
    unityRoot,
    outDir: metadataDir,
  });
  const atlasWriteResult = writeSpumRuntimeAtlases({
    unityRoot,
    outDir: assetDir,
  });
  const generatedAtlasManifestPath = path.join(assetDir, ATLAS_MANIFEST_FILENAME);
  const atlasManifestPath = path.join(metadataDir, ATLAS_MANIFEST_FILENAME);

  fs.mkdirSync(metadataDir, { recursive: true });
  fs.renameSync(generatedAtlasManifestPath, atlasManifestPath);
  const atlasAssetMapPath = writeAtlasAssetMap({
    atlasManifestPath,
    metadataDir,
  });

  return {
    metadataDir,
    assetDir,
    runtimeManifestPath,
    atlasManifestPath,
    atlasAssetMapPath,
    atlasAssetDir: path.join(assetDir, 'atlases'),
    metrics: atlasWriteResult.metrics,
  };
}

function verifySpumRuntimeBundle({
  unityRoot = DEFAULT_UNITY_ROOT,
  metadataDir = DEFAULT_METADATA_DIR,
  assetDir = DEFAULT_ASSET_DIR,
} = {}) {
  const expectedRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spum-runtime-bundle-verify-'));
  const expectedMetadataDir = path.join(expectedRoot, 'metadata');
  const expectedAssetDir = path.join(expectedRoot, 'assets');

  generateSpumRuntimeBundle({
    unityRoot,
    metadataDir: expectedMetadataDir,
    assetDir: expectedAssetDir,
  });

  const metadataComparison = compareGeneratedTrees(expectedMetadataDir, metadataDir);
  const assetComparison = compareGeneratedTrees(expectedAssetDir, assetDir);
  const missing = [
    ...metadataComparison.missing.map((filePath) => path.join('metadata', filePath)),
    ...assetComparison.missing.map((filePath) => path.join('assets', filePath)),
  ];
  const mismatched = [
    ...metadataComparison.mismatched.map((filePath) => path.join('metadata', filePath)),
    ...assetComparison.mismatched.map((filePath) => path.join('assets', filePath)),
  ];

  return {
    ok: missing.length === 0 && mismatched.length === 0,
    missing,
    mismatched,
  };
}

function parseArgs(argv) {
  const options = {
    unityRoot: DEFAULT_UNITY_ROOT,
    metadataDir: DEFAULT_METADATA_DIR,
    assetDir: DEFAULT_ASSET_DIR,
    verify: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--unity-root') {
      options.unityRoot = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--metadata-dir') {
      options.metadataDir = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--asset-dir') {
      options.assetDir = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--verify') {
      options.verify = true;
    }
  }

  return options;
}

function main() {
  const options = parseArgs(process.argv);

  if (options.verify) {
    const result = verifySpumRuntimeBundle(options);
    if (!result.ok) {
      console.error(
        `[spum-bundle] verify failed missing=${result.missing.length} mismatched=${result.mismatched.length}`
      );
      for (const filePath of result.missing) {
        console.error(`[missing] ${filePath}`);
      }
      for (const filePath of result.mismatched) {
        console.error(`[mismatched] ${filePath}`);
      }
      process.exit(1);
    }
    console.log('[spum-bundle] verify ok');
    return;
  }

  const result = generateSpumRuntimeBundle(options);
  console.log(
    `[spum-bundle] wrote ${path.relative(APP_ROOT, result.runtimeManifestPath)}, ${path.relative(
      APP_ROOT,
      result.atlasManifestPath
    )}, ${result.metrics.atlasCount} atlases`
  );
}

if (require.main === module) {
  main();
}

module.exports = {
  DEFAULT_ASSET_DIR,
  DEFAULT_METADATA_DIR,
  generateSpumRuntimeBundle,
  parseArgs,
  verifySpumRuntimeBundle,
};
