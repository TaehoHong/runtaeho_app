import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform, TurboModuleRegistry } from 'react-native';
import {
  getSessionSnapshot,
  isSessionCurrent,
  useAuthStore,
  type SessionSnapshot,
} from '~/features/auth/stores/authStore';
import { useUserStore } from '~/stores/user/userStore';
import { getAdConfiguration } from './config';

type AdsSdk = typeof import('react-native-google-mobile-ads');
type ConsentInfo = Awaited<ReturnType<AdsSdk['AdsConsent']['getConsentInfo']>>;
interface AdsContextValue {
  sdk: AdsSdk | null;
  ready: boolean;
  bannerId: string;
  rewardedId: string;
  privacyRequired: boolean;
  showPrivacyOptions: () => Promise<void>;
}
const AdsContext = createContext<AdsContextValue>({
  sdk: null,
  ready: false,
  bannerId: '',
  rewardedId: '',
  privacyRequired: false,
  showPrivacyOptions: async () => {},
});

// Older installed binaries and web must not import a module requiring native bindings.
const configuration = getAdConfiguration(Platform.OS, __DEV__);
const sdk: AdsSdk | null =
  configuration && TurboModuleRegistry.get('RNGoogleMobileAdsModule')
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('react-native-google-mobile-ads')
    : null;

export function AdsProvider({ children }: { children: React.ReactNode }) {
  const loggedIn = useAuthStore((state) => state.isLoggedIn);
  const generation = useAuthStore((state) => state.sessionGeneration);
  const userId = useUserStore((state) => state.currentUser?.id ?? null);
  const [readySession, setReadySession] = useState<SessionSnapshot | null>(null);
  const [privacyRequirement, setPrivacyRequirement] = useState<{
    session: SessionSnapshot;
    required: boolean;
  } | null>(null);
  const operationId = useRef(0);

  const applyConsent = useCallback(
    async (info: ConsentInfo, session: SessionSnapshot, isCurrent: () => boolean) => {
      if (!sdk || !isCurrent()) return;
      setPrivacyRequirement({
        session,
        required: info.privacyOptionsRequirementStatus === 'REQUIRED',
      });
      if (!info.canRequestAds) return;
      await sdk.default().initialize();
      if (isCurrent()) setReadySession(session);
    },
    [],
  );

  const showPrivacyOptions = useCallback(async () => {
    if (!sdk || !useAuthStore.getState().isLoggedIn) return;
    const session = getSessionSnapshot();
    const operation = ++operationId.current;
    const isCurrent = () => operationId.current === operation && isSessionCurrent(session);
    setReadySession(null);
    let info: ConsentInfo;
    try {
      info = await sdk.AdsConsent.showPrivacyOptionsForm();
    } catch (formError) {
      if (isCurrent()) {
        try {
          const currentInfo = await sdk.AdsConsent.getConsentInfo();
          await applyConsent(currentInfo, session, isCurrent);
        } catch {
          console.warn('[Ads] Current consent unavailable after the privacy form failed');
        }
      }
      throw formError;
    }
    await applyConsent(info, session, isCurrent);
  }, [applyConsent]);

  useEffect(() => {
    setReadySession(null);
    if (!loggedIn || !sdk) return;

    const session = getSessionSnapshot();
    const operation = ++operationId.current;
    const isCurrent = () => operationId.current === operation && isSessionCurrent(session);
    void sdk.AdsConsent.gatherConsent()
      .catch((error) => {
        if (!isCurrent()) throw error;
        return sdk.AdsConsent.getConsentInfo();
      })
      .then((info) => applyConsent(info, session, isCurrent))
      .catch(() => {
        if (isCurrent()) console.warn('[Ads] Consent or initialization unavailable');
      });
    return () => {
      operationId.current += 1;
    };
  }, [loggedIn, generation, userId, applyConsent]);

  const isOwnedByCurrentSession = (session: SessionSnapshot | undefined | null) =>
    loggedIn && session?.generation === generation && session.userId === userId;
  const ready = isOwnedByCurrentSession(readySession);
  const privacyRequired =
    isOwnedByCurrentSession(privacyRequirement?.session) && Boolean(privacyRequirement?.required);

  return (
    <AdsContext.Provider
      value={{
        sdk,
        ready,
        bannerId: configuration?.development
          ? (sdk?.TestIds.ADAPTIVE_BANNER ?? '')
          : (configuration?.bannerId ?? ''),
        rewardedId: configuration?.development
          ? (sdk?.TestIds.REWARDED ?? '')
          : (configuration?.rewardedId ?? ''),
        privacyRequired,
        showPrivacyOptions,
      }}
    >
      {children}
    </AdsContext.Provider>
  );
}

export const useAds = () => useContext(AdsContext);
