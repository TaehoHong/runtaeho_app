import { fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, Modal, StyleSheet, View } from 'react-native';
import { RankingRulesButton } from '../RankingRulesButton';

it('opens a separate rules popover and dismisses it by outside tap or system back', () => {
  render(<RankingRulesButton />);
  const trigger = screen.getByRole('button', { name: '순위 집계 안내', expanded: false });
  fireEvent.press(trigger, { nativeEvent: { pageY: 445, locationY: 18 } });
  expect(screen.getByText(/실제 러닝 종료 시각/)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: '닫기' }));
  expect(screen.queryByText(/실제 러닝 종료 시각/)).toBeNull();

  fireEvent.press(trigger);
  fireEvent(screen.UNSAFE_getByType(Modal), 'requestClose');
  expect(screen.queryByText(/실제 러닝 종료 시각/)).toBeNull();
  expect(screen.getByRole('button', { name: '순위 집계 안내', expanded: false })).toBeOnTheScreen();
});

it.each([
  [0.6, 'top'],
  [0.98, 'bottom'],
] as const)(
  'opens on the available side when the trigger is at %s of the window',
  (fraction, side) => {
    const height = Dimensions.get('window').height;
    const center = height * fraction;
    render(<RankingRulesButton />);
    fireEvent.press(screen.getByRole('button', { name: '순위 집계 안내' }), {
      nativeEvent: { pageY: center, locationY: 22 },
    });
    const popover = screen
      .UNSAFE_getAllByType(View)
      .find((view) => view.props.onAccessibilityEscape);
    expect(StyleSheet.flatten(popover?.props.style)?.[side]).toBeCloseTo(
      side === 'top' ? center + 28 : height - center + 28,
    );
  },
);
