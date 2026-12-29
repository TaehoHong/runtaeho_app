import { useAppTranslation } from '~/i18n';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { IconActionButton } from '~/shared/components/ui/ActionButton';
import { UI } from '~/shared/styles';

interface ShareActionsProps {
  /** 공유 버튼 클릭 콜백 */
  onShare: () => void;
  /** 취소 버튼 클릭 콜백 */
  onCancel: () => void;
  /** 로딩 상태 */
  isLoading?: boolean;
  disabled?: boolean;
}

export const ShareActions: React.FC<ShareActionsProps> = ({
  onShare,
  onCancel,
  isLoading = false,
  disabled = isLoading,
}) => {
  const t = useAppTranslation();
  return (
    <View style={styles.container}>
      <IconActionButton
        variant="neutral"
        icon="close"
        label={t('취소')}
        onPress={onCancel}
        disabled={disabled}
      />
      <IconActionButton
        variant="primary"
        icon="share-social"
        flex={2}
        label={t('공유하기')}
        onPress={onShare}
        disabled={disabled}
        busy={isLoading}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: UI.space,
    paddingHorizontal: UI.margin,
    paddingVertical: 12,
  },
});

export default ShareActions;
