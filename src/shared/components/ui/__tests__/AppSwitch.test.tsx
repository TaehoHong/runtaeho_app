import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppSwitch } from '../AppSwitch';

it('keeps the confirmed value until the parent accepts a change', () => {
  const onValueChange = jest.fn();
  const props = { accessibilityLabel: '추세 비교', onValueChange };
  const { rerender } = render(<AppSwitch {...props} value={false} />);
  const control = screen.getByRole('switch', { name: '추세 비교', checked: false });
  expect(control).toHaveStyle({ width: 51, height: 31 });
  fireEvent(control, 'change', { nativeEvent: { value: true } });
  expect(onValueChange).toHaveBeenCalledWith(true);
  expect(control).toHaveAccessibilityState({ checked: false });

  rerender(<AppSwitch {...props} value busy disabled />);
  expect(screen.getByRole('switch', { name: '추세 비교' })).toHaveAccessibilityState({
    checked: true,
    disabled: true,
    busy: true,
  });
});
