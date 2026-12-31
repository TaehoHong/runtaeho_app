import { useAppStore } from '~/stores/app/appStore';
import { paidCurrencyKey } from '~/features/wallet/queries/paidCurrencyQueries';
import { BillingContext } from '~/features/billing/BillingContext';
import { runningBackgrounds } from '~/features/character/skia/runningBackgrounds';
import { queryKeys } from '~/services/queryClient';
import React, { type PropsWithChildren } from 'react';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { useAvatarViewModel } from '../hooks/useAvatarViewModel';
import { avatarService } from '../api/avatarApi';
import { pointService } from '~/features/point/api/pointApi';
import { characterService } from '~/features/character/session/services/CharacterService';
import { useUserStore } from '~/stores/user/userStore';
import { createTestQueryClient } from '~/test-utils/queryClient';
import { apiClient } from '~/services/api/client';
import { paymentOptions } from '../models/itemPurchase';
import { ItemStatus, type Item } from '../models/Item';
import type { Avatar } from '../models/Avatar';
import { HAIR_COLORS } from '../models/avatarConstants';
import { AvatarScreen } from '../screens/avatar/AvatarScreen';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { Icon } from '~/shared/components/ui';
import { createUser } from '~/features/user/models/User';
import { getSessionSnapshot, useAuthStore } from '~/features/auth/stores/authStore';
import { Alert, FlatList, Modal } from 'react-native';
import * as forceUpdateApi from '~/features/forceUpdate/api/forceUpdateApi';
import { ForceUpdateProvider } from '~/features/forceUpdate/contexts/ForceUpdateProvider';
import { useForceUpdateStore } from '~/features/forceUpdate/stores/forceUpdateStore';
import { AvatarVersionBlockedError } from '../api/avatarVersion';

jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));

jest.mock('../api/avatarApi', () => ({
  avatarService: {
    getItems: jest.fn(),
    getMainAvatar: jest.fn(),
    getCatalogItems: jest.fn(),
    getCatalogProgress: jest.fn(),
    purchaseItems: jest.fn(),
    updateEquippedItems: jest.fn(),
  },
}));
jest.mock('~/features/point/api/pointApi', () => {
  const actual = jest.requireActual('~/features/point/api/pointApi');
  actual.pointService.getUserPoint = jest.fn();
  return actual;
});
jest.mock('~/features/character/session/services/CharacterService', () => ({
  characterService: { syncAvatar: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('../screens/avatar/AvatarPreview', () => ({
  AvatarPreview: () => null,
}));

const hair: Item = {
  id: 1,
  itemType: { id: 1, name: '머리' },
  name: 'Normal_Hair9',
  unityFilePath: 'Hair/Normal_Hair9',
  filePath: '',
  point: 0,
  createdAt: '',
  isOwned: true,
};
const paidHair: Item = { ...hair, id: 2, name: 'New_Hair_02', point: 1000, isOwned: false };
const cloth: Item = { ...hair, id: 3, itemType: { id: 2, name: '상의' } };
const paidCloth: Item = { ...cloth, id: 4, name: 'New_Cloth_02', point: 1000, isOwned: false };
const avatar: Avatar = {
  id: 1,
  userId: 1,
  isMain: true,
  hairColor: '#000000',
  items: [hair, cloth],
};

function setup() {
  const client = createTestQueryClient();
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { ...renderHook(useAvatarViewModel, { wrapper }), client };
}

beforeEach(() => {
  useAuthStore.setState({ isLoggedIn: true, accessToken: 'test-token', tokensRevoked: false });
  useUserStore.setState({
    currentUser: createUser({ id: 1, nickname: 'User 1' }),
    avatarId: 1,
    equippedItems: { 1: hair, 2: cloth },
    hairColor: '#000000',
    totalPoint: 2500,
  });
  jest.mocked(avatarService.getItems).mockImplementation(async ({ itemTypeId }) => ({
    content:
      itemTypeId === undefined
        ? [hair, paidHair, cloth, paidCloth]
        : itemTypeId === 1
          ? [hair, paidHair]
          : [cloth, paidCloth],
    cursor: 4,
    hasNext: false,
  }));
  jest.mocked(avatarService.getCatalogItems).mockImplementation(async () => ({
    content: [hair, paidHair],
    cursor: 2,
    hasNext: false,
  }));
  jest.mocked(avatarService.getCatalogProgress).mockResolvedValue({
    totalCount: 56,
    ownedCount: 18,
    byItemType: [
      { itemType: hair.itemType, totalCount: 32, ownedCount: 10 },
      { itemType: cloth.itemType, totalCount: 12, ownedCount: 5 },
    ],
  });
  jest.mocked(avatarService.purchaseItems).mockResolvedValue(undefined);
  jest
    .mocked(avatarService.updateEquippedItems)
    .mockImplementation(async ({ itemIds, hairColor }) => ({
      ...avatar,
      hairColor: hairColor ?? avatar.hairColor,
      items: [hair, paidHair, cloth, paidCloth]
        .filter((item) => itemIds.includes(item.id))
        .map((item) => ({ ...item, isOwned: true })),
    }));
  jest.mocked(pointService.getUserPoint).mockResolvedValue({ userId: 1, point: 500 });
});

it('shows shorthand hair colors in the picker without creating a draft', () => {
  useUserStore.setState({ hairColor: '#000' });
  const { result } = setup();
  expect(result.current.pendingHairColor).toBe('#000000');
  expect(result.current.hasChanges).toBe(false);
});

it('separates the try-on from the equipped item', () => {
  const { result } = setup();
  act(() => result.current.selectItem(paidHair));
  expect(result.current.resolveListItem(hair).status).toBe(ItemStatus.EQUIPPED);
  expect(result.current.resolveListItem(paidHair).status).toBe(ItemStatus.NOT_OWNED);
  expect(result.current.previewItems[1]?.id).toBe(2);
  expect(result.current.totalPurchasePrice).toBe(1000);
});

it('keeps a separate owned pant when buying a 500 point shoe', async () => {
  const pant = { ...cloth, id: 20, itemType: { id: 3, name: 'PANT' }, name: 'New_Pant_02' };
  const shoe = {
    ...paidCloth,
    id: 21,
    itemType: { id: 4, name: 'SHOE' },
    name: 'New_Shoe_03',
    point: 500,
  };
  jest.mocked(avatarService.updateEquippedItems).mockImplementationOnce(async ({ itemIds }) => ({
    ...avatar,
    items: [hair, cloth, pant, shoe]
      .filter((item) => itemIds.includes(item.id))
      .map((item) => ({ ...item, isOwned: true })),
  }));
  const { result } = setup();
  act(() => {
    result.current.selectCategory(2);
    result.current.selectItem(pant);
    result.current.selectCategory(3);
    result.current.selectItem(shoe);
  });
  expect(result.current.totalPurchasePrice).toBe(500);
  expect(result.current.previewItems[3]?.id).toBe(20);
  expect(result.current.previewItems[4]?.id).toBe(21);
  await act(async () => result.current.confirmPurchase());
  expect(avatarService.purchaseItems).toHaveBeenCalledWith({ itemIds: [21] }, getSessionSnapshot());
  expect(useUserStore.getState().equippedItems[3]?.id).toBe(20);
  expect(useUserStore.getState().equippedItems[4]?.id).toBe(21);
});

it('selects the shoe tab with shoe progress', async () => {
  jest.mocked(avatarService.getCatalogProgress).mockResolvedValue({
    totalCount: 86,
    ownedCount: 4,
    byItemType: [{ itemType: { id: 4, name: 'SHOE' }, totalCount: 16, ownedCount: 1 }],
  });
  const view = renderWithProviders(<AvatarScreen onClose={jest.fn()} />);
  try {
    fireEvent.press(await screen.findByRole('tab', { name: '신발' }));
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: '신발', selected: true })).toBeTruthy(),
    );
  } finally {
    view.unmount();
  }
});

