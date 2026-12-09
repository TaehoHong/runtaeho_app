#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');

const APP_ROOT = path.resolve(__dirname, '..');
const DEFAULT_METADATA_DIR = path.join(APP_ROOT, 'src', 'features', 'character', 'generated');
const DEFAULT_ASSET_DIR = path.join(APP_ROOT, 'assets', 'character', 'generated', 'spum');
const RUNTIME_MANIFEST_FILENAME = 'spum-runtime-manifest.generated.json';
const ATLAS_MANIFEST_FILENAME = 'spum-runtime-atlases.generated.json';
const ATLAS_ASSETS_FILENAME = 'spum-runtime-atlas-assets.generated.ts';

function readJsonFile(filePath, mismatched, label) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    mismatched.push(`${label}: ${error.message}`);
    return null;
  }
}

function verifyGeneratedRuntimeManifest(manifest, mismatched) {
  if (!manifest || typeof manifest !== 'object') {
    return;
  }

  if (manifest.schemaVersion !== 1) {
    mismatched.push(`${RUNTIME_MANIFEST_FILENAME}#schemaVersion`);
  }

  if (!Array.isArray(manifest.requiredMotions) || manifest.requiredMotions.length === 0) {
    mismatched.push(`${RUNTIME_MANIFEST_FILENAME}#requiredMotions`);
    return;
  }

  for (const motion of manifest.requiredMotions) {
    if (!manifest.animations || !manifest.animations[motion]) {
      mismatched.push(`${RUNTIME_MANIFEST_FILENAME}#animations.${motion}`);
    }
  }

  for (const key of ['prefabs', 'spriteAssets', 'itemSprites']) {
    if (!Array.isArray(manifest[key]) || manifest[key].length === 0) {
      mismatched.push(`${RUNTIME_MANIFEST_FILENAME}#${key}`);
    }
  }

  if (!Array.isArray(manifest.itemSprites) || !Array.isArray(manifest.spriteAssets)) return;
  const assets = new Map(manifest.spriteAssets.map((asset) => [asset.guid, asset]));
  for (const item of manifest.itemSprites) {
    const asset = assets.get(item.guid);
    for (const part of item.sprites ?? []) {
      const original = asset?.sprites?.find((sprite) => sprite.fileID === part.fileID);
      const { x, y } = part.pivot ?? {};
      const centered =
        item.category === 'Pant' ||
        (item.name === 'New_Armor_05' && ['Left', 'Right'].includes(part.name));
      if (
        !original ||
        x !== original.pivot?.x ||
        y !== original.pivot?.y ||
        (centered && (x !== 0.5 || y !== 0.5))
      ) {
        mismatched.push(`${RUNTIME_MANIFEST_FILENAME}#${item.name}.${part.name}.pivot`);
      }
    }
  }
}

function verifyGeneratedAtlasManifest(
  atlasManifest,
  { assetDir, atlasAssetMapContent, missing, mismatched },
) {
  if (!atlasManifest || typeof atlasManifest !== 'object') {
    return;
  }

  if (atlasManifest.schemaVersion !== 1) {
    mismatched.push(`${ATLAS_MANIFEST_FILENAME}#schemaVersion`);
  }

  const atlases = Array.isArray(atlasManifest.atlases) ? atlasManifest.atlases : [];
  if (atlases.length === 0) {
    mismatched.push(`${ATLAS_MANIFEST_FILENAME}#atlases`);
    return;
  }

  if (atlasManifest.metrics?.atlasCount !== atlases.length) {
    mismatched.push(`${ATLAS_MANIFEST_FILENAME}#metrics.atlasCount`);
  }

  const packedImageCount = atlases.reduce(
    (sum, atlas) => sum + (Array.isArray(atlas.sprites) ? atlas.sprites.length : 0),
    0,
  );
  if (atlasManifest.metrics?.packedImageCount !== packedImageCount) {
    mismatched.push(`${ATLAS_MANIFEST_FILENAME}#metrics.packedImageCount`);
  }

  for (const atlas of atlases) {
    if (!atlas.bundledPath) {
      mismatched.push(`${ATLAS_MANIFEST_FILENAME}#atlases.bundledPath`);
      continue;
    }

    const atlasPath = path.join(assetDir, atlas.bundledPath);
    if (!fs.existsSync(atlasPath)) {
      missing.push(path.join('assets', atlas.bundledPath));
    }

    if (atlas.imageCount !== (Array.isArray(atlas.sprites) ? atlas.sprites.length : 0)) {
      mismatched.push(`${ATLAS_MANIFEST_FILENAME}#${atlas.bundledPath}.imageCount`);
    }

    if (!atlasAssetMapContent.includes(atlas.bundledPath)) {
      mismatched.push(`${ATLAS_ASSETS_FILENAME}#${atlas.bundledPath}`);
    }
  }
}

function verifySpumRuntimeBundle({
  metadataDir = DEFAULT_METADATA_DIR,
  assetDir = DEFAULT_ASSET_DIR,
} = {}) {
  const missing = [];
  const mismatched = [];
  const runtimeManifestPath = path.join(metadataDir, RUNTIME_MANIFEST_FILENAME);
  const atlasManifestPath = path.join(metadataDir, ATLAS_MANIFEST_FILENAME);
  const atlasAssetMapPath = path.join(metadataDir, ATLAS_ASSETS_FILENAME);

  for (const [label, filePath] of [
    [path.join('metadata', RUNTIME_MANIFEST_FILENAME), runtimeManifestPath],
    [path.join('metadata', ATLAS_MANIFEST_FILENAME), atlasManifestPath],
    [path.join('metadata', ATLAS_ASSETS_FILENAME), atlasAssetMapPath],
  ]) {
    if (!fs.existsSync(filePath)) {
      missing.push(label);
    }
  }

  const runtimeManifest = fs.existsSync(runtimeManifestPath)
    ? readJsonFile(runtimeManifestPath, mismatched, RUNTIME_MANIFEST_FILENAME)
    : null;
  const atlasManifest = fs.existsSync(atlasManifestPath)
    ? readJsonFile(atlasManifestPath, mismatched, ATLAS_MANIFEST_FILENAME)
    : null;
  const atlasAssetMapContent = fs.existsSync(atlasAssetMapPath)
    ? fs.readFileSync(atlasAssetMapPath, 'utf8')
    : '';

  verifyGeneratedRuntimeManifest(runtimeManifest, mismatched);
  verifyGeneratedAtlasManifest(atlasManifest, {
    assetDir,
    atlasAssetMapContent,
    missing,
    mismatched,
  });

  return {
    ok: missing.length === 0 && mismatched.length === 0,
    missing,
    mismatched,
  };
}

function parseArgs(argv) {
  const options = {
    metadataDir: DEFAULT_METADATA_DIR,
    assetDir: DEFAULT_ASSET_DIR,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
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
  }

  return options;
}

function main() {
  const options = parseArgs(process.argv);

  const result = verifySpumRuntimeBundle(options);
  if (!result.ok) {
    console.error(
      `[spum-bundle] verify failed missing=${result.missing.length} mismatched=${result.mismatched.length}`,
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
}

if (require.main === module) {
  main();
}

module.exports = {
  DEFAULT_ASSET_DIR,
  DEFAULT_METADATA_DIR,
  parseArgs,
  verifySpumRuntimeBundle,
};
