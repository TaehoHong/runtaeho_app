import { t, useAppTranslation } from '~/i18n';
/**
 * ShareEditorScreen
 * 러닝 기록 공유 편집 화면
 *
 * Figma 프로토타입 351:6944 정확 반영
 * - 섹션 배경: #f9fafb
 * - 각 섹션은 흰색 카드로 래핑 (컴포넌트 내부에서 처리)
 */

import { router } from 'expo-router';
import { useFocusEffect } from 'expo-router/react-navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  type ViewStyle,
  View,
} from 'react-native';
import { NativeText as Text } from '~/shared/components/typography';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView, SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { GREY } from '~/shared/styles';
import { getSessionSnapshot, isSessionCurrent } from '~/features/auth/stores/authStore';
import { useScreenLifetime } from '~/shared/hooks/useScreenLifetime';
import type { ShareResult, ShareRunningData } from '../../models/types';
import { useShareEntryTransitionStore } from '../../stores/shareEntryTransitionStore';
import { useShareEditor } from './hooks/useShareEditor';
import { useShareExportSurface } from './hooks/useShareExportSurface';
import { BackgroundSelector } from './components/BackgroundSelector';
import { PoseSelector } from './components/PoseSelector';
import { ShareActions } from './components/ShareActions';
import { SharePreviewCanvas } from './components/SharePreviewCanvas';
import { StatVisibilityToggle } from './components/StatVisibilityToggle';

interface ShareEditorScreenProps {
  runningData: ShareRunningData;
}

const PREVIEW_CORNER_RADIUS = 16;
const EXPORT_CORNER_RADIUS = 0;

export const ShareEditorScreen: React.FC<ShareEditorScreenProps> = ({ runningData }) => {
  return (
    <SafeAreaProvider>
      <ShareEditorContent runningData={runningData} />
    </SafeAreaProvider>
  );
};

