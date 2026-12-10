import { AUDIO_DEFAULT_MASTER_VOLUME, AUDIO_DEFAULT_SFX_VOLUME } from '@shared/config';
import type { AudioContextStatus, SimEvent } from '@shared/types';
import { mapSimEventToSound, type SoundId } from './soundMap';
import { createSynthResources, playSynthSound, type SynthResources } from './synth';

/** Options for constructing `AudioManager` (injectable factory for unit tests). */
export interface AudioManagerOptions {
  masterVolume?: number;
  sfxVolume?: number;
  createContext?: () => AudioContext | null;
}

/** Optional overrides for a direct `play(id, opts)` call. */
export interface PlaySoundOptions {
  pan?: number;
  gain?: number;
  delayS?: number;
}

/** Web Audio SFX manager with lazy unlock, stereo panning, volume controls, and silent fallback. */
export interface AudioManager {
  unlock(): void;
  getState(): AudioContextStatus;
  getVolumes(): { master: number; sfx: number };
  setMasterVolume(volume: number): void;
  setSfxVolume(volume: number): void;
  play(id: SoundId, opts?: Readonly<PlaySoundOptions>): void;
  handleEvents(
    events: readonly SimEvent[],
    playerPositionsX?: readonly [number, number],
    swingWindupByPlayer?: readonly [number, number],
  ): void;
  dispose(): void;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}

function defaultCreateContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (typeof Ctor !== 'function') {
    return null;
  }
  return new Ctor();
}

/**
 * Create the Web Audio SFX manager. Never creates an `AudioContext` until `unlock()` is invoked
 * by a user gesture, and stays completely silent (never throws) when audio is unavailable.
 */
export function createAudioManager(opts: AudioManagerOptions = {}): AudioManager {
  const factory = opts.createContext ?? defaultCreateContext;
  let masterVol = clamp01(opts.masterVolume ?? AUDIO_DEFAULT_MASTER_VOLUME);
  let sfxVol = clamp01(opts.sfxVolume ?? AUDIO_DEFAULT_SFX_VOLUME);

  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let sfxGain: GainNode | null = null;
  let resources: SynthResources | null = null;
  let unavailable = typeof window === 'undefined' && opts.createContext === undefined;
  let disposed = false;

  const ensureContext = (): AudioContext | null => {
    if (disposed || unavailable) {
      return null;
    }
    if (ctx !== null) {
      return ctx;
    }
    try {
      const created = factory();
      if (!created) {
        unavailable = true;
        return null;
      }
      const mGain = created.createGain();
      const sGain = created.createGain();
      mGain.gain.value = masterVol;
      sGain.gain.value = sfxVol;
      sGain.connect(mGain);
      mGain.connect(created.destination);

      ctx = created;
      masterGain = mGain;
      sfxGain = sGain;
      resources = createSynthResources(created);
      return ctx;
    } catch {
      unavailable = true;
      ctx = null;
      masterGain = null;
      sfxGain = null;
      resources = null;
      return null;
    }
  };

  const unlock = (): void => {
    const audioCtx = ensureContext();
    if (audioCtx === null) {
      return;
    }
    if (audioCtx.state === 'suspended') {
      try {
        void audioCtx.resume().catch(() => undefined);
      } catch {
        // Ignore autoplay rejection; next user gesture will retry.
      }
    }
  };

  const getState = (): AudioContextStatus => {
    if (unavailable) {
      return 'unavailable';
    }
    if (ctx === null) {
      return disposed ? 'closed' : 'uninitialized';
    }
    if (ctx.state === 'running' || ctx.state === 'closed' || ctx.state === 'suspended') {
      return ctx.state;
    }
    return 'suspended';
  };

  const setMasterVolume = (volume: number): void => {
    masterVol = clamp01(volume);
    if (masterGain !== null) {
      masterGain.gain.value = masterVol;
    }
  };

  const setSfxVolume = (volume: number): void => {
    sfxVol = clamp01(volume);
    if (sfxGain !== null) {
      sfxGain.gain.value = sfxVol;
    }
  };

  const play = (id: SoundId, playOpts: Readonly<PlaySoundOptions> = {}): void => {
    if (disposed || unavailable || ctx === null || sfxGain === null || resources === null) {
      return;
    }
    if (ctx.state !== 'running') {
      return;
    }
    try {
      playSynthSound(ctx, resources, sfxGain, {
        id,
        pan: playOpts.pan ?? 0,
        gain: playOpts.gain ?? 1,
        delayS: playOpts.delayS ?? 0,
      });
    } catch {
      // Never throw from audio playback inside game loop.
    }
  };

  const handleEvents = (
    events: readonly SimEvent[],
    playerPositionsX?: readonly [number, number],
    swingWindupByPlayer?: readonly [number, number],
  ): void => {
    if (disposed || unavailable || ctx === null || sfxGain === null || resources === null) {
      return;
    }
    if (ctx.state !== 'running') {
      return;
    }
    for (const ev of events) {
      const trigger = mapSimEventToSound(ev, playerPositionsX, swingWindupByPlayer);
      if (trigger === null) {
        continue;
      }
      try {
        playSynthSound(ctx, resources, sfxGain, trigger);
      } catch {
        // Ignore transient Web Audio scheduling errors.
      }
    }
  };

  const dispose = (): void => {
    disposed = true;
    if (ctx !== null) {
      try {
        if (ctx.state !== 'closed') {
          void ctx.close().catch(() => undefined);
        }
      } catch {
        // Ignore close errors.
      }
      ctx = null;
      masterGain = null;
      sfxGain = null;
      resources = null;
    }
  };

  return {
    unlock,
    getState,
    getVolumes: () => ({ master: masterVol, sfx: sfxVol }),
    setMasterVolume,
    setSfxVolume,
    play,
    handleEvents,
    dispose,
  };
}

/**
 * Attach capture-phase gesture listeners (`pointerdown`, `keydown`) so the Web Audio context
 * unlocks on the user's very first interaction anywhere on the page.
 */
export function attachAudioUnlock(target: Window, audio: AudioManager): () => void {
  const onGesture = (): void => {
    audio.unlock();
  };
  target.addEventListener('pointerdown', onGesture, true);
  target.addEventListener('keydown', onGesture, true);
  return () => {
    target.removeEventListener('pointerdown', onGesture, true);
    target.removeEventListener('keydown', onGesture, true);
  };
}
