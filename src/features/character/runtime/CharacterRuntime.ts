import type { Item } from '~/features/avatar';
import type { CharacterMotion } from '~/features/unity/types/UnityTypes';

export interface CharacterRuntimeWaitForReadyOptions {
  waitForAvatar?: boolean;
  timeoutMs?: number;
  pollIntervalMs?: number;
  forceReadyOnTimeout?: boolean;
}

export type CharacterRuntimeRunWhenReadyOptions = CharacterRuntimeWaitForReadyOptions;

export interface CharacterRuntimeSyncAvatarOptions {
  waitForReady?: boolean;
  readyOptions?: CharacterRuntimeWaitForReadyOptions;
}

export interface CharacterRuntimeRecoverConnectionOptions {
  syncRetryCount?: number;
  retryDelayMs?: number;
}

export interface CharacterRuntime {
  isReady(): boolean;
  syncReady(): Promise<boolean>;
  onReady(callback: () => void): () => void;
  onAvatarReady(callback: () => void): () => void;
  resetGameObjectReady(): Promise<void>;
  waitForReady(
    options?: CharacterRuntimeWaitForReadyOptions
  ): Promise<{ ready: boolean; timedOut: boolean }>;
  runWhenReady(
    task: () => void | Promise<void>,
    options?: CharacterRuntimeRunWhenReadyOptions
  ): Promise<boolean>;
  syncAvatar(
    items: Item[],
    hairColor?: string,
    options?: CharacterRuntimeSyncAvatarOptions
  ): Promise<'applied' | 'empty' | 'failed'>;
  recoverConnection(
    options?: CharacterRuntimeRecoverConnectionOptions
  ): Promise<{ valid: boolean; recovered: boolean; usedForceReset: boolean }>;
  resetReadyAndResync(): Promise<void>;
  showUnity(): Promise<void>;
  hideUnity(): Promise<void>;
  initCharacter(items: Item[], hairColor?: string): Promise<void>;
  setCharacterSpeed(speed: number): Promise<void>;
  stopCharacter(): Promise<void>;
  setCharacterMotion(motion: CharacterMotion): Promise<void>;
  setPoseForSlider(poseName: CharacterMotion): Promise<void>;
  setAnimationNormalizedTime(normalizedTime: number): Promise<void>;
  changeAvatar(items: Item[], hairColor?: string): Promise<void>;
  setBackground(backgroundId: string): Promise<void>;
  setBackgroundColor(colorHex: string): Promise<void>;
  setBackgroundFromPhoto(base64Image: string): Promise<void>;
  setCharacterPosition(x: number, y: number): Promise<void>;
  setCharacterScale(scale: number): Promise<void>;
  setCharacterRotation(rotation: number): Promise<void>;
  setCharacterVisible(visible: boolean): Promise<void>;
  captureAvatar(): Promise<string>;
}
