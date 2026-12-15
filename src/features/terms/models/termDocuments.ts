import { TermType, type AssignedTerms, type TermItem } from './types';

export const termTitles = {
  [TermType.SERVICE]: '서비스 이용약관',
  [TermType.PRIVATE]: '개인정보 처리방침',
  [TermType.LOCATION]: '위치기반서비스 이용약관',
} as const;

const termTypes = [TermType.SERVICE, TermType.PRIVATE, TermType.LOCATION];

export function hasRequiredAgreements(documents: AssignedTerms, agreedIds: ReadonlySet<number>) {
  return documents.terms.every(({ id, isRequired }) => !isRequired || agreedIds.has(id));
}

/** Only accept an unambiguous HTTPS authority, including on React Native's URL implementation. */
export function getTermsOrigin(url: unknown): string | null {
  if (typeof url !== 'string' || /[\s\\]/.test(url)) return null;
  const match = /^https:\/\/([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::([0-9]{1,5}))?(?:[/?#]|$)/i.exec(
    url,
  );
  const host = match?.[1];
  const port = match?.[2] ? Number(match[2]) : 443;
  if (!host || port < 1 || port > 65535) return null;
  return `https://${host.toLowerCase()}${port === 443 ? '' : `:${port}`}`;
}

function isKnownTermType(type: TermType): boolean {
  return termTypes.includes(type);
}

export function isTermItem(term: TermItem): boolean {
  return (
    term != null &&
    Number.isSafeInteger(term.id) &&
    term.id > 0 &&
    isKnownTermType(term.type) &&
    typeof term.isRequired === 'boolean' &&
    getTermsOrigin(term.link) !== null
  );
}

export function readAssignedTerms(response: AssignedTerms): AssignedTerms | null {
  if (
    !response ||
    typeof response.snapshot !== 'string' ||
    !response.snapshot.trim() ||
    !Array.isArray(response.terms) ||
    response.terms.length !== termTypes.length ||
    !response.terms.every((term) => isTermItem(term) && typeof term.isAgreed === 'boolean')
  ) {
    return null;
  }

  // One assigned document per existing checkbox. Never infer a version from the ID or order.
  const byType = new Map(response.terms.map((term) => [term.type, term]));
  const terms = termTypes.flatMap((type) => {
    const term = byType.get(type);
    return term ? [term] : [];
  });
  return terms.length === termTypes.length &&
    new Set(terms.map(({ id }) => id)).size === terms.length
    ? { terms, snapshot: response.snapshot }
    : null;
}
