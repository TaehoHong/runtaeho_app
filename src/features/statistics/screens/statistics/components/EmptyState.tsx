import { useAppTranslation } from '~/i18n';
/**
 * Empty State Component
 * Figma: 38:5436 (101, 610, 172x16)
 *
 * 데이터가 없을 때 표시되는 메시지
 * "러닝을 시작하면 기록이 생겨요!"
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { GREY, UI } from '~/shared/styles';

interface EmptyStateProps {
  message?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ message }) => {
  const t = useAppTranslation();
  return (
    <View style={styles.container}>
      <Text style={styles.message}>
        {message === undefined ? t('러닝을 시작하면 기록이 생겨요!') : message}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: UI.margin,
  },
  message: {
    fontSize: UI.body,
    color: GREY[700],
    textAlign: 'center',
  },
});
