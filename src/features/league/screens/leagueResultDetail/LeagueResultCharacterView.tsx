import React, { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from 'expo-router/react-navigation';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { CharacterLoadingState } from '~/features/character/session/components/CharacterLoadingState';
import { useCharacterStore } from '~/stores/character/characterStore';
import { LeagueResultStatus } from '../../models/League';
import { useLeagueResultAnimation } from '../../hooks/useLeagueResultAnimation';

interface LeagueResultCharacterViewProps {
  resultStatus: LeagueResultStatus;
}

const SCENE_HEIGHT = 280;
const VISIBLE_SCENE_HEIGHT = 220;

/**
 * 리그 결과 캐릭터 뷰 컴포넌트
 */
export const LeagueResultCharacterView: React.FC<LeagueResultCharacterViewProps> = ({
  resultStatus,
}) => {
  const { height: windowHeight } = useWindowDimensions();
  const visibleHeight = Math.min(VISIBLE_SCENE_HEIGHT, Math.round(windowHeight * 0.4));
  const characterViewportRef = useRef<View>(null);
  const viewportSyncTokenRef = useRef(0);
  const isViewportFocusedRef = useRef(false);
  const isCharacterStartedRef = useRef(false);
  const setActiveViewport = useCharacterStore((state) => state.setActiveViewport);
  const clearActiveViewport = useCharacterStore((state) => state.clearActiveViewport);
  const { isCharacterReady, isCharacterStarted } = useLeagueResultAnimation({ resultStatus });

  useEffect(() => {
    isCharacterStartedRef.current = isCharacterStarted;
    if (!isCharacterStarted) {
      viewportSyncTokenRef.current += 1;
    }
  }, [isCharacterStarted]);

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
          owner: 'league',
          // Crop the top of the existing scene without scaling the character.
          frame: { x, y: y + height - SCENE_HEIGHT, width, height: SCENE_HEIGHT },
          borderRadius: 0,
        });
      });
    });
  }, [setActiveViewport]);

  useFocusEffect(
    useCallback(() => {
      isViewportFocusedRef.current = true;
      if (isCharacterStartedRef.current) {
        syncCharacterViewport();
      }

      return () => {
        isViewportFocusedRef.current = false;
        viewportSyncTokenRef.current += 1;
        clearActiveViewport('league');
      };
    }, [clearActiveViewport, syncCharacterViewport]),
  );

  useEffect(() => {
    if (!isCharacterStarted) {
      return;
    }

    syncCharacterViewport();
  }, [isCharacterStarted, syncCharacterViewport]);

  return (
    <View style={[styles.container, { height: visibleHeight }]}>
      <CharacterLoadingState isLoading={!isCharacterReady} variant="league" minDisplayTime={300}>
        <View
          ref={characterViewportRef}
          style={styles.characterView}
          testID="league-result-viewport"
          onLayout={syncCharacterViewport}
          collapsable={false}
        />
      </CharacterLoadingState>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'transparent',
  },
  characterView: {
    width: '100%',
    height: '100%',
  },
});
