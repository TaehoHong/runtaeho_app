import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Item } from '~/features/avatar';
import type { CharacterMotion } from '~/features/unity/types/UnityTypes';
import { getConfiguredCharacterRuntimeKind } from '../runtime/characterRuntimeConfig';
import { createGeneratedJsSkiaCharacterRuntime } from '../runtime/generatedJsSkiaCharacterRuntime';
import { SpumSkiaCharacterSurface } from './SpumSkiaCharacterSurface';

const SMOKE_SURFACE_SIZE = 220;
const SMOKE_KEYFRAME_INTERVAL_MS = 450;
const SMOKE_AVATAR_ITEMS: Item[] = [
  {
    id: 1,
    itemType: { id: 1, name: 'Hair' },
    name: 'New_Hair_01',
    unityFilePath: 'Assets/05.Resource/Hair/',
    filePath: 'assets/items/Hair/New_Hair_01.png',
    point: 0,
    createdAt: '2026-06-23T00:00:00.000Z',
  },
  {
    id: 2,
    itemType: { id: 2, name: 'Cloth' },
    name: 'New_Cloth_10',
    unityFilePath: 'Assets/05.Resource/Cloth/',
    filePath: 'assets/items/Cloth/New_Cloth_10.png',
    point: 0,
    createdAt: '2026-06-23T00:00:00.000Z',
  },
  {
    id: 3,
    itemType: { id: 3, name: 'Pant' },
    name: 'New_Pant_10',
    unityFilePath: 'Assets/05.Resource/Pant/',
    filePath: 'assets/items/Pant/New_Pant_10.png',
    point: 0,
    createdAt: '2026-06-23T00:00:00.000Z',
  },
];
const SMOKE_KEYFRAMES = [
  { motion: 'IDLE', normalizedTime: 0, rotation: -18 },
  { motion: 'MOVE', normalizedTime: 0.35, rotation: 18 },
  { motion: 'ATTACK', normalizedTime: 0.7, rotation: -10 },
  { motion: 'DAMAGED', normalizedTime: 0.35, rotation: 12 },
  { motion: 'DEATH', normalizedTime: 0.7, rotation: -16 },
] as const satisfies readonly {
  motion: CharacterMotion;
  normalizedTime: number;
  rotation: number;
}[];

const isSmokeEnabled = (): boolean =>
  __DEV__
  && process.env.EXPO_PUBLIC_CHARACTER_SMOKE === '1'
  && getConfiguredCharacterRuntimeKind() === 'js-skia';

export const CharacterRuntimeSmokeOverlay: React.FC = () => {
  const enabled = isSmokeEnabled();
  const [smokeFrame, setSmokeFrame] = useState<{
    motion: CharacterMotion;
    renderTick: number;
  }>({
    motion: 'IDLE',
    renderTick: 0,
  });
  const runtime = useMemo(
    () => (enabled ? createGeneratedJsSkiaCharacterRuntime() : null),
    [enabled]
  );

  useEffect(() => {
    if (!runtime) {
      return;
    }

    void runtime.syncAvatar(SMOKE_AVATAR_ITEMS, '#2B1A12');
    void runtime.setCharacterSpeed(3);
    void runtime.setCharacterPosition(0.5, 0.5);
    void runtime.setCharacterScale(4);
    void runtime.setCharacterVisible(true);

    let keyframeIndex = 0;
    const applyKeyframe = () => {
      const keyframe =
        SMOKE_KEYFRAMES[keyframeIndex % SMOKE_KEYFRAMES.length]
        ?? SMOKE_KEYFRAMES[0];
      void runtime.setCharacterMotion(keyframe.motion);
      void runtime.setAnimationNormalizedTime(keyframe.normalizedTime);
      void runtime.setCharacterRotation(keyframe.rotation);
      setSmokeFrame(({ renderTick }) => ({
        motion: keyframe.motion,
        renderTick: renderTick + 1,
      }));
      keyframeIndex += 1;
    };

    applyKeyframe();
    const interval = setInterval(applyKeyframe, SMOKE_KEYFRAME_INTERVAL_MS);

    return () => {
      clearInterval(interval);
    };
  }, [runtime]);

  if (!runtime) {
    return null;
  }

  return (
    <View
      nativeID={`character-runtime-smoke-overlay-${smokeFrame.motion}-${smokeFrame.renderTick}`}
      pointerEvents="none"
      style={styles.overlay}
      testID="character-runtime-smoke-overlay"
    >
      <SpumSkiaCharacterSurface
        autoAdvanceAnimation={false}
        registerCaptureProvider={false}
        width={SMOKE_SURFACE_SIZE}
        height={SMOKE_SURFACE_SIZE}
        renderRevision={smokeFrame.renderTick}
        runtime={runtime}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 120,
    right: 12,
    width: SMOKE_SURFACE_SIZE,
    height: SMOKE_SURFACE_SIZE,
    zIndex: 99,
  },
});

export default CharacterRuntimeSmokeOverlay;
