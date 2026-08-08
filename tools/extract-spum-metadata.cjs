#!/usr/bin/env node

/* eslint-disable no-console */

const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const DEFAULT_UNITY_ROOT = null;
const REQUIRED_MOTIONS = ['IDLE', 'MOVE', 'ATTACK', 'DAMAGED', 'DEATH'];
const GENERATED_MANIFEST_FILENAME = 'spum-runtime-manifest.generated.json';
const GENERATED_ASSET_MANIFEST_FILENAME = 'spum-runtime-assets.generated.json';
const GENERATED_ATLAS_MANIFEST_FILENAME = 'spum-runtime-atlases.generated.json';
const ATLAS_PADDING_PIXELS = 1;
const JS_RUNTIME_AVATAR_SLOT_REQUIREMENTS = {
  Hair: ['Hair'],
  Cloth: ['Body', 'Left', 'Right'],
  Pant: ['Left', 'Right'],
};
const JS_RUNTIME_MULTI_SPRITE_REQUIREMENTS = {
  Cloth: ['Body', 'Left', 'Right'],
  Pant: ['Left', 'Right'],
};
const MAX_READINESS_ERROR_ITEMS = 5;
const EXPLICIT_UNITY_ROOT_REQUIRED_MESSAGE =
  'Unity source extraction is retired for app builds; pass --unity-root explicitly for legacy SPUM metadata inspection.';

function requireExplicitUnityRoot(unityRoot, caller) {
  if (!unityRoot) {
    throw new Error(`${caller} requires an explicit unityRoot. ${EXPLICIT_UNITY_ROOT_REQUIRED_MESSAGE}`);
  }

  return unityRoot;
}

function parseNumber(value) {
  if (value === 'Infinity') {
    return Infinity;
  }
  if (value === '-Infinity') {
    return -Infinity;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseVector(value) {
  const match = value.match(/\{\s*x:\s*([^,\s}]+),\s*y:\s*([^,\s}]+),\s*z:\s*([^,\s}]+)/);
  if (!match) {
    return null;
  }

  return {
    x: Number(match[1]),
    y: Number(match[2]),
    z: Number(match[3]),
  };
}

function parseVector2(value) {
  const match = value.match(/\{\s*x:\s*([^,\s}]+),\s*y:\s*([^,\s}]+)/);
  if (!match) {
    return null;
  }

  return {
    x: Number(match[1]),
    y: Number(match[2]),
  };
}

function parseUnityRef(value) {
  const fileIdMatch = value.match(/fileID:\s*([^,\s}]+)/);
  const guidMatch = value.match(/guid:\s*([^,\s}]+)/);
  const typeMatch = value.match(/type:\s*([^,\s}]+)/);

  if (!fileIdMatch && !guidMatch && !typeMatch) {
    return null;
  }

  return {
    ...(fileIdMatch ? { fileID: fileIdMatch[1] } : {}),
    ...(guidMatch ? { guid: guidMatch[1] } : {}),
    ...(typeMatch ? { type: Number(typeMatch[1]) } : {}),
  };
}

function parseValue(rawValue) {
  const value = rawValue.trim();
  if (value.startsWith('{')) {
    return parseVector(value) ?? parseVector2(value) ?? parseUnityRef(value) ?? value;
  }

  const numericValue = parseNumber(value);
  return numericValue === null ? value : numericValue;
}

function extractTopLevelSection(lines, sectionName) {
  const startIndex = lines.findIndex((line) => line.trim() === `${sectionName}:`);
  const inlineEmptyIndex = lines.findIndex((line) => line.trim() === `${sectionName}: []`);

  if (inlineEmptyIndex >= 0 && (startIndex < 0 || inlineEmptyIndex < startIndex)) {
    return [];
  }

  if (startIndex < 0) {
    return [];
  }

  const sectionLines = [];
  for (let index = startIndex + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (/^  m_[A-Za-z0-9_]+:/.test(line)) {
      break;
    }
    sectionLines.push(line);
  }

  return sectionLines;
}

function splitCurveBlocks(sectionLines) {
  const blocks = [];
  let current = null;

  for (const line of sectionLines) {
    if (/^  - (curve:|serializedVersion:)/.test(line)) {
      if (current) {
        blocks.push(current);
      }
      current = [];
    }

    if (current) {
      current.push(line);
    }
  }

  if (current) {
    blocks.push(current);
  }

  return blocks;
}

function parseCurveBlock(blockLines) {
  const keyframes = [];
  let currentKeyframe = null;
  let pathValue = '';
  let attribute = null;

  for (const line of blockLines) {
    const trimmed = line.trim();
    const pathMatch = trimmed.match(/^path:\s*(.*)$/);
    if (pathMatch) {
      pathValue = pathMatch[1].trim();
      continue;
    }

    const attributeMatch = trimmed.match(/^attribute:\s*(.*)$/);
    if (attributeMatch) {
      attribute = attributeMatch[1].trim();
      continue;
    }

    const timeMatch = trimmed.match(/^-?\s*time:\s*([^,\s}]+)/);
    if (timeMatch) {
      currentKeyframe = {
        time: Number(timeMatch[1]),
      };
      keyframes.push(currentKeyframe);
      continue;
    }

    const valueMatch = trimmed.match(/^value:\s*(.*)$/);
    if (valueMatch && currentKeyframe) {
      currentKeyframe.value = parseValue(valueMatch[1]);
      continue;
    }

    const inSlopeMatch = trimmed.match(/^inSlope:\s*(.*)$/);
    if (inSlopeMatch && currentKeyframe) {
      currentKeyframe.inSlope = parseValue(inSlopeMatch[1]);
      continue;
    }

    const outSlopeMatch = trimmed.match(/^outSlope:\s*(.*)$/);
    if (outSlopeMatch && currentKeyframe) {
      currentKeyframe.outSlope = parseValue(outSlopeMatch[1]);
      continue;
    }

    const tangentModeMatch = trimmed.match(/^tangentMode:\s*(.*)$/);
    if (tangentModeMatch && currentKeyframe) {
      currentKeyframe.tangentMode = parseValue(tangentModeMatch[1]);
      continue;
    }

    const weightedModeMatch = trimmed.match(/^weightedMode:\s*(.*)$/);
    if (weightedModeMatch && currentKeyframe) {
      currentKeyframe.weightedMode = parseValue(weightedModeMatch[1]);
      continue;
    }

    const inWeightMatch = trimmed.match(/^inWeight:\s*(.*)$/);
    if (inWeightMatch && currentKeyframe) {
      currentKeyframe.inWeight = parseValue(inWeightMatch[1]);
      continue;
    }

    const outWeightMatch = trimmed.match(/^outWeight:\s*(.*)$/);
    if (outWeightMatch && currentKeyframe) {
      currentKeyframe.outWeight = parseValue(outWeightMatch[1]);
    }
  }

  return {
    path: pathValue,
    ...(attribute ? { attribute } : {}),
    keyframes,
  };
}