it('keeps shoes selectable in dressing and the book when progress fails', async () => {
  jest.mocked(avatarService.getCatalogProgress).mockRejectedValue(new Error('offline'));
  renderWithProviders(<AvatarScreen onClose={jest.fn()} />);
  fireEvent.press(screen.getByRole('tab', { name: '신발' }));
  expect(screen.getByRole('tab', { name: '신발', selected: true })).toBeTruthy();
  fireEvent.press(screen.getByLabelText('도감'));
  await screen.findByText('수집 현황을 불러오지 못했어요.');
  fireEvent.press(screen.getByLabelText('필터'));
  fireEvent.press(screen.getByRole('button', { name: '신발' }));
  fireEvent.press(screen.getByRole('button', { name: '적용' }));
  await waitFor(() =>
    expect(jest.mocked(avatarService.getCatalogItems).mock.lastCall?.[0].itemTypeId).toBe(4),
  );
});

it('does not treat a cash or grant-only item as free even at zero points', () => {
  expect(paymentOptions({ ...hair, isFree: false, purchaseMethod: null })).toEqual([]);
  expect(paymentOptions({ ...hair, isFree: false, purchaseMethod: 'CASH' })).toEqual([]);
  expect(paymentOptions({ ...hair, isFree: true, purchaseMethod: null })).toEqual([
    { itemId: hair.id, paymentMethod: null, price: 0 },
  ]);
  expect(
    paymentOptions({ ...paidHair, purchaseMethod: 'PAID_CURRENCY', paidCurrencyPrice: 10 }),
  ).toEqual([{ itemId: paidHair.id, paymentMethod: 'PAID_CURRENCY', price: 10 }]);
});

it('defaults to points even when short and only charges paid currency for a selected item', async () => {
  const balance = jest.spyOn(apiClient, 'get').mockResolvedValue({ data: { balance: 100 } });
  try {
    const { result } = setup();
    act(() => {
      useUserStore.setState({ totalPoint: 1000 });
      result.current.selectItem({
        ...paidHair,
        purchaseMethod: 'POINT_OR_PAID_CURRENCY',
        paidCurrencyPrice: 30,
      });
      result.current.selectCategory(1);
      result.current.selectItem({
        ...paidCloth,
        purchaseMethod: 'POINT_OR_PAID_CURRENCY',
        paidCurrencyPrice: 40,
      });
    });
    act(() => result.current.attemptPurchase());
    await waitFor(() => expect(result.current.paidBalance).toBe(100));
    expect(result.current.totalPurchasePrice).toBe(2000);
    expect(result.current.paidTotal).toBe(0);
    expect(result.current.canConfirmPurchase).toBe(false);
    act(() => result.current.selectPayment(4, true));
    expect(result.current.totalPurchasePrice).toBe(1000);
    expect(result.current.paidTotal).toBe(40);
    await act(async () => result.current.confirmPurchase());
    expect(avatarService.purchaseItems).toHaveBeenCalledWith(
      {
        itemIds: [2, 4],
        items: [
          { itemId: 2, paymentMethod: 'POINT', price: 1000 },
          { itemId: 4, paymentMethod: 'PAID_CURRENCY', price: 40 },
        ],
      },
      getSessionSnapshot(),
    );
  } finally {
    balance.mockRestore();
  }
});

it('purchases selections from both categories', async () => {
  const { result } = setup();
  act(() => {
    result.current.selectItem(paidHair);
    result.current.selectCategory(1);
    result.current.selectItem(paidCloth);
  });
  expect(result.current.totalPurchasePrice).toBe(2000);
  expect(result.current.remainingPoints).toBe(500);
  await act(async () => result.current.confirmPurchase());
  expect(avatarService.purchaseItems).toHaveBeenCalledWith(
    { itemIds: [2, 4] },
    getSessionSnapshot(),
  );
  expect(useUserStore.getState().equippedItems[1]?.id).toBe(2);
  expect(useUserStore.getState().equippedItems[2]?.id).toBe(4);
  expect(result.current.hasChanges).toBe(false);
  expect(result.current.resolveListItem(paidCloth).status).toBe(ItemStatus.EQUIPPED);
});

it('loads the next dressing page on scroll and retains server order', async () => {
  const nextOwnedHair = { ...hair, id: 5, name: 'New_Hair_05' };
  const nextPaidHair = { ...paidHair, id: 6, name: 'New_Hair_06' };
  jest
    .mocked(avatarService.getItems)
    .mockImplementation(async ({ cursor }) =>
      cursor == null
        ? { content: [paidHair, hair], cursor: 2, hasNext: true }
        : { content: [nextOwnedHair, nextPaidHair], cursor: 6, hasNext: false },
    );
  const view = renderWithProviders(<AvatarScreen onClose={jest.fn()} />);
  try {
    await screen.findByLabelText('New_Hair_02, 1,000 P');
    expect(screen.getByRole('tab', { name: '신발' })).toBeTruthy();
    expect(avatarService.getItems).toHaveBeenCalledTimes(1);
    expect(avatarService.getCatalogItems).not.toHaveBeenCalled();
    const grid = () => screen.UNSAFE_getByType(FlatList);
    expect(grid().props.data.map((item: Item) => item.id)).toEqual([2, 1]);
    fireEvent(grid(), 'onEndReached', { distanceFromEnd: 40 });
    expect(avatarService.getItems).toHaveBeenCalledTimes(1);
    fireEvent.scroll(grid(), {
      nativeEvent: {
        contentOffset: { x: 0, y: 50 },
        contentSize: { width: 350, height: 400 },
        layoutMeasurement: { width: 350, height: 350 },
      },
    });
    fireEvent(grid(), 'onEndReached', { distanceFromEnd: 0 });
    await waitFor(() =>
      expect(grid().props.data.map((item: Item) => item.id)).toEqual([2, 1, 5, 6]),
    );
    expect(
      jest.mocked(avatarService.getItems).mock.calls.map(([request]) => request.cursor),
    ).toEqual([null, 2]);
    fireEvent(grid(), 'onEndReached', { distanceFromEnd: 0 });
    expect(avatarService.getItems).toHaveBeenCalledTimes(2);
  } finally {
    view.unmount();
  }
});

