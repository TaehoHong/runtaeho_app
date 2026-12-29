import { useAppTranslation } from '~/i18n';
import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { Text } from '~/shared/components/typography';
import { Ionicons } from '@expo/vector-icons';
import { cardShadow, UI, GREY } from '~/shared/styles';

export const AddShoeCard: React.FC = () => {
  const t = useAppTranslation();
  const handlePress = () => {
    router.push('/shoes/add-shoe');
  };

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={handlePress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={t('신발 추가하기')}
    >
      <View style={styles.iconContainer}>
        <Ionicons name="add" size={18} color={GREY.WHITE} accessible={false} />
      </View>
      <Text style={styles.title}>{t('신발 추가하기')}</Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
    minHeight: UI.height,
    marginBottom: 4,
    paddingVertical: 8,
    marginHorizontal: 4,
    marginTop: 'auto',
    gap: UI.space,
    backgroundColor: GREY.WHITE,
    borderRadius: UI.radius,
  },
  iconContainer: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: UI.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    flexShrink: 1,
    fontSize: UI.body,
    fontWeight: '600',
    color: GREY[900],
    textAlign: 'center',
    lineHeight: 18,
  },
});
