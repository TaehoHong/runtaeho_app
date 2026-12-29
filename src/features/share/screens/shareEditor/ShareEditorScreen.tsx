import { Card } from '~/shared/components/ui/Card';
import { t, useAppTranslation } from '~/i18n';
/**
 * ShareEditorScreen
 * 러닝 기록 공유 편집 화면
 *
 * 미리보기와 하단 액션은 고정하고 편집 도구만 스크롤한다.
 */

import { router } from 'expo-router';
import { useFocusEffect } from 'expo-router/react-navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { GREY, UI } from '~/shared/styles';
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

const EXPORT_CORNER_RADIUS = 0;
// 기본 포즈·표시 버튼과 미리보기 상하 여백. 낮은 화면에서는 조작부가 절반을 넘지 않게 한다.
const CONTROLS_AND_PADDING = 256;

export const ShareEditorScreen: React.FC<ShareEditorScreenProps> = ({ runningData }) => {
  return (
    <SafeAreaProvider>
      <ShareEditorContent runningData={runningData} />
    </SafeAreaProvider>
  );
};

const ShareEditorContent: React.FC<ShareEditorScreenProps> = ({ runningData }) => {
  const translate = useAppTranslation();
  const [bodyHeight, setBodyHeight] = useState(0);
  const previewMaxHeight = bodyHeight
    ? Math.max(bodyHeight - CONTROLS_AND_PADDING, bodyHeight * 0.52)
    : undefined;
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
    updateStatColor,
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
          result = {
            success: false,
            message: t('캡처 및 공유에 실패했습니다.'),
          };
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
                accessibilityState={{
                  disabled: operation !== null,
                  busy: operation === 'close',
                }}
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
                  accessibilityState={{
                    disabled: operation !== null,
                    busy: operation === 'reset',
                  }}
                  disabled={operation !== null}
                >
                  <Ionicons name="refresh" size={14} color={GREY[700]} accessible={false} />
                  <Text style={styles.resetButtonText}>{translate('초기화')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </SafeAreaView>

          <View
            testID="share-editor-body"
            style={styles.container}
            onLayout={({ nativeEvent }) => setBodyHeight(nativeEvent.layout.height)}
            pointerEvents={operation === null ? 'auto' : 'none'}
            accessibilityElementsHidden={operation !== null}
            importantForAccessibility={operation === null ? 'auto' : 'no-hide-descendants'}
          >
            {/* 미리보기 캔버스 (전역 Character host + RN 오버레이) */}
            <View style={styles.previewContainer} onLayout={syncPreviewViewport}>
              <SharePreviewCanvas
                onTrack={selectedBackground.sceneId === 'apricot'}
                ref={canvasRef}
                maxHeight={previewMaxHeight}
                onStatColorChange={updateStatColor}
                statElements={statElements}
                onStatTransformChange={updateStatTransform}
                runningData={runningData}
                onCharacterPositionChange={updateCharacterPosition}
                onCharacterScaleChange={updateCharacterScale}
                onCharacterRotationChange={updateCharacterRotation}
                characterTransform={characterTransform}
                avatarVisible={avatarVisible}
                cornerRadius={UI.radius}
              />
              {isLoading && (
                <View style={styles.previewLoadingOverlay}>
                  <ActivityIndicator size="large" color={GREY[600]} />
                  <Text style={styles.loadingText}>{translate('캐릭터 준비 중...')}</Text>
                </View>
              )}
            </View>
            <ScrollView
              testID="share-editor-scroll"
              style={styles.scrollView}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator
              automaticallyAdjustContentInsets={false}
              automaticallyAdjustsScrollIndicatorInsets={false}
              contentInsetAdjustmentBehavior="never"
            >
              {!isLoading && (
                <>
                  {/* 포즈 선택 + 타임라인 슬라이더 */}
                  <Card style={styles.controlCard}>
                    <PoseSelector
                      selectedPose={selectedPose}
                      onSelect={setSelectedPose}
                      disabled={operation !== null}
                      sliderValue={animationTime}
                      onSliderChange={setAnimationTime}
                    />
                  </Card>

                  {/* 기록 항목 표시/숨김 토글 */}
                  <Card style={styles.controlCard}>
                    <StatVisibilityToggle
                      statElements={statElements}
                      onToggle={toggleStatVisibility}
                      avatarVisible={avatarVisible}
                      onAvatarToggle={toggleAvatarVisibility}
                    />
                  </Card>

                  {/* 배경 선택 */}
                  <Card style={styles.controlCard}>
                    <BackgroundSelector
                      selectedBackground={selectedBackground}
                      onSelect={setSelectedBackground}
                    />
                  </Card>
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
  backgroundColor: UI.background,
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
    minHeight: UI.headerHeight,
    backgroundColor: UI.background,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: UI.space,
    minHeight: 44,
  },
  resetButtonText: {
    fontSize: UI.body,
    color: GREY[700],
    fontFamily: 'Pretendard-Medium',
  },
  scrollView: {
    flex: 1,
    backgroundColor: UI.background,
  },
  scrollContent: {
    paddingHorizontal: UI.margin,
    paddingBottom: UI.gap,
    gap: UI.gap,
  },
  controlCard: {
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  actionsSafeArea: {
    backgroundColor: GREY.WHITE,
  },
  previewContainer: {
    marginVertical: UI.gap,
  },
  previewLoadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: UI.gap,
    backgroundColor: 'rgba(249, 250, 251, 0.92)',
  },
  loadingText: {
    fontSize: UI.body,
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
    gap: UI.space,
  },
  exportLoadingText: {
    fontSize: 13,
    color: GREY[600],
    fontFamily: 'Pretendard-Medium',
  },
});

export default ShareEditorScreen;
