/* global __dirname */
/**
 * 배포 브랜치 게이트. 개발은 develop, 운영은 release/<앱 버전>에서만 배포한다.
 * GitHub에 올린 커밋과 같아야 하므로 배포한 소스를 항상 다시 찾을 수 있다.
 *
 *   node scripts/release-branch.cjs <store|ota> <production|develop> <all|ios|android>
 */
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const root = path.join(__dirname, '..');
const git = (...args) => execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
const attempt = (...args) => { try { return git(...args); } catch { return ''; } };
const version = (platform, key) =>
  execFileSync('node', ['scripts/version.js', 'get', platform, key], { cwd: root }).toString().trim();

function check(kind, profile, target) {
  if (!['store', 'ota'].includes(kind) || !['production', 'develop'].includes(profile) ||
      !['all', 'ios', 'android'].includes(target)) throw new Error('배포 종류·환경·플랫폼을 확인한다.');
  const branch = attempt('symbolic-ref', '--short', 'HEAD') || '(브랜치 없음)';
  if (profile === 'develop') {
    if (branch !== 'develop') throw new Error(`개발 배포는 develop에서만 한다 (현재 ${branch}). main을 develop에 병합하고 푸시한다.`);
  } else {
    const release = /^release\/(\d+\.\d+\.\d+)$/.exec(branch)?.[1];
    if (!release) throw new Error(`운영 배포는 release/<버전>에서만 한다 (현재 ${branch}). main에서 버전을 올린 뒤 브랜치를 만든다.`);
    // 스토어 릴리스는 앱 표시 버전, 네이티브 버전, OTA 런타임이 모두 같아야 한다.
    const keys = kind === 'store' ? ['version', 'nativeVersion', 'runtimeVersion'] : ['version'];
    for (const platform of target === 'all' ? ['ios', 'android'] : [target]) {
      for (const key of keys) {
        const value = version(platform, key);
        if (value !== release) throw new Error(`${branch}와 ${platform} ${key} ${value}이 다르다. 버전은 브랜치를 만들기 전에 올린다.`);
      }
    }
  }
  if (attempt('rev-parse', 'HEAD') !== attempt('rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`)) {
    throw new Error(`${branch}가 GitHub와 다르다. 푸시한 뒤 배포한다.`);
  }
  return branch;
}

if (require.main === module) {
  try {
    console.log(`배포 브랜치 확인됨: ${check(...process.argv.slice(2))}`);
  } catch (error) {
    console.error(`오류: ${error.message}`);
    process.exitCode = 1;
  }
}
