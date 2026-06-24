import fs from 'fs';
import path from 'path';

const SOURCE_ROOT = path.resolve(__dirname, '../../..');
const UNITY_STORE_IMPORT = ['~/stores', 'unity', 'unityStore'].join('/');

const filesThatMustNotImportUnityStore = [
  path.join(SOURCE_ROOT, 'shared/services/AppResetService.ts'),
  path.join(SOURCE_ROOT, 'test-utils/resetState.ts'),
];

describe('app reset character boundary', () => {
  it('resets character viewport state without importing the Unity store', () => {
    const offenders = filesThatMustNotImportUnityStore
      .filter((filePath) => fs.readFileSync(filePath, 'utf8').includes(UNITY_STORE_IMPORT))
      .map((filePath) => path.relative(SOURCE_ROOT, filePath));

    expect(offenders).toEqual([]);
  });
});