it('preserves selections when points are insufficient and restores the original preview on cancel', async () => {
  useUserStore.setState({ totalPoint: 500 });
  const { result } = setup();
  act(() => result.current.selectItem(paidHair));
  act(() => result.current.attemptPurchase());
  expect(result.current.showInsufficientPointsAlert).toBe(true);
  expect(result.current.showPurchaseModal).toBe(false);
  expect(result.current.previewItems[1]?.id).toBe(2);
  expect(avatarService.purchaseItems).not.toHaveBeenCalled();
  act(() => result.current.cancelChanges());
  expect(result.current.previewItems[1]?.id).toBe(1);
  expect(result.current.hasChanges).toBe(false);
  expect(characterService.syncAvatar).toHaveBeenCalledWith([hair, cloth], '#000000', {
    waitForReady: true,
  });
});

it.each([{ userId: 2 }, { id: 2 }, { isMain: false }])(
  'rejects a mismatched outfit and refresh for %j',
  async (mismatch) => {
    const other = { ...avatar, ...mismatch, items: [paidHair, cloth] };
    jest.mocked(avatarService.updateEquippedItems).mockResolvedValueOnce(other);
    jest.mocked(avatarService.getMainAvatar).mockResolvedValueOnce(other);
    const { result } = setup();
    act(() => result.current.selectItem(paidHair));
    await act(async () => result.current.confirmPurchase());
    expect(avatarService.getMainAvatar).toHaveBeenCalledWith(getSessionSnapshot());
    expect(useUserStore.getState().equippedItems[1]?.id).toBe(1);
    expect(result.current.actionError).toBe('오류가 발생했습니다 다시 시도해주세요');
    expect(result.current.shouldShowPurchaseButton).toBe(false);
  },
);

it('keeps a failed dye change available for retry with the shared error message', async () => {
  jest.mocked(avatarService.updateEquippedItems).mockRejectedValue(new Error('equip unavailable'));
  const { result } = setup();
  act(() => result.current.selectHairColor(HAIR_COLORS[1]));
  await act(async () => result.current.confirmChanges());
  expect(result.current.actionError).toBe('오류가 발생했습니다 다시 시도해주세요');
  expect(result.current.pendingHairColor).toBe(HAIR_COLORS[1].hex);
  expect(result.current.shouldShowPurchaseButton).toBe(false);
  expect(avatarService.purchaseItems).not.toHaveBeenCalled();
});

it('accepts only the server replacement for an expired slot and reports it once', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const color = HAIR_COLORS[1];
    const replacement = { ...paidCloth, isOwned: true };
    jest.mocked(avatarService.updateEquippedItems).mockResolvedValueOnce({
      ...avatar,
      hairColor: color.hex,
      items: [hair, replacement],
      expiredItemIds: [cloth.id],
      replacements: [
        {
          expiredItemId: cloth.id,
          itemTypeId: 2,
          replacementItemId: replacement.id,
          expiredNames: { ko: '화이트 티셔츠' },
          replacementNames: { ko: '체리 티셔츠' },
        },
      ],
    });
    const { result } = setup();
    act(() => result.current.selectHairColor(color));
    await act(async () => result.current.confirmChanges());
    expect(result.current.actionError).toBeNull();
    expect(result.current.previewItems).toEqual({ 1: hair, 2: replacement });
    expect(result.current.hasChanges).toBe(false);
    expect(avatarService.purchaseItems).not.toHaveBeenCalled();
    expect(avatarService.getMainAvatar).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(
      expect.stringContaining('만료'),
      '화이트 티셔츠의 사용 기간이 만료되어 체리 티셔츠를 자동으로 장착했어요.',
    );
  } finally {
    alert.mockRestore();
  }
});

it('saves a dye change without repurchasing an expired shirt', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const color = HAIR_COLORS[1];
    const saved = { ...avatar, hairColor: color.hex, items: [hair], expiredItemIds: [cloth.id] };
    jest.mocked(avatarService.updateEquippedItems).mockResolvedValueOnce(saved);
    const { result } = setup();
    act(() => result.current.selectHairColor(color));
    await act(async () => result.current.confirmChanges());
    expect(useUserStore.getState().hairColor).toBe(color.hex);
    expect(result.current.previewItems).toEqual({ 1: hair });
    expect(result.current.hasChanges).toBe(false);
    expect(avatarService.purchaseItems).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
  } finally {
    alert.mockRestore();
  }
});

it('notifies about the expired slot and keeps the rest after purchasing', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const saved = {
      ...avatar,
      items: [{ ...paidHair, isOwned: true }],
      expiredItemIds: [cloth.id],
    };
    jest.mocked(avatarService.updateEquippedItems).mockResolvedValueOnce(saved);
    const { result } = setup();
    act(() => result.current.selectItem(paidHair));
    await act(async () => result.current.confirmPurchase());
    expect(useUserStore.getState().equippedItems).toEqual({ 1: saved.items[0] });
    expect(result.current.hasChanges).toBe(false);
    expect(result.current.actionError).toBeNull();
    expect(alert).toHaveBeenCalledWith(
      expect.stringContaining('만료'),
      expect.stringContaining('상의'),
    );
    expect(avatarService.getMainAvatar).not.toHaveBeenCalled();
  } finally {
    alert.mockRestore();
  }
});

it('rechecks a stale outfit without repurchasing or showing unsaved equipment', async () => {
  jest.mocked(avatarService.updateEquippedItems).mockResolvedValueOnce(avatar);
  jest
    .mocked(avatarService.getMainAvatar)
    .mockResolvedValueOnce({ ...avatar, hairColor: '#FFFFFF' });
  const { result } = setup();
  act(() => result.current.selectItem(paidHair));
  await act(async () => result.current.confirmPurchase());
  expect(useUserStore.getState().equippedItems[1]?.id).toBe(1);
  expect(useUserStore.getState().hairColor).toBe('#FFFFFF');
  expect(result.current.shouldShowPurchaseButton).toBe(false);
  expect(result.current.actionError).toBe('오류가 발생했습니다 다시 시도해주세요');
  await act(async () => result.current.confirmChanges());
  expect(avatarService.purchaseItems).toHaveBeenCalledTimes(1);
  expect(useUserStore.getState().equippedItems[1]?.id).toBe(2);
});

