import React, { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from 'expo-router/react-navigation';
import { View, StyleSheet } from 'react-native';
import { CharacterLoadingState } from '~/features/character/session/components/CharacterLoadingState';
import { useCharacterStore } from '~/stores/character/characterStore';
import { LeagueResultStatus } from '../../models/League';
import { useLeagueResultAnimation } from '../../hooks/useLeagueResultAnimation';
import { useResultSceneLayout } from './resultSceneLayout';

interface LeagueResultCharacterViewProps {
  resultStatus: LeagueResultStatus;
}

/**
 * 리그 결과 캐릭터 뷰 컴포넌트
 */
export const LeagueResultCharacterView: React.FC<LeagueResultCharacterViewProps> = ({
  resultStatus,
}) => {
  const { sceneHeight, cameraWidth, cameraHeight, bottomCrop } = useResultSceneLayout();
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
          frame: {
            x,
            y: y + height - cameraHeight + bottomCrop,
            width: cameraWidth,
            height: cameraHeight,
          },
          borderRadius: 0,
        });
      });
    });
  }, [setActiveViewport, cameraWidth, cameraHeight, bottomCrop]);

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
    <View style={[styles.container, { height: sceneHeight }]}>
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
