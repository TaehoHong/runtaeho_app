const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

test('checks new code and imports while applying formatting incrementally', (t) => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'runtaeho-code-style-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  const app = path.resolve(__dirname, '..');
  const script = 'scripts/check-code-style.cjs';
  const git = (...args) => execFileSync('git', args, { cwd: fixture, stdio: 'pipe' });
  const style = (...args) =>
    spawnSync(process.execPath, [script, ...args], {
      cwd: fixture,
      encoding: 'utf8',
    });
  function write(file, content) {
    const target = path.join(fixture, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  function commit(message) {
    git('add', 'app', 'src');
    git(
      '-c',
      'user.name=Fixture',
      '-c',
      'user.email=fixture@example.org',
      '-c',
      'commit.gpgsign=false',
      '-c',
      'core.hooksPath=.git/unused-hooks',
      'commit',
      '-qm',
      message,
    );
  }

  fs.mkdirSync(path.join(fixture, 'scripts'));
  for (const file of [script, '.prettierrc.json', 'eslint.config.js', 'tsconfig.json']) {
    fs.copyFileSync(path.join(app, file), path.join(fixture, file));
  }
  fs.symlinkSync(path.join(app, 'node_modules'), path.join(fixture, 'node_modules'), 'junction');
  write('app/legacy.ts', 'export const legacy=  0\n');
  write('app/removed.ts', 'export const removed=  0\n');
  write('app/changing.ts', 'export const changing = 0;\n');
  write('src/features/example/model.ts', 'export const value = 1;\n');
  write('src/features/example/index.ts', "export { value } from './model';\n");
  write('src/features/other/public.ts', "export { value } from '~/features/example';\n");
  assert.equal(style('src/features/other/public.ts').status, 0);
  assert.match(style().stderr, /Git metadata is unavailable/);

  git('init', '-q');
  commit('Baseline');
  git('branch', 'comparison');
  fs.renameSync(path.join(fixture, 'app/legacy.ts'), path.join(fixture, 'app/moved legacy.ts'));
  fs.rmSync(path.join(fixture, 'app/removed.ts'));
  write('app/changing.ts', 'export const changing=1\n');
  git('add', 'app/changing.ts');
  write('app/changing.ts', 'export const changing = 1;\n');
  write('app/new file.ts', 'export const created=  1\n');

  const draft = style();
  assert.equal(draft.status, 1);
  assert.match(draft.stdout, /Prettier skipped existing formatting[^\n]*\n  app\/moved legacy\.ts/);
  assert.match(draft.stderr, /Prettier requires changes in:\n  app\/new file\.ts/);
  assert.doesNotMatch(draft.stdout + draft.stderr, /app\/removed\.ts/);
  assert.equal(style('--write').status, 0);
  assert.equal(style().status, 0);

  write('src/features/example/alias.ts', "export { value } from '~/features/example/index';\n");
  write('src/features/example/child/relative.ts', "export { value } from '..';\n");
  write('src/features/example/direct.ts', "export { value } from './model';\n");
  const restricted = style();
  assert.equal(restricted.status, 1);
  assert.match(restricted.stdout, /Unexpected path "~\/features\/example\/index"/);
  assert.match(restricted.stdout, /Unexpected path "\.\."/);
  assert.doesNotMatch(restricted.stdout, /direct\.ts/);

  fs.rmSync(path.join(fixture, 'src/features/example/alias.ts'));
  fs.rmSync(path.join(fixture, 'src/features/example/child/relative.ts'));
  commit('Compliant changes');
  assert.equal(style('--base', 'comparison').status, 0);
  write('app/new file.ts', 'export const created=2\n');
  commit('Formatting violation');
  const ci = style('--base', 'comparison');
  assert.equal(ci.status, 1);
  assert.match(ci.stderr, /app\/new file\.ts/);

  const generated = 'src/features/example/generated/model.generated.ts';
  const testOnly = 'src/features/example/__tests__/model.test.ts';
  const testUtility = 'src/test-utils/fixture.ts';
  const adapter = 'src/features/example/generated/modelAdapter.ts';
  for (const file of [generated, testOnly, testUtility]) write(file, 'export const excluded = ;\n');
  write(adapter, 'export const included=1\n');
  const full = style('--all');
  assert.equal(full.status, 1);
  assert.match(full.stderr, /app\/moved legacy\.ts/);
  assert.match(full.stderr, /modelAdapter\.ts/);
  assert.doesNotMatch(full.stdout + full.stderr, /model\.generated|model\.test|fixture\.ts/);
  assert.equal(style('--all', '--write').status, 0);
  assert.equal(style('--all').status, 0);
  for (const file of [generated, testOnly, testUtility]) {
    assert.equal(fs.readFileSync(path.join(fixture, file), 'utf8'), 'export const excluded = ;\n');
  }
  assert.match(style(generated).stderr, /Expected an existing handwritten TypeScript file/);
  assert.match(style('--all', '--base', 'comparison').stderr, /Use only one/);
});
