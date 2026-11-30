import {
  AUDIO_CATEGORY_META,
  loadAudioSettings,
  resetStoredAudioSettings,
  saveAudioSettings,
  type AudioCategory,
  type AudioSettings,
} from './audioSettings';
import { SOUND_REGISTRY, type SoundDefinition, type SoundName } from './soundRegistry';

export interface PlaySoundOptions {
  volumeMultiplier?: number;
  startOffsetSec?: number;
  ignoreCooldown?: boolean;
  /** Override category/reduced-sound checks (used when testing in Sound Settings) */
  forcePreview?: boolean;
}

interface ActiveNode {
  name: SoundName;
  def: SoundDefinition;
  source: AudioBufferSourceNode;
  gainNode: GainNode;
  sessionToken: number;
  startedAtMs: number;
}

type SettingsListener = (settings: AudioSettings) => void;

class OliocetaAudioManager {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings = loadAudioSettings();
  private listeners = new Set<SettingsListener>();

  private rawCache = new Map<string, Promise<ArrayBuffer | null>>();
  private bufferCache = new Map<string, AudioBuffer>();
  private decodePromises = new Map<string, Promise<AudioBuffer | null>>();

  private activeByName = new Map<SoundName, ActiveNode>();
  private activeSessions = new Map<SoundName, number>();
  private lastPlayedAt = new Map<SoundName, number>();
  private sessionCounter = 0;

  private pendingSignupFallback: {
    startedAtPerfMs: number;
    sessionToken: number;
    cleanupListeners: () => void;
  } | null = null;

  private getAudioContextConstructor(): typeof AudioContext | null {
    if (typeof window === 'undefined') return null;
    const win = window as Window & {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    return win.AudioContext || win.webkitAudioContext || null;
  }

  private getOrCreateContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = this.getAudioContextConstructor();
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private notifyListeners(): void {
    const snapshot = this.getAudioSettings();
    this.listeners.forEach(fn => {
      try {
        fn(snapshot);
      } catch {
        // Never allow listener errors to break audio engine
      }
    });
  }

  private computeGain(def: SoundDefinition, volumeMultiplier = 1): number {
    if (this.settings.muted) return 0;
    const categoryGain = this.settings.categoryVolumes[def.category] ?? 1;
    const effective =
      this.settings.masterVolume * categoryGain * def.baseGain * Math.max(0, volumeMultiplier);
    return Math.max(0, Math.min(1.0, effective));
  }

  private refreshActiveGains(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;

    for (const active of this.activeByName.values()) {
      try {
        const nextGain = this.computeGain(active.def);
        active.gainNode.gain.cancelScheduledValues(now);
        active.gainNode.gain.setTargetAtTime(nextGain, now, 0.02);
      } catch {
        // Ignore nodes already ended
      }
    }
  }

  private isSoundAllowed(def: SoundDefinition, forcePreview?: boolean): boolean {
    if (forcePreview) {
      return !this.settings.muted && this.settings.masterVolume > 0;
    }

    if (this.settings.muted || this.settings.masterVolume <= 0) {
      return false;
    }

    if (!this.settings.categories[def.category]) {
      return false;
    }

    const explicitDisabled = this.settings.disabledSounds[def.name];
    if (explicitDisabled === true) {
      return false;
    }
    if (explicitDisabled === undefined && !def.defaultEnabled) {
      return false;
    }

    if (this.settings.reducedSoundMode && !def.reducedSoundAllowed) {
      return false;
    }

    return true;
  }

  private hasHigherPriorityPlaying(incoming: SoundDefinition): boolean {
    for (const active of this.activeByName.values()) {
      if (active.name === incoming.name) continue;
      // Do not allow decorative or lower-priority cues (priority 3-4) to fire over
      // active short critical/confirmation sounds (priority 1-2), except sidebar click
      // which should still feel instantaneous.
      if (
        incoming.priority >= 3 &&
        incoming.name !== 'navigation.sidebarClick' &&
        active.def.priority <= 2 &&
        active.def.name !== 'auth.signupAnimation' &&
        active.def.name !== 'dashboard.entrance'
      ) {
        return true;
      }
    }
    return false;
  }

  private fetchRawAudio(url: string): Promise<ArrayBuffer | null> {
    const existing = this.rawCache.get(url);
    if (existing) return existing;

    const promise = fetch(url)
      .then(res => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);

    this.rawCache.set(url, promise);
    return promise;
  }

  private async loadDecodedBuffer(url: string, ctx: AudioContext): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(url);
    if (cached) return cached;

    const inFlight = this.decodePromises.get(url);
    if (inFlight) return inFlight;

    const promise = (async () => {
      try {
        const raw = await this.fetchRawAudio(url);
        if (!raw) return null;
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        this.bufferCache.set(url, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.decodePromises.delete(url);
      }
    })();

    this.decodePromises.set(url, promise);
    return promise;
  }

  private clearPendingSignupFallback(): void {
    if (this.pendingSignupFallback) {
      this.pendingSignupFallback.cleanupListeners();
      this.pendingSignupFallback = null;
    }
  }

  private stopImmediate(name: SoundName): void {
    const active = this.activeByName.get(name);
    if (!active) return;
    this.activeByName.delete(name);
    try {
      active.source.onended = null;
      active.source.stop();
    } catch {
      // Already stopped
    }
    try {
      active.source.disconnect();
      active.gainNode.disconnect();
    } catch {
      // Ignore disconnect errors
    }
  }

  private startBufferPlayback(
    def: SoundDefinition,
    ctx: AudioContext,
    buffer: AudioBuffer,
    offsetSec: number,
    sessionToken: number,
    volumeMultiplier = 1,
  ): void {
    if (this.activeSessions.get(def.name) !== sessionToken) return;

    if (def.singleInstance && this.activeByName.has(def.name)) {
      this.stopImmediate(def.name);
    }

    const gainValue = this.computeGain(def, volumeMultiplier);
    if (gainValue <= 0.0005) return;

    const maxOffset = Math.max(0, buffer.duration - 0.02);
    const clampedOffset = Math.max(0, Math.min(offsetSec, maxOffset));

    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(gainValue, ctx.currentTime);

      source.connect(gainNode);
      gainNode.connect(ctx.destination);

      const active: ActiveNode = {
        name: def.name,
        def,
        source,
        gainNode,
        sessionToken,
        startedAtMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
      };
      this.activeByName.set(def.name, active);

      source.onended = () => {
        if (this.activeByName.get(def.name) === active) {
          this.activeByName.delete(def.name);
        }
        try {
          source.disconnect();
          gainNode.disconnect();
        } catch {
          // Ignore
        }
      };

      source.start(ctx.currentTime, clampedOffset);
    } catch {
      this.activeByName.delete(def.name);
    }
  }

