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

export type OwnedShoeConfirmation = { action: 'archive' | 'delete'; shoe: ShoeViewModel };

interface OwnedShoeActionDialogProps {
  confirmation: OwnedShoeConfirmation | null;
  visible: boolean;
  isConfirming: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function OwnedShoeActionDialog({
  confirmation,
  visible,
  isConfirming,
  onConfirm,
  onCancel,
}: OwnedShoeActionDialogProps) {
  const t = useAppTranslation();
  const { fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const stackButtons = fontScale > 1.3;
  const isDeleting = confirmation?.action === 'delete';
  const shoeName = confirmation?.shoe.displayName ?? '';
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={[styles.modalOverlay, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.modalContainer} accessibilityViewIsModal>
          {isDeleting ? (
            <ScrollView style={styles.modalBody} bounces={false}>
              <Text style={styles.modalMessage} lineBreakStrategyIOS="hangul-word">
                {shoeName}
                {'\n'}
                {t('신발을 삭제하면 복구할 수 없어요!')}
                {'\n'}
                {t('해당 신발을 영구 삭제 하시겠어요?')}
              </Text>
            </ScrollView>
          ) : (
            <ScrollView
              style={styles.modalBody}
              contentContainerStyle={styles.modalMessageContent}
              bounces={false}
            >
              <Text style={[styles.modalMessage, styles.modalMessageCompact]}>{shoeName}</Text>
              <Text
                style={[styles.modalMessage, styles.modalMessageCompact]}
                numberOfLines={stackButtons ? undefined : 2}
                adjustsFontSizeToFit={!stackButtons}
                minimumFontScale={0.7}
                lineBreakStrategyIOS="standard"
              >
                {t('신발 보관함에 보관할까요?')}
              </Text>
            </ScrollView>
          )}
          <View style={[styles.modalButtons, stackButtons && styles.modalButtonsStacked]}>
            <TouchableOpacity
              style={[
                styles.modalButton,
                styles.modalButtonFlex,
                styles.modalButtonCancel,
                stackButtons && styles.modalButtonStacked,
              ]}
              onPress={onCancel}
              disabled={!visible}
              accessibilityRole="button"
            >
              <Text
                style={styles.modalButtonCancelText}
                numberOfLines={stackButtons ? undefined : 1}
                adjustsFontSizeToFit={!stackButtons}
                minimumFontScale={0.7}
              >
                {t('취소')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.modalButton,
                styles.modalButtonFlex,
                isDeleting && styles.modalButtonDelete,
                stackButtons && styles.modalButtonStacked,
              ]}
              onPress={onConfirm}
              accessibilityRole="button"
              disabled={!visible || isConfirming}
              accessibilityState={{ busy: isConfirming }}
            >
              <Text
                style={styles.modalButtonText}
                numberOfLines={stackButtons ? undefined : 1}
                adjustsFontSizeToFit={!stackButtons}
                minimumFontScale={0.7}
              >
                {isDeleting ? t('삭제') : t('확인')}
              </Text>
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
  modalMessageContent: {
    paddingVertical: 12,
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
  modalMessageCompact: {
    paddingVertical: 0,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  modalButtonsStacked: {
    flexDirection: 'column',
  },
  modalButton: {
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: PRIMARY[600],
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  modalButtonFlex: {
    flex: 1,
  },
  modalButtonStacked: {
    flex: 0,
  },
  modalButtonCancel: {
    backgroundColor: GREY[50],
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
