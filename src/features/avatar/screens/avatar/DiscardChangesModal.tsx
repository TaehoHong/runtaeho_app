import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useForceUpdateModalDismissal } from '~/features/forceUpdate/contexts/ForceUpdateProvider';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { DialogActions } from '~/shared/components/ui/DialogActions';
import { dialogStyle, dialogTitleStyle, GREY, UI } from '~/shared/styles';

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
      <View style={[styles.overlay, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.card} accessibilityViewIsModal onAccessibilityEscape={onContinue}>
          <ScrollView style={styles.body} bounces={false}>
            <Text accessibilityRole="header" style={styles.title}>
              {t('변경사항을 버릴까요?')}
            </Text>
            <Text style={styles.message}>{t('아직 적용하지 않은 변경사항이 있어요.')}</Text>
          </ScrollView>
          <DialogActions
            cancel={{ label: t('계속 꾸미기'), onPress: onContinue }}
            confirm={{ label: t('버리기'), onPress: onDiscard }}
            variant="danger"
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: UI.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: UI.margin,
  },
  card: {
    ...dialogStyle,
    maxHeight: '100%',
    borderRadius: 16,
    gap: UI.margin,
  },
  body: { flexGrow: 0, flexShrink: 1 },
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
