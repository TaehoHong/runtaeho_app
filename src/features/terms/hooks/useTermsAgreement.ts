import { isAxiosError } from 'axios';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useAuth } from '~/features/auth/hooks/useAuth';
import { getSessionSnapshot, isSessionGenerationCurrent } from '~/features/auth/stores/authStore';
import { t } from '~/i18n';
import { SessionSupersededError } from '~/utils/storage/errors';
import type { AssignedTerms } from '../models/types';
import { termsApiService } from '../api/termsApi';
import { useTermsStore } from '../stores/termsStore';

export const useTermsAgreement = (documents: AssignedTerms | null) => {
  const [submitting, setSubmitting] = useState<AssignedTerms | null>(null);
  const pending = useRef<AssignedTerms | null>(null);
  const { completeLogin } = useAuth();
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const submitAgreement = async (): Promise<void> => {
    if (!documents || pending.current === documents) return;
    const store = useTermsStore.getState();
    const request = store.getAgreementRequest(documents);
    if (!request) return;

    const session = getSessionSnapshot();
    const isCurrent = () =>
      isSessionGenerationCurrent(session.generation) &&
      useTermsStore.getState().termsData === documents;

    pending.current = documents;
    setSubmitting(documents);
    let hasSavedAgreement = store.hasSavedAgreement;
    try {
      if (!hasSavedAgreement) {
        await termsApiService.agreeToTerms(request, session);
        if (!isCurrent()) return;
        hasSavedAgreement = true;
        store.markAgreementSaved(documents, request);
      }
      // Lazy loading avoids the apiClient / refresh coordinator initialization cycle.
      const { tokenRefreshInterceptor } =
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('~/services/TokenRefreshInterceptor') as typeof import('~/services/TokenRefreshInterceptor');
      const tokenResponse = await tokenRefreshInterceptor.refreshAfterConsent();
      if (!isCurrent()) return;
      await completeLogin(tokenResponse.accessToken, tokenResponse.refreshToken);
      if (isCurrent()) store.reset();
    } catch (error) {
      if (error instanceof SessionSupersededError || !isCurrent() || !mounted.current) return;
      const response = isAxiosError<{ code?: string }>(error) ? error.response : undefined;
      const status = response?.status;
      const code = response?.data?.code;
      console.error('[Terms] agreement failed', { status });
      if (status === 401) {
        Alert.alert(t('인증 만료'), t('인증이 만료되었습니다. 다시 로그인해주세요.'));
      } else if (hasSavedAgreement) {
        Alert.alert(t('오류'), t('약관 동의가 저장되었습니다. 로그인을 다시 시도해주세요.'), [
          { text: t('다시 시도'), onPress: submitAgreement },
          { text: t('취소'), style: 'cancel' },
        ]);
      } else if (status === 400) {
        Alert.alert(t('오류'), t('필수 약관에 모두 동의해야 합니다.'));
      } else if (status === 409) {
        if (code === 'TERM_AGREEMENT_CHANGED' || code === 'TERM_AGREEMENT_STATE_CHANGED') {
          void store.fetchTermsContent();
          if (code === 'TERM_AGREEMENT_CHANGED') {
            Alert.alert(
              t('약관 업데이트'),
              t('약관이 업데이트되었습니다. 새 약관을 확인해주세요.'),
            );
          } else {
            Alert.alert(
              t('약관 동의 상태 변경'),
              t('저장된 약관 동의 상태가 변경되었습니다. 다시 확인해주세요.'),
            );
          }
        } else {
          store.markUnavailable(documents);
        }
      } else if (!status || status === 408 || status >= 500) {
        // The server may have committed despite the missing success response.
        void store.fetchTermsContent();
        Alert.alert(
          t('오류'),
          t('약관 동의 결과를 확인하지 못했습니다. 현재 동의 상태를 다시 확인합니다.'),
        );
      } else {
        Alert.alert(t('오류'), t('일시적인 오류가 발생했습니다. 잠시 후 다시 시도해주세요.'));
      }
    } finally {
      if (pending.current === documents) {
        pending.current = null;
        if (mounted.current) setSubmitting(null);
      }
    }
  };

  return { isSubmitting: submitting !== null && submitting === documents, submitAgreement };
};
