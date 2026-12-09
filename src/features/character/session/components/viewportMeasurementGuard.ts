import { doViewportFramesMatch as matchViewportFrames } from '~/features/character/session/utils/viewportFrames';
import type { CharacterViewport, CharacterViewportFrame } from '~/stores/character/characterStore';

const VIEWPORT_FRAME_EPSILON = 2;

const doViewportFramesMatch = (
  left: CharacterViewportFrame,
  right: CharacterViewportFrame,
): boolean => matchViewportFrames(left, right, VIEWPORT_FRAME_EPSILON);

export const doesViewportMeasurementMatch = (
  currentViewport: CharacterViewport | null,
  expectedViewport: CharacterViewport,
): boolean =>
  !!currentViewport &&
  currentViewport.owner === expectedViewport.owner &&
  doViewportFramesMatch(currentViewport.frame, expectedViewport.frame);