function parseCurveSection(lines, sectionName) {
  return splitCurveBlocks(extractTopLevelSection(lines, sectionName)).map(parseCurveBlock);
}

function uniqueInOrder(values) {
  const seen = new Set();
  const result = [];
  for (const value of values) {
    if (!value || seen.has(value)) {
      continue;
    }
    seen.add(value);
    result.push(value);
  }
  return result;
}

function parseUnityAnimationClip(text, source = '') {
  const lines = text.split(/\r?\n/);
  const name = lines.find((line) => line.trim().startsWith('m_Name:'))?.trim().replace('m_Name:', '').trim() ?? '';
  const sampleRate = Number(
    lines.find((line) => line.trim().startsWith('m_SampleRate:'))?.trim().replace('m_SampleRate:', '').trim() ?? 0
  );
  const durationSeconds = Number(
    lines.find((line) => line.trim().startsWith('m_StopTime:'))?.trim().replace('m_StopTime:', '').trim() ?? 0
  );
  const euler = parseCurveSection(lines, 'm_EulerCurves');
  const position = parseCurveSection(lines, 'm_PositionCurves');
  const scale = parseCurveSection(lines, 'm_ScaleCurves');
  const float = parseCurveSection(lines, 'm_FloatCurves');
  const objectReference = parseCurveSection(lines, 'm_PPtrCurves');

  return {
    source,
    name,
    sampleRate,
    durationSeconds,
    curveCounts: {
      euler: euler.length,
      position: position.length,
      scale: scale.length,
      float: float.length,
      objectReference: objectReference.length,
    },
    animatedPaths: uniqueInOrder([
      ...euler.map((curve) => curve.path),
      ...position.map((curve) => curve.path),
      ...scale.map((curve) => curve.path),
      ...float.map((curve) => curve.path),
      ...objectReference.map((curve) => curve.path),
    ]),
    curves: {
      euler,
      position,
      scale,
      float,
      objectReference,
    },
  };
}

function splitUnityDocuments(text) {
  const documents = [];
  const docRegex = /^--- !u!(\d+) &([^\n\r]+)\r?\n/gm;
  const matches = Array.from(text.matchAll(docRegex));

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    const nextMatch = matches[index + 1];
    documents.push({
      type: Number(match[1]),
      fileID: match[2].trim(),
      body: text.slice(match.index + match[0].length, nextMatch ? nextMatch.index : text.length),
    });
  }

  return documents;
}

function getScalar(body, key) {
  const match = body.match(new RegExp(`^\\s*${key}:[ \\t]*(.*)$`, 'm'));
  return match ? match[1].trim() : '';
}

function getIndent(line) {
  return line.match(/^(\s*)/)?.[1].length ?? 0;
}

function getNestedSectionLines(lines, key) {
  const startIndex = lines.findIndex((line) => line.trim() === `${key}:`);
  if (startIndex < 0) {
    return [];
  }

  const startIndent = getIndent(lines[startIndex]);
  const sectionLines = [];
  for (let index = startIndex + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() && getIndent(line) <= startIndent) {
      break;
    }
    sectionLines.push(line);
  }

  return sectionLines;
}

function getLineScalar(lines, key) {
  const match = lines
    .join('\n')
    .match(new RegExp(`^\\s*(?:-\\s*)?${key}:[ \\t]*(.*)$`, 'm'));
  return match ? match[1].trim() : '';
}

function parseSpriteRect(blockLines) {
  const rectLines = getNestedSectionLines(blockLines, 'rect');
  if (rectLines.length === 0) {
    return null;
  }

  const x = parseNumber(getLineScalar(rectLines, 'x'));
  const y = parseNumber(getLineScalar(rectLines, 'y'));
  const width = parseNumber(getLineScalar(rectLines, 'width'));
  const height = parseNumber(getLineScalar(rectLines, 'height'));
  if ([x, y, width, height].some((value) => value === null)) {
    return null;
  }

  return { x, y, width, height };
}

function splitSpriteSheetBlocks(text) {
  const lines = text.split(/\r?\n/);
  const spritesIndex = lines.findIndex((line) => line.trim() === 'sprites:');
  if (spritesIndex < 0) {
    return [];
  }

  const spritesIndent = getIndent(lines[spritesIndex]);
  const blocks = [];
  let current = null;

  for (let index = spritesIndex + 1; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trim();
    const indent = getIndent(line);

    if (trimmed && indent <= spritesIndent && !trimmed.startsWith('-')) {
      break;
    }

    if (indent === spritesIndent && trimmed.startsWith('- ')) {
      if (current) {
        blocks.push(current);
      }
      current = [];
    }

    if (current) {
      current.push(line);
    }
  }

  if (current) {
    blocks.push(current);
  }

  return blocks;
}

function parseSpriteSheetEntry(blockLines) {
  const name = getLineScalar(blockLines, 'name');
  const fileID = getLineScalar(blockLines, 'internalID');
  const rect = parseSpriteRect(blockLines);
  const pivot = parseVector2(getLineScalar(blockLines, 'pivot'));

  return {
    name,
    ...(fileID ? { fileID } : {}),
    ...(rect ? { rect } : {}),
    ...(pivot ? { pivot } : {}),
  };
}

function splitMatchingTableBlocks(text) {
  const lines = text.split(/\r?\n/);
  const matchingTablesIndex = lines.findIndex((line) => line.trim() === 'matchingTables:');
  if (matchingTablesIndex < 0) {
    return [];
  }

  const matchingTablesIndent = getIndent(lines[matchingTablesIndex]);
  const blocks = [];
  let current = null;

  for (let index = matchingTablesIndex + 1; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trim();
    const indent = getIndent(line);

    if (trimmed && indent <= matchingTablesIndent && !trimmed.startsWith('-')) {
      break;
    }

    if (indent === matchingTablesIndent && trimmed.startsWith('- ')) {
      if (current) {
        blocks.push(current);
      }
      current = [];
    }

    if (current) {
      current.push(line);
    }
  }

  if (current) {
    blocks.push(current);
  }

  return blocks;
}

function parseMatchingTableEntry(blockLines) {
  const renderer = parseUnityRef(getLineScalar(blockLines, 'renderer'));

  return {
    rendererFileID: renderer?.fileID ?? '',
    matching: {
      unitType: getLineScalar(blockLines, 'UnitType'),
      partType: getLineScalar(blockLines, 'PartType'),
      partSubType: getLineScalar(blockLines, 'PartSubType'),
      index: Number(getLineScalar(blockLines, 'Index') || 0),
      dir: getLineScalar(blockLines, 'Dir'),
      structure: getLineScalar(blockLines, 'Structure'),
      itemPath: getLineScalar(blockLines, 'ItemPath'),
      maskIndex: Number(getLineScalar(blockLines, 'MaskIndex') || 0),
    },
  };
}

