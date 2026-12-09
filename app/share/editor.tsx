/**
 * Share Editor Route
 * 러닝 기록 공유 편집 화면 라우트
 *
 * GPS locations 배열은 URL params로 전달할 수 없어서
 * shareStore에서 데이터를 읽어옵니다.
 */

import { useCallback, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';
import { router } from 'expo-router';
import { useFocusEffect } from 'expo-router/react-navigation';
import { ShareEditorScreen, useShareStore } from '~/features/share';
import { useShareEntryTransitionStore } from '~/features/share/stores/shareEntryTransitionStore';
import { useCharacterExitGuard } from '~/features/character/session/hooks/useCharacterExitGuard';

export default function ShareEditorPage() {
  const shareData = useShareStore((state) => state.shareData);
  useCharacterExitGuard(!!shareData);
  const enteredData = useRef(shareData);
  const clearShareData = useShareStore((state) => state.clearShareData);
  const endEntryTransition = useShareEntryTransitionStore((state) => state.endEntryTransition);

  // 데이터가 없으면 뒤로 이동
  // (직접 URL로 접근하거나, store가 비어있는 경우)
  useEffect(() => {
    if (!shareData) {
      console.warn('⚠️ [ShareEditorPage] shareData가 없습니다. 뒤로 이동합니다.');
      endEntryTransition();
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/running');
    }
  }, [endEntryTransition, shareData]);

  useFocusEffect(
    useCallback(() => {
      if (!shareData) return;
      const backHandler = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => backHandler.remove();
    }, [shareData]),
  );

  // 화면 언마운트 시 store 정리
  useEffect(() => {
    const originalData = enteredData.current;
    return () => {
      if (originalData && useShareStore.getState().shareData === originalData) {
        endEntryTransition();
        clearShareData();
      }
    };
  }, [clearShareData, endEntryTransition]);

  // 데이터가 없으면 렌더링하지 않음
  if (!shareData) {
    return null;
  }

  return <ShareEditorScreen runningData={shareData} />;
}
