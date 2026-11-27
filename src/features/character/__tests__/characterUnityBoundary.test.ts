import fs from 'fs';
import path from 'path';

const CHARACTER_ROOT = path.resolve(__dirname, '..');
const SOURCE_ROOT = path.resolve(CHARACTER_ROOT, '../..');
const APP_ROOT = path.resolve(SOURCE_ROOT, '..');
const UNITY_TYPE_IMPORT = ['~/features/unity/types', 'UnityTypes'].join('/');
const UNITY_FEATURE_IMPORT = ['~/features', 'unity'].join('/');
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
      'src/features/unity/bridge/iOS',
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
