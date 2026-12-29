import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { DialogActions } from '~/shared/components/ui/DialogActions';
import { GREY, UI, dialogStyle, dialogTitleStyle } from '~/shared/styles';
import type { ShoeViewModel } from '../../models/Shoe';

export type StoredShoeConfirmation = { action: 'restore' | 'delete'; shoe: ShoeViewModel };

interface StoredShoeActionDialogProps {
  confirmation: StoredShoeConfirmation | null;
  visible: boolean;
  isConfirming: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function StoredShoeActionDialog({
  confirmation,
  visible,
  isConfirming,
  onConfirm,
  onCancel,
}: StoredShoeActionDialogProps) {
  const t = useAppTranslation();
  const insets = useSafeAreaInsets();
  const isDeleting = confirmation?.action === 'delete';
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={[styles.modalOverlay, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.modalContainer} accessibilityViewIsModal>
          <ScrollView style={styles.modalBody} bounces={false}>
            <Text accessibilityRole="header" style={styles.modalTitle}>
              {confirmation?.shoe.displayName}
            </Text>
            <Text style={styles.modalMessage} lineBreakStrategyIOS="hangul-word">
              {isDeleting
                ? t('신발을 삭제하면 복구할 수 없어요!')
                : t('신발 보관함에서 꺼내시겠어요?')}
            </Text>
            {isDeleting && (
              <Text style={styles.modalMessage} lineBreakStrategyIOS="hangul-word">
                {t('해당 신발을 영구 삭제 하시겠어요?')}
              </Text>
            )}
          </ScrollView>
          <DialogActions
            cancel={{ label: t('취소'), onPress: onCancel, disabled: !visible }}
            confirm={{
              label: isDeleting ? t('삭제') : t('확인'),
              onPress: onConfirm,
              disabled: !visible || isConfirming,
              busy: isConfirming,
            }}
            variant={isDeleting ? 'danger' : 'primary'}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // ===== 모달 =====
  modalOverlay: {
    flex: 1,
    backgroundColor: UI.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: UI.margin,
  },
  modalContainer: {
    ...dialogStyle,
    borderRadius: 16,
    maxHeight: '100%',
    paddingTop: 24,
    gap: 28,
  },
  modalBody: {
    flexGrow: 0,
    flexShrink: 1,
  },
  modalTitle: {
    ...dialogTitleStyle,
    marginBottom: 6,
  },
  modalMessage: {
    fontSize: UI.title,
    fontWeight: '400',
    color: GREY[900],
    textAlign: 'center',
    lineHeight: 24,
  },
});
