import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { OwnedShoeActionDialog } from '../screens/shoesList/OwnedShoeActionDialog';
import { StoredShoeActionDialog } from '../screens/storedShoesList/StoredShoeActionDialog';
import { ShoesListScreen } from '../screens/shoesList/ShoesListScreen';
import { StoredShoesListScreen } from '../screens/storedShoesList/StoredShoesListScreen';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));

const mockDelete = jest.fn();
const mockDisable = jest.fn();
const mockEnable = jest.fn();
const shoes = [
  {
    id: 3,
    brand: 'Asics',
    model: 'Stored',
    displayName: 'Asics Stored',
    totalDistance: 0,
    isAchieved: true,
  },
  {
    id: 4,
    brand: 'Brooks',
    model: 'Stored',
    displayName: 'Brooks Stored',
    totalDistance: 1000,
    isAchieved: true,
  },
  {
    id: 1,
    brand: 'Nike',
    model: 'First',
    displayName: 'Nike First',
    totalDistance: 0,
    isAchieved: false,
  },
  {
    id: 2,
    brand: 'Adidas',
    model: 'Second',
    displayName: 'Adidas Second',
    totalDistance: 1000,
    isAchieved: false,
  },
];
jest.mock('../hooks/useShoeViewModel', () => ({
  useShoeViewModel: () => ({
    shoeViewModels: shoes,
    mainShoeViewModel: null,
    isLoading: false,
    handleSetMainShoe: jest.fn(),
    disableShoe: mockDisable,
    enableShoe: mockEnable,
    deleteShoe: mockDelete,
    refreshShoes: jest.fn(),
  }),
}));
jest.mock('react-native-swipe-list-view', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    SwipeListView: React.forwardRef(function MockSwipeList(
      { data, renderItem, renderHiddenItem }: any,
      ref: any,
    ) {
      React.useImperativeHandle(ref, () => ({ closeAllOpenRows: () => {} }));
      return (
        <View>
          {data.map((item: any) => (
            <View key={item.id}>
              {renderItem({ item })}
              {renderHiddenItem({ item })}
            </View>
          ))}
        </View>
      );
    }),
  };
});
jest.mock('~/shared/components/ui', () => {
  const React = require('react');
  const { Text } = require('react-native');
  return { Icon: ({ name }: { name: string }) => <Text>{name}</Text> };
});

it('identifies the selected shoe in the deletion confirmation and cancel does not delete', () => {
  render(<ShoesListScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Adidas Second 삭제' }));
  expect(screen.getByRole('header', { name: 'Adidas Second' })).toBeOnTheScreen();
  expect(screen.getByText('신발을 삭제하면 복구할 수 없어요!')).toBeOnTheScreen();
  fireEvent.press(screen.getByText('취소'));
  expect(mockDelete).not.toHaveBeenCalled();
  expect(mockDisable).not.toHaveBeenCalled();
});

it('asks before archiving the selected shoe and cancel leaves it unchanged', () => {
  render(<ShoesListScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Adidas Second 보관' }));
  expect(screen.getAllByText('Adidas Second')).toHaveLength(2);
  expect(screen.getByText('신발 보관함에 보관할까요?')).toBeOnTheScreen();
  expect(mockDisable).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('취소'));
  expect(screen.queryByText(/신발 보관함에 보관할까요\?/)).toBeNull();
  expect(screen.getByText('Adidas Second')).toBeOnTheScreen();
  expect(mockDisable).not.toHaveBeenCalled();
});

it('archives only the selected shoe after confirmation', async () => {
  render(<ShoesListScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Adidas Second 보관' }));
  expect(mockDisable).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('확인'));
  await waitFor(() => expect(mockDisable).toHaveBeenCalledWith(2));
  expect(mockDisable).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByText(/신발 보관함에 보관할까요\?/)).toBeNull());
});

it('restores only the chosen stored shoe after confirmation', async () => {
  render(<StoredShoesListScreen />);
  expect(screen.queryByText('Nike First')).toBeNull();
  const actions = screen.getAllByRole('button', { name: /^Brooks Stored / });
  expect(actions[0]).toHaveAccessibleName('Brooks Stored 보관함에서 꺼내기');
  expect(actions[1]).toHaveAccessibleName('Brooks Stored 삭제');
  fireEvent.press(actions[0]!);
  expect(screen.getByRole('header', { name: 'Brooks Stored' })).toBeOnTheScreen();
  expect(screen.getByText('신발 보관함에서 꺼내시겠어요?')).toBeOnTheScreen();
  expect(mockEnable).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('확인'));
  await waitFor(() => expect(mockEnable).toHaveBeenCalledWith(4));
  expect(mockEnable).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByText(/신발 보관함에서 꺼내시겠어요/)).toBeNull());
});

