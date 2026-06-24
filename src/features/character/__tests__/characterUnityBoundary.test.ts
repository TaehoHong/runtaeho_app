import fs from 'fs';
import path from 'path';

const CHARACTER_ROOT = path.resolve(__dirname, '..');
const SOURCE_ROOT = path.resolve(CHARACTER_ROOT, '../..');
const APP_ROOT = path.resolve(SOURCE_ROOT, '..');
const UNITY_TYPE_IMPORT = ['~/features/unity/types', 'UnityTypes'].join('/');
const UNITY_FEATURE_IMPORT = ['~/features', 'unity'].join('/');
const UNITY_STORE_IMPORT = ['~/stores', 'unity'].join('/');
const UNITY_RUNTIME_ADAPTER = ['Unity', 'Character', 'Runtime'].join('');
const RETIRED_RUNTIME_SELECTOR_TOKENS = [
  'EXPO_PUBLIC_CHARACTER_RUNTIME',
  'CHARACTER_RUNTIME_ENV_KEY',
  'getConfiguredCharacterRuntimeKind',
  'resolveCharacterRuntimeKind',
  'createConfiguredCharacterRuntime',
  'CharacterRuntimeKind',
];
const RETIRED_RUNTIME_METHOD_TOKENS = [
  'showUnity',
  'hideUnity',
  "type: 'unity'",
  'type: "unity"',
];
const RETIRED_SHARE_BACKGROUND_TOKENS = [
  "type: 'unity'",
  'type: "unity"',
  'unityBackgroundId',
  'unityViewport',
];
const RETIRED_AVATAR_HELPER_TOKENS = [
  'unityName',
  'getCategoryUnityName',
  'getUnityPartName',
  'ITEM_TYPE_TO_UNITY_PART',
  'UNITY_PREVIEW',
];

const collectTypeScriptFiles = (directory: string): string[] => {
  const entries = fs.readdirSync(directory, { withFileTypes: true });

  return entries.flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      return collectTypeScriptFiles(entryPath);
    }

    if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      return [entryPath];
    }

    return [];
  });
};

const isTestFile = (filePath: string): boolean =>
  filePath.includes(`${path.sep}__tests__${path.sep}`) || /\.test\.(ts|tsx)$/.test(filePath);

const collectFiles = (directory: string): string[] => {
  const entries = fs.readdirSync(directory, { withFileTypes: true });

  return entries.flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      return collectFiles(entryPath);
    }

    if (entry.isFile()) {
      return [entryPath];
    }

    return [];
  });
};

