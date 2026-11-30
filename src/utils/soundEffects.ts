import {
  audioManager,
  preloadSounds,
  stopSound,
  stopAllSounds,
  unlockAudioContext as managerUnlockAudioContext,
} from '@/services/audio/AudioManager';
import type { SoundName } from '@/services/audio/soundRegistry';

export type SoundKey = 'signup' | 'dashboard' | 'navigation';

const KEY_TO_SOUND_NAME: Record<SoundKey, SoundName> = {
  signup: 'auth.signupAnimation',
  dashboard: 'dashboard.entrance',
  navigation: 'navigation.sidebarClick',
};

export function stopSoundEffect(key: SoundKey, fadeOutMs = 100): void {
  stopSound(KEY_TO_SOUND_NAME[key], fadeOutMs);
}

export function stopAllSoundEffects(fadeOutMs = 80): void {
  stopAllSounds(fadeOutMs);
}

export function preloadSoundEffects(): void {
  preloadSounds();
}

export async function unlockAudioContext(): Promise<boolean> {
  return managerUnlockAudioContext();
}

export async function playSignupAnimationSound(): Promise<void> {
  audioManager.playSound('auth.signupAnimation');
}

export async function playDashboardEntranceSound(): Promise<void> {
  audioManager.playSound('dashboard.entrance');
}

export function playNavigationClickSound(): void {
  audioManager.playSound('navigation.sidebarClick');
}
