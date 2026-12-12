import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { transformSync } from '@babel/core';
import { i18n, t } from '~/i18n';
import { MyInfoScreen } from '../screens/MyInfoScreen';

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
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('~/shared/components/ui', () => ({ Icon: () => null }));

it('opens point history when the label on the left of the balance is pressed', () => {
  render(<MyInfoScreen />);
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
  const view = render(React.createElement(module.exports.MyInfoScreen));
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
