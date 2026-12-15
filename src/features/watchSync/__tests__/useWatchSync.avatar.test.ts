import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { useWatchSync } from '../useWatchSync';

const mockBridge = {
  setOwnerUserId: jest.fn(),
  setAvatarSheet: jest.fn(),
  addListener: jest.fn(),
  removeListeners: jest.fn(),
};
const mockRender = jest.fn();
let mockUser = { currentUser: { id: 7 }, equippedItems: {}, hairColor: '#111111' };
let mockAuth = { isLoggedIn: true, sessionGeneration: 1 };

jest.mock('../watchSyncService', () => ({ get watchSyncBridge() { return mockBridge; } }));
jest.mock('../background', () => ({ runWatchSyncTask: async () => 'success' }));
jest.mock('../../character/skia/avatarImages', () => ({
  renderWatchAvatarSheet: (...args: unknown[]) => mockRender(...args),
}));
jest.mock('~/stores/user/userStore', () => ({
  useUserStore: (select: (user: typeof mockUser) => unknown) => select(mockUser),
}));
jest.mock('~/features/auth/stores/authStore', () => ({
  useAuthStore: (select: (auth: typeof mockAuth) => unknown) => select(mockAuth),
  getSessionSnapshot: () => ({ generation: mockAuth.sessionGeneration }),
  isSessionCurrent: (session: { generation: number }) => session.generation === mockAuth.sessionGeneration,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth = { isLoggedIn: true, sessionGeneration: 1 };
  mockUser = { currentUser: { id: 7 }, equippedItems: {}, hairColor: '#111111' };
});
afterEach(() => { jest.restoreAllMocks(); });

it('discards a slow previous outfit and unlinks the watch on logout', async () => {
  let finish!: (png: string) => void;
  mockRender.mockImplementationOnce(() => new Promise<string>(resolve => { finish = resolve; }))
    .mockResolvedValueOnce('new');
  const view = renderHook(() => useWatchSync(true));
  await waitFor(() => expect(mockRender).toHaveBeenCalledTimes(1));
  mockUser = { ...mockUser, hairColor: '#223344' };
  view.rerender({});
  await waitFor(() => expect(mockBridge.setAvatarSheet).toHaveBeenCalledWith('7', 'new'));
  await act(async () => finish('old'));
  expect(mockBridge.setAvatarSheet).toHaveBeenCalledTimes(1);
  mockAuth = { isLoggedIn: false, sessionGeneration: 2 };
  view.rerender({});
  expect(mockBridge.setOwnerUserId).toHaveBeenLastCalledWith(null);
});

it('sends a fresh sheet when only the equipped shoe changes', async () => {
  const pants = { name: 'New_Pant_02', itemType: { id: 3 } };
  const shoe = { name: 'New_Shoe_02', itemType: { id: 4 } };
  mockUser.equippedItems = { 3: pants, 4: shoe };
  mockRender.mockResolvedValueOnce('starter').mockResolvedValueOnce('solar');
  const view = renderHook(() => useWatchSync(true));
  await waitFor(() => expect(mockBridge.setAvatarSheet).toHaveBeenCalledWith('7', 'starter'));
  const next = { ...shoe, name: 'solar-shoes' };
  mockUser = { ...mockUser, equippedItems: { 3: pants, 4: next } };
  view.rerender({});
  await waitFor(() => expect(mockBridge.setAvatarSheet).toHaveBeenCalledWith('7', 'solar'));
  expect(mockRender).toHaveBeenLastCalledWith([pants, next], mockUser.hairColor);
});

it('retries failed watch delivery on foreground and stops after success', async () => {
  const listeners = new Set<(state: AppStateStatus) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    listeners.add(listener);
    return { remove: () => { listeners.delete(listener); } };
  });
  mockRender.mockResolvedValue('sheet');
  mockBridge.setAvatarSheet.mockRejectedValueOnce(new Error('offline'));
  renderHook(() => useWatchSync(true));
  await waitFor(() => expect(mockBridge.setAvatarSheet).toHaveBeenCalledTimes(1));
  const foreground = () => act(async () => { listeners.forEach(listener => listener('active')); });
  await foreground();
  await foreground();
  expect(mockBridge.setAvatarSheet).toHaveBeenCalledTimes(2);
  expect(mockRender).toHaveBeenCalledTimes(1);
});
