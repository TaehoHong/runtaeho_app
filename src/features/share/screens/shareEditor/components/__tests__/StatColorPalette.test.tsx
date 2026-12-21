import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StatColorPalette } from '../StatColorPalette';
import { DraggableStat } from '../DraggableStat';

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

it.each([true, false])('colors both the label and value when interactive=%s', (interactive) => {
  render(
    <DraggableStat
      type="time"
      value="34:01"
      label="시간"
      color="#782041"
      onTrack
      visible
      interactive={interactive}
      transform={{ x: 0, y: 0, scale: 1 }}
      onTransformChange={jest.fn()}
      onColorChange={jest.fn()}
    />,
  );
  expect(screen.getByText('시간')).toHaveStyle({ color: '#782041' });
  expect(screen.getByText('34:01')).toHaveStyle({ color: '#782041' });
  expect(screen.queryByLabelText('레몬')).toBeNull();
  if (!interactive) expect(screen.queryByRole('button')).toBeNull();
});
