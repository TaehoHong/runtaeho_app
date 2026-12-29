import { useAppTranslation } from '~/i18n';
/**
 * ShareButton Component
 * 러닝 기록 공유 버튼
 */

import React from 'react';
import { IconActionButton } from '~/shared/components/ui/ActionButton';

interface ShareButtonProps {
  /** 버튼 클릭 콜백 */
  onPress: () => void;
  /** 비활성화 상태 */
  disabled?: boolean;
}

export const ShareButton: React.FC<ShareButtonProps> = ({ onPress, disabled = false }) => {
  const t = useAppTranslation();
  return (
    <IconActionButton
      variant="surface"
      icon="share-social-outline"
      label={t('공유하기')}
      onPress={onPress}
      disabled={disabled}
    />
  );
};

export default ShareButton;
