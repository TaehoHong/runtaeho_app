import { useAppTranslation } from '~/i18n';
/**
 * RankItem Component
 * 순위표의 개별 항목
 */

import { StyleSheet, View } from 'react-native';
import { NativeText as Text } from '~/shared/components/typography';
import { Image } from 'expo-image';
import { listAvatarStyle } from '~/features/character/components/listAvatarStyle';
import { useAvatarThumbnail } from '~/features/character/skia/useAvatarThumbnail';
import { UI, PRIMARY, GREY } from '~/shared/styles';
import { formatDistance, type LeagueParticipant } from '../../models/League';
import { buildFullImageUrl } from '~/features/user/models/UserDataDto';

interface RankItemProps {
  participant: LeagueParticipant;
  expanded?: boolean;
  rowHeight?: number;
  resultRow?: boolean;
  friendRow?: boolean;
  hideRank?: boolean;
}

export const RANK_ITEM_HEIGHT = UI.height;
export const LARGE_RANK_LINE_HEIGHT = 20;

export const RankItem = ({
  participant,
  expanded = false,
  rowHeight = RANK_ITEM_HEIGHT,
  resultRow = false,
  friendRow = false,
  hideRank = false,
}: RankItemProps) => {
  const t = useAppTranslation();
  const isMe = participant.isMe;
  const displayName = isMe ? t('나') : (participant.nickname ?? t('익명'));
  const distanceFormatted = formatDistance(participant.distance);
  const thumbnail = useAvatarThumbnail(participant.avatar);
  const uri = thumbnail ?? buildFullImageUrl(participant.profileImageUrl);
  const imageSource = uri ? { uri } : require('assets/images/default-profile-image.png');

  const identity = (
    <>
      {/* 순위 */}
      {!hideRank && (
        <Text style={[styles.rank, resultRow && styles.resultRank, isMe && styles.textMe]}>
          {participant.rank}
        </Text>
      )}

      {/* 프로필 이미지 */}
      <View style={[styles.avatarContainer, isMe && styles.avatarContainerMe]}>
        <Image
          source={imageSource}
          recyclingKey={String(participant.id)}
          style={[styles.avatarImage, thumbnail && listAvatarStyle]}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
      </View>

      {/* 이름 */}
      <Text
        style={[
          styles.name,
          resultRow && styles.resultName,
          isMe && styles.textMe,
          isMe && styles.nameMe,
          expanded && styles.expandedText,
        ]}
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
        isMe && styles.containerMe,
        resultRow && styles.resultRow,
        friendRow ? styles.friendRow : { height: rowHeight },
      ]}
    >
      {expanded ? <View style={styles.identityRow}>{identity}</View> : identity}
      {/* 거리 */}
      <Text
        style={[
          styles.distance,
          resultRow && styles.resultDistance,
          isMe && styles.textMe,
          expanded && styles.expandedText,
        ]}
        numberOfLines={expanded && !friendRow ? 1 : undefined}
        adjustsFontSizeToFit={expanded && !friendRow}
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
    paddingHorizontal: UI.space,
    paddingVertical: UI.space,
    height: RANK_ITEM_HEIGHT,
    gap: UI.space,
  },
  containerExpanded: {
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'center',
    gap: UI.space,
    marginHorizontal: UI.margin,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: UI.space,
  },
  expandedText: {
    lineHeight: LARGE_RANK_LINE_HEIGHT,
    minWidth: 0,
  },
  containerMe: {
    backgroundColor: PRIMARY[50],
    borderRadius: UI.radius,
  },
  rank: {
    fontSize: UI.body,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    color: GREY[500],
    minWidth: 18,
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
    backgroundColor: UI.accent,
  },
  avatarImage: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: GREY[300],
  },
  avatarInitial: {
    fontSize: UI.body,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    color: UI.accent,
  },
  avatarInitialMe: {
    color: GREY.WHITE,
  },
  name: {
    fontSize: UI.body,
    fontFamily: 'Pretendard-Regular',
    fontWeight: '400',
    color: GREY[900],
    flex: 1,
  },
  distance: {
    fontSize: UI.body,
    fontFamily: 'Pretendard-Bold',
    fontWeight: '700',
    color: GREY[900],
  },
  textMe: {
    color: PRIMARY[950],
  },
  resultRow: {
    paddingLeft: UI.space,
    paddingRight: 12,
    paddingVertical: 4,
    marginHorizontal: 0,
    borderRadius: UI.radius,
  },
  resultName: { fontSize: UI.body, fontFamily: 'Pretendard-Medium', fontWeight: '500' },
  nameMe: { fontFamily: 'Pretendard-Bold', fontWeight: '700' },
  resultDistance: { fontSize: UI.body },
  friendRow: {
    paddingHorizontal: 12,
    minHeight: RANK_ITEM_HEIGHT,
    height: 'auto',
    marginHorizontal: 0,
  },
  resultRank: {
    color: GREY[900],
    minWidth: 20,
    fontSize: UI.body,
  },
});
