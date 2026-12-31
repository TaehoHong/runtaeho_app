import React from 'react';
import * as Sentry from '@sentry/react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Constants from 'expo-constants';
import { AppState, type AppStateStatus } from 'react-native';
import { AdBanner } from '../AdBanner';
import { createUser } from '~/features/user/models/User';
import { useUserStore } from '~/stores/user/userStore';

let mockFocused = true;
let mockReady = true;
const mockBanner = jest.fn();
const mockMount = jest.fn();
const mockDrop = jest.fn();
jest.mock('@sentry/react-native', () => ({ captureMessage: jest.fn() }));
jest.mock('expo-router/react-navigation', () => ({
  useIsFocused: () => mockFocused,
  useRoute: () => ({ name: 'statistics', params: { id: 'private-record' } }),
}));
jest.mock('../AdsProvider', () => {
  const React = require('react');
  const { View } = require('react-native');
  const sdk = {
    BannerAdSize: { ANCHORED_ADAPTIVE_BANNER: 'adaptive', INLINE_ADAPTIVE_BANNER: 'inline' },
    BannerAd: (props: { onAdFailedToLoad: () => void }) => {
      React.useEffect(() => {
        mockMount();
        return () => mockDrop();
      }, []);
      mockBanner(props);
      return <View testID="native-banner" {...props} />;
    },
  };
  return { useAds: () => ({ ready: mockReady, bannerId: 'test-banner', sdk }) };
});