  private attachSignupUnlockFallback(
    def: SoundDefinition,
    ctx: AudioContext,
    startedAtPerfMs: number,
    sessionToken: number,
  ): void {
    this.clearPendingSignupFallback();
    if (typeof window === 'undefined') return;

    const handleGesture = () => {
      const current = this.pendingSignupFallback;
      if (!current || current.sessionToken !== sessionToken) return;
      this.clearPendingSignupFallback();

      if (this.activeSessions.get(def.name) !== sessionToken) return;
      if (!this.isSoundAllowed(def)) return;

      const elapsedSec = Math.max(0, (performance.now() - startedAtPerfMs) / 1000);
      if (elapsedSec >= 5.1) return;

      void ctx
        .resume()
        .then(async () => {
          if (ctx.state !== 'running') return;
          if (this.activeSessions.get(def.name) !== sessionToken) return;
          const buffer = await this.loadDecodedBuffer(def.url, ctx);
          if (!buffer || this.activeSessions.get(def.name) !== sessionToken) return;
          const syncedOffset = def.startOffsetSec + elapsedSec;
          if (syncedOffset < buffer.duration - 0.25) {
            this.startBufferPlayback(def, ctx, buffer, syncedOffset, sessionToken);
          }
        })
        .catch(() => {});
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart'];
    events.forEach(ev => window.addEventListener(ev, handleGesture, { capture: true, passive: true }));

    this.pendingSignupFallback = {
      startedAtPerfMs,
      sessionToken,
      cleanupListeners: () => {
        events.forEach(ev => window.removeEventListener(ev, handleGesture, { capture: true }));
      },
    };
  }

  public async unlockAudioContext(): Promise<boolean> {
    const ctx = this.getOrCreateContext();
    if (!ctx) return false;
    if (ctx.state === 'running') return true;
    try {
      await ctx.resume();
      return (ctx.state as AudioContextState) === 'running';
    } catch {
      return false;
    }
  }

  public preloadSounds(names?: SoundName[]): void {
    const list: SoundDefinition[] = names
      ? names.map(n => SOUND_REGISTRY[n]).filter(Boolean)
      : Object.values(SOUND_REGISTRY).filter(def => def.preload);

    const ctx = this.getOrCreateContext();
    for (const def of list) {
      void this.fetchRawAudio(def.url);
      if (ctx) {
        void this.loadDecodedBuffer(def.url, ctx);
      }
    }
  }

  public stopSound(name: SoundName, fadeOutMs = 80): void {
    this.activeSessions.set(name, ++this.sessionCounter);
    if (name === 'auth.signupAnimation') {
      this.clearPendingSignupFallback();
    }

    const active = this.activeByName.get(name);
    if (!active) return;

    const ctx = this.ctx;
    if (!ctx || fadeOutMs <= 0 || ctx.state !== 'running') {
      this.stopImmediate(name);
      return;
    }

    this.activeByName.delete(name);
    try {
      const now = ctx.currentTime;
      const fadeSec = fadeOutMs / 1000;
      active.gainNode.gain.cancelScheduledValues(now);
      active.gainNode.gain.setValueAtTime(active.gainNode.gain.value, now);
      active.gainNode.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      active.source.onended = () => {
        try {
          active.source.disconnect();
          active.gainNode.disconnect();
        } catch {
          // Ignore
        }
      };
      active.source.stop(now + fadeSec + 0.015);
    } catch {
      try {
        active.source.stop();
        active.source.disconnect();
        active.gainNode.disconnect();
      } catch {
        // Ignore
      }
    }
  }

  public stopAllSounds(fadeOutMs = 80): void {
    this.clearPendingSignupFallback();
    const names = Array.from(this.activeByName.keys());
    for (const name of names) {
      this.stopSound(name, fadeOutMs);
    }
  }

  public playSound(name: SoundName, options: PlaySoundOptions = {}): void {
    const def = SOUND_REGISTRY[name];
    if (!def) return;

    if (!this.isSoundAllowed(def, options.forcePreview)) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!options.ignoreCooldown && def.cooldownMs > 0) {
      const prev = this.lastPlayedAt.get(name) ?? 0;
      if (nowMs - prev < def.cooldownMs) return;
    }

    if (!options.forcePreview && this.hasHigherPriorityPlaying(def)) {
      return;
    }

    // Mutually exclude auth vs dashboard entrance tracks
    if (name === 'auth.signupAnimation') {
      this.stopSound('dashboard.entrance', 80);
      if (this.activeByName.has('auth.signupAnimation')) return;
    } else if (name === 'dashboard.entrance') {
      this.stopSound('auth.signupAnimation', 80);
      if (this.activeByName.has('dashboard.entrance')) return;
    }

    const ctx = this.getOrCreateContext();
    if (!ctx) return;

    this.lastPlayedAt.set(name, nowMs);

    if (def.singleInstance && name !== 'auth.signupAnimation' && name !== 'dashboard.entrance') {
      this.stopImmediate(name);
    }

    const sessionToken = ++this.sessionCounter;
    this.activeSessions.set(name, sessionToken);

    const offsetSec = options.startOffsetSec ?? def.startOffsetSec;
    const cachedBuffer = this.bufferCache.get(def.url);

    // Synchronous zero-latency playback when AudioContext is already unlocked & buffer decoded
    if (ctx.state === 'running' && cachedBuffer) {
      this.startBufferPlayback(def, ctx, cachedBuffer, offsetSec, sessionToken, options.volumeMultiplier);
      return;
    }

    void (async () => {
      try {
        if (ctx.state !== 'running') {
          try {
            await ctx.resume();
          } catch {
            // Browser blocked autoplay without gesture
          }
        }

        if (this.activeSessions.get(name) !== sessionToken) return;

        if ((ctx.state as AudioContextState) !== 'running') {
          if (name === 'auth.signupAnimation') {
            void this.loadDecodedBuffer(def.url, ctx);
            this.attachSignupUnlockFallback(def, ctx, nowMs, sessionToken);
          }
          return;
        }

        const buffer = cachedBuffer || (await this.loadDecodedBuffer(def.url, ctx));
        if (!buffer || this.activeSessions.get(name) !== sessionToken) return;

        let effectiveOffset = offsetSec;
        if (name === 'auth.signupAnimation' || name === 'dashboard.entrance') {
          const elapsedSec =
            typeof performance !== 'undefined' ? Math.max(0, (performance.now() - nowMs) / 1000) : 0;
          effectiveOffset = offsetSec + elapsedSec;
        }

        this.startBufferPlayback(def, ctx, buffer, effectiveOffset, sessionToken, options.volumeMultiplier);
      } catch {
        // Never throw or disrupt UI flows
      }
    })();
  }

