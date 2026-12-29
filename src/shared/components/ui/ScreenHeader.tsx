import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, TouchableOpacity, View, type TextProps } from 'react-native';
import { Text } from '~/shared/components/typography';
import { GREY, UI, headerTitleStyle } from '~/shared/styles';

type ScreenHeaderProps = {
  title: string;
  backIcon?: 'chevron-back' | 'close';
  backDisabled?: boolean;
  backTestID?: string;
  right?: ReactNode;
  titleBelowActions?: boolean;
  titleProps?: Pick<
    TextProps,
    | 'accessibilityRole'
    | 'numberOfLines'
    | 'adjustsFontSizeToFit'
    | 'minimumFontScale'
    | 'lineBreakStrategyIOS'
  >;
} & (
  | { onBack?: (() => void) | undefined; backLabel: string }
  | { onBack?: undefined; backLabel?: never }
);

export function ScreenHeader({
  title,
  onBack,
  backLabel,
  backIcon = 'chevron-back',
  backDisabled,
  backTestID,
  right,
  titleBelowActions,
  titleProps,
}: ScreenHeaderProps) {
  const heading = (
    <Text {...titleProps} style={styles.title}>
      {title}
    </Text>
  );

  const row = (
    <View style={titleBelowActions ? styles.row : [styles.header, styles.row]}>
      {onBack ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          disabled={backDisabled}
          testID={backTestID}
          onPress={onBack}
          hitSlop={2}
          style={[styles.back, backIcon === 'close' && styles.close]}
        >
          <Ionicons name={backIcon} size={24} color={GREY[900]} />
        </TouchableOpacity>
      ) : (
        <View style={styles.spacer} />
      )}
      {!titleBelowActions && heading}
      {right || <View style={styles.spacer} />}
    </View>
  );

  if (!titleBelowActions) return row;

  return (
    <View style={[styles.header, styles.stacked]}>
      {row}
      {heading}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: UI.headerHeight,
    paddingHorizontal: UI.padding,
    backgroundColor: UI.background,
  },
  stacked: {
    justifyContent: 'center',
    gap: UI.space,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  back: {
    width: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  close: { alignItems: 'center' },
  spacer: { width: 44 },
  title: { ...headerTitleStyle, flexShrink: 1 },
});