it('retries only equipping after a successful purchase and an equip failure', async () => {
  jest.mocked(avatarService.updateEquippedItems).mockRejectedValue(new Error('equip unavailable'));
  const { result } = setup();
  act(() => result.current.selectItem(paidHair));
  await act(async () => result.current.confirmPurchase());
  expect(result.current.shouldShowPurchaseButton).toBe(false);
  expect(result.current.showPurchaseModal).toBe(false);
  expect(result.current.actionError).toBe('오류가 발생했습니다 다시 시도해주세요');
  expect(useUserStore.getState().equippedItems[1]?.id).toBe(1);
  jest
    .mocked(avatarService.updateEquippedItems)
    .mockResolvedValue({ ...avatar, items: [paidHair, cloth] });
  await act(async () => result.current.confirmChanges());
  expect(avatarService.purchaseItems).toHaveBeenCalledTimes(1);
  expect(result.current.hasChanges).toBe(false);
  expect(result.current.actionError).toBeNull();
});

it('blocks duplicate confirmation while the purchase is in flight', async () => {
  let completePurchase!: () => void;
  jest.mocked(avatarService.purchaseItems).mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        completePurchase = resolve;
      }),
  );
  const { result } = setup();
  act(() => result.current.selectItem(paidHair));
  let first!: Promise<void>;
  act(() => {
    first = result.current.confirmPurchase();
  });
  await waitFor(() => expect(avatarService.purchaseItems).toHaveBeenCalledTimes(1));
  await act(async () => result.current.confirmPurchase());
  expect(avatarService.purchaseItems).toHaveBeenCalledTimes(1);
  await act(async () => {
    completePurchase();
    await first;
  });
});

it('does not reconcile a declined purchase as a lost response', async () => {
  const { result } = setup();
  jest.mocked(avatarService.purchaseItems).mockRejectedValueOnce({
    isAxiosError: true,
    response: { status: 400 },
  });
  act(() => result.current.selectItem(paidHair));
  await act(async () => result.current.confirmPurchase());
  expect(avatarService.getItems).not.toHaveBeenCalledWith(
    expect.objectContaining({ ownership: 'OWNED' }),
    expect.anything(),
  );
  expect(avatarService.updateEquippedItems).not.toHaveBeenCalled();
  expect(result.current.actionError).toBe('오류가 발생했습니다 다시 시도해주세요');
});

it('confirms ownership beyond the first page after a lost response without a second purchase', async () => {
  const { result } = setup();
  jest.mocked(avatarService.purchaseItems).mockRejectedValueOnce(new Error('response unavailable'));
  jest.mocked(avatarService.getItems).mockImplementation(async ({ cursor, ownership }) => {
    if (ownership !== 'OWNED') return { content: [], cursor: null, hasNext: false };
    return cursor == null
      ? { content: [hair], cursor: 1, hasNext: true }
      : { content: [{ ...paidHair, isOwned: true }], cursor: null, hasNext: false };
  });
  jest.mocked(pointService.getUserPoint).mockResolvedValue({ userId: 1, point: 1500 });
  act(() => result.current.selectItem(paidHair));
  await act(async () => result.current.confirmPurchase());
  expect(avatarService.purchaseItems).toHaveBeenCalledTimes(1);
  expect(avatarService.updateEquippedItems).toHaveBeenCalledTimes(1);
  expect(useUserStore.getState().totalPoint).toBe(1500);
  expect(result.current.actionError).toBeNull();
  act(() => result.current.selectItem(paidHair));
  expect(result.current.itemsToPurchase).toEqual([]);
});

it('invalidates a previously viewed point history on purchase', async () => {
  const { result, client } = setup();
  const key = queryKeys.point.infiniteHistory({ size: 20 });
  client.setQueryData(key, { pages: [{ content: [] }], pageParams: [null] });
  act(() => result.current.selectItem(paidHair));
  await act(async () => result.current.confirmPurchase());
  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
});

it('does not automatically repeat a failed purchase or equip unpurchased items', async () => {
  jest.mocked(pointService.getUserPoint).mockResolvedValueOnce({ userId: 1, point: 2500 });
  jest.mocked(avatarService.purchaseItems).mockRejectedValue(new Error('response unavailable'));
  const { result } = setup();
  act(() => result.current.selectItem(paidHair));
  await act(async () => result.current.confirmPurchase());
  expect(avatarService.purchaseItems).toHaveBeenCalledTimes(1);
  expect(avatarService.updateEquippedItems).not.toHaveBeenCalled();
  expect(pointService.getUserPoint).toHaveBeenCalledTimes(1);
  expect(result.current.actionError).toBe('오류가 발생했습니다 다시 시도해주세요');
  expect(result.current.previewItems[1]?.id).toBe(2);
  expect(useUserStore.getState().totalPoint).toBe(2500);
});

it('allows spending the exact balance and excludes an item replaced by an owned selection', async () => {
  useUserStore.setState({ totalPoint: 1000 });
  const { result } = setup();
  act(() => {
    result.current.selectItem(paidHair);
    result.current.selectItem(paidCloth);
  });
  act(() => result.current.selectItem(cloth));
  expect(result.current.itemsToPurchase.map((item) => item.id)).toEqual([2]);
  act(() => result.current.attemptPurchase());
  expect(result.current.remainingPoints).toBe(0);
  expect(result.current.showPurchaseModal).toBe(true);
  expect(result.current.showInsufficientPointsAlert).toBe(false);
});

it('disables only the paid option for a negative wallet and never silently switches currency', async () => {
  const balance = jest.spyOn(apiClient, 'get').mockResolvedValue({ data: { balance: -70 } });
  jest.mocked(avatarService.getItems).mockResolvedValue({
    content: [{ ...paidHair, purchaseMethod: 'POINT_OR_PAID_CURRENCY', paidCurrencyPrice: 25 }],
    cursor: null,
    hasNext: false,
  });
  const view = renderWithProviders(<AvatarScreen onClose={jest.fn()} />);
  try {
    fireEvent.press(await screen.findByLabelText('New_Hair_02, 1,000 P / 빕 25개'));
    fireEvent.press(screen.getByText('구매 후 적용'));
    const modal = within(getVisibleModal());
    const point = modal.getByRole('radio', { name: 'New_Hair_02, 1,000 P' });
    expect(point).toBeChecked();
    fireEvent.press(modal.getByRole('radio', { name: 'New_Hair_02, 빕 25개' }));
    await modal.findByText('빕 95개가 부족해요');
    expect(modal.getByRole('button', { name: '구매 후 적용' })).toBeDisabled();
    expect(avatarService.purchaseItems).not.toHaveBeenCalled();
    fireEvent.press(point);
    fireEvent.press(modal.getByRole('button', { name: '구매 후 적용' }));
    await waitFor(() =>
      expect(avatarService.purchaseItems).toHaveBeenCalledWith(
        {
          itemIds: [2],
          items: [{ itemId: 2, paymentMethod: 'POINT', price: 1000 }],
        },
        getSessionSnapshot(),
      ),
    );
  } finally {
    view.unmount();
    balance.mockRestore();
  }
});

