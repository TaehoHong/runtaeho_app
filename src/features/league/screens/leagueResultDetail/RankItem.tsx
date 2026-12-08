import { useAppTranslation } from '~/i18n';
/**
 * RankItem Component
 * 순위표의 개별 항목
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { NativeText as Text } from '~/shared/components/typography';
import { Image } from 'expo-image';
import type { AvatarAppearance } from '~/features/character/skia/avatarImages';
import { PRIMARY, GREY } from '~/shared/styles';
import { formatDistance, type LeagueParticipant } from '../../models/League';
import { buildFullImageUrl } from '~/features/user/models/UserDataDto';

interface RankItemProps {
  participant: LeagueParticipant;
  expanded?: boolean;
  rowHeight?: number;
  resultRow?: boolean;
}

export const RANK_ITEM_HEIGHT = 56;
export const LARGE_RANK_LINE_HEIGHT = 20;

function useParticipantThumbnail(avatar: LeagueParticipant['avatar']) {
  const [thumbnail, setThumbnail] = useState<{ avatar: AvatarAppearance; uri: string } | null>(
    null,
  );

  useEffect(() => {
    if (!avatar) return;
    let active = true;
    const load = async () => {
      try {
        // Load Skia only when the server supplies an outfit.
        const images =
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          require('~/features/character/skia/avatarImages') as typeof import('~/features/character/skia/avatarImages');
        const uri = await images.renderAvatarThumbnail(avatar);
        if (active) setThumbnail({ avatar, uri });
      } catch {
        if (active) setThumbnail(null);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [avatar]);

  return thumbnail && thumbnail.avatar === avatar ? thumbnail.uri : null;
}

export const RankItem = ({
  participant,
  expanded = false,
  rowHeight = RANK_ITEM_HEIGHT,
  resultRow = false,
}: RankItemProps) => {
  const t = useAppTranslation();
  const isMe = participant.isMe;
  const meText = resultRow ? styles.resultTextMe : styles.textMe;
  const displayName = isMe ? t('나') : (participant.nickname ?? t('익명'));
  const distanceFormatted = formatDistance(participant.distance);
  const thumbnail = useParticipantThumbnail(participant.isBot ? null : participant.avatar);
  const uri = thumbnail ?? buildFullImageUrl(participant.profileImageUrl);
  const imageSource = uri ? { uri } : require('assets/images/default-profile-image.png');

  const identity = (
    <>
      {/* 순위 */}
      <Text style={[styles.rank, resultRow && styles.resultRank, isMe && meText]}>
        {participant.rank}
      </Text>

      {/* 프로필 이미지 */}
      <View style={[styles.avatarContainer, isMe && styles.avatarContainerMe]}>
        <Image
          source={imageSource}
          recyclingKey={String(participant.id)}
          style={styles.avatarImage}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
      </View>

      {/* 이름 */}
      <Text
        style={[styles.name, isMe && meText, expanded && styles.expandedText]}
        numberOfLines={expanded ? 2 : resultRow ? 1 : undefined}
      >
        {displayName}
      </Text>
    </>
  );

  return (
    <View
      style={[
        styles.container,
        expanded && styles.containerExpanded,
        resultRow && styles.resultRow,
        isMe && styles.containerMe,
        { height: rowHeight },
      ]}
    >
      {expanded ? <View style={styles.identityRow}>{identity}</View> : identity}
      {/* 거리 */}
      <Text
        style={[styles.distance, isMe && meText, expanded && styles.expandedText]}
        numberOfLines={expanded ? 1 : undefined}
        adjustsFontSizeToFit={expanded}
      >
        {distanceFormatted}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: GREY.WHITE,
    paddingHorizontal: 10,
    paddingVertical: 12,
    height: RANK_ITEM_HEIGHT,
    gap: 12,
  },
  containerExpanded: {
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 20,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  expandedText: {
    lineHeight: LARGE_RANK_LINE_HEIGHT,
    minWidth: 0,
  },
  containerMe: {
    backgroundColor: PRIMARY[50],
    borderRadius: 4,
  },
  rank: {
    fontSize: 16,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    color: GREY[500],
    minWidth: 24,
    textAlign: 'center',
  },
  avatarContainer: {
    width: 32,
    height: 32,
    backgroundColor: PRIMARY[50],
    borderRadius: 16,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarContainerMe: {
    backgroundColor: PRIMARY[600],
  },
  avatarImage: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: GREY[300],
  },
  avatarInitial: {
    fontSize: 14,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    color: PRIMARY[600],
  },
  avatarInitialMe: {
    color: GREY.WHITE,
  },
  name: {
    fontSize: 14,
    fontFamily: 'Pretendard-SemiBold',
    fontWeight: '600',
    color: GREY[900],
    flex: 1,
  },
  distance: {
    fontSize: 14,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    color: GREY[900],
  },
  textMe: {
    color: PRIMARY[600],
  },
  resultRow: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginHorizontal: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: GREY[100],
  },
  resultRank: {
    color: GREY[900],
    minWidth: 10,
    textAlign: 'left',
  },
  resultTextMe: {
    color: PRIMARY[950],
  },
});
