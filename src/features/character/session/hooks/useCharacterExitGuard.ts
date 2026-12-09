import { useEffect, useRef, useState } from 'react';
import {
  useNavigation,
  usePreventRemove,
  type NavigationAction,
} from 'expo-router/react-navigation';
import {
  getSessionSnapshot,
  isSessionCurrent,
  useAuthStore,
} from '~/features/auth/stores/authStore';
import { useCharacterStore, type CharacterExitSnapshot } from '~/stores/character/characterStore';
import {
  captureTransitionSnapshot,
  releaseTransitionSnapshot,
} from '../services/transitionSnapshot';

/** Freeze the entire composed screen before native navigation separates its layers. */
export const useCharacterExitGuard = (enabled = true) => {
  const navigation = useNavigation();
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const [removal, setRemoval] = useState<NavigationAction | null>(null);
  const capturingRef = useRef(false);
  const mountedRef = useRef(true);
  const readyResolverRef = useRef<(() => void) | null>(null);
  const releaseAfterUnmountRef = useRef<(() => void) | null>(null);
  const dispatchedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      readyResolverRef.current?.();
      releaseAfterUnmountRef.current?.();
    };
  }, []);

  usePreventRemove(enabled && isLoggedIn && !removal, ({ data }) => {
    if (capturingRef.current) return;
    capturingRef.current = true;
    const session = getSessionSnapshot();
    const isCurrent = () =>
      mountedRef.current &&
      navigation.isFocused() &&
      useAuthStore.getState().isLoggedIn &&
      isSessionCurrent(session);

    void (async () => {
      let uri: string | null = null;
      try {
        uri = await captureTransitionSnapshot();
      } catch (error) {
        console.warn(
          '[CharacterExitGuard] Snapshot unavailable; using an opaque transition cover',
          error,
        );
      }
      if (!isCurrent()) {
        if (uri) releaseTransitionSnapshot(uri);
        capturingRef.current = false;
        return;
      }

      let rootNavigation = navigation;
      while (rootNavigation.getParent()) rootNavigation = rootNavigation.getParent()!;
      const state = rootNavigation.getState()!;
      const ready = new Promise<void>((resolve) => {
        readyResolverRef.current = resolve;
      });
      let destinationReady = false;
      const releaseWhenFinished = () => {
        if (!destinationReady || mountedRef.current) return;
        // Let the outgoing native views' removal commit before uncovering the destination.
        requestAnimationFrame(() => {
          if (useCharacterStore.getState().exitSnapshot?.onReady === snapshot.onReady) {
            useCharacterStore.getState().setExitSnapshot(null);
          }
        });
      };
      const snapshot: CharacterExitSnapshot = {
        uri,
        sourceRootRouteKey: state.routes[state.index]!.key,
        onReady: () => readyResolverRef.current?.(),
        onDestinationReady: () => {
          destinationReady = true;
          releaseWhenFinished();
        },
      };
      releaseAfterUnmountRef.current = releaseWhenFinished;
      useCharacterStore.getState().setExitSnapshot(snapshot);
      await ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!isCurrent()) {
        if (useCharacterStore.getState().exitSnapshot?.onReady === snapshot.onReady) {
          useCharacterStore.getState().setExitSnapshot(null);
        }
        capturingRef.current = false;
        return;
      }
      setRemoval(data.action);
    })();
  });

  useEffect(() => {
    if (removal && !dispatchedRef.current) {
      dispatchedRef.current = true;
      navigation.dispatch(removal);
    }
  }, [navigation, removal]);
};
