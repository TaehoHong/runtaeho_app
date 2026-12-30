import React, { type PropsWithChildren } from 'react';
import { Alert, AppState } from 'react-native';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
  type InfiniteData,
} from '@tanstack/react-query';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { apiClient } from '~/services/api/client';
import { getSessionSnapshot, useAuthStore } from '~/features/auth/stores/authStore';
import { checkVersionFromServer, getAppVersion } from '~/features/forceUpdate/api/forceUpdateApi';
import { getCurrentPlatform } from '~/features/forceUpdate/constants';
import { useForceUpdateStore } from '~/features/forceUpdate/stores/forceUpdateStore';
import { ForceUpdateStatus } from '~/features/forceUpdate/models/ForceUpdateState';
import { i18n } from '~/i18n';
import { useUserStore } from '~/stores/user/userStore';
import { createUser } from '~/features/user/models/User';
import { SessionSupersededError } from '~/utils/storage/errors';
import { API_ENDPOINTS } from '~/services/api/config';
import type { CursorResult } from '~/shared/utils/dto/CursorResult';
import { useAvatarExpiry } from '../hooks/useAvatarExpiry';
import { useAvatarViewModel } from '../hooks/useAvatarViewModel';
import {
  avatarQueryKeys,
  useAvatarCatalogProgress,
  useAvatarItems,
  useUpdateEquippedItems,
  usePurchaseAndEquipItems,
  usePurchaseItems,
} from '../queries/avatarQueries';
import { avatarService } from '../api/avatarApi';
import type { Item } from '../models';
import { HAIR_COLORS } from '../models/avatarConstants';

