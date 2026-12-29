import { DialogPanel, DialogScrollBody } from '~/shared/components/ui/DialogPanel';
import { Modal, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useForceUpdateModalDismissal } from '~/features/forceUpdate/contexts/ForceUpdateProvider';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { DialogActions } from '~/shared/components/ui/DialogActions';
import { dialogTitleStyle, GREY, UI } from '~/shared/styles';

interface Props {
  visible: boolean;
  onContinue: () => void;
  onDiscard: () => void;
}

export function DiscardChangesModal({ visible, onContinue, onDiscard }: Props) {
  const t = useAppTranslation();
  const insets = useSafeAreaInsets();
  const onDismiss = useForceUpdateModalDismissal(visible, onContinue);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onContinue}
      onDismiss={onDismiss}
    >
      <DialogPanel
        radius={16}
        insets={insets}
        style={styles.card}
        accessibilityViewIsModal
        onAccessibilityEscape={onContinue}
      >
        <DialogScrollBody bounces={false}>
          <Text accessibilityRole="header" style={styles.title}>
            {t('변경사항을 버릴까요?')}
          </Text>
          <Text style={styles.message}>{t('아직 적용하지 않은 변경사항이 있어요.')}</Text>
        </DialogScrollBody>
        <DialogActions
          cancel={{ label: t('계속 꾸미기'), onPress: onContinue }}
          confirm={{ label: t('버리기'), onPress: onDiscard }}
          variant="danger"
        />
      </DialogPanel>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    maxHeight: '100%',
    gap: UI.margin,
  },
  title: dialogTitleStyle,
  message: {
    color: GREY[600],
    fontSize: UI.title,
    lineHeight: 22,
    fontWeight: '400',
    textAlign: 'center',
    marginTop: 10,
  },
});
