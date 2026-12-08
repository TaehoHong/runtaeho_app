import {
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY, RED } from '~/shared/styles';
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
  const { fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const stackButtons = fontScale > 1.3;
  const isDeleting = confirmation?.action === 'delete';
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={[styles.modalOverlay, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.modalContainer} accessibilityViewIsModal>
          <ScrollView style={styles.modalBody} bounces={false}>
            <Text style={styles.modalMessage} lineBreakStrategyIOS="hangul-word">
              {isDeleting ? (
                <>
                  {confirmation?.shoe.displayName}
                  {'\n'}
                  {t('신발을 삭제하면 복구할 수 없어요!')}
                  {'\n'}
                  {t('해당 신발을 영구 삭제 하시겠어요?')}
                </>
              ) : (
                <>
                  {confirmation?.shoe.displayName}
                  {t(' 를')}
                  {'\n'}
                  {t('신발 보관함에서 꺼내시겠어요?')}
                </>
              )}
            </Text>
          </ScrollView>
          <View style={[styles.modalButtons, stackButtons && styles.modalButtonsStacked]}>
            <TouchableOpacity
              style={[
                styles.modalButton,
                styles.modalButtonCancel,
                stackButtons && styles.modalButtonStacked,
              ]}
              onPress={onCancel}
              disabled={!visible}
              accessibilityRole="button"
            >
              <Text style={styles.modalButtonCancelText}>{t('취소')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.modalButton,
                isDeleting ? styles.modalButtonDelete : styles.modalButtonConfirm,
                stackButtons && styles.modalButtonStacked,
              ]}
              onPress={onConfirm}
              accessibilityRole="button"
              disabled={!visible || isConfirming}
              accessibilityState={{ busy: isConfirming }}
            >
              <Text style={styles.modalButtonText}>{isDeleting ? t('삭제') : t('확인')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // ===== 모달 =====
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    backgroundColor: GREY.WHITE,
    borderRadius: 16,
    padding: 20,
    marginHorizontal: 26,
    width: 324,
    maxWidth: '90%',
    maxHeight: '100%',
    gap: 16,
  },
  modalBody: {
    width: '100%',
    flexGrow: 0,
    flexShrink: 1,
  },
  modalMessage: {
    fontSize: 14,
    fontWeight: '500',
    color: GREY[900],
    fontFamily: 'Pretendard',
    textAlign: 'center',
    lineHeight: 24,
    paddingVertical: 12,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  modalButtonsStacked: {
    flexDirection: 'column',
  },
  modalButton: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 8,
    justifyContent: 'center',
    paddingVertical: 14,
  },
  modalButtonStacked: {
    flex: 0,
  },
  modalButtonCancel: {
    backgroundColor: GREY[50],
  },
  modalButtonConfirm: {
    backgroundColor: PRIMARY[600],
  },
  modalButtonDelete: {
    backgroundColor: RED[400],
  },
  modalButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: GREY.WHITE,
    fontFamily: 'Pretendard',
  },
  modalButtonCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: GREY[800],
    fontFamily: 'Pretendard',
  },
});