  public getAudioSettings(): AudioSettings {
    return {
      ...this.settings,
      categories: { ...this.settings.categories },
      categoryVolumes: { ...this.settings.categoryVolumes },
      disabledSounds: { ...this.settings.disabledSounds },
    };
  }

  public subscribeSettings(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setMuted(muted: boolean): void {
    const wasMuted = this.settings.muted;
    this.settings = { ...this.settings, muted };
    saveAudioSettings(this.settings);
    if (muted) {
      this.stopAllSounds(60);
    } else {
      this.refreshActiveGains();
      if (wasMuted && this.settings.masterVolume > 0) {
        this.playSound('settings.soundEnabled', { forcePreview: true, ignoreCooldown: true });
      }
    }
    this.notifyListeners();
  }

  public setMasterVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.22));
    this.settings = { ...this.settings, masterVolume: clamped };
    saveAudioSettings(this.settings);
    this.refreshActiveGains();
    this.notifyListeners();
  }

  public setCategoryEnabled(category: AudioCategory, enabled: boolean): void {
    this.settings = {
      ...this.settings,
      categories: {
        ...this.settings.categories,
        [category]: enabled,
      },
    };
    saveAudioSettings(this.settings);
    if (!enabled) {
      for (const [name, active] of this.activeByName.entries()) {
        if (active.def.category === category) {
          this.stopSound(name, 50);
        }
      }
    }
    this.notifyListeners();
  }

  public setCategoryVolume(category: AudioCategory, volume: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 1));
    this.settings = {
      ...this.settings,
      categoryVolumes: {
        ...this.settings.categoryVolumes,
        [category]: clamped,
      },
    };
    saveAudioSettings(this.settings);
    this.refreshActiveGains();
    this.notifyListeners();
  }

  public setSoundEnabled(name: SoundName, enabled: boolean): void {
    this.settings = {
      ...this.settings,
      disabledSounds: {
        ...this.settings.disabledSounds,
        [name]: !enabled,
      },
    };
    saveAudioSettings(this.settings);
    if (!enabled) {
      this.stopSound(name, 40);
    }
    this.notifyListeners();
  }

  public setReducedSoundMode(enabled: boolean): void {
    this.settings = { ...this.settings, reducedSoundMode: enabled };
    saveAudioSettings(this.settings);
    this.notifyListeners();
  }

  public resetToDefaults(): AudioSettings {
    this.settings = resetStoredAudioSettings();
    this.refreshActiveGains();
    this.notifyListeners();
    return this.getAudioSettings();
  }

  public previewCategory(category: AudioCategory): void {
    const meta = AUDIO_CATEGORY_META.find(m => m.id === category);
    const soundName = (meta?.previewSound || 'notifications.info') as SoundName;
    void this.unlockAudioContext();
    this.playSound(soundName, { forcePreview: true, ignoreCooldown: true });
  }

  public previewSound(name: SoundName): void {
    void this.unlockAudioContext();
    this.playSound(name, { forcePreview: true, ignoreCooldown: true });
  }
}