function getVisibleModal() {
  const visible = screen.UNSAFE_getAllByType(Modal).filter((modal) => modal.props.visible);
  expect(visible).toHaveLength(1);
  return visible[0]!;
}

it.each([
  ['업데이트하기', () => useForceUpdateStore.getState().setUpdateRequired('2.0.1', null)],
  ['다시 시도', () => useForceUpdateStore.getState().setError(new Error('offline'))],
] as const)(
  'waits for the iOS purchase dialog to dismiss before showing %s',
  async (label, block) => {
    useForceUpdateStore.getState().reset();
    jest.mocked(avatarService.purchaseItems).mockImplementationOnce(async () => {
      block();
      throw new AvatarVersionBlockedError();
    });
    const view = renderWithProviders(
      <ForceUpdateProvider checkOnLaunch={false} checkOnForeground={false}>
        <AvatarScreen onClose={jest.fn()} />
      </ForceUpdateProvider>,
    );
    try {
      fireEvent.press(await screen.findByRole('button', { name: 'New_Hair_02, 1,000 P' }));
      fireEvent.press(screen.getByText('구매 후 적용'));
      const purchaseDialog = getVisibleModal();
      fireEvent.press(within(purchaseDialog).getByText('구매 후 적용'));
      await waitFor(() => expect(screen.queryByText('구매 확인')).toBeNull());
      expect(screen.queryByText(label)).toBeNull();
      act(() => purchaseDialog.props.onDismiss());
      expect(screen.getByText(label)).toBeTruthy();
      expect(avatarService.purchaseItems).toHaveBeenCalledTimes(1);
      expect(avatarService.updateEquippedItems).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      useForceUpdateStore.getState().reset();
    }
  },
);

it('retries only the version check after a foreground error closes the purchase dialog', async () => {
  const store = useForceUpdateStore.getState();
  store.reset();
  const check = jest.spyOn(forceUpdateApi, 'checkVersionFromServer').mockResolvedValue({
    forceUpdate: false,
    minimumVersion: null,
    message: null,
  });
  const view = renderWithProviders(
    <ForceUpdateProvider checkOnLaunch={false} checkOnForeground={false}>
      <AvatarScreen onClose={jest.fn()} />
    </ForceUpdateProvider>,
  );
  try {
    fireEvent.press(await screen.findByRole('button', { name: 'New_Hair_02, 1,000 P' }));
    fireEvent.press(screen.getByText('구매 후 적용'));
    const purchaseDialog = getVisibleModal();
    act(() => {
      store.setChecking('foreground');
      store.setError(new Error('offline'));
    });
    expect(screen.queryByText('구매 확인')).toBeNull();
    expect(screen.queryByText('다시 시도')).toBeNull();
    act(() => purchaseDialog.props.onDismiss());
    fireEvent.press(screen.getByText('다시 시도'));
    await waitFor(() => expect(screen.queryByText('버전을 확인하고 있습니다...')).toBeNull());
    expect(check).toHaveBeenCalledTimes(1);
    expect(avatarService.purchaseItems).not.toHaveBeenCalled();
    expect(screen.getByText('구매 후 적용')).toBeTruthy();
  } finally {
    view.unmount();
    check.mockRestore();
    store.reset();
  }
});

it('keeps multi-part selections visible and opens their categories from the fixed summary before purchase', async () => {
  jest.useFakeTimers();
  const view = renderWithProviders(<AvatarScreen onClose={jest.fn()} />);
  try {
    await act(async () => {
      await jest.runOnlyPendingTimersAsync();
    });
    expect(screen.getByText('착용 중')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: '전체' })).toBeNull();
    expect(screen.queryByRole('tab', { name: '보유' })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'New_Hair_02, 1,000 P' }));
    fireEvent.press(screen.getByText('상의'));
    await act(async () => {
      await jest.runOnlyPendingTimersAsync();
    });
    fireEvent.press(screen.getByRole('button', { name: 'New_Cloth_02, 1,000 P' }));
    expect(screen.getByText('선택 2개')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: '선택한 헤어 수정' }));
    await act(async () => {
      await jest.runOnlyPendingTimersAsync();
    });
    expect(
      screen.getByRole('button', { name: 'New_Hair_02, 1,000 P', selected: true }),
    ).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: '선택한 상의 수정' }));
    await act(async () => {
      await jest.runOnlyPendingTimersAsync();
    });
    expect(
      screen.getByRole('button', { name: 'New_Cloth_02, 1,000 P', selected: true }),
    ).toBeTruthy();
    expect(screen.getByText('2,000 P')).toBeTruthy();
    fireEvent.press(screen.getByText('구매 후 적용'));
    const modal = within(getVisibleModal());
    expect(modal.getAllByLabelText('1,000 P')).toHaveLength(2);
    expect(modal.UNSAFE_getAllByType(Icon).map((icon) => icon.props.name)).toEqual([
      'point',
      'point',
    ]);
    expect(screen.getByText('-2,000 P')).toBeTruthy();
    expect(screen.getByText('500 P')).toBeTruthy();
    expect(avatarService.purchaseItems).not.toHaveBeenCalled();
  } finally {
    view.unmount();
    jest.useRealTimers();
  }
});

