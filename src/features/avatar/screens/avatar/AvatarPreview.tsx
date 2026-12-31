import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router/react-navigation';
import { useAppTranslation } from '~/i18n';
import { Ionicons } from '@expo/vector-icons';
import { View, StyleSheet, Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EquippedItemsMap } from '../../models/Avatar';
import type { Item } from '../../models/Item';
import { CHARACTER_PREVIEW } from '../../models/avatarConstants';
import { CharacterPlaceholder } from '~/features/character/session/components/CharacterPlaceholder';
import { cardShadow, GREY } from '~/shared/styles';
import { characterService } from '~/features/character/session/services/CharacterService';
import { useCharacterBootstrap } from '~/features/character/session/hooks';
import { useCharacterStore } from '~/stores/character/characterStore';
import { doesViewportMeasurementMatch } from '~/features/character/session/components/viewportMeasurementGuard';

const LOADING_FEEDBACK_DELAY_MS = 150;

function PendingAvatar() {
  const [showFeedback, setShowFeedback] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setShowFeedback(true), LOADING_FEEDBACK_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  // 직전 화면의 캐릭터가 비치지 않도록 첫 프레임이 준비될 때까지 가린다.
  return (
    <View style={styles.pending}>{showFeedback && <CharacterPlaceholder variant="avatar" />}</View>
  );
}

interface Props {
  equippedItems: EquippedItemsMap;
  hairColor: string;
  scene?: number | undefined;
  showMotion?: boolean;
  preview?: boolean;
}

