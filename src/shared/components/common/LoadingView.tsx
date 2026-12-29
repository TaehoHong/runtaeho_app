import { useAppTranslation } from '~/i18n';
import React, { useEffect } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { GREY, UI } from '~/shared/styles';
import { Text } from '~/shared/components/typography';
interface LoadingViewProps {
  onAppear?: () => void;
}

/**
 * 로딩 화면 컴포넌트
 * iOS LoadingView 대응
 */
export const LoadingView: React.FC<LoadingViewProps> = ({ onAppear }) => {
  const t = useAppTranslation();
  useEffect(() => {
    console.log('⏳ [LoadingView] 로딩 화면 나타남');
    onAppear?.();
  }, [onAppear]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={UI.accent} />
      <Text style={styles.loadingText}>{t('로딩 중...')}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: UI.background,
  },
  loadingText: {
    fontSize: UI.body,
    color: GREY[700],
    marginTop: UI.gap,
  },
});
