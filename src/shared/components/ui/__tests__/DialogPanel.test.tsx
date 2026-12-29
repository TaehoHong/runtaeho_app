import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text, TouchableOpacity } from 'react-native';
import { GREY, UI } from '~/shared/styles';
import { DialogPanel, DialogScrollBody } from '../DialogPanel';

it('keeps the panel radius, safe area, escape handler and actions outside the scrolling body', () => {
  const escape = jest.fn();
  render(
    <DialogPanel
      testID="panel"
      radius={20}
      insets={{ top: 44, bottom: 34 }}
      accessibilityViewIsModal
      onAccessibilityEscape={escape}
    >
      <DialogScrollBody testID="body" bounces={false}>
        <Text>본문</Text>
      </DialogScrollBody>
      <Text>확인</Text>
    </DialogPanel>,
  );

  const panel = screen.getByTestId('panel');
  expect(panel).toHaveStyle({
    borderRadius: 20,
    backgroundColor: GREY.WHITE,
    maxWidth: UI.dialogWidth,
  });
  expect(screen.root).toHaveStyle({
    paddingTop: 44,
    paddingBottom: 34,
    paddingHorizontal: UI.margin,
  });
  expect(panel).toHaveProp('accessibilityViewIsModal', true);
  fireEvent(panel, 'accessibilityEscape');
  expect(escape).toHaveBeenCalledTimes(1);
  const body = screen.getByTestId('body');
  expect(body).toHaveProp('bounces', false);
  expect(body).toHaveStyle({ flexGrow: 0, flexShrink: 1 });
  expect(body).toContainElement(screen.getByText('본문'));
  expect(body).not.toContainElement(screen.getByText('확인'));
});

it('dismisses only on an enabled backdrop press', () => {
  const close = jest.fn();
  const { rerender } = render(
    <DialogPanel testID="panel" radius={16} onBackdropPress={close}>
      <Text>안내</Text>
    </DialogPanel>,
  );
  const stopPropagation = jest.fn();
  fireEvent.press(screen.getByTestId('panel'), { stopPropagation });
  expect(stopPropagation).toHaveBeenCalledTimes(1);
  expect(close).not.toHaveBeenCalled();

  const backdrop = () => screen.UNSAFE_getAllByType(TouchableOpacity)[0]!;
  fireEvent.press(backdrop());
  expect(close).toHaveBeenCalledTimes(1);
  rerender(
    <DialogPanel radius={16} onBackdropPress={close} backdropDisabled>
      <Text>안내</Text>
    </DialogPanel>,
  );
  fireEvent.press(backdrop());
  expect(close).toHaveBeenCalledTimes(1);
});
