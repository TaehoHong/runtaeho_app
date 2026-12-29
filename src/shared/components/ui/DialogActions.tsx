import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { ActionButton, type ActionButtonProps } from './ActionButton';

type Action = Omit<ActionButtonProps, 'variant'>;

interface DialogActionsProps {
  cancel?: Action | undefined;
  confirm: Action;
  variant?: 'primary' | 'dark' | 'danger';
  emphasizeConfirm?: boolean;
}

export function DialogActions({
  cancel,
  confirm,
  variant = 'primary',
  emphasizeConfirm = false,
}: DialogActionsProps) {
  const { fontScale } = useWindowDimensions();
  const stacked = !cancel || fontScale > 1.3;
  return (
    <View style={[styles.actions, !stacked && styles.row]}>
      {cancel && (
        <View style={!stacked && styles.expand}>
          <ActionButton {...cancel} variant="neutral" />
        </View>
      )}
      <View style={!stacked && (emphasizeConfirm ? styles.emphasis : styles.expand)}>
        <ActionButton {...confirm} variant={variant} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'column', gap: 12, alignSelf: 'stretch' },
  row: { flexDirection: 'row' },
  expand: { flex: 1 },
  emphasis: { flex: 2 },
});