const ShareEditorContent: React.FC<ShareEditorScreenProps> = ({ runningData }) => {
  const translate = useAppTranslation();
  const captureLifetime = useScreenLifetime();
  const operationRef = useRef<(() => boolean) | null>(null);
  const [operation, setOperation] = useState<'share' | 'close' | 'reset' | null>(null);
  const endEntryTransition = useShareEntryTransitionStore((state) => state.endEntryTransition);
  const hasCompletedEntryTransitionRef = useRef(false);
  const {
    canvasRef,
    selectedBackground,
    selectedPose,
    statElements,
    isLoading,
    avatarVisible,
    animationTime,
    setSelectedBackground,
    setSelectedPose,
    setAnimationTime,
    updateStatTransform,
    toggleStatVisibility,
    toggleAvatarVisibility,
    shareResult,
    resetAll,
    restoreRunningResultDefaults,
    prepareSceneForCapture,
    characterTransform,
    updateCharacterPosition,
    updateCharacterScale,
    updateCharacterRotation,
  } = useShareEditor({ runningData });
  const {
    exportStageRef,
    isExportSurfaceVisible,
    syncPreviewViewport,
    syncPreviewViewportForScroll,
    handleExportStageLayout,
    prepareExportSurface,
    restorePreviewSurface,
  } = useShareExportSurface({
    previewRef: canvasRef,
    isLoading,
  });

  useFocusEffect(
    useCallback(() => {
      setOperation(null);
      return () => {
        operationRef.current = null;
      };
    }, []),
  );

  function startOperation(kind: NonNullable<typeof operation>) {
    const isFocused = captureLifetime();
    const session = getSessionSnapshot();
    if (operationRef.current?.() || !isFocused()) return;
    const isCurrent = () =>
      operationRef.current === isCurrent && isFocused() && isSessionCurrent(session);
    operationRef.current = isCurrent;
    setOperation(kind);
    return isCurrent;
  }

  function finishOperation(isCurrent: () => boolean) {
    if (operationRef.current === isCurrent) {
      setOperation(null);
      operationRef.current = null;
    }
  }

  async function closeEditor(isCurrent: () => boolean) {
    try {
      await restoreRunningResultDefaults(isCurrent);
      if (!isCurrent()) return false;
      await resetAll({ syncCharacter: false });
      if (!isCurrent()) return false;
      router.back();
      return true;
    } catch (error) {
      if (isCurrent()) {
        console.warn('[ShareEditorScreen] Failed to restore running result defaults:', error);
        Alert.alert(t('복원 실패'), t('러닝 결과 화면 복원에 실패했습니다. 다시 시도해주세요.'));
      }
      return false;
    }
  }

  async function handleShare() {
    if (isLoading) return;
    const isCurrent = startOperation('share');
    if (!isCurrent) return;
    let result: ShareResult = { success: false, cancelled: true };
    let closing = false;
    try {
      try {
        // Resolve the tapped photo before layout can pick up a fallback background.
        await prepareSceneForCapture(isCurrent);
        if (!isCurrent()) return;
        const bounds = await prepareExportSurface();
        if (isCurrent()) result = await shareResult(exportStageRef, bounds, isCurrent);
      } catch (error) {
        if (isCurrent()) {
          console.warn('[ShareEditorScreen] Share preparation failed:', error);
          result = { success: false, message: t('캡처 및 공유에 실패했습니다.') };
        }
      } finally {
        if (operationRef.current === isCurrent) await restorePreviewSurface();
      }

      if (!isCurrent()) return;
      if (result.success) closing = await closeEditor(isCurrent);
      else if (!result.cancelled && result.message) Alert.alert(t('공유 실패'), result.message);
    } finally {
      if (!closing) finishOperation(isCurrent);
    }
  }

  async function handleClose() {
    const isCurrent = startOperation('close');
    if (!isCurrent) return;
    let closing = false;
    try {
      closing = await closeEditor(isCurrent);
    } finally {
      if (!closing) finishOperation(isCurrent);
    }
  }

  async function handleReset() {
    const isCurrent = startOperation('reset');
    if (!isCurrent) return;
    try {
      await resetAll({ isCurrent });
    } finally {
      finishOperation(isCurrent);
    }
  }

  const handlePreviewScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      syncPreviewViewportForScroll(event.nativeEvent.contentOffset.y);
    },
    [syncPreviewViewportForScroll],
  );

  const handleRootLayout = useCallback(() => {
    if (hasCompletedEntryTransitionRef.current) {
      return;
    }

    hasCompletedEntryTransitionRef.current = true;
    requestAnimationFrame(() => {
      endEntryTransition();
    });
  }, [endEntryTransition]);

  useEffect(
    () => () => {
      endEntryTransition();
    },
    [endEntryTransition],
  );

  return (
    <View style={styles.container} testID="share-editor-root" onLayout={handleRootLayout}>
      <GestureHandlerRootView style={styles.container}>
        <View
          pointerEvents={isExportSurfaceVisible ? 'none' : 'auto'}
          style={[styles.editorShell, isExportSurfaceVisible && styles.editorShellHidden]}
          testID="share-editor-shell"
        >
          <SafeAreaView
            edges={['top']}
            style={styles.headerSafeArea}
            testID="share-editor-header-safe-area"
          >
            {/* 헤더 */}
            <View style={styles.header}>
              <TouchableOpacity
                onPress={handleClose}
                style={styles.closeButton}
                testID="share-editor-close-button"
                accessibilityRole="button"
                accessibilityLabel={translate('닫기')}
                accessibilityState={{ disabled: operation !== null, busy: operation === 'close' }}
                disabled={operation !== null}
              >
                <Ionicons name="close" size={24} color={GREY[600]} />
              </TouchableOpacity>
              <View pointerEvents="none" style={styles.headerTitleContainer}>
                <Text style={styles.headerTitle}>{translate('기록 공유')}</Text>
              </View>
              <View style={styles.headerActions}>
                <TouchableOpacity
                  onPress={handleReset}
                  style={styles.resetButton}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: operation !== null, busy: operation === 'reset' }}
                  disabled={operation !== null}
                >
                  <Text style={styles.resetButtonText}>{translate('초기화')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </SafeAreaView>

          <View style={styles.scrollViewport}>
            <ScrollView
              testID="share-editor-scroll"
              pointerEvents={operation === null ? 'auto' : 'none'}
              accessibilityElementsHidden={operation !== null}
              importantForAccessibility={operation === null ? 'auto' : 'no-hide-descendants'}
              style={styles.scrollView}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              automaticallyAdjustContentInsets={false}
              automaticallyAdjustsScrollIndicatorInsets={false}
              contentInsetAdjustmentBehavior="never"
              onScroll={handlePreviewScroll}
              scrollEventThrottle={16}
            >
              {/* 미리보기 캔버스 (전역 Character host + RN 오버레이) */}
              <View style={styles.previewContainer} onLayout={syncPreviewViewport}>
                <SharePreviewCanvas
                  onTrack={selectedBackground.sceneId === 'apricot'}
                  ref={canvasRef}
                  statElements={statElements}
                  onStatTransformChange={updateStatTransform}
                  runningData={runningData}
                  onCharacterPositionChange={updateCharacterPosition}
                  onCharacterScaleChange={updateCharacterScale}
                  onCharacterRotationChange={updateCharacterRotation}
                  characterTransform={characterTransform}
                  avatarVisible={avatarVisible}
                  cornerRadius={PREVIEW_CORNER_RADIUS}
                />
                {isLoading && (
                  <View style={styles.previewLoadingOverlay}>
                    <ActivityIndicator size="large" color={GREY[600]} />
                    <Text style={styles.loadingText}>{translate('캐릭터 준비 중...')}</Text>
                  </View>
                )}
              </View>

              {!isLoading && (
                <>
                  {/* 포즈 선택 - 카드 래핑 포함 + 타임라인 슬라이더 */}
                  <PoseSelector
                    selectedPose={selectedPose}
                    onSelect={setSelectedPose}
                    disabled={operation !== null}
                    sliderValue={animationTime}
                    onSliderChange={setAnimationTime}
                  />

                  {/* 기록 항목 표시/숨김 토글 - 카드 래핑 포함 */}
                  <StatVisibilityToggle
                    statElements={statElements}
                    onToggle={toggleStatVisibility}
                    avatarVisible={avatarVisible}
                    onAvatarToggle={toggleAvatarVisibility}
                  />

                  {/* 배경 선택 - 카드 래핑 포함 */}
                  <BackgroundSelector
                    selectedBackground={selectedBackground}
                    onSelect={setSelectedBackground}
                  />
                </>
              )}
            </ScrollView>
          </View>

          {/* 취소/공유 버튼 */}
          {!isLoading && (
            <SafeAreaView
              edges={['bottom']}
              style={styles.actionsSafeArea}
              testID="share-editor-actions-safe-area"
            >
              <ShareActions
                onShare={handleShare}
                onCancel={handleClose}
                isLoading={operation === 'share'}
                disabled={operation !== null}
              />
            </SafeAreaView>
          )}
        </View>
        {isExportSurfaceVisible && (
          <View pointerEvents="auto" style={styles.exportSurface} testID="share-export-surface">
            <View style={styles.exportTopMask} testID="share-export-top-mask" />
            <View style={styles.exportCenterRow}>
              <View style={styles.exportSideMask} />
              <View
                onLayout={handleExportStageLayout}
                style={styles.exportStageContainer}
                testID="share-export-stage-container"
              >
                <SharePreviewCanvas
                  onTrack={selectedBackground.sceneId === 'apricot'}
                  ref={exportStageRef}
                  statElements={statElements}
                  onStatTransformChange={updateStatTransform}
                  runningData={runningData}
                  onCharacterPositionChange={updateCharacterPosition}
                  onCharacterScaleChange={updateCharacterScale}
                  onCharacterRotationChange={updateCharacterRotation}
                  characterTransform={characterTransform}
                  avatarVisible={avatarVisible}
                  interactive={false}
                  containerPadding={false}
                  cornerRadius={EXPORT_CORNER_RADIUS}
                />
              </View>
              <View style={styles.exportSideMask} />
            </View>
            <View style={styles.exportBottomMask}>
              <View style={styles.exportLoadingContainer} testID="share-export-loader">
                <ActivityIndicator size="small" color={GREY[600]} />
                <Text style={styles.exportLoadingText}>{t('이미지 준비 중...')}</Text>
              </View>
            </View>
          </View>
        )}
      </GestureHandlerRootView>
    </View>
  );
};

