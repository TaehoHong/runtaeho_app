/**
 * LeagueHeader Component
 * 리그 상단 티어 정보 표시
 */

import { StyleSheet, View } from 'react-native';
import { NativeText as Text } from '~/shared/components/typography';
import { Image } from 'expo-image';
import { LeagueTierType, TIER_INFO } from '../../models/League';
import { UI } from '~/shared/styles';
import { TIER_IMAGES } from '~/shared/constants/images';

interface LeagueHeaderProps {
  tierType: LeagueTierType;
  expanded?: boolean;
}

export const LeagueHeader = ({ tierType, expanded = false }: LeagueHeaderProps) => {
  const tierInfo = TIER_INFO[tierType];
  const tierImage = TIER_IMAGES[tierType];

  return (
    <View style={[styles.container, expanded && styles.containerExpanded]}>
      <View style={[styles.tierInfo, expanded && styles.tierInfoExpanded]}>
        {/* 티어 이미지 */}
        <View style={styles.tierImageContainer}>
          <Image
            source={tierImage}
            style={styles.tierImage}
            contentFit="contain"
            contentPosition="bottom"
          />
        </View>

        {/* 티어 이름 */}
        <View style={styles.tierTextInfo}>
          <Text style={[styles.tierName, { color: tierInfo.color }]}>{tierInfo.displayName}</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: UI.background,
    paddingTop: UI.gap,
    paddingHorizontal: UI.margin,
    height: 106,
  },
  tierInfo: {
    flex: 1,
    backgroundColor: UI.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  containerExpanded: {
    height: 'auto',
    minHeight: 106,
  },
  tierInfoExpanded: {
    flex: 0,
  },
  tierImageContainer: {
    width: 99,
    height: 63,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tierImage: {
    width: 99,
    height: 63,
  },
  tierTextInfo: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierName: {
    fontSize: UI.title,
    lineHeight: 22,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
  },
});
