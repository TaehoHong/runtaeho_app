import React, { useCallback, useEffect, useState } from 'react';
import { View, type LayoutChangeEvent, type ViewProps } from 'react-native';
import { SpumCharacterSurface } from '~/features/character/components/SpumCharacterSurface';
import type { JsCharacterRuntimeState } from '~/features/character/runtime/JsCharacterRuntime';
import { useCharacterStore, type CharacterReadyEvent } from '~/stores/character/characterStore';
import { CharacterBridge } from '../bridge/CharacterBridge';

interface CharacterViewProps extends ViewProps {
  track?: 'running' | 'avatar' | undefined;
  backgroundSource?: number | undefined;
  renderingEnabled?: boolean;
  onCharacterReady?: (event: CharacterReadyEvent) => void;
  onCharacterError?: (error: Error) => void;
  reattachToken?: number;
}

export function CharacterView({
  track,
  backgroundSource,
  renderingEnabled = true,
  reattachToken = 0,
  onCharacterReady,
  onCharacterError,
  ...viewProps
}: CharacterViewProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [presented, setPresented] = useState(false);
  const storedVisible = useCharacterStore((state) => state.isSurfaceVisible);
  const setVisible = useCharacterStore((state) => state.setSurfaceVisible);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((last) => (last.width === width && last.height === height ? last : { width, height }));
  }, []);

  const handleFrameReady = useCallback((avatar: JsCharacterRuntimeState['avatar']) => {
    setPresented(true);
    CharacterBridge.acknowledgeAvatarFrame(avatar.items, avatar.hairColor);
  }, []);

  useEffect(() => {
    if (presented) onCharacterReady?.({ ready: true });
  }, [presented, reattachToken, onCharacterReady]);

  useEffect(() => {
    if (storedVisible !== presented) setVisible(presented);
  }, [presented, storedVisible, setVisible]);

  useEffect(() => () => setVisible(false), [setVisible]);

  const handleError = useCallback(
    (error: Error) => {
      setPresented(false);
      onCharacterError?.(error);
    },
    [onCharacterError],
  );

  return (
    <View {...viewProps} onLayout={handleLayout} collapsable={false}>
      {size.width > 0 && size.height > 0 && (
        <SpumCharacterSurface
          backgroundSource={backgroundSource}
          track={track}
          width={size.width}
          height={size.height}
          autoAdvanceAnimation={renderingEnabled}
          onFrameReady={handleFrameReady}
          onSurfaceError={handleError}
          renderRevision={reattachToken}
        />
      )}
    </View>
  );
}

export default CharacterView;
