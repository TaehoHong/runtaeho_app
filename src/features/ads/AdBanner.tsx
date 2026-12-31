import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useIsFocused, useRoute } from 'expo-router/react-navigation';
import { getSentryEnvironment, reportMessage } from '~/config/sentry';
import { Text } from '~/shared/components/typography';
import { GREY } from '~/shared/styles';
import { useAppTranslation } from '~/i18n';
import { useUserStore } from '~/stores/user/userStore';
import { useAds } from './AdsProvider';

export function AdBanner({
  visible = true,
  inline = false,
}: {
  visible?: boolean;
  inline?: boolean;
}) {
  const { sdk, ready, bannerId } = useAds();
  const isAdFree = useUserStore((state) => state.currentUser?.isAdFree);
  if (!sdk || !ready || isAdFree !== false) return null;
  return <ActiveBanner sdk={sdk} bannerId={bannerId} visible={visible} inline={inline} />;
}

function ActiveBanner({
  sdk,
  bannerId,
  visible,
  inline,
}: {
  sdk: NonNullable<ReturnType<typeof useAds>['sdk']>;
  bannerId: string;
  visible: boolean;
  inline: boolean;
}) {
  const t = useAppTranslation();
  const focused = useIsFocused();
  const route = useRoute();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const active = focused && foreground && visible;
  const [hasActivated, setHasActivated] = useState(active);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setForeground(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (active) {
      setHasActivated(true);
      setFailed(false);
    }
  }, [active]);
  if (!hasActivated) return null;
  const Banner = sdk.BannerAd;
  const bannerSize = inline
    ? { size: sdk.BannerAdSize.INLINE_ADAPTIVE_BANNER, maxHeight: 100 }
    : { size: sdk.BannerAdSize.ANCHORED_ADAPTIVE_BANNER };
  // Visibility changes preserve the loaded native ad; consent readiness owns disposal.
  return (
    <View style={[styles.container, !active && styles.hidden]} testID="ad-banner">
      {!failed && (
        <>
          <Text style={styles.label}>{t('광고')}</Text>
          <Banner
            unitId={bannerId}
            {...bannerSize}
            requestOptions={{ requestNonPersonalizedAdsOnly: true }}
            onAdFailedToLoad={(error) => {
              setFailed(true);
              if (getSentryEnvironment() === 'develop') {
                const code = error && 'code' in error ? error.code : undefined;
                const safeCode =
                  typeof code === 'string' && /^googleMobileAds\/[a-z0-9-]{1,64}$/.test(code)
                    ? code
                    : 'unknown';
                const message = `[Ads] Banner unavailable ${route.name} ${safeCode}`;
                console.warn(message);
                reportMessage(message, 'warning');
              } else {
                console.warn('[Ads] Banner unavailable');
              }
            }}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { display: 'none' },
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    minHeight: 90,
    paddingVertical: 12,
    marginVertical: 16,
    borderTopWidth: 1,
    borderColor: GREY[100],
  },
  label: { color: GREY[600], fontSize: 11, marginBottom: 4 },
});
