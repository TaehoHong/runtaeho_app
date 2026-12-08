import React, { useCallback, useEffect, useState } from 'react';
import { View, type LayoutChangeEvent, type ViewProps } from 'react-native';
import { SpumUnityCharacterSurface } from '~/features/character/components/SpumUnityCharacterSurface';
import type { JsCharacterRuntimeState } from '~/features/character/runtime/JsCharacterRuntime';
import { useUnityStore } from '~/stores/unity/unityStore';
import { UnityBridge, type UnityReadyEvent } from '../bridge/UnityBridge';

interface UnityViewProps extends ViewProps {
  renderingEnabled?: boolean;
  onUnityReady?: (event: UnityReadyEvent) => void;
  onUnityError?: (event: { nativeEvent: { message: string } }) => void;
  reattachToken?: number;
}

export function UnityView({
  renderingEnabled = true,
  reattachToken = 0,
  onUnityReady,
  onUnityError,
  ...viewProps
}: UnityViewProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [presented, setPresented] = useState(false);
  const storedVisible = useUnityStore((state) => state.isSurfaceVisible);
  const setVisible = useUnityStore((state) => state.setSurfaceVisible);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((last) => (last.width === width && last.height === height ? last : { width, height }));
  }, []);

  const handleFrameReady = useCallback((avatar: JsCharacterRuntimeState['avatar']) => {
    setPresented(true);
    UnityBridge.acknowledgeAvatarFrame(avatar.items, avatar.hairColor);
  }, []);

  useEffect(() => {
    if (presented) onUnityReady?.({ nativeEvent: { ready: true } });
  }, [presented, reattachToken, onUnityReady]);

  useEffect(() => {
    if (storedVisible !== presented) setVisible(presented);
  }, [presented, storedVisible, setVisible]);

  useEffect(() => () => setVisible(false), [setVisible]);

  const handleError = useCallback(
    (error: Error) => {
      setPresented(false);
      onUnityError?.({ nativeEvent: { message: error.message } });
    },
    [onUnityError],
  );

  return (
    <View {...viewProps} onLayout={handleLayout} collapsable={false}>
      {size.width > 0 && size.height > 0 && (
        <SpumUnityCharacterSurface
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

export default UnityView;
