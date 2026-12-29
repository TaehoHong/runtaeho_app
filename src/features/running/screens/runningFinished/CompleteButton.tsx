import { useAppTranslation } from '~/i18n';
import React from 'react';
import { ActionButton } from '~/shared/components/ui/ActionButton';

interface CompleteButtonProps {
  onPress: () => void;
  disabled?: boolean;
}

export const CompleteButton: React.FC<CompleteButtonProps> = ({ onPress, disabled = false }) => {
  const t = useAppTranslation();
  return <ActionButton label={t('확인')} onPress={onPress} disabled={disabled} />;
};
