import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { GREY, RED } from '~/shared/styles';
import { ShoeFormField } from '../components/ShoeFormField';

it('keeps the distance error visible during focus and restores focus styling on correction', () => {
  const field = { label: '목표 거리 (km)', editable: true, onChangeText: jest.fn() };
  const { rerender } = render(<ShoeFormField {...field} value="1" />);
  const input = screen.getByLabelText(field.label);
  fireEvent(input, 'focus');
  expect(input).toHaveStyle({ borderColor: GREY[800] });
  rerender(<ShoeFormField {...field} value="1.5" error="목표 거리는 숫자로만 입력이 가능해요." />);
  expect(input).toHaveStyle({ borderColor: RED[400] });
  rerender(<ShoeFormField {...field} value="15" />);
  expect(input).toHaveStyle({ borderColor: GREY[800] });
  fireEvent(input, 'blur');
  expect(input).toHaveStyle({ borderColor: GREY[200] });
});
