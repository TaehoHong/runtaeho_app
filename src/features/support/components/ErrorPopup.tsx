import { useAppTranslation } from '~/i18n';
import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '~/shared/components/typography';
import { ActionButton } from '~/shared/components/ui/ActionButton';
import { GREY, UI, RED, dialogStyle, dialogTitleStyle } from '~/shared/styles';

interface ErrorPopupProps {
  visible: boolean;
  onClose: () => void;
  onInquiry: () => void;
}

export const ErrorPopup: React.FC<ErrorPopupProps> = ({ visible, onClose, onInquiry }) => {
  const t = useAppTranslation();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.iconBox}>
            <Ionicons name="alert-outline" size={22} color={RED[500]} />
          </View>
          <Text style={styles.title}>{t('앱에 문제가 발생했어요')}</Text>
          <Text style={styles.description}>{t('문제가 계속되면 오류 문의를 남겨주세요.')}</Text>
          <View style={styles.actions}>
            <ActionButton label={t('오류 문의하기')} onPress={onInquiry} />
            <ActionButton variant="muted" label={t('닫기')} onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: UI.margin,
    backgroundColor: UI.backdrop,
  },
  card: {
    ...dialogStyle,
    paddingTop: 24,
    paddingBottom: UI.space,
    borderRadius: 20,
    alignItems: 'center',
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: RED[50],
    marginBottom: 16,
  },
  title: { ...dialogTitleStyle, lineHeight: 24, marginBottom: 10 },
  description: {
    color: GREY[700],
    fontSize: UI.dialogBody,
    fontWeight: '500',
    lineHeight: 24,
    textAlign: 'center',
    marginBottom: UI.gap,
  },
  actions: { alignSelf: 'stretch', gap: 2 },
});
