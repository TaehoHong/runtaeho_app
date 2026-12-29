import { useAppTranslation } from '~/i18n';
/**
 * 아바타 헤더 컴포넌트
 * SRP: 헤더 UI만 담당
 */

import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Icon } from '~/shared/components/ui';
import { GREY, headerTitleStyle, UI } from '~/shared/styles';
import { getNumberFontStyle } from '~/shared/components/typography/fontUtils';

interface Props {
  onClose: () => void;
  points: number;
  book?: boolean;
  onBook?: () => void;
}

export const AvatarHeader: React.FC<Props> = ({ onClose, points, book, onBook }) => {
  const t = useAppTranslation();

  return (
    <View style={styles.container}>
      <View style={styles.navigation}>
        <TouchableOpacity
          onPress={onClose}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={t('이전 화면으로')}
        >
          <Ionicons name="chevron-back" size={24} color={GREY[900]} />
        </TouchableOpacity>

        {!book && onBook && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('도감')}
            onPress={onBook}
            style={styles.backButton}
          >
            <Ionicons name="book-outline" size={22} color={GREY[900]} />
          </TouchableOpacity>
        )}
      </View>
      <View pointerEvents="none" style={styles.titleContainer}>
        <Text style={styles.title}>{book ? t('도감') : t('아바타')}</Text>
      </View>

      {/* Points */}
      <View style={styles.pointsContainer}>
        <Icon name="point" size={20} />
        <Text style={styles.pointsText}>{points.toLocaleString()}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  navigation: { flexDirection: 'row', marginLeft: -16, gap: 2 },
  container: {
    minHeight: UI.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: UI.margin,
    backgroundColor: GREY[50],
  },
  backButton: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: headerTitleStyle,
  titleContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  pointsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: UI.space,
  },
  pointsText: {
    fontSize: UI.body,
    ...getNumberFontStyle('600'),
    color: GREY[900],
  },
});
