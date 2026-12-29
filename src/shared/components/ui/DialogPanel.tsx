import {
  type AccessibilityProps,
  ScrollView,
  type ScrollViewProps,
  StyleSheet,
  TouchableOpacity,
  View,
  type ViewProps,
} from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';
import { dialogStyle, UI } from '~/shared/styles';

interface DialogPanelProps
  extends AccessibilityProps, Pick<ViewProps, 'children' | 'style' | 'testID'> {
  radius: number;
  overlayStyle?: ViewProps['style'];
  insets?: Pick<EdgeInsets, 'top' | 'bottom'>;
  onBackdropPress?: () => void;
  backdropDisabled?: boolean;
}

export function DialogPanel({
  radius,
  overlayStyle,
  insets,
  onBackdropPress,
  backdropDisabled,
  style,
  children,
  ...panelProps
}: DialogPanelProps) {
  const backdrop = [
    styles.overlay,
    insets && { paddingTop: insets.top, paddingBottom: insets.bottom },
    overlayStyle,
  ];
  const panel = [dialogStyle, { borderRadius: radius }, style];

  if (onBackdropPress) {
    return (
      <TouchableOpacity
        style={backdrop}
        activeOpacity={1}
        onPress={backdropDisabled ? undefined : onBackdropPress}
        disabled={backdropDisabled}
      >
        <TouchableOpacity
          {...panelProps}
          style={panel}
          activeOpacity={1}
          onPress={(event) => event.stopPropagation()}
        >
          {children}
        </TouchableOpacity>
      </TouchableOpacity>
    );
  }

  return (
    <View style={backdrop}>
      <View {...panelProps} style={panel}>
        {children}
      </View>
    </View>
  );
}

export function DialogScrollBody({ style, ...props }: ScrollViewProps) {
  return <ScrollView {...props} style={[styles.body, style]} />;
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: UI.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: UI.margin,
  },
  body: { flexGrow: 0, flexShrink: 1 },
});
