import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button } from 'react-native';
import { ScreenHeader } from '../ScreenHeader';

it('preserves the back label, disabled state, test ID and independent right action', () => {
  const onBack = jest.fn();
  const onSave = jest.fn();
  const props = {
    title: '프로필 편집',
    backLabel: '닫기',
    backTestID: 'profile-close',
    onBack,
    right: <Button title="저장" onPress={onSave} />,
  };
  const { rerender } = render(<ScreenHeader {...props} backDisabled />);
  expect(screen.getByTestId('profile-close')).toBeDisabled();
  fireEvent.press(screen.getByRole('button', { name: '닫기' }));
  fireEvent.press(screen.getByRole('button', { name: '저장' }));
  expect(onBack).not.toHaveBeenCalled();
  expect(onSave).toHaveBeenCalledTimes(1);

  rerender(<ScreenHeader {...props} backIcon="close" titleBelowActions />);
  expect(screen.getAllByText('프로필 편집')).toHaveLength(1);
  fireEvent.press(screen.getByRole('button', { name: '닫기' }));
  expect(onBack).toHaveBeenCalledTimes(1);
});

it('shows an accessible title without exposing a missing back action', () => {
  render(
    <ScreenHeader
      title="고객센터"
      backLabel="뒤로 가기"
      titleProps={{ accessibilityRole: 'header' }}
    />,
  );
  expect(screen.getByRole('header', { name: '고객센터' })).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
});
