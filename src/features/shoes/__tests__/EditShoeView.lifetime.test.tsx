import React from 'react';
import { i18n } from '~/i18n';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { EditShoeScreen } from '../screens/EditShoeScreen';
import { createShoeViewModel, type Shoe } from '../models';
import { shoeService } from '../api/shoeApi';
import { queryKeys } from '~/services/queryClient';
import { renderWithProviders } from '~/test-utils/renderWithProviders';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../api/shoeApi', () => ({ shoeService: { patchShoe: jest.fn() } }));

it('a committed edit after leaving invalidates shoe caches without closing another form', async () => {
  const shoe: Shoe = { id: 1, brand: 'Brand', model: 'Model', totalDistance: 0,
    targetDistance: 10000, isMain: false, isEnabled: true };
  let finish!: (value: Shoe) => void;
  jest.mocked(shoeService.patchShoe).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const onClose = jest.fn();
  const form = renderWithProviders(<EditShoeScreen shoe={createShoeViewModel(shoe)} onClose={onClose} />);
  const key = queryKeys.shoe.allShoes(true);
  form.queryClient.setQueryData(key, [shoe]);
  fireEvent.changeText(screen.getByPlaceholderText('신발의 모델명을 입력해주세요.'), 'Updated');
  fireEvent.press(screen.getByText('신발 수정하기'));
  form.unmount();
  await act(async () => { finish({ ...shoe, model: 'Updated' }); });
  expect(form.queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  expect(onClose).not.toHaveBeenCalled();
});

it('retains the submitted edit through a pending failure and allows editing and retrying', async () => {
  const shoe: Shoe = { id: 1, brand: 'Brand', model: 'Model', totalDistance: 0,
    targetDistance: 10000, isMain: false, isEnabled: true };
  let fail!: (error: Error) => void;
  const patch = jest.mocked(shoeService.patchShoe);
  patch.mockReset();
  patch.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
  const onClose = jest.fn();
  const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
  renderWithProviders(<EditShoeScreen shoe={createShoeViewModel(shoe)} onClose={onClose} />);
  fireEvent.changeText(screen.getByPlaceholderText('신발의 모델명을 입력해주세요.'), 'Edit A');
  fireEvent.press(screen.getByText('신발 수정하기'));
  const model = screen.getByPlaceholderText('신발의 모델명을 입력해주세요.');
  expect(model.props.editable).toBe(false);
  act(() => model.props.onChangeText('Edit B'));
  expect(screen.getByPlaceholderText('신발의 모델명을 입력해주세요.').props.value).toBe('Edit A');
  await waitFor(() => expect(patch).toHaveBeenCalledWith(expect.objectContaining({ model: 'Edit A' })));
  await act(async () => { fail(new Error('offline')); });
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByPlaceholderText('신발의 모델명을 입력해주세요.').props.editable).toBe(true);
  fireEvent.changeText(screen.getByPlaceholderText('신발의 모델명을 입력해주세요.'), '  Retry  ');
  fireEvent.changeText(screen.getByPlaceholderText('목표 거리를 입력해주세요.'), '12.5');
  expect(screen.getByText('목표 거리는 숫자로만 입력이 가능해요.')).toBeOnTheScreen();
  fireEvent.press(screen.getByText('신발 수정하기'));
  expect(patch).toHaveBeenCalledTimes(1);
  fireEvent.changeText(screen.getByPlaceholderText('목표 거리를 입력해주세요.'), '12');
  patch.mockResolvedValueOnce({ ...shoe, model: 'Retry' });
  await act(async () => { fireEvent.press(screen.getByText('신발 수정하기')); });
  expect(patch).toHaveBeenLastCalledWith(expect.objectContaining({ model: 'Retry', targetDistance: 12000 }));
  expect(onClose).toHaveBeenCalledTimes(1);
  errorLog.mockRestore();
});

it.each([[0, '0'], [10500, '10.5']])('preserves %i metres on a model-only edit', async (targetDistance, displayed) => {
  const shoe: Shoe = { id: 1, brand: 'Brand', model: 'Model', totalDistance: 0,
    targetDistance: Number(targetDistance), isMain: false, isEnabled: true };
  const patch = jest.mocked(shoeService.patchShoe);
  patch.mockReset().mockResolvedValueOnce({ ...shoe, model: 'New' });
  renderWithProviders(<EditShoeScreen shoe={createShoeViewModel(shoe)} />);
  expect(screen.getByLabelText('목표 거리 (km)')).toHaveDisplayValue(String(displayed));
  fireEvent.changeText(screen.getByLabelText('모델명'), 'New');
  fireEvent.press(screen.getByRole('button', { name: '신발 수정하기' }));
  await waitFor(() => expect(patch).toHaveBeenCalledWith({ id: 1, brand: 'Brand', model: 'New' }));
});

it('shows the localized distance error only after the existing distance is edited', async () => {
  const shoe: Shoe = { id: 1, brand: 'Brand', model: 'Model', totalDistance: 0,
    targetDistance: 10500, isMain: false, isEnabled: true };
  renderWithProviders(<EditShoeScreen shoe={createShoeViewModel(shoe)} />);
  const numberError = '목표 거리는 숫자로만 입력이 가능해요.';
  expect(screen.queryByText(numberError)).toBeNull();
  const distance = screen.getByPlaceholderText('목표 거리를 입력해주세요.');
  expect(distance.props.value).toBe('10.5');
  fireEvent.changeText(distance, '');
  expect(screen.queryByText(numberError)).toBeNull();
  fireEvent.changeText(distance, '10.5');
  expect(screen.queryByText(numberError)).toBeNull();
  fireEvent.changeText(distance, '11.5');
  expect(screen.getByText(numberError)).toBeOnTheScreen();

  try {
    await act(async () => { await i18n.changeLanguage('ja'); });
    expect(screen.getByText('目標距離は数字で入力してください。')).toBeOnTheScreen();
  } finally {
    await act(async () => { await i18n.changeLanguage('ko'); });
  }
});

it('exposes the edit form’s back, fields, and unavailable submit control by name', () => {
  const onClose = jest.fn();
  const shoe: Shoe = { id: 1, brand: 'Brand', model: 'Model', totalDistance: 0,
    targetDistance: 10000, isMain: false, isEnabled: true };
  renderWithProviders(<EditShoeScreen shoe={createShoeViewModel(shoe)} onClose={onClose} />);

  expect(screen.getByLabelText('브랜드')).toHaveDisplayValue('Brand');
  expect(screen.getByLabelText('모델명')).toHaveDisplayValue('Model');
  expect(screen.getByLabelText('목표 거리 (km)')).toHaveDisplayValue('10');
  expect(screen.getByRole('button', { name: '신발 수정하기' })).toBeDisabled();
  fireEvent.press(screen.getByRole('button', { name: '뒤로 가기' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