jest.mock('~/features/character/session/services/CharacterService', () => ({
  characterService: { syncAvatar: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('~/services/TokenRefreshInterceptor', () => ({
  tokenRefreshInterceptor: {
    validateAndRefreshIfNeeded: jest.fn().mockResolvedValue(undefined),
    handleResponseError: (error: unknown) => Promise.reject(error),
  },
}));

jest.mock('~/features/forceUpdate/api/forceUpdateApi', () => ({
  checkVersionFromServer: jest.fn(),
  getAppVersion: () => '1.17.0',
}));
const checkVersion = jest.mocked(checkVersionFromServer);
const allowed = { forceUpdate: false, minimumVersion: null, message: null };
const outdated = { forceUpdate: true, minimumVersion: '2.0.0', message: '업데이트 필요' };

const hair: Item = {
  id: 1,
  itemType: { id: 1, name: '머리' },
  name: 'Owned hair',
  unityFilePath: 'Hair/1',
  filePath: '',
  point: 0,
  createdAt: '',
  isOwned: true,
};
const paidHair: Item = { ...hair, id: 2, name: 'Paid hair', point: 1000, isOwned: false };
const nextHair: Item = { ...hair, id: 3, name: 'Next session hair' };
const catalog = (): InfiniteData<CursorResult<Item>> => ({
  pages: [{ content: [hair, paidHair], hasNext: false, cursor: 2 }],
  pageParams: [null],
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((complete, fail) => {
    resolve = complete;
    reject = fail;
  });
  return { promise, resolve, reject };
}
const requests: InternalAxiosRequestConfig[] = [];
let gate:
  { method: string; url: string; response: ReturnType<typeof deferred<unknown>> } | undefined;
const originalAdapter = apiClient.defaults.adapter;

function login(userId: number, changed = false) {
  if (changed) useAuthStore.getState().logout();
  useAuthStore.setState({
    isLoggedIn: true,
    accessToken: `test-token-${userId}`,
    tokensRevoked: false,
  });
  useUserStore.setState({
    currentUser: createUser({ id: userId, nickname: `User ${userId}` }),
    avatarId: userId,
    equippedItems: { 1: changed ? nextHair : hair },
    hairColor: changed ? '#445566' : '#000000',
    totalPoint: changed ? 9000 : 2500,
  });
}
function setup<T>(hook: () => T, mutationCache?: MutationCache) {
  const client = new QueryClient({
    ...(mutationCache ? { mutationCache } : {}),
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { ...renderHook(hook, { wrapper }), client };
}
const filters = { itemTypeId: 1 } as const;
const dressingKey = () => avatarQueryKeys.itemList('dressing', getSessionSnapshot(), 'ko', filters);

function switchSession(client: QueryClient, userId: number) {
  login(userId, true);
  client.clear();
  client.setQueryData(dressingKey(), catalog());
}

beforeEach(() => {
  useForceUpdateStore.getState().reset();
  checkVersion.mockReset().mockResolvedValue(allowed);
  requests.length = 0;
  gate = undefined;
  login(1);
  apiClient.defaults.adapter = async (config) => {
    requests.push(config);
    let data: unknown =
      config.url === API_ENDPOINTS.POINT.BASE
        ? { userId: 1, point: 1500 }
        : config.method === 'get'
          ? catalog().pages[0]
          : { id: 1, userId: 1, isMain: true, hairColor: '#112233', items: [paidHair] };
    if (gate && config.method === gate.method && config.url === gate.url)
      data = await gate.response.promise;
    return { config, data, status: 200, statusText: 'OK', headers: {} };
  };
});
afterEach(() => {
  if (originalAdapter) apiClient.defaults.adapter = originalAdapter;
  else delete apiClient.defaults.adapter;
});

it('maps avatarItems from the server and still accepts the previous items format', async () => {
  gate = {
    method: 'put',
    url: API_ENDPOINTS.AVATAR.UPDATE_EQUIPPED_ITEMS(1),
    response: deferred(),
  };
  const request = { avatarId: 1, itemIds: [2], hairColor: '#112233' };
  const expected = { id: 1, userId: 1, isMain: true, hairColor: '#112233', items: [paidHair] };
  gate.response.resolve({
    id: 1,
    userId: 1,
    isMain: true,
    hairColor: '#112233',
    avatarItems: [paidHair],
  });
  await expect(avatarService.updateEquippedItems(request)).resolves.toEqual(expected);
  gate = undefined;
  await expect(avatarService.updateEquippedItems(request)).resolves.toEqual(expected);
});

it('keeps acknowledged ownership when a catalog request started before purchase resolves late', async () => {
  const { result, client } = setup(usePurchaseItems);
  const key = dressingKey();
  client.setQueryData(key, catalog());
  gate = { method: 'get', url: API_ENDPOINTS.ITEMS.BASE, response: deferred() };
  const oldCatalog = client
    .fetchInfiniteQuery({
      queryKey: key,
      queryFn: () => avatarService.getItems({ language: 'ko', cursor: null }),
      initialPageParam: null,
    })
    .catch((error) => error);
  await waitFor(() =>
    expect(requests.some((request) => request.url === API_ENDPOINTS.ITEMS.BASE)).toBe(true),
  );

  await act(async () => {
    await result.current.mutateAsync({ itemIds: [2] });
  });
  gate.response.resolve(catalog().pages[0]);
  await oldCatalog;

  expect(
    client.getQueryData<InfiniteData<CursorResult<Item>>>(key)?.pages[0]?.content[1]?.isOwned,
  ).toBe(true);
});

it('keeps ownership and the charged balance and retries only equip for the public combined hook', async () => {
  gate = {
    method: 'put',
    url: API_ENDPOINTS.AVATAR.UPDATE_EQUIPPED_ITEMS(1),
    response: deferred(),
  };
  const { result, client } = setup(usePurchaseAndEquipItems);
  const key = dressingKey();
  client.setQueryData(key, catalog());
  let save!: Promise<unknown>;
  act(() => {
    save = result.current.mutateAsync({ itemIds: [2], avatarId: 1 }).catch((error) => error);
  });
  await waitFor(() => expect(requests.some((request) => request.method === 'put')).toBe(true));
  const equipFailure = new Error('equip unavailable');
  await act(async () => {
    gate!.response.reject(equipFailure);
    await save;
  });

  expect(await save).toBe(equipFailure);
  expect(requests.filter((request) => request.method === 'post')).toHaveLength(1);
  expect(
    client.getQueryData<InfiniteData<CursorResult<Item>>>(key)?.pages[0]?.content[1]?.isOwned,
  ).toBe(true);
  expect(useUserStore.getState().totalPoint).toBe(1500);
  expect(useUserStore.getState().equippedItems[1]?.id).toBe(1);

  gate = undefined;
  await act(async () => {
    await result.current.mutateAsync({ itemIds: [2], avatarId: 1 });
  });
  expect(requests.map((request) => request.method)).toEqual(['post', 'get', 'put', 'put']);
});

it('does not send a second purchase while the public combined hook waits for its first purchase', async () => {
  gate = { method: 'post', url: API_ENDPOINTS.USER_ITEMS.PURCHASE_ITEMS, response: deferred() };
  const { result } = setup(usePurchaseAndEquipItems);
  const request = { itemIds: [2], avatarId: 1 };
  let first!: Promise<unknown>;
  let second!: Promise<unknown>;
  act(() => {
    first = result.current.mutateAsync(request);
  });
  await waitFor(() => expect(requests.some((item) => item.method === 'post')).toBe(true));
  await act(async () => {
    second = result.current.mutateAsync(request);
  });
  await act(async () => {
    gate!.response.resolve(undefined);
    await Promise.all([first, second]);
  });

  expect(requests.filter((item) => item.method === 'post')).toHaveLength(1);
  expect(requests.filter((item) => item.method === 'put')).toHaveLength(2);
});

it('never uses a late purchase acknowledgement for a new login by the same user', async () => {
  gate = { method: 'post', url: API_ENDPOINTS.USER_ITEMS.PURCHASE_ITEMS, response: deferred() };
  const { result, client } = setup(usePurchaseAndEquipItems);
  const request = { itemIds: [2], avatarId: 1 };
  let oldPurchase!: Promise<unknown>;
  let newPurchase!: Promise<unknown>;
  act(() => {
    oldPurchase = result.current.mutateAsync(request).catch((error) => error);
  });
  await waitFor(() => expect(requests.some((item) => item.method === 'post')).toBe(true));
  const oldGeneration = useAuthStore.getState().sessionGeneration;
  act(() => switchSession(client, 1));
  await act(async () => {
    newPurchase = result.current.mutateAsync(request);
  });
  await act(async () => {
    gate!.response.resolve(undefined);
    await Promise.all([oldPurchase, newPurchase]);
  });

  expect(await oldPurchase).toBeInstanceOf(SessionSupersededError);
  expect(
    requests
      .filter((item) => item.method === 'post')
      .map((item) => item.sessionSnapshot?.generation),
  ).toEqual([oldGeneration, oldGeneration + 1]);
  expect(
    requests
      .filter((item) => item.method === 'put')
      .map((item) => item.sessionSnapshot?.generation),
  ).toEqual([oldGeneration + 1]);
});

it.each([2, 1])(
  'does not apply a deferred equip response to user %s in a new session',
  async (nextUserId) => {
    gate = {
      method: 'put',
      url: API_ENDPOINTS.AVATAR.UPDATE_EQUIPPED_ITEMS(1),
      response: deferred(),
    };
    const { result, client } = setup(useAvatarViewModel);
    act(() => result.current.selectHairColor(HAIR_COLORS[1]));
    let save!: Promise<void>;
    act(() => {
      save = result.current.confirmChanges();
    });
    await waitFor(() => expect(requests.some((request) => request.method === 'put')).toBe(true));
    act(() => switchSession(client, nextUserId));
    await act(async () => {
      gate!.response.resolve({});
      await save;
    });
    expect(useUserStore.getState().equippedItems).toEqual({ 1: nextHair });
    expect(useUserStore.getState().hairColor).toBe('#445566');
    expect(client.getQueryState(dressingKey())?.isInvalidated).toBe(false);
    expect(result.current.actionError).toBeNull();
  },
);

it.each([2, 1])(
  'does not mark the new session user %s cache owned or send point followups',
  async (nextUserId) => {
    gate = { method: 'post', url: API_ENDPOINTS.USER_ITEMS.PURCHASE_ITEMS, response: deferred() };
    const { result, client } = setup(usePurchaseItems);
    let save!: Promise<void>;
    act(() => {
      save = result.current.mutateAsync({ itemIds: [2] });
    });
    await waitFor(() => expect(requests.some((request) => request.method === 'post')).toBe(true));
    act(() => switchSession(client, nextUserId));
    await act(async () => {
      gate!.response.resolve(undefined);
      await save;
    });
    expect(client.getQueryData(dressingKey())).toEqual(catalog());
    expect(useUserStore.getState().totalPoint).toBe(9000);
    expect(
      requests.filter(
        (request) => request.url === API_ENDPOINTS.POINT.BASE || request.method === 'put',
      ),
    ).toEqual([]);
  },
);

it('does not copy a deferred point balance or send equip after the purchase session ends', async () => {
  gate = { method: 'get', url: API_ENDPOINTS.POINT.BASE, response: deferred() };
  const { result, client } = setup(useAvatarViewModel);
  act(() => result.current.selectItem(paidHair));
  let save!: Promise<void>;
  act(() => {
    save = result.current.confirmPurchase();
  });
  await waitFor(() =>
    expect(requests.some((request) => request.url === API_ENDPOINTS.POINT.BASE)).toBe(true),
  );
  act(() => switchSession(client, 2));
  await act(async () => {
    gate!.response.resolve({ userId: 1, point: 1500 });
    await save;
  });
  expect(useUserStore.getState().totalPoint).toBe(9000);
  expect(requests.filter((request) => request.method === 'put')).toEqual([]);
  expect(client.getQueryData(dressingKey())).toEqual(catalog());
});

it('captures the mutation session before asynchronous QueryClient onMutate work', async () => {
  const dispatch = deferred<void>();
  const { result } = setup(
    usePurchaseItems,
    new MutationCache({ onMutate: () => dispatch.promise }),
  );
  let purchase!: Promise<unknown>;
  act(() => {
    purchase = result.current.mutateAsync({ itemIds: [2] }).catch((error) => error);
  });
  act(() => login(2, true));
  await act(async () => {
    dispatch.resolve();
  });
  expect(await purchase).toBeInstanceOf(SessionSupersededError);
  expect(requests).toEqual([]);
});

it('binds a point followup to the purchase session before asynchronous authentication starts', async () => {
  const dispatch = deferred<void>();
  const started = deferred<void>();
  const interceptor = apiClient.interceptors.request.use(async (config) => {
    if (config.url === API_ENDPOINTS.POINT.BASE) {
      started.resolve();
      await dispatch.promise;
    }
    return config;
  });
  const { result, client } = setup(usePurchaseItems);
  let purchase!: Promise<unknown>;
  try {
    act(() => {
      purchase = result.current.mutateAsync({ itemIds: [2] }).catch((error) => error);
    });
    await act(async () => {
      await started.promise;
    });
    act(() => switchSession(client, 2));
    await act(async () => {
      dispatch.resolve();
      await purchase;
    });
    expect(requests.map((request) => request.method)).toEqual(['post']);
    expect(useUserStore.getState().totalPoint).toBe(9000);
  } finally {
    apiClient.interceptors.request.eject(interceptor);
  }
});

it('uses independent endpoints, localized paging parameters and caches per list and language', async () => {
  const requestFilters = {
    itemTypeId: 1,
    ownership: 'UNOWNED',
    tier: 'RARE',
    sort: 'PRICE',
    direction: 'DESC',
  } as const;
  const getDressingRequests = () => requests.filter((item) => item.url === '/items');
  apiClient.defaults.adapter = async (config) => {
    requests.push(config);
    const isBook = config.url === '/item-catalog/items';
    const { language, cursor } = config.params ?? {};
    const id = isBook ? 10 : cursor == null ? 2 : 8;
    const data = {
      content: [{ ...paidHair, id, tier: 'RARE', displayName: language === 'ko' ? '머리' : '髪' }],
      cursor: id,
      hasNext: !isBook && cursor == null,
    };
    return { config, data, status: 200, statusText: 'OK', headers: {} };
  };
  const { result } = setup(() => ({
    dressing: useAvatarItems('dressing', requestFilters),
    book: useAvatarItems('catalog', requestFilters),
  }));
  try {
    await waitFor(() => {
      expect(result.current.dressing.data?.pages[0]?.content[0]).toMatchObject({
        id: 2,
        name: paidHair.name,
        displayName: '머리',
        grade: 'RARE',
      });
      expect(result.current.book.data?.pages[0]?.content[0]?.id).toBe(10);
    });
    expect(requests.map(({ url, params }) => ({ url, params }))).toEqual(
      expect.arrayContaining([
        { url: '/items', params: expect.objectContaining({ ...requestFilters, language: 'ko' }) },
        {
          url: '/item-catalog/items',
          params: expect.objectContaining({ ...requestFilters, language: 'ko' }),
        },
      ]),
    );
    expect(getDressingRequests()[0]?.params.size ?? 30).toBe(30);
    await act(async () => {
      await result.current.dressing.fetchNextPage();
    });
    expect(getDressingRequests()[1]?.params).toEqual({
      ...getDressingRequests()[0]?.params,
      cursor: 2,
    });
    await act(async () => {
      await i18n.changeLanguage('ja');
    });
    await waitFor(() => {
      expect(result.current.dressing.data?.pages).toHaveLength(1);
      expect(result.current.dressing.data?.pages[0]?.content[0]?.displayName).toBe('髪');
      expect(result.current.book.data?.pages[0]?.content[0]?.displayName).toBe('髪');
    });
    expect(getDressingRequests()[2]?.params.cursor ?? null).toBeNull();
    expect(
      requests.find((item) => item.url === '/item-catalog/items' && item.params.language === 'ja')
        ?.params.cursor ?? null,
    ).toBeNull();
    await act(async () => {
      await i18n.changeLanguage('ko');
    });
    await waitFor(() => {
      expect(result.current.dressing.data?.pages).toHaveLength(1);
      expect(result.current.dressing.data?.pages[0]?.content[0]?.displayName).toBe('머리');
      expect(getDressingRequests().map((item) => item.params.cursor ?? null)).toEqual([
        null,
        2,
        null,
        null,
      ]);
    });
  } finally {
    await act(async () => {
      await i18n.changeLanguage('ko');
    });
  }
});

it('keeps loaded pages in a list still observed when another consumer switches conditions', async () => {
  apiClient.defaults.adapter = async (config) => {
    requests.push(config);
    const { itemTypeId, cursor } = config.params ?? {};
    const id = Number(itemTypeId) * 10 + (cursor == null ? 1 : 2);
    return {
      config,
      data: { content: [{ ...paidHair, id }], cursor: id, hasNext: cursor == null },
      status: 200,
      statusText: 'OK',
      headers: {},
    };
  };
  const { client, result } = setup(() => {
    const [itemTypeId, setType] = React.useState(1);
    return {
      changing: useAvatarItems('dressing', { itemTypeId }),
      pinned: useAvatarItems('dressing', filters),
      setType,
    };
  });
  await waitFor(() => expect(result.current.pinned.hasNextPage).toBe(true));
  await act(async () => {
    await result.current.pinned.fetchNextPage();
  });
  const updatedAt = client.getQueryState(dressingKey())?.dataUpdatedAt;
  await act(async () => result.current.setType(2));
  await waitFor(() => {
    expect(result.current.changing.data?.pages[0]?.content[0]?.id).toBe(21);
    expect(result.current.pinned.data?.pages).toHaveLength(2);
  });
  expect(client.getQueryState(dressingKey())?.dataUpdatedAt).toBe(updatedAt);
  expect(requests.filter((request) => request.params.itemTypeId === 1)).toHaveLength(2);
});

it('refreshes both lists from their first page and the book progress after purchase', async () => {
  let purchased = false;
  apiClient.defaults.adapter = async (config) => {
    requests.push(config);
    let data: unknown;
    if (config.method === 'post') {
      purchased = true;
    } else if (config.url === API_ENDPOINTS.POINT.BASE) {
      data = { userId: 1, point: 1500 };
    } else if (config.url === '/item-catalog/progress') {
      data = { totalCount: 20, ownedCount: purchased ? 2 : 1, byItemType: [] };
    } else {
      const id = config.params.cursor == null ? 2 : 3;
      data = {
        content: [{ ...paidHair, id, isOwned: purchased && id === 2 }],
        cursor: id,
        hasNext: id === 2,
      };
    }
    return { config, data, status: 200, statusText: 'OK', headers: {} };
  };
  const { result } = setup(() => ({
    dressing: useAvatarItems('dressing', filters),
    book: useAvatarItems('catalog', filters),
    progress: useAvatarCatalogProgress(),
    purchase: usePurchaseItems(),
  }));
  await waitFor(() => expect(result.current.progress.data?.ownedCount).toBe(1));
  await waitFor(() => {
    expect(result.current.book.hasNextPage).toBe(true);
    expect(result.current.dressing.hasNextPage).toBe(true);
  });
  await act(async () => {
    await Promise.all([
      result.current.dressing.fetchNextPage(),
      result.current.book.fetchNextPage(),
    ]);
  });
  await waitFor(() => {
    expect(result.current.book.data?.pages).toHaveLength(2);
    expect(result.current.dressing.data?.pages).toHaveLength(2);
  });
  await act(async () => {
    await result.current.purchase.mutateAsync({ itemIds: [2] });
  });
  await waitFor(() => {
    expect(result.current.dressing.data?.pages).toHaveLength(1);
    expect(result.current.dressing.data?.pages[0]?.content[0]?.isOwned).toBe(true);
    expect(result.current.book.data?.pages).toHaveLength(1);
    expect(result.current.book.data?.pages[0]?.content[0]?.isOwned).toBe(true);
    expect(result.current.progress.data?.ownedCount).toBe(2);
  });
  for (const url of ['/items', '/item-catalog/items']) {
    const cursors = requests
      .filter((item) => item.url === url)
      .map((item) => item.params.cursor ?? null);
    expect(cursors).toEqual([null, 2, null]);
  }
  expect(requests.find((item) => item.url === '/item-catalog/progress')?.params).toBeUndefined();
});

it.each([2, 1])(
  'does not expose the previous list or progress after login as user %s',
  async (nextUserId) => {
    const oldList = deferred<unknown>();
    const oldProgress = deferred<unknown>();
    const oldGeneration = getSessionSnapshot().generation;
    apiClient.defaults.adapter = async (config) => {
      requests.push(config);
      const previous = config.sessionSnapshot?.generation === oldGeneration;
      const progress = config.url === '/item-catalog/progress';
      const data = previous
        ? await (progress ? oldProgress.promise : oldList.promise)
        : progress
          ? { totalCount: 5, ownedCount: 1, byItemType: [] }
          : { content: [nextHair], cursor: 3, hasNext: false };
      return { config, data, status: 200, statusText: 'OK', headers: {} };
    };
    const { result } = setup(() => ({
      book: useAvatarItems('catalog', filters),
      progress: useAvatarCatalogProgress(),
    }));
    await waitFor(() => expect(requests).toHaveLength(2));
    act(() => login(nextUserId, true));
    await waitFor(() => {
      expect(result.current.book.data?.pages[0]?.content[0]?.id).toBe(3);
      expect(result.current.progress.data?.ownedCount).toBe(1);
    });
    await act(async () => {
      oldList.resolve(catalog().pages[0]);
      oldProgress.resolve({ totalCount: 5, ownedCount: 4, byItemType: [] });
    });
    expect(result.current.book.data?.pages[0]?.content[0]?.id).toBe(3);
    expect(result.current.progress.data?.ownedCount).toBe(1);
  },
);

it('restarts only the affected list after a paging cursor is rejected', async () => {
  const path = '/item-catalog/items';
  let initial = true;
  apiClient.defaults.adapter = async (config) => {
    requests.push(config);
    if (config.url === path && config.params.cursor === 2) {
      initial = false;
      throw new AxiosError('Invalid cursor', 'ERR_BAD_REQUEST', config, undefined, {
        config,
        data: {},
        headers: {},
        status: 400,
        statusText: 'Bad Request',
      });
    }
    const item = config.url === path && !initial ? nextHair : paidHair;
    const data = { content: [item], cursor: item.id, hasNext: item.id === 2 };
    return { config, data, status: 200, statusText: 'OK', headers: {} };
  };
  const { result } = setup(() => ({
    book: useAvatarItems('catalog', filters),
    dressing: useAvatarItems('dressing', filters),
  }));
  await waitFor(() => expect(result.current.book.hasNextPage).toBe(true));
  await act(async () => {
    await result.current.book.fetchNextPage();
  });
  await waitFor(() => expect(result.current.book.isFetchNextPageError).toBe(true));
  expect(result.current.book.data?.pages[0]?.content[0]?.id).toBe(2);
  await act(async () => {
    await result.current.book.retryItems();
  });
  await waitFor(() => expect(result.current.book.data?.pages[0]?.content[0]?.id).toBe(3));
  expect(result.current.book.hasNextPage).toBe(false);
  expect(
    requests.filter((item) => item.url === path).map((item) => item.params.cursor ?? null),
  ).toEqual([null, 2, null]);
  expect(requests.filter((item) => item.url === '/items')).toHaveLength(1);
});

it('restores the equipped items from the server after saving and fetching the avatar', async () => {
  const data = { id: 42, userId: 1, isMain: true, hairColor: '#000000', avatarItems: [hair] };
  apiClient.defaults.adapter = async (config) => ({
    config,
    data,
    status: 200,
    statusText: 'OK',
    headers: {},
  });

  const saved = await avatarService.updateEquippedItems({
    avatarId: 42,
    itemIds: [hair.id],
    hairColor: '#000000',
  });
  expect(saved.items).toEqual([hair]);
  expect((await avatarService.getMainAvatar()).items).toEqual([hair]);
});

describe('automatic replacement of expired items', () => {
  const state = AppState.currentState;
  const expired = {
    id: 1,
    userId: 1,
    isMain: true,
    hairColor: '#112233',
    avatarItems: [],
    nextExpiryInMs: 0,
  };
  const replaced = {
    ...expired,
    nextExpiryInMs: null,
    avatarItems: [nextHair],
    expiredItemIds: [hair.id],
    replacements: [
      {
        itemTypeId: 1,
        expiredItemId: hair.id,
        replacementItemId: nextHair.id,
        expiredNames: { ko: '테스트 헤어', ja: 'テストヘア' },
        replacementNames: { ko: '새싹 숏컷', ja: '芽吹きショート' },
      },
    ],
  };
  beforeEach(() => {
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(async () => {
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: state });
    jest.mocked(Alert.alert).mockRestore();
    await i18n.changeLanguage('ko');
  });

  it('removes refunded equipment on foreground without an expiry write or notification', async () => {
    gate = { method: 'get', url: API_ENDPOINTS.AVATAR.MAIN, response: deferred() };
    gate.response.resolve({ ...expired, nextExpiryInMs: null });
    setup(() => useAvatarExpiry(true));
    await waitFor(() => expect(useUserStore.getState().equippedItems).toEqual({}));
    expect(requests.map(({ method }) => method)).toEqual(['get']);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(checkVersion).not.toHaveBeenCalled();
  });

  it('keeps a more recent save when an older outfit read finishes late', async () => {
    gate = { method: 'get', url: API_ENDPOINTS.AVATAR.MAIN, response: deferred() };
    setup(() => useAvatarExpiry(true));
    await waitFor(() => expect(requests).toHaveLength(1));
    await act(async () => {
      useUserStore.setState({ equippedItems: { 1: nextHair }, hairColor: '#445566' });
      gate!.response.resolve({ ...expired, nextExpiryInMs: null });
    });
    expect(useUserStore.getState().equippedItems).toEqual({ 1: nextHair });
    expect(useUserStore.getState().hairColor).toBe('#445566');
  });

  it('checks again at the expiry time and only then sends a versioned request and one notice', async () => {
    await i18n.changeLanguage('ja');
    apiClient.defaults.adapter = async (config) => {
      requests.push(config);
      const data =
        requests.length === 1
          ? { ...expired, nextExpiryInMs: 20 }
          : config.method === 'post'
            ? replaced
            : expired;
      return { config, data, status: 200, statusText: 'OK', headers: {} };
    };
    setup(() => useAvatarExpiry(true));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledTimes(1));
    expect(requests.map(({ url }) => url)).toEqual([
      '/avatars/main',
      '/avatars/main',
      '/avatars/1/replace-expired',
    ]);
    expect(checkVersion).toHaveBeenCalledTimes(1);
    expect(requests[2]?.headers['X-App-Version']).toBe(getAppVersion());
    expect(useUserStore.getState().equippedItems).toEqual({ 1: nextHair });
    expect(useUserStore.getState().hairColor).toBe('#112233');
    expect(Alert.alert).toHaveBeenCalledWith(
      expect.any(String),
      'テストヘアの使用期限が切れたため、芽吹きショートを自動で装備しました。',
    );
  });

  it('leaves a slot empty when nothing is available and does not repeat the notice', async () => {
    const change = { ...replaced.replacements[0], replacementItemId: null, replacementNames: {} };
    apiClient.defaults.adapter = async (config) => {
      requests.push(config);
      const data =
        config.method === 'post'
          ? { ...replaced, avatarItems: [], replacements: [change] }
          : { ...expired, nextExpiryInMs: requests.length === 1 ? 0 : null };
      return { config, data, status: 200, statusText: 'OK', headers: {} };
    };
    const { unmount } = setup(() => useAvatarExpiry(true));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledTimes(1));
    expect(useUserStore.getState().equippedItems).toEqual({});
    expect(Alert.alert).toHaveBeenCalledWith(
      expect.any(String),
      '테스트 헤어의 사용 기간이 만료되어 착용을 해제했어요.',
    );
    unmount();
    setup(() => useAvatarExpiry(true));
    await waitFor(() => expect(requests).toHaveLength(3));
    expect(checkVersion).toHaveBeenCalledTimes(1);
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  it('does not write when a version update is required', async () => {
    checkVersion.mockResolvedValueOnce(outdated);
    gate = { method: 'get', url: API_ENDPOINTS.AVATAR.MAIN, response: deferred() };
    gate.response.resolve(expired);
    setup(() => useAvatarExpiry(true));
    await waitFor(() => expect(checkVersion).toHaveBeenCalledTimes(1));
    expect(requests.map(({ method }) => method)).toEqual(['get']);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('discards a replacement after switching accounts', async () => {
    const response = deferred<unknown>();
    apiClient.defaults.adapter = async (config) => {
      requests.push(config);
      const data = config.method === 'post' ? await response.promise : expired;
      return { config, data, status: 200, statusText: 'OK', headers: {} };
    };
    const { unmount } = setup(() => useAvatarExpiry(true));
    await waitFor(() => expect(requests[1]?.method).toBe('post'));
    act(() => login(2, true));
    await act(async () => response.resolve(replaced));
    expect(useUserStore.getState().hairColor).toBe('#445566');
    expect(Alert.alert).not.toHaveBeenCalled();
    unmount();
  });
});

it('stops before charging or reconciling when a version check fails', async () => {
  const { result } = setup(usePurchaseItems);
  checkVersion.mockRejectedValueOnce(new Error('timeout'));
  await act(async () => {
    await expect(result.current.mutateAsync({ itemIds: [2] })).rejects.toThrow();
  });
  expect(requests).toHaveLength(0);
  expect(useForceUpdateStore.getState().status).toBe(ForceUpdateStatus.ERROR);
});

it('checks purchase and equip independently and never repeats an acknowledged charge', async () => {
  const { result } = setup(usePurchaseAndEquipItems);
  const request = { itemIds: [2], avatarId: 1 };
  checkVersion.mockResolvedValueOnce(allowed).mockResolvedValueOnce(outdated);
  await act(async () => {
    await expect(result.current.mutateAsync(request)).rejects.toThrow();
  });
  expect(useForceUpdateStore.getState().status).toBe(ForceUpdateStatus.UPDATE_REQUIRED);
  expect(requests.map((r) => r.method)).not.toContain('put');
  useForceUpdateStore.getState().reset();
  await act(async () => {
    await result.current.mutateAsync(request);
  });
  expect(checkVersion).toHaveBeenCalledTimes(3);
  const writes = requests.filter((r) => r.method !== 'get');
  expect(writes.map((r) => r.method)).toEqual(['post', 'put']);
  for (const write of writes) {
    expect(write.headers.get('X-App-Version')).toBe(getAppVersion());
    expect(write.headers.get('X-App-Platform')).toBe(getCurrentPlatform());
  }
});

it.each([
  [426, 'APP_UPDATE_REQUIRED', ForceUpdateStatus.UPDATE_REQUIRED],
  [503, 'APP_VERSION_CHECK_FAILED', ForceUpdateStatus.ERROR],
] as const)(
  'handles a server %i without retrying a dye or unequip',
  async (status, code, expected) => {
    const { result } = setup(useUpdateEquippedItems);
    apiClient.defaults.adapter = async (config) => {
      requests.push(config);
      throw new AxiosError(code, 'ERR_BAD_REQUEST', config, undefined, {
        config,
        data: { message: '업데이트 필요', code },
        headers: {},
        status,
        statusText: code,
      });
    };
    await act(async () => {
      await expect(
        result.current.mutateAsync({ avatarId: 1, itemIds: [], hairColor: '#112233' }),
      ).rejects.toThrow();
    });
    expect(requests).toHaveLength(1);
    expect(useForceUpdateStore.getState().status).toBe(expected);
  },
);

it('reads the catalog without preflight and blocks a malformed version response before saving', async () => {
  await avatarService.getCatalogItems({ language: 'ko', cursor: null });
  expect(checkVersion).not.toHaveBeenCalled();
  checkVersion.mockResolvedValueOnce({} as typeof allowed);
  await expect(avatarService.updateEquippedItems({ avatarId: 1, itemIds: [] })).rejects.toThrow();
  expect(requests.map((r) => r.method)).toEqual(['get']);
  expect(useForceUpdateStore.getState().status).toBe(ForceUpdateStatus.ERROR);
});