function parseMatchingTables(text) {
  return splitMatchingTableBlocks(text)
    .map(parseMatchingTableEntry)
    .filter((entry) => entry.rendererFileID);
}

function getRefFileID(body, key) {
  const value = getScalar(body, key);
  return parseUnityRef(value)?.fileID ?? '0';
}

function getChildrenTransformIDs(body) {
  const childrenMatch = body.match(/m_Children:\s*\r?\n((?:\s+- \{fileID: [^}]+\}\r?\n?)*)/);
  if (!childrenMatch) {
    return [];
  }

  return Array.from(childrenMatch[1].matchAll(/fileID:\s*([^,\s}]+)/g)).map((match) => match[1]);
}

function buildPrefabPaths(nodesByTransformID, transformID, stack = new Set()) {
  const node = nodesByTransformID.get(transformID);
  if (!node) {
    return '';
  }

  if (stack.has(transformID)) {
    return node.name;
  }

  if (!node.parentTransformFileID || node.parentTransformFileID === '0') {
    node.path = node.name;
    return node.path;
  }

  stack.add(transformID);
  const parentPath = buildPrefabPaths(nodesByTransformID, node.parentTransformFileID, stack);
  stack.delete(transformID);
  node.path = parentPath ? `${parentPath}/${node.name}` : node.name;
  return node.path;
}

function preorderNodes(nodesByTransformID) {
  const result = [];
  const visitedTransformIDs = new Set();
  const isRoot = (node) =>
    !node.parentTransformFileID ||
    node.parentTransformFileID === '0' ||
    !nodesByTransformID.has(node.parentTransformFileID);
  const visit = (transformID) => {
    if (visitedTransformIDs.has(transformID)) {
      return;
    }
    const node = nodesByTransformID.get(transformID);
    if (!node) {
      return;
    }
    visitedTransformIDs.add(transformID);
    result.push(node);
    for (const childTransformID of node.childrenTransformFileIDs) {
      visit(childTransformID);
    }
  };

  for (const [transformID, node] of nodesByTransformID.entries()) {
    if (isRoot(node)) {
      visit(transformID);
    }
  }

  for (const [transformID, node] of nodesByTransformID.entries()) {
    if (!visitedTransformIDs.has(transformID)) {
      visit(transformID);
    }
  }

  return result;
}

function parseUnityPrefab(text, source = '') {
  const documents = splitUnityDocuments(text);
  const gameObjects = new Map();
  const transforms = new Map();
  const spriteRenderersByGameObjectID = new Map();
  const matchingElementsByRendererID = new Map();

  for (const document of documents) {
    if (document.type === 1) {
      gameObjects.set(document.fileID, {
        fileID: document.fileID,
        name: getScalar(document.body, 'm_Name'),
        isActive: getScalar(document.body, 'm_IsActive') !== '0',
      });
    }

    if (document.type === 4) {
      transforms.set(document.fileID, {
        fileID: document.fileID,
        gameObjectFileID: getRefFileID(document.body, 'm_GameObject'),
        parentTransformFileID: getRefFileID(document.body, 'm_Father'),
        childrenTransformFileIDs: getChildrenTransformIDs(document.body),
        localPosition: parseVector(getScalar(document.body, 'm_LocalPosition')) ?? { x: 0, y: 0, z: 0 },
        localScale: parseVector(getScalar(document.body, 'm_LocalScale')) ?? { x: 1, y: 1, z: 1 },
      });
    }

    if (document.type === 212) {
      const gameObjectFileID = getRefFileID(document.body, 'm_GameObject');
      spriteRenderersByGameObjectID.set(gameObjectFileID, {
        fileID: document.fileID,
        sortingOrder: Number(getScalar(document.body, 'm_SortingOrder') || 0),
        sprite: parseUnityRef(getScalar(document.body, 'm_Sprite')),
      });
    }

    if (document.type === 114) {
      for (const entry of parseMatchingTables(document.body)) {
        matchingElementsByRendererID.set(entry.rendererFileID, entry.matching);
      }
    }
  }

  for (const spriteRenderer of spriteRenderersByGameObjectID.values()) {
    const matching = matchingElementsByRendererID.get(spriteRenderer.fileID);
    if (matching) {
      spriteRenderer.matching = matching;
    }
  }

  const nodesByTransformID = new Map();
  for (const [transformID, transform] of transforms.entries()) {
    const gameObject = gameObjects.get(transform.gameObjectFileID);
    if (!gameObject) {
      continue;
    }

    nodesByTransformID.set(transformID, {
      fileID: gameObject.fileID,
      transformFileID: transformID,
      name: gameObject.name,
      isActive: gameObject.isActive,
      parentTransformFileID: transform.parentTransformFileID,
      childrenTransformFileIDs: transform.childrenTransformFileIDs,
      localPosition: transform.localPosition,
      localScale: transform.localScale,
      ...(spriteRenderersByGameObjectID.has(gameObject.fileID)
        ? { spriteRenderer: spriteRenderersByGameObjectID.get(gameObject.fileID) }
        : {}),
    });
  }

  for (const transformID of nodesByTransformID.keys()) {
    buildPrefabPaths(nodesByTransformID, transformID);
  }

  const nodes = preorderNodes(nodesByTransformID);
  const spriteRendererCount = nodes.filter((node) => node.spriteRenderer).length;

  return {
    source,
    nodeCount: nodes.length,
    spriteRendererCount,
    nodes,
  };
}

function parseUnitySpriteMeta(text, source = '') {
  const guid = getScalar(text, 'guid');
  const pivot = parseVector2(getScalar(text, 'spritePivot'));
  const pixelsToUnits = Number(getScalar(text, 'spritePixelsToUnits') || 0);
  const sprites = splitSpriteSheetBlocks(text).map(parseSpriteSheetEntry);

  return {
    source,
    guid,
    pivot,
    pixelsToUnits,
    ...(sprites.length > 0 ? { sprites } : {}),
  };
}

function walkFiles(rootDir, predicate) {
  const result = [];
  const stack = [rootDir];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || !fs.existsSync(current)) {
      continue;
    }

    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const entryPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(entryPath);
        continue;
      }
      if (!predicate || predicate(entryPath)) {
        result.push(entryPath);
      }
    }
  }

  return result.sort((a, b) => a.localeCompare(b));
}

function relativeUnityPath(unityRoot, filePath) {
  return path.relative(unityRoot, filePath).split(path.sep).join('/');
}