describe('character Unity boundary', () => {
  it('does not import CharacterMotion from UnityTypes inside the character feature', () => {
    const offenders = collectTypeScriptFiles(CHARACTER_ROOT)
      .filter((filePath) => fs.readFileSync(filePath, 'utf8').includes(UNITY_TYPE_IMPORT))
      .map((filePath) => path.relative(CHARACTER_ROOT, filePath));

    expect(offenders).toEqual([]);
  });

  it('does not keep Unity runtime adapters in production character code', () => {
    const offenders = collectTypeScriptFiles(CHARACTER_ROOT)
      .filter((filePath) => !isTestFile(filePath))
      .filter((filePath) => {
        const fileContent = fs.readFileSync(filePath, 'utf8');
        return (
          fileContent.includes(UNITY_RUNTIME_ADAPTER)
          || fileContent.includes(UNITY_FEATURE_IMPORT)
        );
      })
      .map((filePath) => path.relative(CHARACTER_ROOT, filePath));

    expect(offenders).toEqual([]);
  });

  it('does not keep React Native Unity feature or store modules', () => {
    const unityFeatureRoot = path.join(SOURCE_ROOT, 'features/unity');
    const unityStoreRoot = path.join(SOURCE_ROOT, 'stores/unity');
    const remainingUnityFeatureModules = fs.existsSync(unityFeatureRoot)
      ? collectTypeScriptFiles(unityFeatureRoot)
      : [];
    const hasUnityStore = fs.existsSync(unityStoreRoot);

    expect({
      unityFeatureModules: remainingUnityFeatureModules.map((filePath) =>
        path.relative(SOURCE_ROOT, filePath)
      ),
      unityStore: hasUnityStore ? path.relative(SOURCE_ROOT, unityStoreRoot) : null,
    }).toEqual({
      unityFeatureModules: [],
      unityStore: null,
    });
  });

  it('does not import retired Unity feature or store modules in production TypeScript code', () => {
    const productionRoots = [
      SOURCE_ROOT,
      path.join(APP_ROOT, 'app'),
    ].filter((root) => fs.existsSync(root));
    const retiredImportTokens = [
      `'${UNITY_FEATURE_IMPORT}`,
      `"${UNITY_FEATURE_IMPORT}`,
      `'${UNITY_STORE_IMPORT}`,
      `"${UNITY_STORE_IMPORT}`,
    ];
    const offenders = productionRoots
      .flatMap((root) => collectTypeScriptFiles(root))
      .filter((filePath) => !isTestFile(filePath))
      .filter((filePath) => {
        const fileContent = fs.readFileSync(filePath, 'utf8');
        return retiredImportTokens.some((token) => fileContent.includes(token));
      })
      .map((filePath) => path.relative(APP_ROOT, filePath));

    expect(offenders).toEqual([]);
  });

  it('does not keep the retired runtime selector API in production character code', () => {
    const offenders = collectTypeScriptFiles(CHARACTER_ROOT)
      .filter((filePath) => !isTestFile(filePath))
      .filter((filePath) => {
        const fileContent = fs.readFileSync(filePath, 'utf8');
        return RETIRED_RUNTIME_SELECTOR_TOKENS.some((token) =>
          fileContent.includes(token)
        );
      })
      .map((filePath) => path.relative(CHARACTER_ROOT, filePath));

    expect(offenders).toEqual([]);
  });

  it('does not expose retired Unity display methods in production character runtime code', () => {
    const offenders = collectTypeScriptFiles(path.join(CHARACTER_ROOT, 'runtime'))
      .filter((filePath) => !isTestFile(filePath))
      .filter((filePath) => {
        const fileContent = fs.readFileSync(filePath, 'utf8');
        return RETIRED_RUNTIME_METHOD_TOKENS.some((token) =>
          fileContent.includes(token)
        );
      })
      .map((filePath) => path.relative(CHARACTER_ROOT, filePath));

    expect(offenders).toEqual([]);
  });

  it('does not keep Unity-named share background or preview viewport fields in production code', () => {
    const shareRoot = path.join(SOURCE_ROOT, 'features/share');
    const offenders = collectTypeScriptFiles(shareRoot)
      .filter((filePath) => !isTestFile(filePath))
      .filter((filePath) => {
        const fileContent = fs.readFileSync(filePath, 'utf8');
        return RETIRED_SHARE_BACKGROUND_TOKENS.some((token) =>
          fileContent.includes(token)
        );
      })
      .map((filePath) => path.relative(SOURCE_ROOT, filePath));

    expect(offenders).toEqual([]);
  });

  it('does not keep Unity-named avatar helper APIs in production code', () => {
    const filesToScan = [
      'features/avatar/models/avatarConstants.ts',
      'features/avatar/index.ts',
      'features/avatar/views/AvatarView.tsx',
      'features/avatar/views/components/AvatarPreview.tsx',
      'features/character/avatar/spumAvatarSpriteResolver.ts',
    ];
    const offenders = filesToScan.flatMap((relativePath) => {
      const absolutePath = path.join(SOURCE_ROOT, relativePath);
      const fileContent = fs.readFileSync(absolutePath, 'utf8');
      const matchedTokens = RETIRED_AVATAR_HELPER_TOKENS.filter((token) =>
        fileContent.includes(token)
      );

      return matchedTokens.length > 0
        ? [{ file: relativePath, tokens: matchedTokens }]
        : [];
    });

    expect(offenders).toEqual([]);
  });

  it('does not keep Unity native bridge files or project wiring', () => {
    const pathsThatMustNotContainUnityBridge = [
      'ios/app.xcworkspace/contents.xcworkspacedata',
      'ios/app.xcodeproj/project.pbxproj',
      'ios/app/AppDelegate.swift',
      'android/settings.gradle',
      'android/build.gradle',
      'android/app/build.gradle',
      'android/app/proguard-rules.pro',
      'android/app/src/main/java/com/hongtaeho/app/MainApplication.kt',
      'android/gradle.properties',
    ];
    const forbiddenTokens = [
      'UnityFramework',
      'RNUnityBridge',
      'UnityView',
      'UnityNativeBridge',
      'RunTaehoUnity',
      'unityLibrary',
      'com.hongtaeho.app.unity',
      'src/features/unity',
    ];
    const contentOffenders = pathsThatMustNotContainUnityBridge.flatMap((relativePath) => {
      const absolutePath = path.join(APP_ROOT, relativePath);
      const fileContent = fs.readFileSync(absolutePath, 'utf8');
      const matchedTokens = forbiddenTokens.filter((token) => fileContent.includes(token));

      return matchedTokens.length > 0
        ? [{ file: relativePath, tokens: matchedTokens }]
        : [];
    });
    const nativeBridgeRoots = [
      'src/features/unity',
      'android/app/src/main/java/com/hongtaeho/app/unity',
    ];
    const fileOffenders = nativeBridgeRoots.flatMap((relativePath) => {
      const absolutePath = path.join(APP_ROOT, relativePath);
      return fs.existsSync(absolutePath)
        ? collectFiles(absolutePath).map((filePath) => path.relative(APP_ROOT, filePath))
        : [];
    });

    expect({ contentOffenders, fileOffenders }).toEqual({
      contentOffenders: [],
      fileOffenders: [],
    });
  });
});
