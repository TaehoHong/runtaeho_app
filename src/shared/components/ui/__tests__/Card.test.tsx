import { fireEvent, render, screen } from '@testing-library/react-native';
import { Card, TouchableCard } from '../Card';

const surface = {
  borderRadius: 8,
  backgroundColor: '#FFFFFF',
  boxShadow: '0px 2px 0px #EDEDED',
};

it('keeps the same surface on padded and edge-to-edge cards', () => {
  render(
    <Card testID="outer" style={{ marginBottom: 16, borderRadius: 30 }}>
      <Card testID="inner" flush style={{ backgroundColor: 'red', boxShadow: 'none' }} />
    </Card>,
  );
  expect(screen.getByTestId('outer')).toHaveStyle({
    ...surface,
    marginBottom: 16,
    padding: 16,
  });
  expect(screen.getByTestId('inner')).toHaveStyle(surface);
  expect(screen.getByTestId('inner')).not.toHaveStyle({ padding: 16 });
});

it('keeps the shared radius and shadow on a notification preview inside a white sheet', () => {
  render(<Card testID="preview" subtle />);
  expect(screen.getByTestId('preview')).toHaveStyle({ ...surface, backgroundColor: '#FAFAFA' });
});

it('keeps the shared surface and passes button interactions through to the caller', () => {
  const onPress = jest.fn();
  render(
    <TouchableCard
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="기록 상세"
      style={{ borderRadius: 20, boxShadow: 'none' }}
    />,
  );
  const card = screen.getByRole('button', { name: '기록 상세' });
  expect(card).toHaveStyle({ ...surface, padding: 16 });
  fireEvent.press(card);
  expect(onPress).toHaveBeenCalledTimes(1);
});