function summarizePrefab(prefab) {
  const transformFileIDs = new Set(prefab.nodes.map((node) => node.transformFileID));
  const sortingOrders = prefab.nodes
    .map((node) => node.spriteRenderer?.sortingOrder)
    .filter((value) => typeof value === 'number');

  return {
    source: prefab.source,
    nodeCount: prefab.nodeCount,
    spriteRendererCount: prefab.spriteRendererCount,
    rootPaths: prefab.nodes
      .filter(
        (node) =>
          !node.parentTransformFileID ||
          node.parentTransformFileID === '0' ||
          !transformFileIDs.has(node.parentTransformFileID)
      )
      .map((node) => node.path),
    sortingOrderRange:
      sortingOrders.length > 0
        ? {
            min: Math.min(...sortingOrders),
            max: Math.max(...sortingOrders),
          }
        : null,
  };
}

function formatVerificationReport(summary) {
  const verification = summary.verification ?? verifySummary(summary);
  const categories = Object.entries(summary.itemSprites.categoryCounts)
    .map(([category, count]) => `${category}:${count}`)
    .join(', ');
  let baseReport = `[spum-extract] ${verification.ok ? 'ok' : 'failed'} motions=${
    summary.requiredMotions.length
  } prefabs=${summary.prefabs.length} itemSpriteMeta=${summary.itemSprites.totalMeta} categories=${categories}`;
  if (summary.runtimeReadiness) {
    const readinessMetrics = summary.runtimeReadiness.metrics;
    baseReport = `${baseReport} runtimeReady=${summary.runtimeReadiness.ok ? 'true' : 'false'} avatarSlots=${
      readinessMetrics.matchedAvatarSlotCount
    } multiSpriteItems=${readinessMetrics.multiSpriteItemCount} partialItems=${
      readinessMetrics.partialMultiSpriteItemCount
    } subSprites=${readinessMetrics.subSpriteCount}`;
  }
  if (summary.assetPlan) {
    const assetMetrics = summary.assetPlan.metrics;
    baseReport = `${baseReport} runtimeImages=${assetMetrics.imageCount} missingImages=${assetMetrics.missingImageCount} unmappedSpriteRefs=${assetMetrics.unmappedSpriteRefCount}`;
  }

  if (verification.ok) {
    return baseReport;
  }

  return `${baseReport} errors=${verification.errors.join(' | ')}`;
}

function buildSpumExtractionSummary({ unityRoot = DEFAULT_UNITY_ROOT } = {}) {
  unityRoot = requireExplicitUnityRoot(unityRoot, 'buildSpumExtractionSummary');
  const assetsRoot = path.join(unityRoot, 'Assets');
  const animationRoot = path.join(assetsRoot, 'SPUM', 'Basic_Resources', 'Animator', 'Unit');
  const prefabRoot = path.join(assetsRoot, 'SPUM', 'Resources', 'Units');
  const itemRoot = path.join(assetsRoot, '05.Resource');

  const animations = {};
  for (const motion of REQUIRED_MOTIONS) {
    const animPath = path.join(animationRoot, `${motion}.anim`);
    if (!fs.existsSync(animPath)) {
      animations[motion] = {
        missing: true,
        source: relativeUnityPath(unityRoot, animPath),
      };
      continue;
    }

    animations[motion] = parseUnityAnimationClip(
      fs.readFileSync(animPath, 'utf8'),
      relativeUnityPath(unityRoot, animPath)
    );
  }

  const prefabSummaries = walkFiles(prefabRoot, (filePath) => filePath.endsWith('.prefab'))
    .map((filePath) =>
      summarizePrefab(parseUnityPrefab(fs.readFileSync(filePath, 'utf8'), relativeUnityPath(unityRoot, filePath)))
    );

  const itemSpriteMetaPaths = walkFiles(itemRoot, (filePath) => filePath.toLowerCase().endsWith('.png.meta'));
  const categoryCounts = {};
  for (const metaPath of itemSpriteMetaPaths) {
    const relativePath = path.relative(itemRoot, metaPath).split(path.sep);
    const category = relativePath[0] ?? 'unknown';
    categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;
  }

  const sampleSprites = itemSpriteMetaPaths.slice(0, 10).map((metaPath) =>
    parseUnitySpriteMeta(fs.readFileSync(metaPath, 'utf8'), relativeUnityPath(unityRoot, metaPath))
  );

  return {
    unityRoot,
    requiredMotions: REQUIRED_MOTIONS,
    animations,
    prefabs: prefabSummaries,
    itemSprites: {
      totalMeta: itemSpriteMetaPaths.length,
      categoryCounts,
      sampleSprites,
    },
  };
}

function parseSpriteAssetMeta(metaPath, unityRoot) {
  const source = relativeUnityPath(unityRoot, metaPath);
  const sprite = parseUnitySpriteMeta(fs.readFileSync(metaPath, 'utf8'), source);
  const imagePath = metaPath.replace(/\.meta$/i, '');
  const imageSize = readPngImageSize(imagePath);

  return {
    ...sprite,
    image: source.replace(/\.meta$/, ''),
    name: path.basename(metaPath, '.png.meta'),
    ...(imageSize ? { imageSize } : {}),
  };
}

function parseItemSpriteMeta(metaPath, unityRoot, itemRoot) {
  const relativeItemPath = path.relative(itemRoot, metaPath).split(path.sep);
  const sprite = parseSpriteAssetMeta(metaPath, unityRoot);

  return {
    ...sprite,
    category: relativeItemPath[0] ?? 'unknown',
  };
}

function readPngImageSize(imagePath) {
  if (!fs.existsSync(imagePath)) {
    return undefined;
  }

  const png = PNG.sync.read(fs.readFileSync(imagePath));
  return {
    width: png.width,
    height: png.height,
  };
}

function buildSpumRuntimeManifest({ unityRoot = DEFAULT_UNITY_ROOT } = {}) {
  unityRoot = requireExplicitUnityRoot(unityRoot, 'buildSpumRuntimeManifest');
  const assetsRoot = path.join(unityRoot, 'Assets');
  const animationRoot = path.join(assetsRoot, 'SPUM', 'Basic_Resources', 'Animator', 'Unit');
  const prefabRoot = path.join(assetsRoot, 'SPUM', 'Resources', 'Units');
  const itemRoot = path.join(assetsRoot, '05.Resource');

  const animations = {};
  for (const motion of REQUIRED_MOTIONS) {
    const animPath = path.join(animationRoot, `${motion}.anim`);
    animations[motion] = parseUnityAnimationClip(
      fs.readFileSync(animPath, 'utf8'),
      relativeUnityPath(unityRoot, animPath)
    );
  }

  const prefabs = walkFiles(prefabRoot, (filePath) => filePath.endsWith('.prefab'))
    .map((filePath) => parseUnityPrefab(fs.readFileSync(filePath, 'utf8'), relativeUnityPath(unityRoot, filePath)));

  const spriteAssets = walkFiles(assetsRoot, (filePath) => filePath.toLowerCase().endsWith('.png.meta'))
    .map((metaPath) => parseSpriteAssetMeta(metaPath, unityRoot));

  const itemSprites = walkFiles(itemRoot, (filePath) => filePath.toLowerCase().endsWith('.png.meta'))
    .map((metaPath) => parseItemSpriteMeta(metaPath, unityRoot, itemRoot));

  return {
    schemaVersion: 1,
    source: {
      unityProject: path.basename(unityRoot),
    },
    requiredMotions: REQUIRED_MOTIONS,
    animations,
    prefabs,
    spriteAssets,
    itemSprites,
  };
}

