import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ShareActions } from '../ShareActions';

it('keeps padding inside the 1:2 action columns and blocks repeat taps while sharing', () => {
  const actions = { onCancel: jest.fn(), onShare: jest.fn() };
  const { rerender } = render(<ShareActions {...actions} />);

  const cancel = screen.getByRole('button', { name: '취소' });
  const share = screen.getByRole('button', { name: '공유하기' });
  expect(cancel).toHaveStyle({ flex: 1 });
  expect(share).toHaveStyle({ flex: 2 });
  for (const button of [cancel, share]) {
    expect(button).toHaveStyle({ minWidth: 0, paddingHorizontal: 0 });
    fireEvent.press(button);
  }
  expect(actions.onCancel).toHaveBeenCalledTimes(1);
  expect(actions.onShare).toHaveBeenCalledTimes(1);

  rerender(<ShareActions {...actions} isLoading />);
  expect(screen.getByRole('button', { name: '취소' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '공유하기', busy: true })).toBeDisabled();
});
