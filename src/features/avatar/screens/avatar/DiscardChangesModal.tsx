import {
  Modal,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useForceUpdateModalDismissal } from '~/features/forceUpdate/contexts/ForceUpdateProvider';
import { useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY, RED } from '~/shared/styles';

interface Props {
  visible: boolean;
  onContinue: () => void;
  onDiscard: () => void;
}

export function DiscardChangesModal({ visible, onContinue, onDiscard }: Props) {
  const t = useAppTranslation();
  const { fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const onDismiss = useForceUpdateModalDismissal(visible, onContinue);
  const stacked = fontScale > 1.3;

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
          <View style={[styles.actions, stacked && styles.stacked]}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onContinue}
              style={[styles.button, !stacked && styles.expand]}
            >
              <Text style={styles.label}>{t('계속 꾸미기')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onDiscard}
              style={[styles.button, styles.discard, !stacked && styles.expand]}
            >
              <Text style={[styles.label, styles.discardLabel]}>{t('버리기')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: 324,
    maxWidth: '90%',
    maxHeight: '100%',
    backgroundColor: GREY.WHITE,
    borderRadius: 16,
    padding: 20,
    paddingTop: 24,
    gap: 24,
  },
  body: { flexGrow: 0, flexShrink: 1 },
  title: { color: GREY[900], fontSize: 16, lineHeight: 24, fontWeight: '700', textAlign: 'center' },
  message: {
    color: GREY[600],
    fontSize: 14,
    lineHeight: 22,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 8,
  },
  actions: { flexDirection: 'row', gap: 8 },
  stacked: { flexDirection: 'column' },
  button: {
    borderRadius: 8,
    backgroundColor: GREY[50],
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  expand: { flex: 1 },
  discard: { backgroundColor: RED[400] },
  label: { color: GREY[800], fontSize: 14, lineHeight: 20, fontWeight: '600', textAlign: 'center' },
  discardLabel: { color: GREY.WHITE },
});
