import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, UI, headerTitleStyle } from '~/shared/styles';
import { getTermsOrigin, termTitles } from '../models/termDocuments';
import { useTermCatalog } from '../queries/useTermCatalog';
import { TermsWebContent } from '../components/TermsWebContent';

export const TermsDetailScreen: React.FC = () => {
  const t = useAppTranslation();
  const router = useRouter();
  const stack = useNavigation().getState();
  const fromList = stack?.routes[stack.index - 1]?.name === 'terms-list';
  const { url } = useLocalSearchParams<{ url?: string | string[]; title?: string }>();
  const isValidUrl = typeof url === 'string' && getTermsOrigin(url) !== null;
  const catalog = useTermCatalog();
  const term = isValidUrl ? catalog.data?.terms.find(({ link }) => link === url) : undefined;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.headerButton}
          accessibilityRole="button"
          accessibilityLabel={t('뒤로 가기')}
        >
          <Ionicons name="chevron-back" size={24} color={GREY[900]} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {term ? t(termTitles[term.type]) : t('약관')}
        </Text>
        <View style={styles.headerButton} />
      </View>
      <TermsWebContent
        key={term?.link}
        url={term?.link}
        isVerifying={isValidUrl && catalog.isPending}
        onBackToList={fromList ? router.back : undefined}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: UI.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: UI.padding,
    minHeight: UI.headerHeight,
    backgroundColor: UI.background,
  },
  headerButton: {
    width: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    ...headerTitleStyle,
    flexShrink: 1,
  },
});
