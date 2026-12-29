import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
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

interface IconActionButtonProps extends Pick<
  ActionButtonProps,
  'label' | 'onPress' | 'disabled' | 'busy'
> {
  icon: keyof typeof Ionicons.glyphMap;
  variant: 'primary' | 'neutral' | 'surface';
  flex?: 1 | 2;
}

export function IconActionButton({
  label,
  icon,
  variant,
  onPress,
  disabled,
  busy = false,
  flex = 1,
}: IconActionButtonProps) {
  const inactive = disabled || busy;
  const surface = variant === 'surface';
  const color = surface
    ? inactive
      ? GREY[400]
      : PRIMARY[950]
    : inactive || variant === 'neutral'
      ? GREY[700]
      : GREY[900];
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy }}
      onPress={onPress}
      disabled={inactive}
      activeOpacity={0.8}
      style={[
        styles.button,
        styles.column,
        { flex },
        styles[variant],
        inactive && (surface ? styles.faded : styles.disabled),
      ]}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <View style={styles.iconContent}>
          <Ionicons accessible={false} name={icon} size={surface ? 18 : 20} color={color} />
          <Text style={[styles.label, styles.iconLabel, { color }]}>{label}</Text>
        </View>
      )}
    </TouchableOpacity>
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
  // 열의 최소 너비와 패딩이 1:2 배분에 더해지지 않도록 여백은 내용에만 둔다.
  column: { minWidth: 0, paddingHorizontal: 0, paddingVertical: 0 },
  iconContent: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: UI.space, gap: 6 },
  iconLabel: { flexShrink: 1 },
  surface: { backgroundColor: GREY.WHITE },
  faded: { opacity: 0.5 },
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
