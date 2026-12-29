import { StyleSheet, Switch, View, type SwitchProps } from 'react-native';
import Animated from 'react-native-reanimated';
import { GREY, UI } from '~/shared/styles';

interface AppSwitchProps extends Pick<SwitchProps, 'testID' | 'onValueChange'> {
  accessibilityLabel: string;
  value: boolean;
  disabled?: boolean;
  busy?: boolean;
}

const WIDTH = 51;
const HEIGHT = 31;
const INSET = 2;
const THUMB = HEIGHT - 2 * INSET;

export function AppSwitch({
  accessibilityLabel,
  value,
  disabled = false,
  busy = false,
  onValueChange,
  testID,
}: AppSwitchProps) {
  return (
    <View style={styles.frame}>
      {/* Keep native gestures and accessibility while drawing the same face on both platforms. */}
      <Switch
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ checked: value, disabled, busy }}
        disabled={disabled}
        value={value}
        onValueChange={onValueChange}
        style={styles.control}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.track,
          { backgroundColor: value ? UI.accent : GREY[200], transitionDuration: 150 },
        ]}
      >
        <Animated.View
          style={[
            styles.thumb,
            { transform: [{ translateX: value ? WIDTH - HEIGHT : 0 }], transitionDuration: 150 },
          ]}
        />
        {disabled && <View style={styles.disabled} />}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: WIDTH, height: HEIGHT, borderRadius: HEIGHT / 2, overflow: 'hidden' },
  control: { width: WIDTH, height: HEIGHT },
  track: { ...StyleSheet.absoluteFill, padding: INSET },
  thumb: { width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: GREY.WHITE },
  disabled: { ...StyleSheet.absoluteFill, backgroundColor: GREY.WHITE, opacity: 0.5 },
});
