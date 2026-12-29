import { useAppTranslation } from '~/i18n';
/**
 * LeagueResultView
 * 리그 결과 화면 (승급/강등/유지/환생 알림)
 *
 * 피그마: #리그_결과_화면
 */

import { ScrollView, StyleSheet, View } from 'react-native';
import { NativeText as Text } from '~/shared/components/typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { type LeagueResult, TIER_INFO, getResultMessage } from '../models/League';
import { TIER_IMAGES } from '~/shared/constants/images';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { UI, GREY } from '~/shared/styles';

interface LeagueResultViewProps {
  result: LeagueResult;
  participantId?: string | undefined;
}

export const LeagueResultScreen = ({ result, participantId }: LeagueResultViewProps) => {
  const t = useAppTranslation();
  const router = useRouter();

  // 현재 티어 정보 (결과 상태에 따라 표시할 티어)
  const tierType = result.currentTier;
  const tierInfo = TIER_INFO[tierType];
  const tierImage = TIER_IMAGES[tierType];

  // 상태별 메시지
  const message = getResultMessage(result.resultStatus, tierInfo.displayName, t);

  // 결과 확인 버튼 클릭
  const handleConfirm = () => {
    router.push({
      pathname: '/league/result-detail' as const,
      params: { resultData: JSON.stringify(result), ...(participantId ? { participantId } : {}) },
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* 티어 이름 */}
        <Text style={styles.tierName}>
          {tierInfo.displayName}
          {t(' 리그')}
        </Text>

        {/* 티어 이미지 */}
        <View style={styles.tierImageContainer}>
          <Image source={tierImage} style={styles.tierImage} contentFit="contain" />
        </View>

        {/* 결과 메시지 */}
        <View style={styles.messageContainer}>
          <Text style={styles.messageTitle}>{message.title}</Text>
          <Text style={styles.messageSubtitle}>{message.subtitle}</Text>
        </View>
      </ScrollView>

      {/* 결과 확인 버튼 */}
      <View style={styles.buttonContainer}>
        <ActionButton label={t('리그 결과 확인')} onPress={handleConfirm} />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: UI.margin,
  },
  tierName: {
    color: GREY[900],
    textAlign: 'center',
    fontSize: 28,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    marginBottom: 24,
  },
  tierImageContainer: {
    width: 280,
    height: 174,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 32,
  },
  tierImage: {
    width: 280,
    height: 174,
  },
  messageContainer: {
    alignItems: 'center',
  },
  messageTitle: {
    fontSize: UI.body,
    fontFamily: 'Pretendard-Medium',
    fontWeight: '500',
    color: GREY[700],
    textAlign: 'center',
    marginBottom: 8,
  },
  messageSubtitle: {
    fontSize: UI.title,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    color: GREY[900],
    textAlign: 'center',
  },
  buttonContainer: {
    paddingHorizontal: UI.margin,
    paddingVertical: 12,
  },
});
