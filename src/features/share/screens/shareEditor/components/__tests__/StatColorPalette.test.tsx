import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StatColorPalette } from '../StatColorPalette';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

it('offers six fixed colors, reports the current choice and dismisses without a change', () => {
  const onSelect = jest.fn();
  const onDismiss = jest.fn();
  render(
    <StatColorPalette
      anchor={{ x: 50, y: 80, width: 110, height: 50 }}
      above
      selected="#182C5A"
      onSelect={onSelect}
      onDismiss={onDismiss}
    />,
  );
  expect(screen.getAllByRole('button')).toHaveLength(7);
  expect(screen.getByRole('button', { name: '네이비', selected: true })).toBeTruthy();
  expect(screen.queryByLabelText('자동')).toBeNull();
  fireEvent.press(screen.getByLabelText('닫기'));
  expect(onDismiss).toHaveBeenCalledTimes(1);
  expect(onSelect).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('레몬'));
  expect(onSelect).toHaveBeenCalledWith('#FFED86');
});
