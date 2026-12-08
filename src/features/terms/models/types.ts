export enum TermType {
  SERVICE = 'SERVICE',
  PRIVATE = 'PRIVATE',
  LOCATION = 'LOCATION',
}

export interface TermItem {
  id: number;
  link: string;
  type: TermType;
  isRequired: boolean;
}

export interface TermsResponse {
  terms: TermItem[];
}

export interface AssignedTerm extends TermItem {
  isAgreed: boolean;
}

export interface AssignedTerms {
  terms: AssignedTerm[];
  snapshot: string;
}

export interface TermsAgreementRequests {
  snapshot: string;
  requests: TermsAgreementRequest[];
}

export interface TermsAgreementRequest {
  termId: number;
  isAgreed: boolean;
}