export const AvatarPreview: React.FC<Props> = ({
  equippedItems,
  hairColor,
  scene,
  showMotion,
  preview,
}) => {
  const t = useAppTranslation();
  const [playing, setPlaying] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!playing || !showMotion) return;
      void characterService.setCharacterMotion('MOVE');
      return () => {
        void characterService.setCharacterMotion('IDLE');
      };
    }, [playing, showMotion]),
  );
  const insets = useSafeAreaInsets();
  // ★ 이전 장착 아이템/색상 저장 (변경 감지용)
  const prevEquippedItemsRef = useRef<EquippedItemsMap>(equippedItems);
  const prevHairColorRef = useRef<string>(hairColor);
  const characterViewportRef = useRef<View>(null);
  const viewportSyncTokenRef = useRef(0);
  const isViewportFocusedRef = useRef(false);
  const isCharacterStartedRef = useRef(false);
  const setActiveViewport = useCharacterStore((state) => state.setActiveViewport);
  const clearActiveViewport = useCharacterStore((state) => state.clearActiveViewport);
  const isCharacterSurfaceVisible = useCharacterStore((state) => state.isSurfaceVisible);
  const activeViewport = useCharacterStore((state) => state.activeViewport);
  const renderedViewport = useCharacterStore((state) => state.renderedViewport);
  const isAvatarViewportReady =
    activeViewport?.owner === 'avatar' &&
    doesViewportMeasurementMatch(renderedViewport, activeViewport);

  const getInitialAvatarPayload = useCallback(() => {
    const items = Object.values(equippedItems).filter((item): item is Item => !!item);
    return { items, hairColor };
  }, [equippedItems, hairColor]);

  // 초기 bootstrap(Ready + 첫 sync) 후 변경분만 반영
  const { canSendMessage, isInitialAvatarSynced, isCharacterStarted } = useCharacterBootstrap({
    startDelay: 0,
    waitForAvatar: true, // isRendererReady && isAvatarReady 모두 체크
    timeout: 5000, // 5초 타임아웃
    getInitialAvatarPayload,
  });

  useEffect(() => {
    isCharacterStartedRef.current = isCharacterStarted;
    if (!isCharacterStarted) {
      viewportSyncTokenRef.current += 1;
    }
  }, [isCharacterStarted]);

  /**
   * 장착 아이템 또는 헤어 색상 변경 시 캐릭터 아바타 동기화
   * 초기 bootstrap 이후 변경 감지만 반영
   */
  useEffect(() => {
    if (!canSendMessage || !isInitialAvatarSynced) return;

    // ★ 실제 변경이 있는지 확인 (아이템 ID 비교)
    const prevItemIds = Object.values(prevEquippedItemsRef.current)
      .filter((item): item is Item => !!item)
      .map((item) => item.id)
      .sort()
      .join(',');
    const currentItemIds = Object.values(equippedItems)
      .filter((item): item is Item => !!item)
      .map((item) => item.id)
      .sort()
      .join(',');
    const itemsChanged = prevItemIds !== currentItemIds;
    const colorChanged = prevHairColorRef.current !== hairColor;

    if (!itemsChanged && !colorChanged) {
      return;
    }

    console.log('🔄 [AvatarPreview] 아이템/색상 변경 감지 - 동기화 시작');
    console.log(`   - 아이템 변경: ${itemsChanged}, 색상 변경: ${colorChanged}`);

    // 이전 값 업데이트
    prevEquippedItemsRef.current = equippedItems;
    prevHairColorRef.current = hairColor;

    const items = Object.values(equippedItems).filter((item): item is Item => !!item);

    void characterService
      .syncAvatar(items, hairColor, {
        waitForReady: false,
      })
      .then((result) => {
        console.log(
          `✅ [AvatarPreview] 동기화 요청 완료 (${items.length}개, 색상: ${hairColor}, result=${result})`,
        );
      })
      .catch((error) => {
        console.error('❌ [AvatarPreview] 동기화 실패:', error);
      });
  }, [equippedItems, hairColor, canSendMessage, isInitialAvatarSynced]);

  const syncCharacterViewport = useCallback(() => {
    const viewport = characterViewportRef.current;
    if (
      !isViewportFocusedRef.current ||
      !isCharacterStartedRef.current ||
      !viewport ||
      typeof viewport.measureInWindow !== 'function'
    ) {
      return;
    }

    viewportSyncTokenRef.current += 1;
    const syncToken = viewportSyncTokenRef.current;

    requestAnimationFrame(() => {
      if (syncToken !== viewportSyncTokenRef.current) {
        return;
      }

      viewport.measureInWindow((x, y, width, height) => {
        if (
          syncToken !== viewportSyncTokenRef.current ||
          !isViewportFocusedRef.current ||
          !isCharacterStartedRef.current ||
          width <= 0 ||
          height <= 0
        ) {
          return;
        }

        setActiveViewport({
          owner: 'avatar',
          avatarScene: scene,
          frame: { x, y, width, height },
          borderRadius: CHARACTER_PREVIEW.BORDER_RADIUS,
        });
      });
    });
  }, [setActiveViewport, scene]);

  useFocusEffect(
    useCallback(() => {
      isViewportFocusedRef.current = true;
      if (isCharacterStartedRef.current) {
        syncCharacterViewport();
      }

      return () => {
        isViewportFocusedRef.current = false;
        viewportSyncTokenRef.current += 1;
        clearActiveViewport('avatar');
      };
    }, [clearActiveViewport, syncCharacterViewport]),
  );

  useEffect(() => {
    if (!isCharacterStarted) {
      return;
    }

    syncCharacterViewport();
  }, [
    isCharacterStarted,
    syncCharacterViewport,
    insets.top,
    insets.bottom,
    insets.left,
    insets.right,
  ]);

  const isPreviewReady =
    isInitialAvatarSynced && isCharacterSurfaceVisible && isAvatarViewportReady;

  return (
    <View style={styles.container}>
      <View
        ref={characterViewportRef}
        style={styles.character}
        testID="avatar-preview-viewport"
        onLayout={syncCharacterViewport}
        collapsable={false}
      />
      {!isPreviewReady && <PendingAvatar />}
      {preview && <Text style={styles.badge}>{t('미리보기')}</Text>}
      {showMotion && (
        <Pressable
          style={styles.motion}
          accessibilityRole="button"
          accessibilityLabel={t(playing ? '달리기 일시 정지' : '달리기 재생')}
          onPress={() => setPlaying((value) => !value)}
          hitSlop={8}
        >
          <Ionicons name={playing ? 'pause' : 'play'} color={GREY.WHITE} size={16} />
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    ...cardShadow,
    height: CHARACTER_PREVIEW.HEIGHT,
    borderRadius: CHARACTER_PREVIEW.BORDER_RADIUS,
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  badge: {
    position: 'absolute',
    top: 10,
    left: 10,
    padding: 6,
    color: GREY.WHITE,
    fontSize: 12,
    backgroundColor: 'rgba(0,0,0,0.48)',
    borderRadius: 6,
  },
  motion: {
    position: 'absolute',
    bottom: 10,
    right: 12,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.48)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pending: {
    ...StyleSheet.absoluteFill,
    backgroundColor: GREY.WHITE,
  },
  character: {
    width: '100%',
    height: '100%',
  },
});
