import { Modal, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { DialogActions } from '~/shared/components/ui/DialogActions';
import { DialogPanel, DialogScrollBody } from '~/shared/components/ui/DialogPanel';
import { GREY, UI, dialogTitleStyle } from '~/shared/styles';
import type { ShoeViewModel } from '../models/Shoe';

export type OwnedShoeConfirmation = {
  action: 'archive' | 'delete';
  shoe: ShoeViewModel;
};
export type StoredShoeConfirmation = {
  action: 'restore' | 'delete';
  shoe: ShoeViewModel;
};

interface ShoeActionDialogProps {
  confirmation: OwnedShoeConfirmation | StoredShoeConfirmation | null;
  visible: boolean;
  isConfirming: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ShoeActionDialog({
  confirmation,
  visible,
  isConfirming,
  onConfirm,
  onCancel,
}: ShoeActionDialogProps) {
  const t = useAppTranslation();
  const insets = useSafeAreaInsets();
  const isDeleting = confirmation?.action === 'delete';
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <DialogPanel
        radius={16}
        insets={insets}
        style={styles.modalContainer}
        accessibilityViewIsModal
      >
        <DialogScrollBody bounces={false}>
          <Text accessibilityRole="header" style={styles.modalTitle}>
            {confirmation?.shoe.displayName}
          </Text>
          <Text style={styles.modalMessage} lineBreakStrategyIOS="hangul-word">
            {isDeleting
              ? t('신발을 삭제하면 복구할 수 없어요!')
              : confirmation?.action === 'restore'
                ? t('신발 보관함에서 꺼내시겠어요?')
                : t('신발 보관함에 보관할까요?')}
          </Text>
          {isDeleting && (
            <Text style={styles.modalMessage} lineBreakStrategyIOS="hangul-word">
              {t('해당 신발을 영구 삭제 하시겠어요?')}
            </Text>
          )}
        </DialogScrollBody>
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
      </DialogPanel>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalContainer: {
    maxHeight: '100%',
    paddingTop: 24,
    gap: 28,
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