function writeSpumRuntimeManifest({ unityRoot = DEFAULT_UNITY_ROOT, outDir } = {}) {
  if (!outDir) {
    throw new Error('writeSpumRuntimeManifest requires an explicit outDir');
  }

  const manifest = buildSpumRuntimeManifest({ unityRoot });
  const outputPath = path.join(outDir, GENERATED_MANIFEST_FILENAME);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outputPath, `${stringifyManifest(manifest)}\n`);
  return outputPath;
}

function createImageAssetPlanEntry({ image, sourceMeta, unityRoot, usage }) {
  const absolutePath = path.join(unityRoot, image);

  return {
    image,
    sourceMeta,
    absolutePath,
    exists: fs.existsSync(absolutePath),
    usages: [usage],
  };
}

function addImageAssetPlanUsage({ imageEntries, image, sourceMeta, unityRoot, usage }) {
  if (!image) {
    return;
  }

  const existingEntry = imageEntries.get(image);
  if (existingEntry) {
    existingEntry.usages.push(usage);
    return;
  }

  imageEntries.set(
    image,
    createImageAssetPlanEntry({
      image,
      sourceMeta,
      unityRoot,
      usage,
    })
  );
}

function sortAssetPlanUsages(usages) {
  const usageKey = (usage) =>
    [
      usage.type,
      usage.category ?? '',
      usage.name ?? '',
      usage.prefab ?? '',
      usage.nodePath ?? '',
      usage.guid ?? '',
      usage.fileID ?? '',
    ].join('|');
  const deduped = new Map();
  for (const usage of usages) {
    deduped.set(usageKey(usage), usage);
  }
  return Array.from(deduped.entries())
    .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey))
    .map(([, usage]) => usage);
}

function getRuntimeImageCategory(entry) {
  const avatarUsage = entry.usages.find((usage) => usage.type === 'avatar-item' && usage.category);
  if (avatarUsage?.category) {
    return avatarUsage.category;
  }

  const segments = entry.image.replace(/\\/g, '/').split('/').filter(Boolean);
  const resourceIndex = segments.findIndex((segment) => segment === '05.Resource');
  if (resourceIndex >= 0 && segments[resourceIndex + 1]) {
    return segments[resourceIndex + 1];
  }

  const basicResourceIndex = segments.findIndex((segment) => segment === 'Basic_Resources');
  if (basicResourceIndex >= 0 && segments[basicResourceIndex + 1]) {
    return segments[basicResourceIndex + 1];
  }

  if (segments.includes('0_Sprite')) {
    return 'Base';
  }

  return 'Uncategorized';
}

function buildAssetPlanCategories(images) {
  const categoriesByName = new Map();

  for (const image of images) {
    const existing = categoriesByName.get(image.category) ?? {
      category: image.category,
      images: [],
    };
    existing.images.push(image.image);
    categoriesByName.set(image.category, existing);
  }

  return Array.from(categoriesByName.values())
    .map((category) => ({
      ...category,
      images: category.images.sort((left, right) => left.localeCompare(right)),
      imageCount: category.images.length,
    }))
    .sort((left, right) => left.category.localeCompare(right.category));
}

function buildSpumRuntimeAssetPlan({ manifest, unityRoot = DEFAULT_UNITY_ROOT } = {}) {
  unityRoot = requireExplicitUnityRoot(unityRoot, 'buildSpumRuntimeAssetPlan');
  const itemSprites = manifest?.itemSprites ?? [];
  const spriteAssets = manifest?.spriteAssets ?? [];
  const prefabs = manifest?.prefabs ?? [];
  const spriteAssetByGuid = new Map(
    spriteAssets
      .filter((spriteAsset) => spriteAsset.guid)
      .map((spriteAsset) => [spriteAsset.guid, spriteAsset])
  );
  const imageEntries = new Map();
  const unmappedSpriteRefs = [];

  for (const item of itemSprites) {
    addImageAssetPlanUsage({
      imageEntries,
      image: item.image,
      sourceMeta: item.source,
      unityRoot,
      usage: {
        type: 'avatar-item',
        category: item.category,
        name: item.name,
        guid: item.guid,
      },
    });
  }

  for (const prefab of prefabs) {
    for (const node of prefab.nodes ?? []) {
      const sprite = node.spriteRenderer?.sprite;
      if (!sprite?.guid || sprite.fileID === '0') {
        continue;
      }

      const spriteAsset = spriteAssetByGuid.get(sprite.guid);
      if (!spriteAsset) {
        unmappedSpriteRefs.push({
          prefab: prefab.source,
          nodePath: node.path,
          guid: sprite.guid,
          ...(sprite.fileID ? { fileID: sprite.fileID } : {}),
        });
        continue;
      }

      addImageAssetPlanUsage({
        imageEntries,
        image: spriteAsset.image,
        sourceMeta: spriteAsset.source,
        unityRoot,
        usage: {
          type: 'prefab-sprite',
          prefab: prefab.source,
          nodePath: node.path,
          guid: sprite.guid,
          ...(sprite.fileID ? { fileID: sprite.fileID } : {}),
        },
      });
    }
  }

  const images = Array.from(imageEntries.values())
    .map((entry) => ({
      ...entry,
      usages: sortAssetPlanUsages(entry.usages),
    }))
    .map((entry) => ({
      ...entry,
      category: getRuntimeImageCategory(entry),
    }))
    .sort((left, right) => left.image.localeCompare(right.image));
  const categories = buildAssetPlanCategories(images);
  const missingImages = images
    .filter((entry) => !entry.exists)
    .map((entry) => entry.image);
  const avatarItemImageCount = images.filter((entry) =>
    entry.usages.some((usage) => usage.type === 'avatar-item')
  ).length;
  const prefabSpriteImageCount = images.filter((entry) =>
    entry.usages.some((usage) => usage.type === 'prefab-sprite')
  ).length;

  return {
    ok: missingImages.length === 0 && unmappedSpriteRefs.length === 0,
    unityRoot,
    images,
    categories,
    missingImages,
    unmappedSpriteRefs,
    metrics: {
      imageCount: images.length,
      existingImageCount: images.length - missingImages.length,
      missingImageCount: missingImages.length,
      avatarItemImageCount,
      prefabSpriteImageCount,
      categoryCount: categories.length,
      unmappedSpriteRefCount: unmappedSpriteRefs.length,
    },
  };
}

