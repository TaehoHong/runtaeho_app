/**
 * Semantic Versioning 비교
 * @returns 음수: v1 < v2, 0: v1 == v2, 양수: v1 > v2
 */
export function compareVersions(v1: string, v2: string): number {
  const parts1 = v1.split('.').map((p) => parseInt(p, 10) || 0);
  const parts2 = v2.split('.').map((p) => parseInt(p, 10) || 0);

  const maxLength = Math.max(parts1.length, parts2.length);

  for (let i = 0; i < maxLength; i++) {
    const part1 = parts1[i] ?? 0;
    const part2 = parts2[i] ?? 0;

    if (part1 !== part2) {
      return part1 - part2;
    }
  }

  return 0;
}

/**
 * 업데이트가 필요한지 확인
 */
export function needsUpdate(currentVersion: string, minimumVersion: string): boolean {
  return compareVersions(currentVersion, minimumVersion) < 0;
}