it('closes immediately when the avatar has no pending changes', async () => {
  const onClose = jest.fn();
  renderWithProviders(<AvatarScreen onClose={onClose} />);
  fireEvent.press(await screen.findByRole('button', { name: '이전 화면으로' }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('변경사항을 버릴까요?')).toBeNull();
});

it('waits for the iOS discard prompt to close before showing a required update', async () => {
  const store = useForceUpdateStore.getState();
  store.reset();
  const onClose = jest.fn();
  const view = renderWithProviders(
    <ForceUpdateProvider checkOnLaunch={false} checkOnForeground={false}>
      <AvatarScreen onClose={onClose} />
    </ForceUpdateProvider>,
  );
  try {
    fireEvent.press(await screen.findByRole('button', { name: 'New_Hair_02, 1,000 P' }));
    fireEvent.press(screen.getByRole('button', { name: '이전 화면으로' }));
    const dialog = getVisibleModal();
    act(() => {
      store.setChecking('foreground');
      store.setUpdateRequired('2.0.1', null);
    });
    expect(screen.queryByText('버리기')).toBeNull();
    expect(screen.queryByText('업데이트하기')).toBeNull();
    act(() => dialog.props.onDismiss());
    expect(screen.getByText('업데이트하기')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  } finally {
    view.unmount();
    store.reset();
  }
});

it('keeps the draft when the system closes the discard prompt', async () => {
  const onClose = jest.fn();
  renderWithProviders(<AvatarScreen onClose={onClose} />);
  fireEvent.press(await screen.findByRole('button', { name: 'New_Hair_02, 1,000 P' }));
  fireEvent.press(screen.getByRole('button', { name: '이전 화면으로' }));
  fireEvent(getVisibleModal(), 'requestClose');
  expect(screen.queryByText('변경사항을 버릴까요?')).toBeNull();
  expect(screen.getByRole('button', { name: 'New_Hair_02, 1,000 P', selected: true })).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
});

it('keeps an unapplied selection until the user confirms discarding it', async () => {
  const onClose = jest.fn();
  const view = renderWithProviders(<AvatarScreen onClose={onClose} />);
  try {
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'New_Hair_02, 1,000 P' })).toBeTruthy(),
    );
    fireEvent.press(screen.getByRole('button', { name: 'New_Hair_02, 1,000 P' }));
    fireEvent.press(screen.getByRole('button', { name: '이전 화면으로' }));
    expect(screen.getByText('변경사항을 버릴까요?')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: '계속 꾸미기' }));
    expect(screen.queryByText('변경사항을 버릴까요?')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'New_Hair_02, 1,000 P', selected: true }),
    ).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: '이전 화면으로' }));
    fireEvent.press(screen.getByRole('button', { name: '버리기' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(avatarService.purchaseItems).not.toHaveBeenCalled();
    expect(avatarService.updateEquippedItems).not.toHaveBeenCalled();
    expect(characterService.syncAvatar).toHaveBeenCalledWith([hair, cloth], '#000000', {
      waitForReady: true,
    });
  } finally {
    view.unmount();
  }
});

it('pages the book independently and keeps progress and pending changes', async () => {
  jest.mocked(avatarService.getCatalogItems).mockImplementation(async ({ cursor, itemTypeId }) =>
    itemTypeId === 2
      ? { content: [cloth], cursor: 3, hasNext: false }
      : cursor == null
        ? { content: [hair], cursor: 1, hasNext: true }
        : {
            content: [{ ...paidHair, displayName: '양갈래 만두머리', catalogNumber: 'HR2' }],
            cursor: 2,
            hasNext: false,
          },
  );
  const view = renderWithProviders(<AvatarScreen onClose={jest.fn()} />);
  try {
    fireEvent.press(await screen.findByLabelText('New_Hair_02, 1,000 P'));
    fireEvent.press(screen.getByLabelText('도감'));
    expect(await screen.findByText('18 / 56개 수집')).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByText('헤어 10 / 32개 수집')).toBeNull();
    expect(
      jest.mocked(avatarService.getCatalogItems).mock.lastCall?.[0].itemTypeId,
    ).toBeUndefined();
    expect(screen.queryByLabelText('양갈래 만두머리, 미획득')).toBeNull();
    expect(avatarService.getCatalogItems).toHaveBeenCalledTimes(1);
    await screen.findByLabelText('Normal_Hair9, 보유');
    const grids = screen.UNSAFE_getAllByType(FlatList);
    fireEvent(grids[grids.length - 1]!, 'onEndReached', { distanceFromEnd: 0 });
    expect(avatarService.getCatalogItems).toHaveBeenCalledTimes(1);
    fireEvent.press(await screen.findByRole('button', { name: '더 보기' }));
    expect(await screen.findByLabelText('양갈래 만두머리, 미획득')).toBeTruthy();
    expect(screen.getByText('18 / 56개 수집')).toBeTruthy();
    expect(avatarService.getCatalogProgress).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('획득 종료')).toBeNull();
    expect(screen.queryByText('미획득')).toBeNull();
    expect(screen.queryByText('HR2')).toBeNull();
    fireEvent.press(screen.getByLabelText('4열로 보기'));
    expect(screen.getByLabelText('5열로 보기')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('필터'));
    expect(screen.getByRole('button', { name: '모든 종류', selected: true })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: '상의' }));
    fireEvent.press(screen.getByRole('button', { name: '적용' }));
    expect(screen.getByText('상의 5 / 12개 수집')).toBeTruthy();
    await waitFor(() =>
      expect(jest.mocked(avatarService.getCatalogItems).mock.lastCall?.[0]).toEqual(
        expect.objectContaining({ itemTypeId: 2, cursor: null }),
      ),
    );
    expect(avatarService.getItems).toHaveBeenCalledTimes(1);
    expect(avatarService.getCatalogProgress).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByLabelText('이전 화면으로'));
    expect(
      screen.getByRole('button', { name: 'New_Hair_02, 1,000 P', selected: true }),
    ).toBeTruthy();
  } finally {
    view.unmount();
  }
});

it('applies only the last selected grade and preserves a selection outside the filtered list', async () => {
  jest.mocked(avatarService.getItems).mockImplementation(async ({ tier }) => ({
    content: tier ? [hair] : [hair, { ...paidHair, collection: '봄', setName: '벚꽃' }],
    cursor: tier ? 1 : 2,
    hasNext: false,
  }));
  const view = renderWithProviders(<AvatarScreen onClose={jest.fn()} />);
  try {
    fireEvent.press(await screen.findByLabelText('New_Hair_02, 1,000 P'));
    expect(screen.queryByRole('tab', { name: '세트' })).toBeNull();
    fireEvent.press(screen.getByLabelText('필터'));
    expect(screen.queryByText('종류')).toBeNull();
    expect(screen.queryByText('컬렉션')).toBeNull();
    expect(screen.queryByText('세트')).toBeNull();
    for (const label of ['미보유', '영웅', '희귀', '적용'])
      fireEvent.press(screen.getByText(label));
    await waitFor(() => {
      const request = jest.mocked(avatarService.getItems).mock.lastCall?.[0];
      expect(request).toEqual(
        expect.objectContaining({ tier: 'RARE', ownership: 'UNOWNED', cursor: null }),
      );
      expect(screen.queryByLabelText('New_Hair_02, 1,000 P')).toBeNull();
    });
    expect(screen.getByText('1,000 P')).toBeTruthy();
    fireEvent.press(screen.getByText('구매 후 적용'));
    expect(screen.getByText('-1,000 P')).toBeTruthy();
    expect(avatarService.purchaseItems).not.toHaveBeenCalled();
  } finally {
    view.unmount();
  }
});

