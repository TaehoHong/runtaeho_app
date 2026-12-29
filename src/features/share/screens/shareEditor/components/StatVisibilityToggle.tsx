import { t, useAppLanguage } from '~/i18n';
import React from 'react';
import { StyleSheet, View, TouchableOpacity, ScrollView } from 'react-native';
import { NativeText as Text } from '~/shared/components/typography';
import { Ionicons } from '@expo/vector-icons';
import type { StatType, StatElementConfig } from '../../../models/types';
import { GREY, PRIMARY, UI } from '~/shared/styles';

interface StatVisibilityToggleProps {
  /** 통계 요소 설정 배열 */
  statElements: StatElementConfig[];
  /** 가시성 토글 콜백 */
  onToggle: (type: StatType) => void;
  /** 아바타 표시 여부 */
  avatarVisible: boolean;
  /** 아바타 토글 콜백 */
  onAvatarToggle: () => void;
}

// 통계 항목 메타데이터 - Figma 기준 Ionicons
const STAT_METADATA: Record<StatType, { label: string; icon: keyof typeof Ionicons.glyphMap }> = {
  distance: {
    get label() {
      return t('거리');
    },
    icon: 'location-outline',
  },
  time: {
    get label() {
      return t('시간');
    },
    icon: 'time-outline',
  },
  pace: {
    get label() {
      return t('페이스');
    },
    icon: 'flash-outline',
  },
  map: {
    get label() {
      return t('지도');
    },
    icon: 'map-outline',
  },
};

// 아바타 메타데이터
const AVATAR_METADATA = {
  get label() {
    return t('아바타');
  },
  icon: 'person-outline' as keyof typeof Ionicons.glyphMap,
};

export const StatVisibilityToggle: React.FC<StatVisibilityToggleProps> = ({
  statElements,
  onToggle,
  avatarVisible,
  onAvatarToggle,
}) => {
  useAppLanguage();
  return (
    <View>
      <Text style={styles.title}>{t('표시할 정보')}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.toggleContainer}
      >
        {/* 아바타 토글 버튼 (첫 번째) */}
        <TouchableOpacity
          onPress={onAvatarToggle}
          accessibilityRole="switch"
          accessibilityLabel={AVATAR_METADATA.label}
          accessibilityState={{ checked: avatarVisible }}
          activeOpacity={0.7}
          style={[styles.toggleButton, avatarVisible && styles.toggleButtonActive]}
        >
          <Ionicons
            name={AVATAR_METADATA.icon}
            size={22}
            color={avatarVisible ? PRIMARY[950] : GREY[500]}
          />
          <Text style={[styles.toggleLabel, avatarVisible && styles.toggleLabelActive]}>
            {AVATAR_METADATA.label}
          </Text>
        </TouchableOpacity>

        {/* 통계 항목 토글 버튼들 */}
        {statElements.map((element) => {
          const metadata = STAT_METADATA[element.type];
          const isVisible = element.visible;

          return (
            <TouchableOpacity
              key={element.type}
              onPress={() => onToggle(element.type)}
              accessibilityRole="switch"
              accessibilityLabel={metadata.label}
              accessibilityState={{ checked: isVisible }}
              activeOpacity={0.7}
              style={[styles.toggleButton, isVisible && styles.toggleButtonActive]}
            >
              <Ionicons
                name={metadata.icon}
                size={22}
                color={isVisible ? PRIMARY[950] : GREY[500]}
              />
              <Text style={[styles.toggleLabel, isVisible && styles.toggleLabelActive]}>
                {metadata.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  title: {
    fontSize: UI.title,
    fontWeight: '600',
    color: '#364153',
    marginBottom: UI.margin,
    fontFamily: 'Pretendard-SemiBold',
  },
  toggleContainer: {
    flexDirection: 'row',
    flexGrow: 1,
    gap: UI.space,
  },
  toggleButton: {
    flexGrow: 1,
    minWidth: 50,
    flexBasis: 0,
    minHeight: 64,
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: UI.radius,
    backgroundColor: UI.background,
  },
  toggleButtonActive: {
    backgroundColor: PRIMARY[50],
  },
  toggleLabel: {
    fontSize: UI.label,
    color: GREY[500],
    fontFamily: 'Pretendard-Medium',
  },
  toggleLabelActive: {
    color: PRIMARY[950],
    fontWeight: '600',
  },
});

export default StatVisibilityToggle;
