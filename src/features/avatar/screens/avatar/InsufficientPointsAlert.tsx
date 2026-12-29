import { useAppTranslation } from '~/i18n';
/**
 * 포인트 부족 알림 모달
 * SRP: 포인트 부족 안내 UI만 담당
 */

import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ERROR_MESSAGES } from '../../models/avatarConstants';
import { DialogActions } from '~/shared/components/ui/DialogActions';
import { dialogStyle, dialogTitleStyle, GREY, UI } from '~/shared/styles';

interface Props {
  onClose: () => void;
}

export const InsufficientPointsAlert: React.FC<Props> = ({ onClose }) => {
  const t = useAppTranslation();
  const [title, message] = ERROR_MESSAGES.INSUFFICIENT_POINTS_DETAIL.split('\n');
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      {/* Dimmed Background */}
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        {/* Alert Content */}
        <TouchableOpacity
          style={styles.card}
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.alert}>
            {/* Message */}
            <Text accessibilityRole="header" style={dialogTitleStyle}>
              {title}
            </Text>
            <Text style={styles.message}>{message}</Text>

            <DialogActions confirm={{ label: t('확인'), onPress: onClose }} variant="danger" />
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: UI.backdrop,
    justifyContent: 'center',
    paddingHorizontal: UI.margin,
    alignItems: 'center',
  },
  card: {
    ...dialogStyle,
    borderRadius: 16,
  },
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
