import React from 'react';
import { ActivityIndicator, Dimensions } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { GREY, RED } from '~/shared/styles';
import { ActionButton } from '../ActionButton';
import { DialogActions } from '../DialogActions';

it('keeps the delete and cancel treatments distinct without changing their typography', () => {
  const cancel = { label: '취소', onPress: jest.fn() };
  const confirm = { label: '삭제', onPress: jest.fn() };
  render(<DialogActions cancel={cancel} confirm={confirm} variant="danger" />);

  const cancelButton = screen.getByRole('button', { name: '취소' });
  const deleteButton = screen.getByRole('button', { name: '삭제' });
  const label = { fontFamily: 'Pretendard-SemiBold', fontSize: 14, lineHeight: 20 };
  expect(cancelButton).toHaveStyle({ backgroundColor: GREY[100], minHeight: 48 });
  expect(deleteButton).toHaveStyle({ backgroundColor: RED[400], minHeight: 48 });
  expect(screen.getByText('취소')).toHaveStyle({ ...label, color: GREY[900] });
  expect(screen.getByText('삭제')).toHaveStyle({ ...label, color: GREY.WHITE });

  fireEvent.press(cancelButton);
  expect(cancel.onPress).toHaveBeenCalledTimes(1);
  expect(confirm.onPress).not.toHaveBeenCalled();
  fireEvent.press(deleteButton);
  expect(confirm.onPress).toHaveBeenCalledTimes(1);
});

it('keeps the cancel action available while a labeled confirmation is busy', () => {
  const cancel = { label: '취소', onPress: jest.fn() };
  const confirm = { label: '처리 중...', onPress: jest.fn(), busy: true };
  render(<DialogActions cancel={cancel} confirm={confirm} variant="danger" />);

  const pending = screen.getByRole('button', { name: '처리 중...' });
  expect(pending).toBeBusy();
  expect(pending).toBeDisabled();
  expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
  expect(pending).toHaveStyle({ backgroundColor: GREY[200] });
  fireEvent.press(pending);
  fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(confirm.onPress).not.toHaveBeenCalled();
  expect(cancel.onPress).toHaveBeenCalledTimes(1);
});

it('blocks disabled and loading submissions while preserving the accessible name and retry', () => {
  const props = {
    label: '저장',
    accessibilityLabel: '신발 저장하기',
    onPress: jest.fn(),
    spinner: true,
  };
  const submit = () => screen.getByRole('button', { name: props.accessibilityLabel });
  const { rerender } = render(<ActionButton {...props} disabled />);
  expect(submit()).toHaveStyle({ backgroundColor: GREY[200] });
  expect(screen.getByText('저장')).toHaveStyle({ color: GREY[700] });
  fireEvent.press(submit());

  rerender(<ActionButton {...props} busy />);
  expect(submit()).toBeBusy();
  expect(submit()).toBeDisabled();
  expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
  expect(screen.queryByText('저장')).toBeNull();
  fireEvent.press(submit());
  expect(props.onPress).not.toHaveBeenCalled();

  rerender(<ActionButton {...props} />);
  expect(submit()).toBeEnabled();
  expect(submit()).toHaveStyle({
    backgroundColor: '#59EC3A',
    borderRadius: 8,
    minHeight: 48,
    paddingHorizontal: 8,
  });
  expect(screen.getByText('저장')).toBeOnTheScreen();
  fireEvent.press(submit());
  expect(props.onPress).toHaveBeenCalledTimes(1);
});

it.each([
  [1.3, 'row'],
  [1.4, 'column'],
] as const)('lays out dialog actions at font scale %s in a %s', (fontScale, flexDirection) => {
  const get = Dimensions.get.bind(Dimensions);
  const dimensions = jest
    .spyOn(Dimensions, 'get')
    .mockImplementation((key) => (key === 'window' ? { ...get(key), fontScale } : get(key)));
  try {
    render(
      <DialogActions
        cancel={{ label: '계속 꾸미기', onPress: jest.fn() }}
        confirm={{ label: '버리기', onPress: jest.fn() }}
        variant="danger"
      />,
    );
    expect(screen.root).toHaveStyle({ flexDirection, gap: 12 });
  } finally {
    dimensions.mockRestore();
  }
});
