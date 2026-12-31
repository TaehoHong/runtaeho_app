import { useAppTranslation } from '~/i18n';
/**
 * 아바타 헤더 컴포넌트
 * SRP: 헤더 UI만 담당
 */

import { BibIcon } from '~/features/billing/components/BibChargeOptions';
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
  balance?: number | undefined;
  onCharge?: (() => void) | undefined;
}

export const AvatarHeader: React.FC<Props> = ({
  onClose,
  points,
  book,
  onBook,
  balance,
  onCharge,
}) => {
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
      <View pointerEvents="none" style={onCharge ? styles.compactTitle : styles.titleContainer}>
        <Text style={styles.title}>{book ? t('도감') : t('아바타')}</Text>
      </View>

      {/* Points */}
      <View style={styles.pointsContainer}>
        <Icon name="point" size={onCharge ? 16 : 20} />
        <Text style={styles.pointsText}>{points.toLocaleString()}</Text>
        {onCharge && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('빕 충전')}
            accessibilityValue={{
              text: t('보유 빕 {{amount}}개', { amount: balance?.toLocaleString() ?? '—' }),
            }}
            onPress={onCharge}
            style={styles.charge}
          >
            <BibIcon size={24} />
            <Text style={styles.pointsText}>{balance?.toLocaleString() ?? '—'}</Text>
            <Ionicons name="add-circle-outline" color={GREY[800]} size={17} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  compactTitle: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 4 },
  charge: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44 },
  navigation: { flexDirection: 'row', marginLeft: -16, gap: 2 },
  container: {
    minHeight: UI.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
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
    gap: 4,
    flexWrap: 'wrap',
    marginLeft: 'auto',
  },
  pointsText: {
    fontSize: UI.body,
    ...getNumberFontStyle('600'),
    color: GREY[900],
  },
});
