import type {
  RenderedCharacterViewport,
  CharacterViewport,
} from '~/stores/character/characterStore';

export const isShareSurfaceAttached = (
  activeViewport: CharacterViewport | null,
  renderedViewport: RenderedCharacterViewport | null,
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