export const audioManager = new OliocetaAudioManager();

export const playSound = (name: SoundName, options?: PlaySoundOptions) =>
  audioManager.playSound(name, options);
export const preloadSounds = (names?: SoundName[]) => audioManager.preloadSounds(names);
export const setMuted = (muted: boolean) => audioManager.setMuted(muted);
export const setMasterVolume = (volume: number) => audioManager.setMasterVolume(volume);
export const setCategoryEnabled = (category: AudioCategory, enabled: boolean) =>
  audioManager.setCategoryEnabled(category, enabled);
export const setCategoryVolume = (category: AudioCategory, volume: number) =>
  audioManager.setCategoryVolume(category, volume);
export const setSoundEnabled = (name: SoundName, enabled: boolean) =>
  audioManager.setSoundEnabled(name, enabled);
export const setReducedSoundMode = (enabled: boolean) =>
  audioManager.setReducedSoundMode(enabled);
export const resetToDefaults = () => audioManager.resetToDefaults();
export const stopSound = (name: SoundName, fadeOutMs?: number) =>
  audioManager.stopSound(name, fadeOutMs);
export const stopAllSounds = (fadeOutMs?: number) => audioManager.stopAllSounds(fadeOutMs);
export const getAudioSettings = () => audioManager.getAudioSettings();
export const subscribeAudioSettings = (listener: SettingsListener) =>
  audioManager.subscribeSettings(listener);
export const unlockAudioContext = () => audioManager.unlockAudioContext();
export const previewCategory = (category: AudioCategory) => audioManager.previewCategory(category);
export const previewSound = (name: SoundName) => audioManager.previewSound(name);
