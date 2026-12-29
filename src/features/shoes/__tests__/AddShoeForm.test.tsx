import React from 'react';
import { i18n } from '~/i18n';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Ionicons } from '@expo/vector-icons';
import { GREY, RED } from '~/shared/styles';
import { ShoesListScreen } from '../screens/shoesList/ShoesListScreen';
import AddShoeRoute from '../../../../app/shoes/add-shoe';
import { AddShoeScreen } from '../screens/addShoe/AddShoeScreen';

const mockAdd = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: () => mockBack() },
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../queries/shoeQueries', () => ({
  useAddShoe: () => ({ mutateAsync: mockAdd, isPending: false }),
}));
jest.mock('../hooks/useShoeViewModel', () => ({
  useShoeViewModel: () => ({
    handleAddShoe: (brand: string, model: string, targetDistance: number, isMain: boolean) =>
      mockAdd({ brand, model, targetDistance, isMain }),
    isAddingShoe: false,
    shoeViewModels: [],
    mainShoeViewModel: null,
    isLoading: false,
    refreshShoes: jest.fn(),
  }),
}));

const fill = (distance = '12') => {
  fireEvent.changeText(screen.getByLabelText('브랜드'), ' Brand ');
  fireEvent.changeText(screen.getByLabelText('모델명'), ' Model ');
  fireEvent.changeText(screen.getByLabelText('목표 거리 (km)'), distance);
};

beforeEach(() => {
  mockAdd.mockReset();
  mockBack.mockClear();
  mockAdd.mockResolvedValue({ id: 1 });
});

it('route saves a trimmed main shoe in meters and pops exactly once', async () => {
  render(<AddShoeRoute />);
  fill();
  fireEvent.press(screen.getByText('신발 저장하기'));
  await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
  expect(mockAdd).toHaveBeenCalledWith({
    brand: 'Brand',
    model: 'Model',
    targetDistance: 12000,
    isMain: true,
  });
});

it('list saves zero distance without making the shoe main and refreshes before closing', async () => {
  const calls: string[] = [];
  render(
    <AddShoeScreen onSuccess={() => calls.push('success')} onClose={() => calls.push('close')} />,
  );
  fill('0');
  fireEvent.press(screen.getByText('신발 저장하기'));
  await waitFor(() => expect(calls).toEqual(['success', 'close']));
  expect(mockAdd).toHaveBeenCalledWith({
    brand: 'Brand',
    model: 'Model',
    targetDistance: 0,
    isMain: false,
  });
  expect(mockBack).not.toHaveBeenCalled();
});

it('blocks same-turn duplicate submissions before pending state updates', async () => {
  mockAdd.mockReturnValue(new Promise(() => {}));
  render(<AddShoeRoute />);
  fill();
  const button = screen.getByRole('button', { name: '신발 저장하기' });
  act(() => {
    fireEvent.press(button);
    fireEvent.press(button);
  });
  expect(mockAdd).toHaveBeenCalledTimes(1);
});

it('keeps route failure visible and allows retry without closing', async () => {
  mockAdd.mockRejectedValueOnce(new Error('test failure'));
  render(<AddShoeRoute />);
  fill();
  fireEvent.press(screen.getByText('신발 저장하기'));
  await screen.findByText('신발 추가에 실패했습니다. 다시 시도해주세요.');
  expect(mockBack).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('신발 저장하기'));
  await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
});

