import { fireEvent, render, screen } from '@testing-library/react-native';
import { ScrollView, StyleSheet, Text } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { sheetHandleStyle, sheetStyle } from '~/shared/styles';
import { BottomSheetPanel } from '../BottomSheetPanel';

function findHandle(container: ReactTestInstance) {
  return container.find(
    (node) =>
      typeof node.type === 'string' &&
      StyleSheet.flatten(node.props.style)?.width === sheetHandleStyle.width,
  );
}

it('keeps the fixed handle above the content and forwards accessibility escape', () => {
  const close = jest.fn();
  render(
    <BottomSheetPanel
      maxHeight="80%"
      bottomInset={0}
      accessibilityViewIsModal
      onAccessibilityEscape={close}
    >
      <Text>칭호</Text>
    </BottomSheetPanel>,
  );
  expect(screen.root).toHaveStyle({
    ...sheetStyle,
    maxHeight: '80%',
    paddingBottom: 28,
  });
  expect(findHandle(screen.root)).toHaveStyle(sheetHandleStyle);
  expect(screen.root.props.accessibilityViewIsModal).toBe(true);
  fireEvent(screen.getByText('칭호'), 'accessibilityEscape');
  expect(close).toHaveBeenCalledTimes(1);
});

it('scrolls the handle with the form while keeping the safe area outside it', () => {
  render(
    <BottomSheetPanel
      bottomInset={34}
      scroll={{ padded: true, keyboardShouldPersistTaps: 'handled' }}
    >
      <Text>이번 주 목표</Text>
    </BottomSheetPanel>,
  );
  const scroll = screen.UNSAFE_getByType(ScrollView);
  expect(screen.root).toHaveStyle({ paddingBottom: 42 });
  expect(scroll.props).toMatchObject({
    bounces: false,
    keyboardShouldPersistTaps: 'handled',
  });
  expect(StyleSheet.flatten(scroll.props.contentContainerStyle)).toEqual({
    paddingHorizontal: 20,
  });
  expect(findHandle(scroll)).toHaveStyle(sheetHandleStyle);
});

it('applies the bottom inset inside the scrolling medal list only once', () => {
  render(
    <BottomSheetPanel scroll={{ bottomInset: 34 }}>
      <Text>러닝 거리</Text>
    </BottomSheetPanel>,
  );
  const scroll = screen.UNSAFE_getByType(ScrollView);
  expect(StyleSheet.flatten(screen.root.props.style).paddingBottom).toBeUndefined();
  expect(StyleSheet.flatten(scroll.props.contentContainerStyle)).toEqual({
    paddingBottom: 42,
  });
});