it('keeps the two sort states independent and restores book controls when reopened', async () => {
  const view = renderWithProviders(<AvatarScreen onClose={jest.fn()} />);
  try {
    await screen.findByLabelText('New_Hair_02, 1,000 P');
    fireEvent.press(screen.getByLabelText('정렬'));
    expect(screen.getByRole('radio', { name: '기본' })).toBeTruthy();
    expect(screen.getByText('등급순')).toBeTruthy();
    expect(screen.queryByText('최신 출시순')).toBeNull();
    fireEvent.press(screen.getByText('가격순'));
    fireEvent.press(screen.getByText('내림차순'));
    fireEvent.press(screen.getByText('적용'));
    await waitFor(() =>
      expect(jest.mocked(avatarService.getItems).mock.lastCall?.[0]).toEqual(
        expect.objectContaining({ sort: 'PRICE', direction: 'DESC', cursor: null }),
      ),
    );

    fireEvent.press(screen.getByLabelText('도감'));
    await screen.findByText('18 / 56개 수집');
    expect(jest.mocked(avatarService.getCatalogItems).mock.lastCall?.[0]).toEqual(
      expect.objectContaining({ sort: 'DEFAULT', direction: 'ASC', cursor: null }),
    );
    fireEvent.press(screen.getByLabelText('정렬'));
    fireEvent.press(screen.getByText('가격순'));
    fireEvent.press(screen.getByText('적용'));
    await waitFor(() =>
      expect(jest.mocked(avatarService.getCatalogItems).mock.lastCall?.[0]).toEqual(
        expect.objectContaining({ sort: 'PRICE', direction: 'ASC', cursor: null }),
      ),
    );
    expect(screen.getByText('18 / 56개 수집')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('이전 화면으로'));
    expect(screen.getByLabelText('정렬')).toHaveAccessibilityValue({ text: '가격순 내림차순' });

    fireEvent.press(screen.getByLabelText('도감'));
    fireEvent.press(screen.getByLabelText('필터'));
    fireEvent.press(screen.getByRole('button', { name: '상의' }));
    fireEvent.press(screen.getByRole('button', { name: '미보유' }));
    fireEvent.press(screen.getByRole('button', { name: '희귀' }));
    fireEvent.press(screen.getByRole('button', { name: '적용' }));
    await waitFor(() =>
      expect(jest.mocked(avatarService.getCatalogItems).mock.lastCall?.[0]).toEqual(
        expect.objectContaining({
          itemTypeId: 2,
          sort: 'PRICE',
          direction: 'ASC',
          ownership: 'UNOWNED',
          tier: 'RARE',
        }),
      ),
    );
    fireEvent.press(screen.getByLabelText('이전 화면으로'));
    fireEvent.press(screen.getByLabelText('도감'));
    expect(screen.getByText('필터 3')).toBeTruthy();
    expect(screen.getByLabelText('정렬')).toHaveAccessibilityValue({ text: '가격순 오름차순' });
    fireEvent.press(screen.getByLabelText('필터'));
    expect(screen.getByRole('button', { name: '상의', selected: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: '미보유', selected: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: '희귀', selected: true })).toBeTruthy();
    fireEvent.press(screen.getByText('초기화'));
    fireEvent.press(screen.getAllByLabelText('닫기')[0]!);
    expect(screen.getByText('필터 3')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('필터'));
    fireEvent.press(screen.getByText('초기화'));
    fireEvent.press(screen.getByRole('button', { name: '적용' }));
    await waitFor(() => {
      const request = jest.mocked(avatarService.getCatalogItems).mock.lastCall?.[0];
      expect(request).toMatchObject({ ownership: 'ALL', sort: 'PRICE', cursor: null });
      expect(request?.itemTypeId).toBeUndefined();
      expect(request?.tier).toBeUndefined();
    });
  } finally {
    view.unmount();
  }
});

