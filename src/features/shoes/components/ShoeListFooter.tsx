import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY } from '~/shared/styles';

interface ShoeListFooterProps {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function ShoeListFooter({ loading, error, onRetry }: ShoeListFooterProps) {
  const t = useAppTranslation();
  if (loading) return <ActivityIndicator style={styles.container} color={GREY[800]} />;
  if (!error) return null;
  return (
    <View style={styles.container}>
      <Text style={styles.message}>{error}</Text>
      <Text accessibilityRole="button" style={styles.retry} onPress={onRetry}>
        {t('다시 시도')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: 20, alignItems: 'center' },
  message: { color: GREY[700] },
  retry: { color: PRIMARY[800], padding: 12 },
});