describe('AdBanner visibility', () => {
  let onAppState: (state: AppStateStatus) => void;
  const remove = jest.fn();
  beforeEach(() => {
    useUserStore.setState({
      currentUser: createUser({ id: 1, nickname: 'runner', isAdFree: false }),
    });
    mockFocused = true;
    mockReady = true;
    AppState.currentState = 'active';
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, callback) => {
      onAppState = callback;
      return { remove };
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    useUserStore.setState({ currentUser: null });
  });

  it('only mounts for the current user without ad removal and unmounts on grant', async () => {
    const owner = createUser({ id: 1, nickname: 'owner', isAdFree: true });
    useUserStore.setState({ currentUser: owner });
    render(<AdBanner />);
    expect(mockMount).not.toHaveBeenCalled();
    await act(async () => {
      useUserStore.setState({ currentUser: { ...owner, isAdFree: false } });
    });
    expect(screen.getByTestId('native-banner')).toBeTruthy();
    await act(async () => {
      useUserStore.setState({ currentUser: owner });
    });
    expect(screen.queryByTestId('native-banner')).toBeNull();
    expect(mockDrop).toHaveBeenCalledTimes(1);
    await act(async () => {
      useUserStore.setState({
        currentUser: createUser({ id: 2, nickname: 'other', isAdFree: false }),
      });
    });
    expect(screen.getByTestId('native-banner')).toBeTruthy();
  });

  it('does not request ads before consent or behind another screen', () => {
    mockReady = false;
    const { rerender } = render(<AdBanner />);
    expect(mockBanner).not.toHaveBeenCalled();
    mockReady = true;
    mockFocused = false;
    rerender(<AdBanner />);
    expect(mockBanner).not.toHaveBeenCalled();
    mockFocused = true;
    rerender(<AdBanner visible={false} />);
    expect(mockBanner).not.toHaveBeenCalled();
  });

  it('limits inline adaptive banners so they do not fill the scrolling screen', () => {
    render(<AdBanner inline />);
    expect(screen.getByTestId('native-banner').props).toMatchObject({
      size: 'inline',
      maxHeight: 100,
    });
  });

  it('keeps one hidden banner across navigation, modals and background transitions', () => {
    const { rerender, unmount } = render(<AdBanner />);
    expect(mockBanner).toHaveBeenCalledWith(
      expect.objectContaining({
        unitId: 'test-banner',
        size: 'adaptive',
        requestOptions: { requestNonPersonalizedAdsOnly: true },
      }),
    );
    mockFocused = false;
    rerender(<AdBanner />);
    expect(screen.getByTestId('native-banner', { includeHiddenElements: true })).not.toBeVisible();
    mockFocused = true;
    rerender(<AdBanner />);
    expect(screen.getByTestId('native-banner')).toBeVisible();
    rerender(<AdBanner visible={false} />);
    expect(screen.getByTestId('native-banner', { includeHiddenElements: true })).not.toBeVisible();
    rerender(<AdBanner />);
    act(() => onAppState('background'));
    expect(screen.getByTestId('native-banner', { includeHiddenElements: true })).not.toBeVisible();
    act(() => onAppState('active'));
    expect(screen.getByTestId('native-banner')).toBeVisible();
    expect(mockMount).toHaveBeenCalledTimes(1);
    expect(mockDrop).not.toHaveBeenCalled();
    unmount();
    expect(mockDrop).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalled();
  });

  it('releases a retained banner when consent readiness is revoked', () => {
    const { rerender } = render(<AdBanner />);
    mockFocused = false;
    rerender(<AdBanner />);
    mockReady = false;
    rerender(<AdBanner />);
    expect(screen.queryByTestId('native-banner', { includeHiddenElements: true })).toBeNull();
    expect(mockDrop).toHaveBeenCalledTimes(1);
    mockReady = true;
    rerender(<AdBanner />);
    expect(mockMount).toHaveBeenCalledTimes(1);
  });

  describe('banner failure diagnostics', () => {
    const originalDsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
    const originalEnv = process.env.EXPO_PUBLIC_ENV;
    beforeAll(() => {
      process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://public@example.invalid/1';
      process.env.EXPO_PUBLIC_ENV = 'develop';
    });
    afterAll(() => {
      if (originalDsn === undefined) delete process.env.EXPO_PUBLIC_SENTRY_DSN;
      else process.env.EXPO_PUBLIC_SENTRY_DSN = originalDsn;
      if (originalEnv === undefined) delete process.env.EXPO_PUBLIC_ENV;
      else process.env.EXPO_PUBLIC_ENV = originalEnv;
    });

    it.each([
      ['googleMobileAds/no-fill', 'googleMobileAds/no-fill'],
      ['googleMobileAds/error-code-network-error', 'googleMobileAds/error-code-network-error'],
      [undefined, 'unknown'],
      ['unexpected private text', 'unknown'],
    ])('reports only the screen and safe SDK code in develop (%s)', (code, expected) => {
      jest.replaceProperty(Constants, 'expoConfig', {
        ...Constants.expoConfig!,
        extra: { env: 'develop' },
      });
      render(<AdBanner />);
      fireEvent(screen.getByTestId('native-banner'), 'adFailedToLoad', {
        code,
        message: 'private SDK message',
      });
      expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
      expect(Sentry.captureMessage).toHaveBeenCalledWith(
        `[Ads] Banner unavailable statistics ${expected}`,
        'warning',
      );
    });

    it.each([
      { env: 'production', local: false },
      { env: 'develop', local: true },
    ])(
      'does not send banner diagnostics for %j despite a develop environment variable',
      (extra) => {
        jest.replaceProperty(Constants, 'expoConfig', { ...Constants.expoConfig!, extra });
        render(<AdBanner />);
        fireEvent(screen.getByTestId('native-banner'), 'adFailedToLoad', {
          code: 'googleMobileAds/no-fill',
        });
        expect(Sentry.captureMessage).not.toHaveBeenCalled();
      },
    );
  });

  it('keeps the reserved area after failure and retries only on the next active display', () => {
    const { rerender } = render(<AdBanner />);
    fireEvent(screen.getByTestId('native-banner'), 'adFailedToLoad');
    expect(screen.queryByTestId('native-banner')).toBeNull();
    expect(screen.getByTestId('ad-banner')).toBeTruthy();
    rerender(<AdBanner />);
    expect(mockMount).toHaveBeenCalledTimes(1);
    mockFocused = false;
    rerender(<AdBanner />);
    expect(mockMount).toHaveBeenCalledTimes(1);
    mockFocused = true;
    rerender(<AdBanner />);
    expect(screen.getByTestId('native-banner')).toBeVisible();
    expect(mockMount).toHaveBeenCalledTimes(2);
  });
});
