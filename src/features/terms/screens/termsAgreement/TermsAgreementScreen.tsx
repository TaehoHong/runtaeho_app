import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { useAppTranslation } from '~/i18n';
import { Colors } from '~/shared/styles';
import { useTermsAgreement } from '../../hooks/useTermsAgreement';
import { hasRequiredAgreements, termTitles } from '../../models/termDocuments';
import { TermType, type AssignedTerms, type TermItem } from '../../models/types';
import { useTermsStore } from '../../stores/termsStore';
import { TermsDetailModal } from './TermsDetailModal';

const detailLabels = {
  [TermType.SERVICE]: '서비스 이용약관 자세히 보기',
  [TermType.PRIVATE]: '개인정보 처리방침 자세히 보기',
  [TermType.LOCATION]: '위치기반서비스 이용약관 자세히 보기',
} as const;

export const TermsAgreementScreen: React.FC = () => {
  const t = useAppTranslation();
  const generation = useAuthStore((state) => state.sessionGeneration);
  const {
    termsData,
    isLoading,
    error,
    hasSavedAgreement,
    agreedIds,
    setAgreement,
    setAllAgreements,
    fetchTermsContent,
  } = useTermsStore();
  const { isSubmitting, submitAgreement } = useTermsAgreement(termsData);
  const [selected, setSelected] = useState<{ term: TermItem; documents: AssignedTerms } | null>(
    null,
  );

  useEffect(() => {
    if (!useTermsStore.getState().hasSavedAgreement) void fetchTermsContent();
  }, [fetchTermsContent, generation]);

  const canProceed = termsData !== null && hasRequiredAgreements(termsData, agreedIds);
  const isAllAgreed = termsData?.terms.every(({ id }) => agreedIds.has(id)) ?? false;
  const isPartlyAgreed = !isAllAgreed && agreedIds.size > 0;
  const allLocked = hasSavedAgreement || (termsData?.terms.every((term) => term.isAgreed) ?? false);
  const selectedTerm = selected?.documents === termsData ? selected?.term : undefined;

  if (isLoading || isSubmitting || (!error && !termsData)) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.container}>
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={Colors.PRIMARY[600]} />
            <Text style={styles.loadingText}>
              {isSubmitting ? t('약관 동의 처리 중...') : t('약관을 불러오는 중...')}
            </Text>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  if (!termsData) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.container}>
          <View style={styles.errorContainer}>
            <Text accessibilityRole="alert" style={styles.errorText}>
              {t(
                error === 'unavailable'
                  ? '현재 약관에 동의할 수 없습니다.'
                  : '약관을 불러올 수 없습니다.',
              )}
            </Text>
            <TouchableOpacity
              style={styles.retryButton}
              accessibilityRole="button"
              onPress={fetchTermsContent}
            >
              <Text style={styles.retryButtonText}>{t('다시 시도')}</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <ScrollView style={styles.scrollView} contentContainerStyle={styles.contentContainer}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('RunTaeho 시작하기')}</Text>
            <Text style={styles.subtitle}>
              {t(
                hasSavedAgreement
                  ? '약관 동의가 저장되었습니다. 로그인을 다시 시도해주세요.'
                  : '아래 약관에 동의해주세요',
              )}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.allAgreeButton}
            accessibilityRole="checkbox"
            accessibilityLabel={t('전체 동의')}
            accessibilityState={{
              checked: isPartlyAgreed ? 'mixed' : isAllAgreed,
              disabled: allLocked,
            }}
            disabled={allLocked}
            onPress={() => setAllAgreements(termsData, !isAllAgreed)}
            activeOpacity={0.7}
          >
            <View style={styles.checkboxContainer}>
              <View
                style={[styles.checkbox, (isAllAgreed || isPartlyAgreed) && styles.checkboxChecked]}
              >
                {(isAllAgreed || isPartlyAgreed) && (
                  <Text style={styles.checkmark}>{isAllAgreed ? '✓' : '−'}</Text>
                )}
              </View>
              <Text style={styles.allAgreeText}>{t('전체 동의')}</Text>
            </View>
          </TouchableOpacity>

          <View style={styles.divider} />

          {termsData.terms.map((term) => {
            const checked = agreedIds.has(term.id);
            const locked = hasSavedAgreement || term.isAgreed;
            const title = t(termTitles[term.type]);
            const required = term.isRequired ? t('(필수)') : '';
            return (
              <View key={term.id} style={styles.termsItem}>
                <TouchableOpacity
                  style={styles.checkboxRow}
                  accessibilityRole="checkbox"
                  accessibilityLabel={required ? `${required} ${title}` : title}
                  accessibilityState={{ checked, disabled: locked }}
                  disabled={locked}
                  onPress={() => setAgreement(termsData, term.id, !checked)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                    {checked && <Text style={styles.checkmark}>✓</Text>}
                  </View>
                  <Text style={styles.termsLabel}>
                    {required ? <Text style={styles.required}>{`${required} `}</Text> : null}
                    {title}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.viewDetail}
                  accessibilityRole="button"
                  accessibilityLabel={t(detailLabels[term.type])}
                  onPress={() => setSelected({ term, documents: termsData })}
                  activeOpacity={0.7}
                >
                  <Ionicons name="chevron-forward" size={20} color={Colors.GREY[500]} />
                </TouchableOpacity>
              </View>
            );
          })}
        </ScrollView>

        {selectedTerm && (
          <TermsDetailModal
            url={selectedTerm.link}
            title={t(termTitles[selectedTerm.type])}
            onClose={() => setSelected(null)}
          />
        )}

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.submitButton, !canProceed && styles.submitButtonDisabled]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canProceed }}
            onPress={submitAgreement}
            disabled={!canProceed}
            activeOpacity={0.8}
          >
            <Text style={styles.submitButtonText}>
              {t(hasSavedAgreement ? '로그인 다시 시도' : '동의하고 시작하기')}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: Colors.GREY[500],
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    color: Colors.RED.DEFAULT,
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: Colors.PRIMARY[600],
    borderRadius: 8,
  },
  retryButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
  },
  header: {
    marginBottom: 32,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.GREY[900],
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: Colors.GREY[500],
  },
  allAgreeButton: {
    paddingVertical: 16,
    paddingHorizontal: 12,
    backgroundColor: Colors.GREY[50],
    borderRadius: 8,
    marginBottom: 16,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.GREY[200],
    marginBottom: 16,
  },
  termsItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.GREY[100],
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: Colors.GREY[300],
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  checkboxChecked: {
    backgroundColor: Colors.PRIMARY[600],
    borderColor: Colors.PRIMARY[600],
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  allAgreeText: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.GREY[900],
  },
  termsLabel: {
    flexShrink: 1,
    fontSize: 16,
    color: Colors.GREY[900],
  },
  required: {
    color: Colors.RED.DEFAULT,
    fontWeight: '600',
  },
  viewDetail: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: Colors.GREY[100],
  },
  submitButton: {
    height: 56,
    backgroundColor: Colors.PRIMARY[600],
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: Colors.GREY[300],
  },
  submitButtonText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
