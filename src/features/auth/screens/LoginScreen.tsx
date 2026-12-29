import { useAppTranslation } from '~/i18n';
import React, { useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { applicationId } from 'expo-application';
import Constants from 'expo-constants';
import { SpumCharacterSurface } from '~/features/character/components/SpumCharacterSurface';
import { createGeneratedJsSkiaCharacterRuntime } from '~/features/character/runtime/generatedJsSkiaCharacterRuntime';
import { Text } from '~/shared/components/typography';
import { Icon } from '~/shared/components/ui';
import { GREY, PRIMARY, UI } from '~/shared/styles';
import { useAuthSignIn } from '../hooks/useAuthSignIn';
import { AuthProviderType, supportsSignIn } from '../models/AuthType';
import { useAutoUpdate, UpdateOverlay } from '~/features/updates';
import appProfiles from '../../../../scripts/app-profiles.json';
import { TestEmailLoginForm } from './TestEmailLoginForm';

const MINT_SKY = '#82E8C1';

export const LoginScreen: React.FC = () => {
  const t = useAppTranslation();
  console.log('🔐 [LOGIN] 로그인 화면 렌더링');

  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [runner] = useState(() => {
    const runtime = createGeneratedJsSkiaCharacterRuntime();
    void runtime.setCharacterMotion('MOVE');
    return runtime;
  });

  const [showEmailLogin, setShowEmailLogin] = useState(false);
  const { isLoading, pendingProvider, signInWithGoogle, signInWithApple, signInWithEmail } =
    useAuthSignIn();
  const config = Constants.expoConfig;
  const environment: unknown = config?.extra?.env;
  const canUseEmailLogin =
    environment === 'develop' &&
    config?.scheme === appProfiles[environment].scheme &&
    applicationId === appProfiles[environment].applicationId;

  // OTA 자동 업데이트
  const {
    status: updateStatus,
    progress: updateProgress,
    error: updateError,
    retryCount,
    maxRetries,
    retry: retryUpdate,
    skip: skipUpdate,
  } = useAutoUpdate({ autoStart: true });

  // 업데이트 진행 중 여부 (오버레이 표시 조건)
  const isUpdating =
    updateStatus === 'checking' ||
    updateStatus === 'downloading' ||
    updateStatus === 'applying' ||
    updateStatus === 'error';

  // 로그인 버튼 표시 조건 (업데이트 완료/없음/건너뛰기)
  const showLoginButtons =
    updateStatus === 'done' || updateStatus === 'skipped' || updateStatus === 'idle';

  return (
    <View style={styles.container} testID="login-screen">
      <View style={styles.hero} pointerEvents="none">
        <SpumCharacterSurface
          track="login"
          runtime={runner}
          registerCaptureProvider={false}
          width={width}
          height={Math.min(width, height * 0.5)}
        />
        <LinearGradient
          colors={[PRIMARY[600], '#52E764', '#72E9A3', MINT_SKY, '#82E8C100']}
          locations={[0, 0.28, 0.65, 0.79, 0.97]}
          style={styles.sky}
        />
        <View style={[styles.title, { top: Math.max(insets.top + 8, height * 0.1) }]}>
          <Icon name="title_run" style={styles.titleRun} />
          <Icon name="title_taeho" style={styles.titleTaeho} />
        </View>
      </View>

      {/* 로그인 버튼들 - 업데이트 완료 후에만 표시 */}
      <View style={[styles.buttonContainer, { paddingBottom: Math.max(12, insets.bottom) }]}>
        {showLoginButtons && (
          <>
            {/* Google 로그인 버튼 */}
            <TouchableOpacity
              style={[styles.providerButton, styles.googleButton]}
              onPress={signInWithGoogle}
              disabled={isLoading}
              testID="login-google-button"
            >
              <Icon name="google" style={styles.buttonIcon} />
              <Text
                style={styles.providerText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {pendingProvider === AuthProviderType.GOOGLE
                  ? t('로그인 중...')
                  : t('Google로 시작하기')}
              </Text>
            </TouchableOpacity>

            {/* Apple 로그인 버튼 - iOS 전용 */}
            {supportsSignIn(AuthProviderType.APPLE, Platform.OS) && (
              <TouchableOpacity
                style={[styles.providerButton, styles.appleButton]}
                onPress={signInWithApple}
                disabled={isLoading}
                testID="login-apple-button"
              >
                <Icon name="apple" style={styles.buttonIcon} />
                <Text
                  style={[styles.providerText, styles.appleText]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {pendingProvider === AuthProviderType.APPLE
                    ? t('로그인 중...')
                    : t('Apple로 시작하기')}
                </Text>
              </TouchableOpacity>
            )}
            {canUseEmailLogin && (
              <TouchableOpacity
                style={[styles.providerButton, styles.googleButton]}
                onPress={() => setShowEmailLogin(true)}
                disabled={isLoading}
                accessibilityRole="button"
              >
                <Text style={styles.providerText}>{t('이메일로 로그인')}</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      {showLoginButtons && canUseEmailLogin && showEmailLogin && (
        <TestEmailLoginForm
          isLoading={isLoading}
          onClose={() => setShowEmailLogin(false)}
          onSignIn={signInWithEmail}
        />
      )}

      {/* 업데이트 오버레이 */}
      {isUpdating && (
        <UpdateOverlay
          status={updateStatus as 'checking' | 'downloading' | 'applying' | 'error'}
          progress={updateProgress}
          error={updateError}
          retryCount={retryCount}
          maxRetries={maxRetries}
          onRetry={retryUpdate}
          onSkip={skipUpdate}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREY[50],
  },
  hero: {
    flex: 1,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    backgroundColor: MINT_SKY,
  },
  sky: {
    position: 'absolute',
    top: 0,
    width: '100%',
    height: '46%',
  },
  title: {
    position: 'absolute',
    left: '12%',
    right: '12%',
    height: '25%',
  },
  titleRun: {
    position: 'absolute',
    left: 0,
    width: '70%',
    height: '48%',
  },
  titleTaeho: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: '70%',
    height: '48%',
  },
  buttonContainer: {
    minHeight: '27%',
    justifyContent: 'center',
    paddingHorizontal: UI.margin,
    paddingTop: 12,
    gap: UI.gap,
  },
  providerButton: {
    minHeight: UI.height,
    paddingHorizontal: UI.space,
    paddingVertical: 10,
    width: '100%',
    borderRadius: UI.radius,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: UI.space,
  },
  googleButton: {
    borderColor: GREY[200],
    borderWidth: 1,
    backgroundColor: GREY.WHITE,
  },
  appleButton: { backgroundColor: '#000000' },
  buttonIcon: { width: 20, height: 20 },
  providerText: {
    flexShrink: 1,
    fontSize: UI.body,
    fontWeight: '600',
    color: GREY[900],
  },
  appleText: { color: GREY.WHITE },
  /** ---------- 디버그/기타 기존 스타일 유지 ---------- */
  characterTestButton: {
    width: 240,
    height: 38,
    backgroundColor: '#9C27B0',
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  characterTestButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
