// Frame offsets in the sprout sprite sheet. Keep the original share and watch identifiers.
export const MOTIONS = {
  IDLE: { start: 0, frames: 16, seconds: 2.56 },
  MOVE: { start: 16, frames: 8, seconds: 0.64 },
  DAMAGED: { start: 24, frames: 16, seconds: 2.56 },
  DEATH: { start: 40, frames: 16, seconds: 2.56 },
  BREATHE: { start: 56, frames: 16, seconds: 2.56 },
  ATTACK: { start: 72, frames: 16, seconds: 1.28 },
  DOWN: { start: 88, frames: 16, seconds: 2.56 },
} as const;

export type CharacterMotion = keyof typeof MOTIONS;
export const isCharacterMotion = (value: string): value is CharacterMotion =>
  Object.prototype.hasOwnProperty.call(MOTIONS, value);
