import { create } from 'zustand';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { readAssignedTerms } from '../models/termDocuments';
import type { AssignedTerms, TermsAgreementRequests } from '../models/types';
import { termsApiService } from '../api/termsApi';

interface TermsState {
  termsData: AssignedTerms | null;
  agreedIds: ReadonlySet<number>;
  isLoading: boolean;
  error: 'load' | 'unavailable' | null;
  hasSavedAgreement: boolean;
  fetchTermsContent: () => Promise<void>;
  setAgreement: (documents: AssignedTerms, termId: number, value: boolean) => void;
  setAllAgreements: (documents: AssignedTerms, value: boolean) => void;
  getAgreementRequest: (documents: AssignedTerms | null) => TermsAgreementRequests | null;
  markAgreementSaved: (documents: AssignedTerms, request: TermsAgreementRequests) => void;
  markUnavailable: (documents: AssignedTerms) => void;
  reset: () => void;
}

const initialState = {
  termsData: null,
  agreedIds: new Set<number>(),
  isLoading: false,
  error: null,
  hasSavedAgreement: false,
};

export const useTermsStore = create<TermsState>((set, get) => {
  let requestId = 0;
  return {
    ...initialState,

    fetchTermsContent: async () => {
      const id = ++requestId;
      set({ ...initialState, isLoading: true });
      try {
        const termsData = readAssignedTerms(await termsApiService.getAssignedTerms());
        if (id !== requestId) return;
        if (!termsData) {
          set({ isLoading: false, error: 'load' });
          return;
        }
        set({
          termsData,
          agreedIds: new Set(termsData.terms.filter((term) => term.isAgreed).map(({ id }) => id)),
          isLoading: false,
        });
      } catch {
        if (id === requestId) set({ isLoading: false, error: 'load' });
      }
    },

    setAgreement: (documents, termId, value) => {
      const { termsData, agreedIds, hasSavedAgreement } = get();
      const term = documents.terms.find(({ id }) => id === termId);
      if (termsData !== documents || hasSavedAgreement || !term || term.isAgreed) return;
      const nextIds = new Set(agreedIds);
      if (value) nextIds.add(termId);
      else nextIds.delete(termId);
      set({ agreedIds: nextIds });
    },

    setAllAgreements: (documents, value) => {
      const { termsData, hasSavedAgreement } = get();
      if (termsData !== documents || hasSavedAgreement) return;
      set({
        agreedIds: new Set(
          documents.terms.filter((term) => value || term.isAgreed).map(({ id }) => id),
        ),
      });
    },

    getAgreementRequest: (documents) => {
      const { termsData, agreedIds } = get();
      if (!documents || termsData !== documents) return null;
      if (documents.terms.some(({ id, isRequired }) => isRequired && !agreedIds.has(id))) {
        return null;
      }
      return {
        snapshot: documents.snapshot,
        requests: documents.terms.map(({ id }) => ({ termId: id, isAgreed: agreedIds.has(id) })),
      };
    },

    markAgreementSaved: (documents, request) => {
      if (get().termsData !== documents) return;
      set({
        hasSavedAgreement: true,
        agreedIds: new Set(
          request.requests.filter((item) => item.isAgreed).map(({ termId }) => termId),
        ),
      });
    },

    markUnavailable: (documents) => {
      if (get().termsData === documents) set({ ...initialState, error: 'unavailable' });
    },

    reset: () => {
      requestId += 1;
      set(initialState);
    },
  };
});

useAuthStore.subscribe((state, previous) => {
  if (state.sessionGeneration !== previous.sessionGeneration) useTermsStore.getState().reset();
});
