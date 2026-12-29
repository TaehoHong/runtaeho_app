import { DialogPanel, DialogScrollBody } from '~/shared/components/ui/DialogPanel';
import { Modal, StyleSheet } from 'react-native';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { dialogTitleStyle, GREY, UI } from '~/shared/styles';
import { CompleteButton } from '../runningFinished/CompleteButton';

interface RunningSaveErrorModalProps {
  message: string | null;
  onConfirm: () => void;
  disabled?: boolean;
  requireConfirmation?: boolean;
}

export function RunningSaveErrorModal({
  message,
  onConfirm,
  disabled = false,
  requireConfirmation = false,
}: RunningSaveErrorModalProps) {
  const t = useAppTranslation();
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        // 검증에서 거절된 기록은 확인을 누른 경우에만 초기화한다.
        if (!requireConfirmation && !disabled) onConfirm();
      }}
    >
      <DialogPanel radius={20} style={styles.card} accessibilityViewIsModal>
        <DialogScrollBody bounces={false}>
          <Text accessibilityRole="header" style={styles.title}>
            {t('저장 실패')}
          </Text>
          <Text
            accessibilityRole="alert"
            style={styles.message}
            lineBreakStrategyIOS="hangul-word"
            textBreakStrategy="balanced"
          >
            {message}
          </Text>
        </DialogScrollBody>
        <CompleteButton onPress={onConfirm} disabled={disabled} />
      </DialogPanel>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    maxHeight: '82%',
    gap: 20,
  },
  title: { ...dialogTitleStyle, lineHeight: 22 },
  message: {
    textAlign: 'center',
    marginTop: 10,
    fontSize: UI.dialogBody,
    lineHeight: 22,
    color: GREY[700],
  },
});
