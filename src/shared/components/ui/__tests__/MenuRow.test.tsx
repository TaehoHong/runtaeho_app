import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text, View } from 'react-native';
import { GREY, RED, UI } from '~/shared/styles';
import { MenuRow } from '../MenuRow';

it('shares the row size, type and separator across settings and support actions', () => {
  const onPress = jest.fn();
  render(
    <View>
      <MenuRow label="회원 탈퇴" danger disabled onPress={onPress} />
      <MenuRow
        label="문의"
        leading={<View />}
        badge={<Text>NEW</Text>}
        divider="bottom"
        onPress={onPress}
      />
    </View>,
  );
  const withdraw = screen.getByRole('button', { disabled: true });
  const support = screen.getByRole('button', { disabled: false });
  for (const row of [withdraw, support]) expect(row).toHaveStyle({ minHeight: UI.height });
  expect(screen.getByText('회원 탈퇴')).toHaveStyle({ color: RED[600], fontSize: UI.body });
  expect(support).toHaveStyle({ borderBottomColor: GREY[100], borderBottomWidth: 1 });
  expect(support).toContainElement(screen.getByText('NEW'));
  fireEvent.press(withdraw);
  expect(onPress).not.toHaveBeenCalled();
  fireEvent.press(support);
  expect(onPress).toHaveBeenCalledTimes(1);
});
