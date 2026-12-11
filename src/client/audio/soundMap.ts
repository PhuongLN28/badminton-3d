import {
  AUDIO_ITEM_PICKUP_GAIN,
  AUDIO_ITEM_SPAWN_GAIN,
  AUDIO_ITEM_USE_GAIN,
  AUDIO_MAX_PAN,
  AUDIO_SWING_GAIN_BY_BUTTON,
  COURT_HALF_LENGTH,
  SWING_WINDUP,
} from '@shared/config';
import type { ShotType, SimEvent } from '@shared/types';

/** Synthesized SFX identifiers, per GAME_SPEC §12 and §15.20. */
export type SoundId =
  | 'swing'
  | 'hit_smash'
  | 'hit_normal'
  | 'hit_soft'
  | 'squeak'
  | 'net'
  | 'land'
  | 'whistle'
  | 'applause'
  | 'ui_click'
  | 'item_spawn'
  | 'item_pickup'
  | 'item_use';

/** Scheduled audio trigger emitted by `mapSimEventToSound`. */
export interface SoundTrigger {
  readonly id: SoundId;
  /** Stereo pan in `[-AUDIO_MAX_PAN, +AUDIO_MAX_PAN]`. */
  readonly pan: number;
  /** Relative gain multiplier (dimensionless). */
  readonly gain: number;
  /** Delay after the current audio clock before starting playback (s). */
  readonly delayS: number;
}

/** Map world X coordinate (m) to stereo pan in `[-0.6, +0.6]`, per GAME_SPEC §12. */
export function panForX(x: number): number {
  if (!Number.isFinite(x) || COURT_HALF_LENGTH <= 0) {
    return 0;
  }
  const raw = (x / COURT_HALF_LENGTH) * AUDIO_MAX_PAN;
  if (raw < -AUDIO_MAX_PAN) return -AUDIO_MAX_PAN;
  if (raw > AUDIO_MAX_PAN) return AUDIO_MAX_PAN;
  return raw;
}

function hitSoundForShot(shot: ShotType): SoundId {
  if (shot === 'SMASH') {
    return 'hit_smash';
  }
  if (shot === 'DROP' || shot === 'NET_SHOT' || shot === 'BLOCK' || shot === 'LOW_SERVE') {
    return 'hit_soft';
  }
  return 'hit_normal';
}

/**
 * Pure mapping from a `SimEvent` to a synthesized `SoundTrigger` (or `null` when silent),
 * per GAME_SPEC §12.
 *
 * @param ev Simulation event emitted by `MatchSim.step()`.
 * @param playerPositionsX Optional `[p1X, p2X]` (m) used to stereo-pan `swing` events.
 */
export function mapSimEventToSound(
  ev: Readonly<SimEvent>,
  playerPositionsX?: readonly [number, number],
  swingWindupByPlayer?: readonly [number, number],
): SoundTrigger | null {
  switch (ev.type) {
    case 'swing':
      return {
        id: 'swing',
        pan: panForX(playerPositionsX ? playerPositionsX[ev.player] : 0),
        gain: AUDIO_SWING_GAIN_BY_BUTTON[ev.button],
        // `swing` emits at WINDUP start; delay by player's swingWindupS so whoosh aligns with ACTIVE (D-052).
        delayS: swingWindupByPlayer?.[ev.player] ?? SWING_WINDUP,
      };
    case 'hit': {
      const id = hitSoundForShot(ev.shot);
      const gain = id === 'hit_smash' ? 1.0 : id === 'hit_soft' ? 0.65 : 0.85;
      return {
        id,
        pan: panForX(ev.contact.x),
        gain,
        delayS: 0,
      };
    }
    case 'squeak':
      return {
        id: 'squeak',
        pan: panForX(ev.x),
        gain: 0.5,
        delayS: 0,
      };
    case 'netHit':
      return {
        id: 'net',
        pan: 0,
        gain: 0.75,
        delayS: 0,
      };
    case 'land':
      return {
        id: 'land',
        pan: panForX(ev.x),
        gain: 0.45,
        delayS: 0,
      };
    case 'rallyEnd':
      return {
        id: 'whistle',
        pan: 0,
        gain: 0.55,
        delayS: 0,
      };
    case 'gameEnd':
    case 'matchEnd':
      return {
        id: 'applause',
        pan: 0,
        gain: 0.75,
        delayS: 0,
      };
    case 'itemSpawn':
      return {
        id: 'item_spawn',
        pan: panForX(ev.x),
        gain: AUDIO_ITEM_SPAWN_GAIN,
        delayS: 0,
      };
    case 'itemPickup':
      return {
        id: 'item_pickup',
        pan: panForX(playerPositionsX ? playerPositionsX[ev.player] : 0),
        gain: AUDIO_ITEM_PICKUP_GAIN,
        delayS: 0,
      };
    case 'itemUse':
      return {
        id: 'item_use',
        pan: panForX(ev.item === 'net_shield' ? 0 : playerPositionsX ? playerPositionsX[ev.player] : 0),
        gain: AUDIO_ITEM_USE_GAIN,
        delayS: 0,
      };
    case 'itemExpire':
    case 'score':
    case 'serve':
    default:
      return null;
  }
}