it('deletes the chosen stored shoe only after confirming', async () => {
  render(<StoredShoesListScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Brooks Stored 삭제' }));
  expect(screen.getByRole('header', { name: 'Brooks Stored' })).toBeOnTheScreen();
  expect(screen.getByText('신발을 삭제하면 복구할 수 없어요!')).toBeOnTheScreen();
  fireEvent.press(screen.getByText('취소'));
  expect(mockDelete).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'Brooks Stored 삭제' }));
  fireEvent.press(screen.getByText('삭제'));
  await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(4));
  await waitFor(() => expect(screen.queryByText(/신발을 삭제하면 복구할 수 없어요/)).toBeNull());
});

it('keeps the next stored-shoe confirmation open when an earlier restore finishes', async () => {
  let finishRestore!: () => void;
  mockEnable.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finishRestore = resolve;
    }),
  );
  render(<StoredShoesListScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'Asics Stored 보관함에서 꺼내기' }));
  fireEvent.press(screen.getByText('확인'));
  fireEvent.press(screen.getByText('취소'));

  fireEvent.press(screen.getByRole('button', { name: 'Brooks Stored 보관함에서 꺼내기' }));
  await act(async () => {
    finishRestore();
  });
  expect(screen.getByRole('header', { name: 'Brooks Stored' })).toBeOnTheScreen();
  expect(screen.getByText('신발 보관함에서 꺼내시겠어요?')).toBeOnTheScreen();
});

it.each([
  ['owned', ShoesListScreen, 'Adidas Second 보관', mockDisable, 2],
  ['stored', StoredShoesListScreen, 'Brooks Stored 보관함에서 꺼내기', mockEnable, 4],
] as const)(
  'locks a repeated %s shoe confirmation before the pending state renders',
  async (_kind, List, actionName, mutate, shoeId) => {
    expect(mutate).not.toHaveBeenCalled();
    let finish!: () => void;
    mutate.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    render(<List />);
    fireEvent.press(screen.getByRole('button', { name: actionName }));
    const confirm = screen.getByText('확인');
    act(() => {
      fireEvent.press(confirm);
      fireEvent.press(confirm);
    });
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith(shoeId);
    expect(screen.getByRole('button', { name: '확인' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '취소' })).toBeEnabled();
    await act(async () => {
      finish();
    });
  },
);

it.each([
  ['owned', ShoesListScreen, 'Adidas Second 보관', '신발 보관함에 보관할까요?'],
  [
    'stored',
    StoredShoesListScreen,
    'Brooks Stored 보관함에서 꺼내기',
    '신발 보관함에서 꺼내시겠어요?',
  ],
] as const)(
  'keeps %s confirmation text and actions readable at large font scale',
  (_kind, List, actionName, message) => {
    const getDimensions = Dimensions.get.bind(Dimensions);
    const dimensions = jest
      .spyOn(Dimensions, 'get')
      .mockImplementation((dimension) =>
        dimension === 'window'
          ? { ...getDimensions(dimension), fontScale: 2 }
          : getDimensions(dimension),
      );
    try {
      render(<List />);
      fireEvent.press(screen.getByRole('button', { name: actionName }));
      expect(screen.getByText(message).props.numberOfLines).toBeUndefined();
      const cancel = screen.getByRole('button', { name: '취소' });
      const confirm = screen.getByRole('button', { name: '확인' });
      let buttonGroup = cancel.parent;
      while (buttonGroup && !StyleSheet.flatten(buttonGroup.props.style)?.flexDirection) {
        buttonGroup = buttonGroup.parent;
      }
      expect(StyleSheet.flatten(buttonGroup?.props.style)?.flexDirection).toBe('column');
      expect(confirm).toBeEnabled();
    } finally {
      dimensions.mockRestore();
    }
  },
);

it.each([
  [
    ShoesListScreen,
    () => screen.UNSAFE_getByType(OwnedShoeActionDialog).props,
    'Adidas Second',
    'Adidas Second 보관',
  ],
  [
    StoredShoesListScreen,
    () => screen.UNSAFE_getByType(StoredShoeActionDialog).props,
    'Brooks Stored',
    'Brooks Stored 보관함에서 꺼내기',
  ],
] as const)(
  'keeps the dismissed deletion text until a new action replaces it',
  async (List, getDialogProps, shoeName, nextAction) => {
    render(<List />);
    fireEvent.press(screen.getByRole('button', { name: `${shoeName} 삭제` }));
    expect(screen.getByText('해당 신발을 영구 삭제 하시겠어요?')).toBeOnTheScreen();
    const submitDeletion = getDialogProps().onConfirm;
    fireEvent.press(screen.getByRole('button', { name: '취소' }));

    const closed = getDialogProps();
    expect(closed.confirmation).toMatchObject({
      action: 'delete',
      shoe: { displayName: shoeName },
    });
    expect(closed.visible).toBe(false);
    await act(async () => {
      await submitDeletion();
      await closed.onConfirm();
    });
    expect(mockDelete).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole('button', { name: nextAction }));
    expect(screen.getByRole('button', { name: '확인' })).toBeEnabled();
    expect(screen.queryByText(/영구 삭제/)).toBeNull();
  },
);
