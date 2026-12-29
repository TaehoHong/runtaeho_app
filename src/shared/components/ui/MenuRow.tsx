import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, TouchableOpacity, View, type TouchableOpacityProps } from 'react-native';
import { Text } from '~/shared/components/typography';
import { GREY, RED, UI, menuRowStyle, menuLabelStyle } from '~/shared/styles';

interface MenuRowProps extends Pick<
  TouchableOpacityProps,
  'testID' | 'disabled' | 'activeOpacity'
> {
  label: string;
  onPress: () => void;
  divider?: 'top' | 'bottom' | undefined;
  leading?: ReactNode;
  badge?: ReactNode;
  value?: string | undefined;
  danger?: boolean;
}

export function MenuRow({
  label,
  onPress,
  divider,
  leading,
  badge,
  value,
  danger,
  ...props
}: MenuRowProps) {
  return (
    <TouchableOpacity
      {...props}
      accessibilityRole="button"
      onPress={onPress}
      style={[menuRowStyle, !!leading && styles.iconRow, divider && styles[divider]]}
    >
      {leading}
      <View style={styles.title}>
        <Text
          style={[
            menuLabelStyle,
            styles.label,
            !!leading && styles.emphasis,
            danger && styles.danger,
          ]}
        >
          {label}
        </Text>
        {badge}
      </View>
      {value != null && <Text style={styles.value}>{value}</Text>}
      <Ionicons name="chevron-forward" size={20} color={GREY[300]} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  top: { borderTopWidth: 1, borderTopColor: GREY[100] },
  bottom: { borderBottomWidth: 1, borderBottomColor: GREY[100] },
  iconRow: { paddingVertical: 3 },
  title: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: UI.space },
  label: { flexShrink: 1, color: GREY[900] },
  emphasis: { fontWeight: '600' },
  danger: { color: RED[600] },
  value: {
    flexShrink: 1,
    fontSize: UI.label,
    color: GREY[700],
    textAlign: 'right',
    marginLeft: UI.space,
    marginRight: 4,
  },
});
