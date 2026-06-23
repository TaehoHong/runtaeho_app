import type { Item } from '~/features/avatar';
import type { CharacterMotion } from '~/features/unity/types/UnityTypes';
import type {
  CharacterRuntime,
  CharacterRuntimeRecoverConnectionOptions,
  CharacterRuntimeRunWhenReadyOptions,
  CharacterRuntimeSyncAvatarOptions,
  CharacterRuntimeWaitForReadyOptions,
} from './CharacterRuntime';

export class UnityCharacterRuntime implements CharacterRuntime {
  constructor(private readonly service: CharacterRuntime) {}

  isReady(): boolean {
    return this.service.isReady();
  }

  syncReady(): Promise<boolean> {
    return this.service.syncReady();
  }

  onReady(callback: () => void): () => void {
    return this.service.onReady(callback);
  }

  onAvatarReady(callback: () => void): () => void {
    return this.service.onAvatarReady(callback);
  }

  resetGameObjectReady(): Promise<void> {
    return this.service.resetGameObjectReady();
  }

  waitForReady(
    options?: CharacterRuntimeWaitForReadyOptions
  ): Promise<{ ready: boolean; timedOut: boolean }> {
    return this.service.waitForReady(options);
  }

  runWhenReady(
    task: () => void | Promise<void>,
    options?: CharacterRuntimeRunWhenReadyOptions
  ): Promise<boolean> {
    return this.service.runWhenReady(task, options);
  }

  syncAvatar(
    items: Item[],
    hairColor?: string,
    options?: CharacterRuntimeSyncAvatarOptions
  ): Promise<'applied' | 'empty' | 'failed'> {
    return this.service.syncAvatar(items, hairColor, options);
  }

  recoverConnection(
    options?: CharacterRuntimeRecoverConnectionOptions
  ): Promise<{ valid: boolean; recovered: boolean; usedForceReset: boolean }> {
    return this.service.recoverConnection(options);
  }

  resetReadyAndResync(): Promise<void> {
    return this.service.resetReadyAndResync();
  }

  showUnity(): Promise<void> {
    return this.service.showUnity();
  }

  hideUnity(): Promise<void> {
    return this.service.hideUnity();
  }

  initCharacter(items: Item[], hairColor?: string): Promise<void> {
    return this.service.initCharacter(items, hairColor);
  }

  setCharacterSpeed(speed: number): Promise<void> {
    return this.service.setCharacterSpeed(speed);
  }

  stopCharacter(): Promise<void> {
    return this.service.stopCharacter();
  }

  setCharacterMotion(motion: CharacterMotion): Promise<void> {
    return this.service.setCharacterMotion(motion);
  }

  setPoseForSlider(poseName: CharacterMotion): Promise<void> {
    return this.service.setPoseForSlider(poseName);
  }

  setAnimationNormalizedTime(normalizedTime: number): Promise<void> {
    return this.service.setAnimationNormalizedTime(normalizedTime);
  }

  changeAvatar(items: Item[], hairColor?: string): Promise<void> {
    return this.service.changeAvatar(items, hairColor);
  }

  setBackground(backgroundId: string): Promise<void> {
    return this.service.setBackground(backgroundId);
  }

  setBackgroundColor(colorHex: string): Promise<void> {
    return this.service.setBackgroundColor(colorHex);
  }

  setBackgroundFromPhoto(base64Image: string): Promise<void> {
    return this.service.setBackgroundFromPhoto(base64Image);
  }

  setCharacterPosition(x: number, y: number): Promise<void> {
    return this.service.setCharacterPosition(x, y);
  }

  setCharacterScale(scale: number): Promise<void> {
    return this.service.setCharacterScale(scale);
  }

  setCharacterRotation(rotation: number): Promise<void> {
    return this.service.setCharacterRotation(rotation);
  }

  setCharacterVisible(visible: boolean): Promise<void> {
    return this.service.setCharacterVisible(visible);
  }

  captureAvatar(): Promise<string> {
    return this.service.captureAvatar();
  }
}
