import { DialogPanel } from '~/shared/components/ui/DialogPanel';
import { useAppTranslation } from '~/i18n';
/**
 * 포인트 부족 알림 모달
 * SRP: 포인트 부족 안내 UI만 담당
 */

import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { ERROR_MESSAGES } from '../../models/avatarConstants';
import { DialogActions } from '~/shared/components/ui/DialogActions';
import { dialogTitleStyle, GREY, UI } from '~/shared/styles';

interface Props {
  onClose: () => void;
}

export const InsufficientPointsAlert: React.FC<Props> = ({ onClose }) => {
  const t = useAppTranslation();
  const [title, message] = ERROR_MESSAGES.INSUFFICIENT_POINTS_DETAIL.split('\n');
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <DialogPanel radius={16} onBackdropPress={onClose}>
        <View style={styles.alert}>
          {/* Message */}
          <Text accessibilityRole="header" style={dialogTitleStyle}>
            {title}
          </Text>
          <Text style={styles.message}>{message}</Text>

          <DialogActions confirm={{ label: t('확인'), onPress: onClose }} variant="danger" />
        </View>
      </DialogPanel>
    </Modal>
  );
};

const styles = StyleSheet.create({
  alert: {
    gap: 10,
  },
  message: {
    fontSize: UI.title,
    fontWeight: '400',
    color: GREY[900],
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 10,
  },
});
