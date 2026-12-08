const { execFileSync } = require('node:child_process');
const { lstatSync, readdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { ESLint } = require('eslint');
const prettier = require('prettier');

const cwd = path.resolve(__dirname, '..');
const sourceFile = /^(app|src)\/.*\.(ts|tsx)$/;
const generatedFile = /\.generated\.tsx?$/;
const testFile =
  /(^src\/test-utils(?:\/|$)|\/(?:__tests__|__mocks__)(?:\/|$)|\.(?:test|spec)\.tsx?$)/;

function git(...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function comparisonBase(baseRef) {
  try {
    git('rev-parse', '--is-inside-work-tree');
  } catch {
    throw new Error('Pass app/ or src/ file paths explicitly when Git metadata is unavailable.');
  }

  let base = 'HEAD';
  if (baseRef !== undefined) {
    try {
      const ref = git('rev-parse', '--verify', '--end-of-options', `${baseRef}^{commit}`).trim();
      base = git('merge-base', 'HEAD', ref).trim();
    } catch {
      throw new Error(`Cannot find a common ancestor for HEAD and ${baseRef}.`);
    }
  }
  return base;
}

function changedFiles(base) {
  const scope = ['--', 'app', 'src'];
  const diffOptions = ['--name-status', '--find-renames', '-z'];
  const previousPaths = new Map();
  const deleted = new Set();
  for (const diff of [
    git('diff', ...diffOptions, '--cached', base, ...scope),
    git('diff', ...diffOptions, ...scope),
  ]) {
    const entries = diff.split('\0');
    for (let index = 0; index < entries.length - 1;) {
      const status = entries[index++];
      const file = entries[index++];
      if (status.startsWith('R')) {
        previousPaths.set(entries[index++], previousPaths.get(file) ?? file);
      } else if (status === 'D') {
        deleted.add(file);
      } else if (!previousPaths.has(file)) {
        previousPaths.set(file, file);
      }
    }
  }
  const deletedSources = new Map();
  for (const file of deleted) {
    if (!isHandwrittenSource(file)) continue;
    const source = previousSource(base, previousPaths.get(file) ?? file);
    if (source !== undefined) deletedSources.set(source, previousPaths.get(file) ?? file);
  }
  for (const file of git('ls-files', '--others', '--exclude-standard', '-z', ...scope).split(
    '\0',
  )) {
    if (!isSourceFile(file)) continue;
    // Git cannot report an unstaged rename when its destination is still untracked.
    const source = readFileSync(path.join(cwd, file), 'utf8');
    const original = deletedSources.get(source);
    previousPaths.set(file, original ?? file);
    if (original !== undefined) deletedSources.delete(source);
  }
  return previousPaths;
}

function isHandwrittenSource(file) {
  return sourceFile.test(file) && !generatedFile.test(file);
}

function isSourceFile(file) {
  return (
    isHandwrittenSource(file) &&
    lstatSync(path.join(cwd, file), { throwIfNoEntry: false })?.isFile()
  );
}

function implementationFiles(directory) {
  return readdirSync(path.join(cwd, directory), { withFileTypes: true }).flatMap((entry) => {
    const file = `${directory}/${entry.name}`;
    if (testFile.test(file)) return [];
    if (entry.isDirectory()) return implementationFiles(file);
    return entry.isFile() && isHandwrittenSource(file) ? [file] : [];
  });
}

function previousSource(base, file) {
  try {
    return git('show', `${base}:${file}`);
  } catch {
    return undefined;
  }
}

function selectFiles(paths, previousPaths) {
  const explicit = paths.length > 0;
  const candidates = explicit
    ? paths.map((file) => path.normalize(file).split(path.sep).join('/'))
    : [...previousPaths.keys()];
  return [...new Set(candidates)]
    .filter((file) => {
      const valid = isSourceFile(file);
      if (explicit && !valid) {
        throw new Error(
          `Expected an existing handwritten TypeScript file under app/ or src/: ${file}`,
        );
      }
      return valid;
    })
    .sort();
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { all: { type: 'boolean' }, base: { type: 'string' }, write: { type: 'boolean' } },
    allowPositionals: true,
  });
  if (
    (positionals.length > 0 && values.base !== undefined) ||
    (values.all && (positionals.length > 0 || values.base !== undefined))
  ) {
    throw new Error('Use only one of --all, --base, or explicit file paths.');
  }
  const base = !values.all && positionals.length === 0 ? comparisonBase(values.base) : undefined;
  const previousPaths = base === undefined ? new Map() : changedFiles(base);
  const files = values.all
    ? ['app', 'src'].flatMap(implementationFiles).sort()
    : selectFiles(positionals, previousPaths);
  if (files.length === 0) {
    console.log('No matching app/ or src/ TypeScript files.');
    return;
  }

  const unformatted = [];
  const skipped = [];
  for (const file of files) {
    const filepath = path.join(cwd, file);
    const source = readFileSync(filepath, 'utf8');
    const config = await prettier.resolveConfig(filepath);
    const formatted = await prettier.format(source, { ...config, filepath });
    if (source === formatted) continue;
    const original = base === undefined ? undefined : previousSource(base, previousPaths.get(file));
    if (
      original !== undefined &&
      original !== (await prettier.format(original, { ...config, filepath }))
    ) {
      skipped.push(file);
      continue;
    }
    if (values.write) {
      writeFileSync(filepath, formatted);
    } else {
      unformatted.push(file);
    }
  }
  if (skipped.length > 0) {
    console.log(
      `Prettier skipped existing formatting (pass paths to opt in):\n${skipped.map((file) => `  ${file}`).join('\n')}`,
    );
  }
  if (values.write) {
    console.log(`Applied Prettier to ${files.length - skipped.length} selected TypeScript files.`);
    return;
  }

  const features = new Set(
    files.map((file) => file.match(/^src\/features\/[^/]+(?=\/)/)?.[0]).filter(Boolean),
  );
  const eslint = new ESLint({
    cwd,
    overrideConfig: {
      files: ['src/features/**/*.{ts,tsx}'],
      ignores: [
        '**/index.{ts,tsx}',
        '**/__tests__/**',
        '**/__mocks__/**',
        '**/*.{test,spec}.{ts,tsx}',
      ],
      rules: {
        'import/no-restricted-paths': [
          'error',
          {
            basePath: cwd,
            zones: [...features].map((feature) => ({
              target: feature,
              from: `${feature}/**/index.{ts,tsx}`,
              message: 'Import from the owning module within this feature.',
            })),
          },
        ],
      },
    },
  });
  const results = await eslint.lintFiles(files);
  const formatter = await eslint.loadFormatter('stylish');
  const report = formatter.format(results);
  if (report) process.stdout.write(report);
  if (unformatted.length > 0) {
    console.error(
      `Prettier requires changes in:\n${unformatted.map((file) => `  ${file}`).join('\n')}`,
    );
  }
  if (unformatted.length > 0 || results.some((result) => result.errorCount > 0)) {
    process.exitCode = 1;
  } else {
    console.log(`Checked ${files.length} selected TypeScript files.`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