function toBundledAssetPath(image) {
  return image
    .replace(/^Assets\//, 'assets/')
    .split('/')
    .map((segment) => {
      const extension = segment.toLowerCase().endsWith('.png') ? '.png' : '';
      const basename = extension ? segment.slice(0, -extension.length) : segment;
      return `${basename
        .replace(/[^A-Za-z0-9.]+/g, '-')
        .replace(/\./g, '-')
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .replace(/^-+|-+$/g, '')
        .toLowerCase()}${extension}`;
    })
    .join('/');
}

function toKebabName(value) {
  return value
    .replace(/[^A-Za-z0-9.]+/g, '-')
    .replace(/\./g, '-')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

function toBundledAtlasPath(category) {
  return `atlases/${toKebabName(category)}.png`;
}

function copyPngIntoAtlas({ source, target, x, y }) {
  for (let sourceY = 0; sourceY < source.height; sourceY += 1) {
    for (let sourceX = 0; sourceX < source.width; sourceX += 1) {
      const sourceIndex = (sourceY * source.width + sourceX) * 4;
      const targetIndex = ((y + sourceY) * target.width + (x + sourceX)) * 4;
      target.data[targetIndex] = source.data[sourceIndex];
      target.data[targetIndex + 1] = source.data[sourceIndex + 1];
      target.data[targetIndex + 2] = source.data[sourceIndex + 2];
      target.data[targetIndex + 3] = source.data[sourceIndex + 3];
    }
  }
}

function buildCategoryAtlas({ category, images }) {
  const decodedImages = images.map((image) => ({
    ...image,
    png: PNG.sync.read(fs.readFileSync(image.absolutePath)),
  }));
  const width =
    decodedImages.reduce((sum, image) => sum + image.png.width, 0) +
    Math.max(0, decodedImages.length - 1) * ATLAS_PADDING_PIXELS;
  const height = Math.max(...decodedImages.map((image) => image.png.height));
  const atlas = new PNG({ width, height });
  const sprites = [];
  let x = 0;

  for (const image of decodedImages) {
    copyPngIntoAtlas({
      source: image.png,
      target: atlas,
      x,
      y: 0,
    });
    sprites.push({
      image: image.image,
      sourceMeta: image.sourceMeta,
      rect: {
        x,
        y: 0,
        width: image.png.width,
        height: image.png.height,
      },
      sourceSize: {
        width: image.png.width,
        height: image.png.height,
      },
      usages: image.usages,
    });
    x += image.png.width + ATLAS_PADDING_PIXELS;
  }

  return {
    category,
    bundledPath: toBundledAtlasPath(category),
    imageCount: decodedImages.length,
    size: {
      width,
      height,
    },
    sprites,
    png: atlas,
  };
}

function ensureRuntimeAssetPlanCanWrite(assetPlan) {
  if (!assetPlan.ok) {
    const errors = formatAssetPlanErrors(assetPlan);
    throw new Error(`Cannot write SPUM runtime assets: ${errors.join(' | ')}`);
  }
}

function writeSpumRuntimeAssets({ unityRoot = DEFAULT_UNITY_ROOT, outDir } = {}) {
  if (!outDir) {
    throw new Error('writeSpumRuntimeAssets requires an explicit outDir');
  }

  const manifest = buildSpumRuntimeManifest({ unityRoot });
  const assetPlan = buildSpumRuntimeAssetPlan({ manifest, unityRoot });
  ensureRuntimeAssetPlanCanWrite(assetPlan);

  const assets = [];
  for (const image of assetPlan.images) {
    const bundledPath = toBundledAssetPath(image.image);
    const outputPath = path.join(outDir, bundledPath);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.copyFileSync(image.absolutePath, outputPath);
    assets.push({
      image: image.image,
      category: image.category,
      sourceMeta: image.sourceMeta,
      bundledPath,
      usages: image.usages,
    });
  }

  const assetManifest = {
    schemaVersion: 1,
    source: {
      unityProject: path.basename(unityRoot),
    },
    categories: assetPlan.categories,
    assets,
    metrics: {
      ...assetPlan.metrics,
      copiedImageCount: assets.length,
      skippedImageCount: assetPlan.images.length - assets.length,
    },
  };
  const manifestPath = path.join(outDir, GENERATED_ASSET_MANIFEST_FILENAME);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(manifestPath, `${stringifyManifest(assetManifest)}\n`);

  return {
    manifestPath,
    categories: assetManifest.categories,
    assets,
    metrics: assetManifest.metrics,
  };
}

function writeSpumRuntimeAtlases({ unityRoot = DEFAULT_UNITY_ROOT, outDir } = {}) {
  if (!outDir) {
    throw new Error('writeSpumRuntimeAtlases requires an explicit outDir');
  }

  const manifest = buildSpumRuntimeManifest({ unityRoot });
  const assetPlan = buildSpumRuntimeAssetPlan({ manifest, unityRoot });
  ensureRuntimeAssetPlanCanWrite(assetPlan);

  const imagesByCategory = new Map();
  for (const image of assetPlan.images) {
    const images = imagesByCategory.get(image.category) ?? [];
    images.push(image);
    imagesByCategory.set(image.category, images);
  }

  const atlases = [];
  for (const [category, images] of Array.from(imagesByCategory.entries()).sort(
    ([left], [right]) => left.localeCompare(right)
  )) {
    const atlas = buildCategoryAtlas({
      category,
      images: images.sort((left, right) => left.image.localeCompare(right.image)),
    });
    const outputPath = path.join(outDir, atlas.bundledPath);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, PNG.sync.write(atlas.png));
    atlases.push({
      category: atlas.category,
      bundledPath: atlas.bundledPath,
      imageCount: atlas.imageCount,
      size: atlas.size,
      sprites: atlas.sprites,
    });
  }

  const atlasManifest = {
    schemaVersion: 1,
    source: {
      unityProject: path.basename(unityRoot),
    },
    atlasPolicy: {
      type: 'category-horizontal-shelf',
      paddingPixels: ATLAS_PADDING_PIXELS,
    },
    atlases,
    metrics: {
      atlasCount: atlases.length,
      packedImageCount: atlases.reduce((sum, atlas) => sum + atlas.imageCount, 0),
    },
  };
  const manifestPath = path.join(outDir, GENERATED_ATLAS_MANIFEST_FILENAME);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(manifestPath, `${stringifyManifest(atlasManifest)}\n`);

  return {
    manifestPath,
    atlases,
    metrics: atlasManifest.metrics,
  };
}

function getAnimationCurveCount(animation) {
  const curveCounts = animation?.curveCounts;
  if (!curveCounts) {
    return 0;
  }

  return (
    (curveCounts.euler ?? 0) +
    (curveCounts.position ?? 0) +
    (curveCounts.scale ?? 0) +
    (curveCounts.float ?? 0) +
    (curveCounts.objectReference ?? 0)
  );
}

function requiredAvatarSlotKeys() {
  return Object.entries(JS_RUNTIME_AVATAR_SLOT_REQUIREMENTS).flatMap(([partType, structures]) =>
    structures.map((structure) => `${partType}.${structure}`)
  );
}

function avatarSlotKey(matching) {
  if (!matching?.partType || !matching?.structure) {
    return null;
  }

  return `${matching.partType}.${matching.structure}`;
}

function getMatchingAvatarSlotKeys(prefab) {
  return new Set(
    (prefab.nodes ?? [])
      .map((node) => avatarSlotKey(node.spriteRenderer?.matching))
      .filter((slotKey) => {
        if (!slotKey) {
          return false;
        }
        const [partType, structure] = slotKey.split('.');
        return JS_RUNTIME_AVATAR_SLOT_REQUIREMENTS[partType]?.includes(structure);
      })
  );
}

function formatLimitedItemErrors(items) {
  const visibleItems = items.slice(0, MAX_READINESS_ERROR_ITEMS);
  const hiddenCount = items.length - visibleItems.length;
  const suffix = hiddenCount > 0 ? `; +${hiddenCount} more` : '';
  return `${visibleItems.join('; ')}${suffix}`;
}

function verifySpumRuntimeManifestReadiness(manifest) {
  const prefabs = manifest?.prefabs ?? [];
  const itemSprites = manifest?.itemSprites ?? [];
  const spriteAssets = manifest?.spriteAssets ?? [];
  const errors = [];
  const warnings = [];
  const spriteAssetGuids = new Set(spriteAssets.map((spriteAsset) => spriteAsset.guid).filter(Boolean));
  const prefabSpriteRefGuids = new Set();
  const missingMotions = REQUIRED_MOTIONS.filter((motion) => !manifest?.animations?.[motion]);
  const motionsWithoutCurves = REQUIRED_MOTIONS.filter((motion) => {
    const animation = manifest?.animations?.[motion];
    return animation && getAnimationCurveCount(animation) === 0;
  });
  const motionsWithoutDuration = REQUIRED_MOTIONS.filter((motion) => {
    const durationSeconds = manifest?.animations?.[motion]?.durationSeconds;
    return typeof durationSeconds !== 'number' || durationSeconds <= 0;
  });

  if (missingMotions.length > 0) {
    errors.push(`Runtime manifest missing required animations: ${missingMotions.join(', ')}`);
  }
  if (motionsWithoutCurves.length > 0) {
    errors.push(`Runtime animations without curves: ${motionsWithoutCurves.join(', ')}`);
  }
  if (motionsWithoutDuration.length > 0) {
    errors.push(`Runtime animations without duration: ${motionsWithoutDuration.join(', ')}`);
  }
  if (prefabs.length === 0) {
    errors.push('Runtime manifest has no SPUM unit prefabs');
  }

  const requiredSlots = requiredAvatarSlotKeys();
  let matchedAvatarSlotCount = 0;
  for (const prefab of prefabs) {
    const slotKeys = getMatchingAvatarSlotKeys(prefab);
    matchedAvatarSlotCount += slotKeys.size;
    const missingSlots = requiredSlots.filter((slotKey) => !slotKeys.has(slotKey));
    if (missingSlots.length > 0) {
      errors.push(`Prefab ${prefab.source} missing JS avatar slots: ${missingSlots.join(', ')}`);
    }

    const missingSpriteAssetGuids = [];
    for (const node of prefab.nodes ?? []) {
      const sprite = node.spriteRenderer?.sprite;
      if (!sprite?.guid || sprite.fileID === '0') {
        continue;
      }
      prefabSpriteRefGuids.add(sprite.guid);
      if (!spriteAssetGuids.has(sprite.guid) && !missingSpriteAssetGuids.includes(sprite.guid)) {
        missingSpriteAssetGuids.push(sprite.guid);
      }
    }
    if (missingSpriteAssetGuids.length > 0) {
      errors.push(
        `Prefab ${prefab.source} has sprite refs without spriteAssets: ${missingSpriteAssetGuids.join(', ')}`
      );
    }
  }

  const avatarItemCategoryCounts = {};
  for (const category of Object.keys(JS_RUNTIME_AVATAR_SLOT_REQUIREMENTS)) {
    avatarItemCategoryCounts[category] = itemSprites.filter((item) => item.category === category).length;
    if (avatarItemCategoryCounts[category] === 0) {
      errors.push(`No ${category} item sprites available for JS avatar resolver`);
    }
  }

  let partialMultiSpriteItemCount = 0;
  for (const [category, requiredSubSprites] of Object.entries(JS_RUNTIME_MULTI_SPRITE_REQUIREMENTS)) {
    const categoryItems = itemSprites.filter((item) => item.category === category);
    const categorySubSpriteNames = new Set(
      categoryItems.flatMap((item) => (item.sprites ?? []).map((sprite) => sprite.name))
    );
    const missingCategorySubSprites = requiredSubSprites.filter(
      (subSpriteName) => !categorySubSpriteNames.has(subSpriteName)
    );
    const missingItems = [];

    if (missingCategorySubSprites.length > 0) {
      errors.push(
        `${category} item sprites do not provide required sub-sprites: ${missingCategorySubSprites.join(', ')}`
      );
    }

    for (const item of categoryItems) {
      const subSpriteNames = new Set((item.sprites ?? []).map((sprite) => sprite.name));
      const missingSubSprites = requiredSubSprites.filter((subSpriteName) => !subSpriteNames.has(subSpriteName));
      if (missingSubSprites.length > 0) {
        missingItems.push(`${item.name} (missing ${missingSubSprites.join(', ')})`);
      }
    }

    if (missingItems.length > 0) {
      partialMultiSpriteItemCount += missingItems.length;
      warnings.push(
        `${category} item sprites with partial sub-sprites: ${formatLimitedItemErrors(missingItems)}`
      );
    }
  }

  const multiSpriteItemCount = itemSprites.filter((item) => (item.sprites ?? []).length > 0).length;
  const subSpriteCount = itemSprites.reduce((count, item) => count + (item.sprites ?? []).length, 0);
  const mappedPrefabSpriteRefCount = Array.from(prefabSpriteRefGuids).filter((guid) => spriteAssetGuids.has(guid)).length;

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    metrics: {
      prefabsChecked: prefabs.length,
      matchedAvatarSlotCount,
      avatarItemCategoryCounts,
      prefabSpriteRefCount: prefabSpriteRefGuids.size,
      mappedPrefabSpriteRefCount,
      multiSpriteItemCount,
      partialMultiSpriteItemCount,
      subSpriteCount,
    },
  };
}

