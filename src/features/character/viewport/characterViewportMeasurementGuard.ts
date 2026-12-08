import type { CharacterViewport, CharacterViewportFrame } from './characterViewportStore';

const VIEWPORT_FRAME_EPSILON = 2;

const doViewportFramesMatch = (
  left: CharacterViewportFrame,
  right: CharacterViewportFrame,
): boolean =>
  Math.abs(left.x - right.x) <= VIEWPORT_FRAME_EPSILON &&
  Math.abs(left.y - right.y) <= VIEWPORT_FRAME_EPSILON &&
  Math.abs(left.width - right.width) <= VIEWPORT_FRAME_EPSILON &&
  Math.abs(left.height - right.height) <= VIEWPORT_FRAME_EPSILON;

export const doesViewportMeasurementMatch = (
  currentViewport: CharacterViewport | null,
  expectedViewport: CharacterViewport,
): boolean =>
  !!currentViewport &&
  currentViewport.owner === expectedViewport.owner &&
  doViewportFramesMatch(currentViewport.frame, expectedViewport.frame);
