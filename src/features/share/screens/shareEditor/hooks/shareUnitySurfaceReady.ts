import type { RenderedUnityViewport, UnityViewport } from '~/stores/unity/unityStore';

export const isShareSurfaceAttached = (
  activeViewport: UnityViewport | null,
  renderedViewport: RenderedUnityViewport | null,
  isSurfaceVisible: boolean,
): boolean => {
  if (!isSurfaceVisible) {
    return false;
  }

  if (!activeViewport || activeViewport.owner !== 'share') {
    return false;
  }

  if (!renderedViewport || renderedViewport.owner !== 'share') {
    return false;
  }

  return true;
};
