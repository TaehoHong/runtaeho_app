import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { useFocusEffect, useIsFocused } from 'expo-router/react-navigation';
import { GREY } from '~/shared/styles';
import type { Item } from '~/features/avatar';
import { CharacterLoadingState } from '~/features/character/session/components/CharacterLoadingState';
import { useCharacterBootstrap } from '~/features/character/session/hooks';
import { characterService } from '~/features/character/session/services/CharacterService';
import { LoadingView } from '~/shared/components';
import { usePermissionRequest } from '~/shared/hooks/usePermissionRequest';
import { HealthPermissionModal } from '~/features/healthImport/components/HealthPermissionModal';
import { useHealthPermissionModal } from '~/features/healthImport/hooks/useHealthPermissionModal';
import { ViewState, RunningState, useAppStore } from '~/stores/app/appStore';
import { useLeagueCheckStore } from '~/stores/league/leagueCheckStore';
import { useAuthStore } from '~/features/auth/stores/authStore';
import { useUserStore } from '~/stores/user/userStore';
import { useCharacterStore } from '~/stores/character/characterStore';
import { useLeagueCheck } from '~/features/league/hooks/useLeagueCheck';
import { useLeagueResultNavigation } from '~/features/league/hooks/useLeagueResultNavigation';
import { RunningProvider } from '../../contexts/RunningContext';
import { RunningControlPanel } from './RunningControlPanel';
import { useRunningViewport } from './useRunningViewport';

/**
 * 메인 러닝 화면
 * 로딩/로드 상태에 따라 UI 분기
 * 캐릭터 컴포넌트 + 상태별 컴트롤 패널
 */
