import type { SessionSnapshot } from '~/features/auth/stores/authStore';
import { API_ENDPOINTS } from '~/services/api/config';
import { apiClient } from '~/services/api/client';
import type { AssignedTerms, TermsAgreementRequests, TermsResponse } from '../models/types';

class TermsApiService {
  async getAssignedTerms(): Promise<AssignedTerms> {
    const response = await apiClient.get<AssignedTerms>(API_ENDPOINTS.TERMS.ALL);
    return response.data;
  }

  async getAllTerms(): Promise<TermsResponse> {
    const response = await apiClient.get<TermsResponse>(API_ENDPOINTS.TERMS.ALL, {
      params: { catalog: true },
    });
    return response.data;
  }

  async agreeToTerms(
    requests: TermsAgreementRequests,
    sessionSnapshot: SessionSnapshot,
  ): Promise<void> {
    await apiClient.patch(API_ENDPOINTS.TERMS.PATCH_AGREEMENT, requests, { sessionSnapshot });
  }
}

export const termsApiService = new TermsApiService();
