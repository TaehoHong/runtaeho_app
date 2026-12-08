import { useAppTranslation } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '~/shared/components/typography';
import { Icon } from '~/shared/components/ui';
import { GREY } from '~/shared/styles';
import { termTitles } from '../models/termDocuments';
import type { TermItem } from '../models/types';
import { useTermCatalog } from '../queries/useTermCatalog';

interface TermsListViewProps {
  onClose?: () => void;
}

/**
 * 약관 목록 화면
 */
export const TermsListScreen: React.FC<TermsListViewProps> = ({ onClose }) => {
  const t = useAppTranslation();
  const router = useRouter();
  const { data, isPending, isError, refetch } = useTermCatalog();
  const terms = data?.terms ?? [];

  const handleTermPress = (term: TermItem) => {
    router.push({
      pathname: '/user/terms-detail',
      params: { url: term.link, title: t(termTitles[term.type]) },
    });
  };

  const handleBack = () => {
    if (onClose) {
      onClose();
    } else {
      router.back();
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* 헤더 */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel={t('뒤로 가기')}
        >
          <Ionicons name="chevron-back" size={24} color={GREY[900]} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('약관 및 정책')}</Text>
        <View style={styles.headerButton} />
      </View>

      {isPending ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={GREY[500]} />
        </View>
      ) : isError ? (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{t('약관을 불러오는데 실패했습니다.')}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => void refetch()}
            accessibilityRole="button"
          >
            <Text style={styles.retryButtonText}>{t('다시 시도')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView style={styles.content}>
          <View style={styles.termsCard}>
            {terms.map((term, index) => (
              <React.Fragment key={term.id}>
                <TouchableOpacity
                  style={styles.termItem}
                  onPress={() => handleTermPress(term)}
                  accessibilityRole="button"
                >
                  <Text style={styles.termLabel}>
                    {t(termTitles[term.type])}
                    {term.isRequired && <Text style={styles.requiredBadge}>{t(' (필수)')}</Text>}
                  </Text>
                  <Icon name="chevron" size={16} />
                </TouchableOpacity>
                {index < terms.length - 1 && <View style={styles.divider} />}
              </React.Fragment>
            ))}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: GREY.WHITE,
    borderBottomWidth: 1,
    borderBottomColor: GREY[100],
  },
  headerButton: {
    padding: 4,
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    fontFamily: 'Pretendard',
    color: GREY[900],
  },
  content: {
    flex: 1,
    paddingTop: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: 14,
    fontFamily: 'Pretendard',
    color: GREY[600],
    marginBottom: 16,
    textAlign: 'center',
  },
  retryButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: GREY[200],
    borderRadius: 8,
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: '500',
    fontFamily: 'Pretendard',
    color: GREY[700],
  },
  termsCard: {
    marginHorizontal: 20,
    backgroundColor: GREY.WHITE,
    borderRadius: 8,
    overflow: 'hidden',
  },
  termItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  termLabel: {
    fontSize: 14,
    fontWeight: '500',
    fontFamily: 'Pretendard',
    color: GREY[800],
  },
  requiredBadge: {
    fontSize: 12,
    fontWeight: '400',
    color: GREY[500],
  },
  divider: {
    height: 1,
    backgroundColor: GREY[100],
    marginHorizontal: 16,
  },
});