export function RunningScreen() {
  const isRunningActive = useIsFocused();
  const viewState = useAppStore((state) => state.viewState);
  const runningState = useAppStore((state) => state.runningState);
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const sessionGeneration = useAuthStore((state) => state.sessionGeneration);
  const currentUser = useUserStore((state) => state.currentUser);
  const equippedItems = useUserStore((state) => state.equippedItems);
  const hairColor = useUserStore((state) => state.hairColor);

  // 리그 결과 확인용 상태
  useLeagueResultNavigation();
  const { checkUncheckedLeagueResult } = useLeagueCheck();

  const { requestPermissionsOnFirstLogin, isPermissionChecked } = usePermissionRequest();
  const {
    visible: isHealthPermissionModalVisible,
    showIfNeeded: showHealthPermissionModalIfNeeded,
    requestPermission: requestHealthPermission,
  } = useHealthPermissionModal();

  const isInitialMount = useRef(true);
  const hasRequestedPermissionRef = useRef(false);
  const hasInitializedCharacterRef = useRef(false);
  const focusSyncInFlightRef = useRef(false);
  const [presentedCharacter, setPresentedCharacter] = useState<{
    sessionGeneration: number;
    hardResetCount: number;
  } | null>(null);
  const isCharacterSurfaceVisible = useCharacterStore((state) => state.isSurfaceVisible);
  const hardResetCount = useCharacterStore((state) => state.debugCounters.hardResetCount);

  const getInitialAvatarPayload = useCallback(() => {
    if (!currentUser) {
      return null;
    }

    const items = Object.values(equippedItems).filter((item): item is Item => !!item);

    return {
      items,
      hairColor,
    };
  }, [currentUser, equippedItems, hairColor]);

  const {
    isReady: isCharacterReady,
    isCharacterStarted: characterStarted,
    isInitialAvatarSynced,
    startCharacter,
  } = useCharacterBootstrap({
    waitForAvatar: false,
    timeout: 5000,
    startDelay: 500,
    autoStart: false,
    getInitialAvatarPayload,
  });

  const isLoading = viewState === ViewState.Loading;
  const hasPresentedCharacter =
    presentedCharacter !== null &&
    presentedCharacter.sessionGeneration === sessionGeneration &&
    presentedCharacter.hardResetCount === hardResetCount;
  const isCharacterSectionLoading =
    !characterStarted ||
    !isCharacterSurfaceVisible ||
    (!hasPresentedCharacter && (!isCharacterReady || !isInitialAvatarSynced));

  useLayoutEffect(() => {
    if (!isLoggedIn || !isCharacterSurfaceVisible) {
      setPresentedCharacter(null);
    } else if (
      isRunningActive &&
      isCharacterReady &&
      isInitialAvatarSynced &&
      !hasPresentedCharacter
    ) {
      setPresentedCharacter({ sessionGeneration, hardResetCount });
    }
  }, [
    hardResetCount,
    hasPresentedCharacter,
    isInitialAvatarSynced,
    isLoggedIn,
    isRunningActive,
    isCharacterReady,
    isCharacterSurfaceVisible,
    sessionGeneration,
  ]);

  console.log(
    '🏃 [RunningScreen] 렌더링, viewState:',
    viewState,
    'runningState:',
    runningState,
    'isLoggedIn:',
    isLoggedIn,
    'isCharacterReady:',
    isCharacterReady,
  );

  useEffect(() => {
    console.log('🔄 [RunningScreen] 컴포넌트 마운트');

    if (isLoggedIn && isRunningActive) {
      console.log('🎮 [RunningScreen] 로그인 완료 - 캐릭터 시작');
      startCharacter();
    }

    return () => {
      console.log('🔄 [RunningScreen] 컴포넌트 언마운트');
    };
  }, [isLoggedIn, isRunningActive, startCharacter]);

  /**
   * 화면 포커스 시 캐릭터 동기화 및 리그 결과 재확인
   */
  useFocusEffect(
    useCallback(() => {
      if (!isRunningActive) {
        return;
      }

      if (!isInitialAvatarSynced) {
        return;
      }

      // 최초 마운트 시에는 아바타 동기화만 (리그 결과 확인은 별도 useEffect에서)
      if (isInitialMount.current) {
        console.log('🔄 [RunningScreen] 최초 포커스 - 리그 결과 확인은 캐릭터 로딩 완료 후 실행');
        isInitialMount.current = false;
        return;
      }

      // 러닝 중이면 리그 결과 재확인 스킵
      if (runningState !== RunningState.Stopped) {
        console.log('🔄 [RunningScreen] 러닝 중 - 리그 결과 재확인 스킵');
      } else {
        // 탭 전환 시에만 리그 결과 재확인 (최초 마운트는 별도 useEffect에서 처리)
        console.log('🔄 [RunningScreen] 화면 포커스 (탭 전환) - 리그 결과 재확인');
        useLeagueCheckStore.getState().allowRecheck();
        checkUncheckedLeagueResult();
      }

      // 아바타 동기화
      console.log('🔄 [RunningScreen] 화면 포커스 - 아바타 동기화');
      if (focusSyncInFlightRef.current) {
        return;
      }

      focusSyncInFlightRef.current = true;
      void characterService
        .runWhenReady(
          async () => {
            try {
              const currentState = useUserStore.getState();
              const items = Object.values(currentState.equippedItems).filter(
                (item): item is Item => !!item,
              );
              const syncResult = await characterService.syncAvatar(items, currentState.hairColor, {
                waitForReady: false,
              });
              console.log(
                `✅ [RunningScreen] 포커스 동기화 완료 (${items.length}개, result=${syncResult})`,
              );
            } catch (error) {
              console.error('❌ [RunningScreen] 포커스 동기화 실패:', error);
            }
          },
          { waitForAvatar: false, timeoutMs: 3000, forceReadyOnTimeout: true },
        )
        .finally(() => {
          focusSyncInFlightRef.current = false;
        });
    }, [isInitialAvatarSynced, isRunningActive, runningState, checkUncheckedLeagueResult]),
  );

  /**
   * 🔑 리그 결과 확인 - 캐릭터 로딩 완료 + 권한 체크 완료 후 실행
   */
  const hasCheckedLeagueRef = useRef(false);
  useEffect(() => {
    // 조건: 캐릭터 준비됨 + 권한 체크 완료 + 러닝 중 아님 + 최초 1회만
    if (
      !isRunningActive ||
      !isCharacterReady ||
      !isInitialAvatarSynced ||
      !isPermissionChecked ||
      runningState !== RunningState.Stopped
    ) {
      return;
    }

    if (hasCheckedLeagueRef.current) {
      return;
    }
    hasCheckedLeagueRef.current = true;

    // 리그 결과 확인 (맨 마지막)
    console.log('🏆 [RunningScreen] Character + 권한 준비 완료 → 리그 결과 확인');
    useLeagueCheckStore.getState().allowRecheck();
    checkUncheckedLeagueResult();
  }, [
    isInitialAvatarSynced,
    isRunningActive,
    isCharacterReady,
    isPermissionChecked,
    runningState,
    checkUncheckedLeagueResult,
  ]);

  /**
   * Android 시스템 뒤로가기 차단
   * 러닝 중(Running/Paused)에는 화면 이탈을 방지하기 위해 백 버튼을 소비
   */
  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }

    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      const shouldBlockBack =
        runningState === RunningState.Running || runningState === RunningState.Paused;

      if (shouldBlockBack) {
        console.log('🛑 [RunningScreen] 러닝 중 시스템 뒤로가기 차단');
        return true;
      }

      return false;
    });

    return () => {
      backHandler.remove();
    };
  }, [runningState]);

  /**
   * 백그라운드 ↔ 포그라운드 전환 감지 및 캐릭터 재초기화
   * 캐릭터는 백그라운드에서 리셋될 수 있으므로 포그라운드 복귀 시 재초기화 필요
   */
  useEffect(() => {
    if (!isRunningActive) {
      return;
    }

    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        console.log('🔄 [RunningScreen] 포그라운드 복귀 - 캐릭터 재초기화');
        void characterService.runWhenReady(
          async () => {
            try {
              const currentState = useUserStore.getState();
              const currentRunningState = useAppStore.getState().runningState;
              const items = Object.values(currentState.equippedItems).filter(
                (item): item is Item => !!item,
              );

              if (
                currentRunningState === RunningState.Running ||
                currentRunningState === RunningState.Paused ||
                currentRunningState === RunningState.Finished
              ) {
                const syncResult = await characterService.syncAvatar(
                  items,
                  currentState.hairColor,
                  {
                    waitForReady: false,
                  },
                );
                console.log(
                  `✅ [RunningScreen] 포그라운드 재동기화 완료 (${items.length}개, result=${syncResult})`,
                );
                return;
              }

              await characterService.initCharacter(items, currentState.hairColor);
              console.log(`✅ [RunningScreen] 포그라운드 재초기화 완료 (${items.length}개)`);
            } catch (error) {
              console.error('❌ [RunningScreen] 포그라운드 재초기화 실패:', error);
            }
          },
          { waitForAvatar: false, timeoutMs: 3000, forceReadyOnTimeout: true },
        );
      }
    });

    return () => {
      subscription.remove();
    };
  }, [isRunningActive]);

  useEffect(() => {
    if (
      !isRunningActive ||
      !isCharacterReady ||
      !isInitialAvatarSynced ||
      hasInitializedCharacterRef.current
    ) {
      return;
    }

    hasInitializedCharacterRef.current = true;
    console.log('[RunningScreen] ✅ Renderer Ready! 초기화 시작');

    void characterService.runWhenReady(
      async () => {
        try {
          if (runningState !== RunningState.Stopped) {
            console.log('✅ [RunningScreen] 초기화 완료 (러닝 중 상태 유지)');
          } else {
            await characterService.stopCharacter();
            console.log('✅ [RunningScreen] 초기화 완료 (캐릭터 정지 상태 적용)');
          }
        } catch (error) {
          console.error('❌ [RunningScreen] 초기화 실패:', error);
        } finally {
          if (!hasRequestedPermissionRef.current) {
            hasRequestedPermissionRef.current = true;
            console.log('📱 [RunningScreen] 캐릭터 로딩 완료 → 권한 요청 시작');
            await requestPermissionsOnFirstLogin();
            await showHealthPermissionModalIfNeeded();
          }
        }
      },
      { waitForAvatar: false, timeoutMs: 3000, forceReadyOnTimeout: true },
    );
  }, [
    isInitialAvatarSynced,
    isRunningActive,
    isCharacterReady,
    requestPermissionsOnFirstLogin,
    runningState,
    showHealthPermissionModalIfNeeded,
  ]);

  useEffect(() => {
    if (!isRunningActive || !isCharacterReady || !isInitialAvatarSynced) {
      hasInitializedCharacterRef.current = false;
    }
  }, [isInitialAvatarSynced, isRunningActive, isCharacterReady]);

  const { characterViewportRef, syncCharacterViewport } = useRunningViewport({
    isRunningActive,
    characterStarted,
    isLoggedIn,
    sessionGeneration,
    isLoading,
  });

  if (isLoading) {
    console.log('⏳ [RunningScreen] 로딩 상태');
  } else {
    console.log('✅ [RunningScreen] Loaded 상태 - Character + 컴트롤 패널 표시');
  }

  return (
    <RunningProvider isCharacterReady={isRunningActive ? isCharacterReady : false}>
      <View style={styles.container} testID="running-root">
        {isRunningActive && isLoggedIn && (
          <View style={[styles.characterContainer, isLoading && styles.hiddenContainer]}>
            <CharacterLoadingState
              isLoading={isCharacterSectionLoading}
              variant="running"
              minDisplayTime={500}
            >
              <View
                ref={characterViewportRef}
                style={styles.characterView}
                onLayout={syncCharacterViewport}
                collapsable={false}
              />
            </CharacterLoadingState>
          </View>
        )}

        {/* 컴트롤 패널 - Loading 상태일 때는 숨김 */}
        <View style={[styles.controlPanelContainer, isLoading && styles.hiddenContainer]}>
          <RunningControlPanel />
        </View>

        {/* 알림 들 (iOS alert 대응) */}
        <RunningAlerts />
        <HealthPermissionModal
          visible={isHealthPermissionModalVisible}
          onRequestPermission={requestHealthPermission}
        />

        {/* Loading 오버레이 - 캐릭터가 백그라운드에서 초기화되는 동안 표시 */}
        {isLoading && (
          <View style={styles.loadingOverlay}>
            <LoadingView
              onAppear={() => {
                console.log('📎 [RunningScreen] 로딩 화면 나타나는 중...');
              }}
            />
          </View>
        )}
      </View>
    </RunningProvider>
  );
}

/**
 * 러닝 관련 알림들
 */
const RunningAlerts: React.FC = () => {
  // TODO: 이전 러닝 데이터 복구 알림
  // TODO: 위치 권한 필요 알림

  return null;
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  characterContainer: {
    flex: 0.5, // 화면 상단 50%
    backgroundColor: 'transparent',
  },
  characterView: {
    flex: 1,
    width: '100%',
  },
  controlPanelContainer: {
    flex: 0.5, // 화면 하단 50%
    backgroundColor: GREY[50],
    borderTopColor: '#ddd',
  },
  // Loading 상태에서 캐릭터 컴포넌트 숨김 (opacity 기반)
  hiddenContainer: {
    opacity: 0,
    pointerEvents: 'none',
  },
  // Loading 오버레이 - 전체 화면 덮기
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 100,
  },
});
