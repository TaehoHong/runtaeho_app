import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { transformSync } from '@babel/core';
import { i18n, t } from '~/i18n';
import { MyInfoScreen } from '../screens/MyInfoScreen';
import { renderWithProviders } from '~/test-utils/renderWithProviders';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { createUser } from '~/features/user/models/User';
import { apiClient } from '~/services/api/client';
import { useUserStore } from '~/stores/user/userStore';

const mockPush = jest.fn();
let mockFocused = true;
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => mockFocused }));

jest.mock('~/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({ user: { nickname: 'QA', profileImageURL: 'https://example.invalid/avatar' }, totalPoint: 1 }),
}));
jest.mock('~/features/ads/AdBanner', () => ({ AdBanner: () => null }));
jest.mock('~/features/point/screens/PointHistoryScreen', () => ({
  PointHistoryScreen: () => {
    const { Text } = require('react-native');
    return <Text>Point history</Text>;
  },
}));
jest.mock('~/features/shoes/screens/shoesList/ShoesListScreen', () => ({ ShoesListScreen: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('~/shared/components/ui', () => ({ Icon: () => null }));

it('opens point history when the label on the left of the balance is pressed', () => {
  renderWithProviders(<MyInfoScreen />);
  expect(screen.queryByText('Point history')).toBeNull();
  fireEvent.press(screen.getByText(t('포인트')));
  expect(screen.getByText('Point history')).toBeVisible();
});

it('updates the compiler-transformed MyInfo screen when the language changes', async () => {
  const filename = resolve(process.cwd(), 'src/features/user/screens/MyInfoScreen.tsx');
  const source = readFileSync(filename, 'utf8');
  const compiled = transformSync(source, {
    filename, babelrc: false, configFile: false,
    parserOpts: { plugins: ['typescript', 'jsx'] },
    plugins: ['babel-plugin-react-compiler'],
  })!.code!;
  expect(compiled).toContain('react/compiler-runtime');
  const executable = transformSync(compiled, {
    filename, babelrc: false, configFile: false, presets: ['babel-preset-expo'],
  })!.code!;
  const module = { exports: {} as { MyInfoScreen: React.ComponentType } };
  new Function('require', 'module', 'exports', executable)(require, module, module.exports);
  await act(async () => { await i18n.changeLanguage('ko'); });
  const view = renderWithProviders(React.createElement(module.exports.MyInfoScreen));
  try {
    expect(screen.getByText('알림함')).toBeTruthy();
    await act(async () => { await i18n.changeLanguage('ja'); });
    expect(i18n.resolvedLanguage).toBe('ja');
    expect(t('알림함')).toBe('通知一覧');
    await waitFor(() => expect(screen.getByText('通知一覧')).toBeTruthy());
    await act(async () => { await i18n.changeLanguage('ko'); });
    await waitFor(() => expect(screen.getByText('알림함')).toBeTruthy());
  } finally {
    view.unmount();
    await act(async () => { await i18n.changeLanguage('ko'); });
  }
});


it('opens each authenticated relation count at its matching list', async () => {
  useAuthStore.setState({ sessionGeneration: 2 });
  useUserStore.setState({ currentUser: createUser({ id: 44, nickname: 'QA' }) });
  let followerCount = 5;
  const read = jest.spyOn(apiClient, 'get').mockImplementation(async (url) => {
    if (url === '/titles/me') return { data: [] };
    if (url === '/achievements/me') return { data: { achievedCount: 0, totalCount: 57, hasPending: true, categories: [] } };
    return { data: { code: 'a123456789', sharing: false, followingCount: 3, followerCount } };
  });
  mockPush.mockClear();
  try {
    const view = renderWithProviders(<MyInfoScreen />);
    fireEvent.press(await screen.findByRole('button', { name: '팔로잉 3' }));
    fireEvent.press(screen.getByRole('button', { name: '팔로워 5' }));
    expect(mockPush).toHaveBeenNthCalledWith(1, { pathname: '/user/friends', params: { tab: 'following' } });
    expect(mockPush).toHaveBeenNthCalledWith(2, { pathname: '/user/friends', params: { tab: 'followers' } });
    expect(screen.queryByRole('button', { name: /칭호/ })).toBeNull();
    fireEvent.press(await screen.findByRole('button', { name: '업적, 새 메달 있음' }));
    expect(mockPush).toHaveBeenLastCalledWith('/user/achievements');
    expect(screen.getAllByRole('button', { name: /프로필 편집/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /QA.*프로필 편집/ })).toBeVisible();
    mockFocused = false;
    view.rerender(<MyInfoScreen />);
    followerCount = 6;
    mockFocused = true;
    view.rerender(<MyInfoScreen />);
    expect(await screen.findByRole('button', { name: '팔로워 6' })).toBeVisible();
  } finally {
    mockFocused = true;
    read.mockRestore();
  }
});
