import type { CharacterMotion } from '../../runtime/CharacterMotion';

export interface MotionState {
  motion: CharacterMotion;
  speed: number;
  isMoving: boolean;
  timestamp: string;
}

export interface CharacterError {
  type: string;
  message: string;
  error?: string;
  data?: Record<string, unknown>;
}