function stringifyManifest(value) {
  return JSON.stringify(
    value,
    (_key, nestedValue) => {
      if (nestedValue === Infinity) {
        return 'Infinity';
      }
      if (nestedValue === -Infinity) {
        return '-Infinity';
      }
      return nestedValue;
    },
    2
  );
}

function verifySummary(summary) {
  const missingMotions = REQUIRED_MOTIONS.filter((motion) => summary.animations[motion]?.missing);
  const motionsWithoutCurves = REQUIRED_MOTIONS.filter((motion) => {
    const animation = summary.animations[motion];
    if (!animation || animation.missing) {
      return false;
    }
    return (
      animation.curveCounts.euler +
        animation.curveCounts.position +
        animation.curveCounts.scale +
        animation.curveCounts.float +
        animation.curveCounts.objectReference ===
      0
    );
  });

  const errors = [];
  if (missingMotions.length > 0) {
    errors.push(`Missing required animations: ${missingMotions.join(', ')}`);
  }
  if (motionsWithoutCurves.length > 0) {
    errors.push(`Animations without curves: ${motionsWithoutCurves.join(', ')}`);
  }
  if (summary.prefabs.length === 0) {
    errors.push('No SPUM unit prefabs found');
  }
  if (summary.itemSprites.totalMeta === 0) {
    errors.push('No item sprite metadata found');
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

function parseArgs(argv) {
  const options = {
    unityRoot: DEFAULT_UNITY_ROOT,
    outDir: null,
    assetPlan: false,
    verify: false,
    writeAssets: false,
    writeAtlases: false,
    writeManifest: false,
  };

  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--unity-root') {
      options.unityRoot = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--verify') {
      options.verify = true;
      continue;
    }
    if (arg === '--write-manifest') {
      options.writeManifest = true;
      continue;
    }
    if (arg === '--write-assets') {
      options.writeAssets = true;
      continue;
    }
    if (arg === '--write-atlases') {
      options.writeAtlases = true;
      continue;
    }
    if (arg === '--asset-plan') {
      options.assetPlan = true;
      continue;
    }
    if (arg === '--out-dir') {
      options.outDir = path.resolve(argv[index + 1]);
      index += 1;
    }
  }

  return options;
}