it('translates an existing route submit failure when the language changes', async () => {
  mockAdd.mockRejectedValueOnce(new Error('offline'));
  render(<AddShoeRoute />);
  fill();
  fireEvent.press(screen.getByText('신발 저장하기'));
  await screen.findByText('신발 추가에 실패했습니다. 다시 시도해주세요.');

  try {
    await act(async () => {
      await i18n.changeLanguage('ja');
    });
    expect(
      screen.getByText('シューズを追加できませんでした。もう一度お試しください。'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('신발 추가에 실패했습니다. 다시 시도해주세요.')).toBeNull();
    expect(mockBack).not.toHaveBeenCalled();
  } finally {
    await act(async () => {
      await i18n.changeLanguage('ko');
    });
  }
});

it.each([
  ['list', AddShoeScreen],
  ['route', AddShoeRoute],
] as const)('shows and clears the live distance error from the %s', (_, Screen) => {
  render(<Screen />);
  const field = screen.getByLabelText('목표 거리 (km)');
  const save = screen.getByRole('button', { name: '신발 저장하기' });
  const message = '목표 거리는 숫자로만 입력이 가능해요.';
  expect(screen.queryByText(message)).toBeNull();
  fill('가나다');
  expect(screen.getByText(message)).toBeOnTheScreen();
  expect(field).toHaveStyle({ borderColor: RED[400] });
  expect(save).toBeDisabled();
  fireEvent.press(save);
  expect(mockAdd).not.toHaveBeenCalled();
  fireEvent.changeText(field, '500');
  expect(screen.queryByText(message)).toBeNull();
  expect(field).toHaveStyle({ borderColor: GREY[200] });
  expect(save).toBeEnabled();
});

it('leaves list failure open without adding the route error presentation', async () => {
  const onClose = jest.fn();
  const onSuccess = jest.fn();
  mockAdd.mockRejectedValueOnce(new Error('test failure'));
  render(<AddShoeScreen onClose={onClose} onSuccess={onSuccess} />);
  fill();
  fireEvent.press(screen.getByText('신발 저장하기'));
  await act(async () => {
    await Promise.resolve();
  });
  expect(onClose).not.toHaveBeenCalled();
  expect(onSuccess).not.toHaveBeenCalled();
  expect(screen.queryByText('신발 추가에 실패했습니다. 다시 시도해주세요.')).toBeNull();
  fireEvent.press(screen.getByText('신발 저장하기'));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
});

it('starts with an empty form when the list modal is mounted again', () => {
  const first = render(<AddShoeScreen />);
  fill();
  first.unmount();
  render(<AddShoeScreen />);
  expect(screen.getByLabelText('브랜드').props.value).toBe('');
  expect(screen.getByLabelText('모델명').props.value).toBe('');
  expect(screen.getByLabelText('목표 거리 (km)').props.value).toBe('');
  fireEvent.press(screen.getByText('신발 저장하기'));
  expect(mockAdd).not.toHaveBeenCalled();
});

it('a previous submission cannot close the real list owner’s reopened add modal', async () => {
  let finish!: (value: unknown) => void;
  mockAdd.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  render(<ShoesListScreen />);
  const addButton = () =>
    screen.UNSAFE_getAllByType(Ionicons).find((node) => node.props.name === 'add-circle-outline')!;
  fireEvent.press(addButton());
  fill();
  fireEvent.press(screen.getByText('신발 저장하기'));
  fireEvent.press(
    screen.UNSAFE_getAllByType(Ionicons).find((node) => node.props.name === 'chevron-back')!,
  );
  fireEvent.press(addButton());
  await act(async () => {
    finish({ id: 1 });
  });
  expect(screen.getByText('신발 저장하기')).toBeOnTheScreen();
  expect(screen.getByLabelText('브랜드').props.value).toBe('');
});

it('keeps the submitted shoe unchanged while pending and restores editing after failure', async () => {
  let fail!: (error: Error) => void;
  mockAdd.mockReturnValueOnce(
    new Promise((_, reject) => {
      fail = reject;
    }),
  );
  render(<AddShoeRoute />);
  fill();
  fireEvent.press(screen.getByText('신발 저장하기'));
  const brand = screen.getByLabelText('브랜드');
  expect(brand.props.editable).toBe(false);
  act(() => brand.props.onChangeText('Changed after submit'));
  expect(screen.getByLabelText('브랜드').props.value).toBe(' Brand ');
  expect(mockAdd).toHaveBeenCalledWith(expect.objectContaining({ brand: 'Brand' }));
  await act(async () => {
    fail(new Error('offline'));
  });
  expect(screen.getByLabelText('브랜드').props.editable).toBe(true);
  fireEvent.changeText(screen.getByLabelText('브랜드'), 'Retry');
  expect(screen.getByLabelText('브랜드').props.value).toBe('Retry');
});

it('opens the existing shoe form from the empty-state action', () => {
  render(<ShoesListScreen />);
  fireEvent.press(screen.getByText('신발 추가'));
  expect(screen.getByLabelText('브랜드')).toBeOnTheScreen();
  expect(screen.getByLabelText('모델명')).toBeOnTheScreen();
});

it('updates the list form’s visible distance error when the language changes', async () => {
  render(<AddShoeScreen />);
  fill('1.5');
  expect(screen.getByText('목표 거리는 숫자로만 입력이 가능해요.')).toBeOnTheScreen();

  try {
    await act(async () => {
      await i18n.changeLanguage('ja');
    });
    expect(screen.getByText('目標距離は数字で入力してください。')).toBeOnTheScreen();
  } finally {
    await act(async () => {
      await i18n.changeLanguage('ko');
    });
  }
});
