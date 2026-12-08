import type { SessionSnapshot } from '~/features/auth/stores/authStore';
import { apiClient } from '~/services/api/client';
import { API_ENDPOINTS } from '~/services/api/config';
import type { InquiryRequest, InquiryResponse } from '../models/Inquiry';

export const inquiryService = {
  submit: async (
    request: InquiryRequest,
    sessionSnapshot: SessionSnapshot,
  ): Promise<InquiryResponse> => {
    const { data } = await apiClient.post<InquiryResponse>(API_ENDPOINTS.INQUIRY.BASE, request, {
      sessionSnapshot,
    });
    return data;
  },
};