function verifyRuntimeManifestFromUnity({ unityRoot }) {
  try {
    return verifySpumRuntimeManifestReadiness(buildSpumRuntimeManifest({ unityRoot }));
  } catch (error) {
    return {
      ok: false,
      errors: [`Runtime manifest readiness check failed: ${error.message}`],
      warnings: [],
      metrics: {
        prefabsChecked: 0,
        matchedAvatarSlotCount: 0,
        avatarItemCategoryCounts: {},
        prefabSpriteRefCount: 0,
        mappedPrefabSpriteRefCount: 0,
        multiSpriteItemCount: 0,
        partialMultiSpriteItemCount: 0,
        subSpriteCount: 0,
      },
    };
  }
}

function verifyRuntimeAssetsFromUnity({ unityRoot }) {
  try {
    return buildSpumRuntimeAssetPlan({
      manifest: buildSpumRuntimeManifest({ unityRoot }),
      unityRoot,
    });
  } catch (error) {
    return {
      ok: false,
      errors: [`Runtime asset plan check failed: ${error.message}`],
      images: [],
      missingImages: [],
      unmappedSpriteRefs: [],
      metrics: {
        imageCount: 0,
        existingImageCount: 0,
        missingImageCount: 0,
        avatarItemImageCount: 0,
        prefabSpriteImageCount: 0,
        unmappedSpriteRefCount: 0,
      },
    };
  }
}

function formatAssetPlanErrors(assetPlan) {
  const errors = [];
  if (assetPlan.errors) {
    errors.push(...assetPlan.errors);
  }
  if ((assetPlan.missingImages ?? []).length > 0) {
    errors.push(`Runtime image files missing: ${assetPlan.missingImages.join(', ')}`);
  }
  if ((assetPlan.unmappedSpriteRefs ?? []).length > 0) {
    const refs = assetPlan.unmappedSpriteRefs
      .slice(0, MAX_READINESS_ERROR_ITEMS)
      .map((ref) => `${ref.prefab}:${ref.nodePath}:${ref.guid}`);
    const hiddenCount = assetPlan.unmappedSpriteRefs.length - refs.length;
    const suffix = hiddenCount > 0 ? `; +${hiddenCount} more` : '';
    errors.push(`Runtime prefab sprite refs without image mapping: ${refs.join(', ')}${suffix}`);
  }
  return errors;
}

function main() {
  const options = parseArgs(process.argv);

  if (options.writeManifest || options.writeAssets || options.writeAtlases) {
    const outputs = [];
    if (options.writeManifest) {
      const outputPath = writeSpumRuntimeManifest({
        unityRoot: options.unityRoot,
        outDir: options.outDir,
      });
      outputs.push(outputPath);
    }
    if (options.writeAssets) {
      const result = writeSpumRuntimeAssets({
        unityRoot: options.unityRoot,
        outDir: options.outDir,
      });
      outputs.push(result.manifestPath);
    }
    if (options.writeAtlases) {
      const result = writeSpumRuntimeAtlases({
        unityRoot: options.unityRoot,
        outDir: options.outDir,
      });
      outputs.push(result.manifestPath);
    }
    console.log(`[spum-extract] wrote ${outputs.join(', ')}`);
    return;
  }

  if (options.assetPlan) {
    const manifest = buildSpumRuntimeManifest({ unityRoot: options.unityRoot });
    console.log(stringifyManifest(buildSpumRuntimeAssetPlan({ manifest, unityRoot: options.unityRoot })));
    return;
  }

  const summary = buildSpumExtractionSummary({ unityRoot: options.unityRoot });
  const summaryVerification = verifySummary(summary);

  if (options.verify) {
    const runtimeReadiness = verifyRuntimeManifestFromUnity({ unityRoot: options.unityRoot });
    const assetPlan = verifyRuntimeAssetsFromUnity({ unityRoot: options.unityRoot });
    const verification = {
      ok: summaryVerification.ok && runtimeReadiness.ok && assetPlan.ok,
      errors: [
        ...summaryVerification.errors,
        ...runtimeReadiness.errors,
        ...formatAssetPlanErrors(assetPlan),
      ],
    };
    const report = formatVerificationReport({ ...summary, verification, runtimeReadiness, assetPlan });
    if (!verification.ok) {
      console.error(report);
      process.exit(1);
    }
    console.log(report);
    return;
  }

  console.log(stringifyManifest({ ...summary, verification: summaryVerification }));
}

if (require.main === module) {
  main();
}

module.exports = {
  REQUIRED_MOTIONS,
  buildSpumExtractionSummary,
  buildSpumRuntimeAssetPlan,
  buildSpumRuntimeManifest,
  formatVerificationReport,
  parseArgs,
  parseUnityAnimationClip,
  parseUnityPrefab,
  parseUnitySpriteMeta,
  stringifyManifest,
  summarizePrefab,
  verifySpumRuntimeManifestReadiness,
  verifySummary,
  writeSpumRuntimeAtlases,
  writeSpumRuntimeAssets,
  writeSpumRuntimeManifest,
};