describe('development avatar background catalog', () => {
  const environment = process.env.EXPO_PUBLIC_ENV;
  const backgrounds = runningBackgrounds.map(({ name, itemName }, index): Item => ({
    ...hair,
    itemType: { id: 5, name: 'BACKGROUND' },
    name: itemName,
    displayName: name,
    id: 100 + index,
    isOwned: itemName === 'golden-han',
    purchaseMethod: itemName === 'han-night' ? 'CASH' : 'PAID_CURRENCY',
    paidCurrencyPrice: itemName === 'han-night' ? null : 30,
  }));
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_ENV = 'develop';
    useAppStore.getState().setAuthenticatedNavigationSession(getSessionSnapshot());
    jest.spyOn(apiClient, 'get').mockResolvedValue({ data: { balance: 10 } });
    jest
      .mocked(avatarService.getCatalogItems)
      .mockResolvedValue({ content: backgrounds, cursor: null, hasNext: false });
    jest.mocked(avatarService.getItems).mockResolvedValue({
      content: [{ ...paidHair, purchaseMethod: 'POINT_OR_PAID_CURRENCY', paidCurrencyPrice: 25 }],
      cursor: null,
      hasNext: false,
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    useUserStore.setState({ runningBackground: null });
    useAppStore.getState().setAuthenticatedNavigationSession(null);
    process.env.EXPO_PUBLIC_ENV = environment;
  });

  it('previews all eight scenes and saves an owned background or resets it without equipping an item', async () => {
    renderWithProviders(<AvatarScreen onClose={jest.fn()} />);
    fireEvent.press(screen.getByText('배경'));
    await screen.findByLabelText('황금빛 한강, 보유');
    for (const bg of runningBackgrounds) expect(screen.getByText(bg.name)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('황금빛 한강, 보유'));
    expect(useUserStore.getState().runningBackground).toBeNull();
    fireEvent.press(screen.getByText('되돌리기'));
    expect(screen.getByText('기본 한강')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('황금빛 한강, 보유'));
    fireEvent.press(screen.getByText('적용'));
    await waitFor(() =>
      expect(useUserStore.getState().runningBackground).toEqual({ userId: 1, itemId: 100 }),
    );
    fireEvent.press(screen.getByText('기본 한강 보기'));
    fireEvent.press(screen.getByText('적용'));
    await waitFor(() => expect(useUserStore.getState().runningBackground).toBeNull());
    expect(avatarService.purchaseItems).not.toHaveBeenCalled();
    expect(avatarService.updateEquippedItems).not.toHaveBeenCalled();
  });

  it('keeps the outfit, background and chosen currency on charge cancellation and wallet refresh', async () => {
    const view = renderWithProviders(<AvatarScreen onClose={jest.fn()} />);
    fireEvent.press(await screen.findByLabelText('New_Hair_02, 1,000 P / 빕 25개'));
    fireEvent.press(screen.getByText('배경'));
    fireEvent.press(await screen.findByLabelText('벚꽃 산책로, 빕 30개'));
    fireEvent.press(screen.getByText('구매 후 적용'));
    const paid = { name: 'New_Hair_02, 빕 25개' };
    const modal = within(getVisibleModal());
    expect(modal.getByRole('radio', { name: 'New_Hair_02, 1,000 P' })).toBeChecked();
    fireEvent.press(modal.getByRole('radio', paid));
    fireEvent.press(await modal.findByText('빕 충전하기'));
    fireEvent.press(await within(getVisibleModal()).findByText('취소'));
    expect(within(getVisibleModal()).getByRole('radio', paid)).toBeChecked();
    fireEvent.press(within(getVisibleModal()).getByText('빕 충전하기'));
    act(() => {
      view.queryClient.setQueryData(paidCurrencyKey(getSessionSnapshot()), 60);
    });
    await waitFor(() => expect(within(getVisibleModal()).getByRole('radio', paid)).toBeChecked());
    expect(avatarService.purchaseItems).not.toHaveBeenCalled();
    fireEvent.press(within(getVisibleModal()).getByText('구매 후 적용'));
    await waitFor(() =>
      expect(avatarService.updateEquippedItems).toHaveBeenCalledWith(
        expect.objectContaining({ itemIds: [2, 3] }),
        getSessionSnapshot(),
      ),
    );
    expect(avatarService.purchaseItems).toHaveBeenCalledWith(
      {
        itemTypeId: 5,
        itemIds: [2, 103],
        items: [
          { itemId: 2, paymentMethod: 'PAID_CURRENCY', price: 25 },
          { itemId: 103, paymentMethod: 'PAID_CURRENCY', price: 30 },
        ],
      },
      getSessionSnapshot(),
    );
    expect(useUserStore.getState().runningBackground).toEqual({ userId: 1, itemId: 103 });
  });

  it('keeps purchases disabled after a failed balance refresh and retries without spending', async () => {
    const view = renderWithProviders(<AvatarScreen onClose={jest.fn()} />);
    fireEvent.press(screen.getByText('배경'));
    fireEvent.press(await screen.findByLabelText('벚꽃 산책로, 빕 30개'));
    fireEvent.press(screen.getByText('구매 후 적용'));
    fireEvent.press(await within(getVisibleModal()).findByText('빕 충전하기'));
    jest.mocked(apiClient.get).mockRejectedValueOnce(new Error('wallet offline'));
    await act(async () => {
      await view.queryClient.invalidateQueries({ queryKey: paidCurrencyKey(getSessionSnapshot()) });
    });
    fireEvent.press(within(getVisibleModal()).getByText('취소'));
    const modal = within(getVisibleModal());
    expect(await modal.findByRole('button', { name: '구매 후 적용' })).toBeDisabled();
    jest.mocked(apiClient.get).mockResolvedValue({ data: { balance: 40 } });
    fireEvent.press(modal.getByText('빕 잔액 다시 조회'));
    await waitFor(() => expect(modal.getByRole('button', { name: '구매 후 적용' })).toBeEnabled());
    expect(avatarService.purchaseItems).not.toHaveBeenCalled();
  });

  it('reconciles a lost mixed purchase response using both catalogs without repeating the payment', async () => {
    jest.mocked(apiClient.get).mockResolvedValue({ data: { balance: 60 } });
    jest.mocked(avatarService.purchaseItems).mockRejectedValueOnce(new Error('network'));
    const { result } = setup();
    await waitFor(() => expect(result.current.catalog.backgrounds).toHaveLength(8));
    act(() => {
      result.current.selectItem(paidHair);
      result.current.selectBackground(103);
    });
    jest.mocked(avatarService.getCatalogItems).mockResolvedValue({
      content: [{ ...backgrounds[3]!, isOwned: true }],
      cursor: null,
      hasNext: false,
    });
    jest.mocked(avatarService.getItems).mockResolvedValue({
      content: [{ ...paidHair, isOwned: true }],
      cursor: null,
      hasNext: false,
    });
    await act(async () => result.current.confirmPurchase());
    expect(avatarService.purchaseItems).toHaveBeenCalledTimes(1);
    expect(avatarService.updateEquippedItems).toHaveBeenCalledWith(
      expect.objectContaining({ itemIds: [2, 3] }),
      getSessionSnapshot(),
    );
    expect(useUserStore.getState().runningBackground).toEqual({ userId: 1, itemId: 103 });
  });

  it('checks out only the cash scene, leaving clothing and the saved background unchanged', async () => {
    const night = {
      storeSku: 'night',
      productCode: 'BACKGROUND_HAN_NIGHT',
      name: '한강 야경',
      itemIds: [106],
    };
    const billing = {
      products: [{ ...night, platform: 'APP_STORE' as const }],
      purchaseStates: new Map(),
      ownedProductCodes: [],
      isSyncing: false,
      restore: jest.fn(),
      offers: jest.fn().mockResolvedValue([{ ...night, currency: 'KRW', displayPrice: '₩3,000' }]),
      purchase: jest.fn().mockResolvedValue(undefined),
    };
    renderWithProviders(
      <BillingContext.Provider
        value={{ billing, connecting: false, ownedProductCodes: [], reconnect: jest.fn() }}
      >
        <AvatarScreen onClose={jest.fn()} />
      </BillingContext.Provider>,
    );
    fireEvent.press(await screen.findByLabelText('New_Hair_02, 1,000 P / 빕 25개'));
    fireEvent.press(screen.getByText('배경'));
    fireEvent.press(await screen.findByLabelText('한강 야경, ₩3,000'));
    fireEvent.press(screen.getByText('배경만 구매 · ₩3,000'));
    expect(billing.purchase).not.toHaveBeenCalled();
    fireEvent.press(within(getVisibleModal()).getByText('₩3,000에 구매하기'));
    expect(billing.purchase).toHaveBeenCalledWith(
      'night',
      expect.objectContaining({ itemIds: [106] }),
    );
    expect(avatarService.purchaseItems).not.toHaveBeenCalled();
    expect(avatarService.updateEquippedItems).not.toHaveBeenCalled();
    expect(useUserStore.getState().runningBackground).toBeNull();
    fireEvent.press(screen.getByText('기본 한강 보기'));
    expect(screen.getByText('구매 후 적용')).toBeTruthy();
  });
});
