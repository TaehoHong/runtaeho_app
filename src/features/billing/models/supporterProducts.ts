export const AD_REMOVAL = 'AD_REMOVAL';
export const SUPPORTER_PACK = 'SUPPORTER_PACK';
export const SUPPORTER_UPGRADE = 'SUPPORTER_PACK_UPGRADE';

export function hasAdRemoval(owned: readonly string[]) {
  return owned.includes(AD_REMOVAL) || owned.includes(SUPPORTER_PACK);
}

export function isSupporterProduct(code: string) {
  return code === SUPPORTER_PACK || code === SUPPORTER_UPGRADE || code === AD_REMOVAL;
}
