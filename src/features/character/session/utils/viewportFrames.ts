import type { CharacterViewportFrame } from '~/stores/character/characterStore';

export const doViewportFramesMatch = (
  left: CharacterViewportFrame,
  right: CharacterViewportFrame,
  epsilon: number,
): boolean =>
  Math.abs(left.x - right.x) <= epsilon &&
  Math.abs(left.y - right.y) <= epsilon &&
  Math.abs(left.width - right.width) <= epsilon &&
  Math.abs(left.height - right.height) <= epsilon;