const HEADER_SAFE_AREA_STYLE: ViewStyle = {
  backgroundColor: GREY.WHITE,
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  editorShell: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  editorShellHidden: {
    opacity: 0,
  },
  headerSafeArea: HEADER_SAFE_AREA_STYLE,
  header: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: GREY[100],
    backgroundColor: GREY.WHITE,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleContainer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: GREY[900],
    fontFamily: 'Pretendard-SemiBold',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 'auto',
  },
  resetButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  resetButtonText: {
    fontSize: 14,
    color: GREY[500],
    fontFamily: 'Pretendard-Regular',
  },
  scrollView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scrollContent: {
    paddingTop: 0,
    paddingBottom: 16,
  },
  scrollViewport: {
    flex: 1,
  },
  actionsSafeArea: {
    backgroundColor: GREY.WHITE,
  },
  previewContainer: {
    marginBottom: 14,
  },
  previewLoadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    backgroundColor: 'rgba(249, 250, 251, 0.92)',
  },
  loadingText: {
    fontSize: 14,
    color: GREY[500],
    fontFamily: 'Pretendard-Regular',
  },
  exportSurface: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
  },
  exportTopMask: {
    flex: 1,
    backgroundColor: GREY.WHITE,
  },
  exportCenterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  exportStageContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportSideMask: {
    flex: 1,
    alignSelf: 'stretch',
    backgroundColor: GREY.WHITE,
  },
  exportBottomMask: {
    flex: 1,
    backgroundColor: GREY.WHITE,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 20,
    paddingBottom: 24,
  },
  exportLoadingContainer: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: GREY[100],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  exportLoadingText: {
    fontSize: 13,
    color: GREY[600],
    fontFamily: 'Pretendard-Medium',
  },
});

export default ShareEditorScreen;
