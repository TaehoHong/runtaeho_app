import { ScreenHeader } from '~/shared/components/ui/ScreenHeader';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { UI } from '~/shared/styles';
import { getTermsOrigin, termTitles } from '../models/termDocuments';
import { useTermCatalog } from '../queries/useTermCatalog';
import { TermsWebContent } from '../components/TermsWebContent';

export const TermsDetailScreen: React.FC = () => {
  const t = useAppTranslation();
  const router = useRouter();
  const stack = useNavigation().getState();
  const fromList = stack?.routes[stack.index - 1]?.name === 'terms-list';
  const { url } = useLocalSearchParams<{
    url?: string | string[];
    title?: string;
  }>();
  const isValidUrl = typeof url === 'string' && getTermsOrigin(url) !== null;
  const catalog = useTermCatalog();
  const term = isValidUrl ? catalog.data?.terms.find(({ link }) => link === url) : undefined;

  return (
    <SafeAreaView style={styles.container}>
      <ScreenHeader
        title={term ? t(termTitles[term.type]) : t('약관')}
        onBack={() => router.back()}
        backLabel={t('뒤로 가기')}
        titleProps={{ numberOfLines: 1 }}
      />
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
});
