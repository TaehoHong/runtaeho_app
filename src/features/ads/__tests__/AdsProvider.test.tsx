import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { useUserStore } from '~/stores/user/userStore';
import { createUser } from '~/features/user/models/User';
import { AdsProvider, useAds } from '../AdsProvider';

const mockGatherConsent = jest.fn();
const mockShowPrivacyOptionsForm = jest.fn();
const mockGetConsentInfo = jest.fn();
const mockInitialize = jest.fn();

jest.mock('react-native/Libraries/TurboModule/TurboModuleRegistry', () => {
  const registry = jest.requireActual('react-native/Libraries/TurboModule/TurboModuleRegistry');
  return {
    ...registry,
    get: (name: string) => (name === 'RNGoogleMobileAdsModule' ? {} : registry.get(name)),
  };
});
jest.mock('react-native-google-mobile-ads', () => ({
  __esModule: true,
  default: () => ({ initialize: mockInitialize }),
  TestIds: { ADAPTIVE_BANNER: 'banner', REWARDED: 'rewarded' },
  AdsConsent: {
    gatherConsent: () => mockGatherConsent(),
    showPrivacyOptionsForm: () => mockShowPrivacyOptionsForm(),
    getConsentInfo: () => mockGetConsentInfo(),
  },
}));

const allowed = { canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' };
const denied = { canRequestAds: false, privacyOptionsRequirementStatus: 'REQUIRED' };
const wrapper = ({ children }: React.PropsWithChildren) => <AdsProvider>{children}</AdsProvider>;

beforeEach(() => {
  jest.resetAllMocks();
  useAuthStore.setState({ isLoggedIn: true, sessionGeneration: 1 });
  useUserStore.setState({ currentUser: createUser({ id: 1, nickname: 'First runner' }) });
  mockGatherConsent.mockResolvedValue(allowed);
  mockInitialize.mockResolvedValue(undefined);
});

it.each([allowed, denied])(
  'uses SDK permission after initial consent gathering fails: $canRequestAds',
  async (consent) => {
    mockGatherConsent.mockRejectedValue(new Error('consent update failed'));
    mockGetConsentInfo.mockResolvedValue(consent);
    const { result } = renderHook(useAds, { wrapper });

    await waitFor(() => {
      expect(result.current.ready).toBe(consent.canRequestAds);
      expect(result.current.privacyRequired).toBe(true);
    });
    expect(mockInitialize).toHaveBeenCalledTimes(consent.canRequestAds ? 1 : 0);
  },
);

it.each([allowed, denied])(
  'checks current permission after a failed form: $canRequestAds',
  async (consent) => {
    const failure = new Error('form unavailable');
    mockShowPrivacyOptionsForm.mockRejectedValue(failure);
    mockGetConsentInfo.mockResolvedValue(consent);
    const { result } = renderHook(useAds, { wrapper });
    await waitFor(() => expect(result.current.ready).toBe(true));

    await act(async () => {
      await expect(result.current.showPrivacyOptions()).rejects.toBe(failure);
    });

    expect(mockGetConsentInfo).toHaveBeenCalledTimes(1);
    expect(result.current.ready).toBe(consent.canRequestAds);
    expect(mockInitialize).toHaveBeenCalledTimes(consent.canRequestAds ? 2 : 1);
  },
);

it('does not resume ads from an earlier account’s consent check', async () => {
  let finishConsentCheck!: (consent: typeof allowed) => void;
  mockShowPrivacyOptionsForm.mockRejectedValue(new Error('form unavailable'));
  mockGetConsentInfo.mockReturnValue(
    new Promise((resolve) => {
      finishConsentCheck = resolve;
    }),
  );
  const { result } = renderHook(useAds, { wrapper });
  await waitFor(() => expect(result.current.ready).toBe(true));

  let opening!: Promise<void>;
  act(() => {
    opening = result.current.showPrivacyOptions().catch(() => {});
  });
  await waitFor(() => expect(mockGetConsentInfo).toHaveBeenCalledTimes(1));

  mockGatherConsent.mockResolvedValue(denied);
  act(() => {
    useAuthStore.setState({ sessionGeneration: 2 });
    useUserStore.setState({ currentUser: createUser({ id: 2, nickname: 'Second runner' }) });
  });
  await waitFor(() => expect(mockGatherConsent).toHaveBeenCalledTimes(2));
  await act(async () => {
    finishConsentCheck(allowed);
    await opening;
  });

  expect(result.current.ready).toBe(false);
  expect(mockInitialize).toHaveBeenCalledTimes(1);
});

it('keeps ads paused when the current consent cannot be read after the form fails', async () => {
  const failure = new Error('form unavailable');
  mockShowPrivacyOptionsForm.mockRejectedValue(failure);
  mockGetConsentInfo.mockRejectedValue(new Error('consent unreadable'));
  const { result } = renderHook(useAds, { wrapper });
  await waitFor(() => expect(result.current.ready).toBe(true));

  await act(async () => {
    await expect(result.current.showPrivacyOptions()).rejects.toBe(failure);
  });

  expect(result.current.ready).toBe(false);
  expect(mockInitialize).toHaveBeenCalledTimes(1);
});
