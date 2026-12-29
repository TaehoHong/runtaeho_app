import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { Text } from '~/shared/components/typography';
import { GREY, PRIMARY, RED, UI } from '~/shared/styles';

export interface ActionButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'neutral' | 'dark' | 'danger' | 'quiet' | 'text' | 'muted';
  busy?: boolean;
  spinner?: boolean;
  disabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
}

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  busy = false,
  spinner = true,
  disabled = false,
  testID,
  accessibilityLabel,
}: ActionButtonProps) {
  const inactive = disabled || busy;
  const textOnly = variant === 'text' || variant === 'muted';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy }}
      testID={testID}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        textOnly ? styles.textOnly : styles[variant],
        inactive && !textOnly && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {spinner && busy ? (
        <ActivityIndicator color={GREY[700]} />
      ) : (
        <Text
          style={[
            styles.label,
            (variant === 'danger' || variant === 'dark') && styles.light,
            (variant === 'quiet' || variant === 'text') && styles.green,
            (variant === 'muted' || inactive) && styles.muted,
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 44,
    minHeight: UI.height,
    borderRadius: UI.radius,
    paddingVertical: 12,
    paddingHorizontal: UI.space,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: UI.body,
    lineHeight: 20,
    fontWeight: '600',
    color: GREY[900],
    textAlign: 'center',
  },
  primary: { backgroundColor: UI.accent },
  neutral: { backgroundColor: GREY[100] },
  dark: { backgroundColor: GREY[900] },
  danger: { backgroundColor: RED[400] },
  quiet: { backgroundColor: PRIMARY[50] },
  textOnly: { minHeight: 44, paddingHorizontal: 0 },
  disabled: { backgroundColor: GREY[200] },
  light: { color: GREY.WHITE },
  green: { color: PRIMARY[950] },
  muted: { color: GREY[700] },
  pressed: { opacity: 0.7 },
});
