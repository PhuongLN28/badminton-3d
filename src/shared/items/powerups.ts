import {
  ITEM_MAGNET_DURATION_S,
  ITEM_MAGNET_HITBOX_MULT,
  ITEM_SLOWMO_DURATION_S,
  ITEM_SLOWMO_TIME_SCALE,
} from '../config';
import type { ActiveEffectSnapshot, ItemId, PlayerIndex, Ruleset } from '../types';

/** Ordered list of all Fun-mode in-match items, per GAME_SPEC §15.17. */
export const ITEM_IDS: readonly ItemId[] = ['fireball', 'slowmo', 'net_shield', 'magnet'];

/** Type guard for valid `ItemId` values. */
export function isItemId(value: unknown): value is ItemId {
  return (
    value === 'fireball' ||
    value === 'slowmo' ||
    value === 'net_shield' ||
    value === 'magnet'
  );
}

/** Type guard for valid `Ruleset` values. */
export function isRuleset(value: unknown): value is Ruleset {
  return value === 'competitive' || value === 'fun';
}

/** Mutable active power-up slot for one player. */
export interface PlayerPowerupSlot {
  fireballCharges: number;
  netShieldCharges: number;
  slowmoTicks: number;
  magnetTicks: number;
}

/** Mutable active power-up state for both players in a match. */
export interface MatchPowerupState {
  readonly players: [PlayerPowerupSlot, PlayerPowerupSlot];
}

function createSlot(): PlayerPowerupSlot {
  return {
    fireballCharges: 0,
    netShieldCharges: 0,
    slowmoTicks: 0,
    magnetTicks: 0,
  };
}

function clearSlot(slot: PlayerPowerupSlot): void {
  slot.fireballCharges = 0;
  slot.netShieldCharges = 0;
  slot.slowmoTicks = 0;
  slot.magnetTicks = 0;
}

/** Create empty per-player power-up state. */
export function createMatchPowerupState(): MatchPowerupState {
  return {
    players: [createSlot(), createSlot()],
  };
}

/** Clear all active power-up charges and timers for both players. */
export function clearAllPowerups(state: MatchPowerupState): void {
  clearSlot(state.players[0]);
  clearSlot(state.players[1]);
}

/** Clear active Slow-Mo timers (called at SERVE_SETUP so slow-mo never carries into the next serve). */
export function clearSlowMoPowerups(state: MatchPowerupState): void {
  state.players[0].slowmoTicks = 0;
  state.players[1].slowmoTicks = 0;
}

/**
 * Activate (or refresh without stacking) `item` on `player`, per GAME_SPEC §15.17.
 * @param stepDtS Simulation step duration (s).
 */
export function activatePowerup(
  state: MatchPowerupState,
  player: PlayerIndex,
  item: ItemId,
  stepDtS: number,
): void {
  const slot = state.players[player];
  const dt = Number.isFinite(stepDtS) && stepDtS > 0 ? stepDtS : 1 / 120;
  switch (item) {
    case 'fireball':
      slot.fireballCharges = 1;
      break;
    case 'net_shield':
      slot.netShieldCharges = 1;
      break;
    case 'slowmo': {
      const ticks = Math.round(ITEM_SLOWMO_DURATION_S / dt);
      slot.slowmoTicks = ticks > 1 ? ticks : 1;
      break;
    }
    case 'magnet': {
      const ticks = Math.round(ITEM_MAGNET_DURATION_S / dt);
      slot.magnetTicks = ticks > 1 ? ticks : 1;
      break;
    }
  }
}

/** Advance timed power-ups by 1 simulation tick (allocation free). */
export function tickPowerups(state: MatchPowerupState): void {
  for (let i = 0; i < 2; i += 1) {
    const slot = state.players[i]!;
    if (slot.slowmoTicks > 0) {
      slot.slowmoTicks -= 1;
    }
    if (slot.magnetTicks > 0) {
      slot.magnetTicks -= 1;
    }
  }
}

/** Remaining Slow-Mo ticks across either player (ticks; 0 when inactive). */
export function activeSlowMoRemainingTicks(state: Readonly<MatchPowerupState>): number {
  const t0 = state.players[0].slowmoTicks;
  const t1 = state.players[1].slowmoTicks;
  return t0 > t1 ? t0 : t1;
}

/** Active shuttle physics time multiplier (0.6 during Slow-Mo, otherwise 1). */
export function activeShuttleTimeScale(state: Readonly<MatchPowerupState>): number {
  return activeSlowMoRemainingTicks(state) > 0 ? ITEM_SLOWMO_TIME_SCALE : 1;
}

/**
 * Bitmask of players currently protected by Khiên Lưới for `lastHitter`:
 * bit 0 (1) for P1, bit 1 (2) for P2.
 */
export function activeNetShieldMask(
  state: Readonly<MatchPowerupState>,
  lastHitter: PlayerIndex | null,
): number {
  if (lastHitter === null) {
    return 0;
  }
  return state.players[lastHitter].netShieldCharges > 0 ? 1 << lastHitter : 0;
}

/** Active Magnet hitbox multiplier (`1.25` when active, otherwise `1`). */
export function activeMagnetMult(state: Readonly<MatchPowerupState>, player: PlayerIndex): number {
  return state.players[player].magnetTicks > 0 ? ITEM_MAGNET_HITBOX_MULT : 1;
}

/** Whether `player` holds a Fireball SMASH charge. */
export function hasFireball(state: Readonly<MatchPowerupState>, player: PlayerIndex): boolean {
  return state.players[player].fireballCharges > 0;
}

/** Consume `player`'s Fireball charge after a SMASH hit. */
export function consumeFireball(state: MatchPowerupState, player: PlayerIndex): void {
  state.players[player].fireballCharges = 0;
}

/** Consume `player`'s Net Shield charge after saving a net hit. */
export function consumeNetShield(state: MatchPowerupState, player: PlayerIndex): void {
  state.players[player].netShieldCharges = 0;
}

/** Export active effects on one player slot as read-only snapshots in canonical order. */
export function toActiveEffectSnapshots(slot: Readonly<PlayerPowerupSlot>): ActiveEffectSnapshot[] {
  const out: ActiveEffectSnapshot[] = [];
  if (slot.fireballCharges > 0) {
    out.push({ item: 'fireball', remainingTicks: 0, charges: slot.fireballCharges });
  }
  if (slot.slowmoTicks > 0) {
    out.push({ item: 'slowmo', remainingTicks: slot.slowmoTicks, charges: 0 });
  }
  if (slot.netShieldCharges > 0) {
    out.push({ item: 'net_shield', remainingTicks: 0, charges: slot.netShieldCharges });
  }
  if (slot.magnetTicks > 0) {
    out.push({ item: 'magnet', remainingTicks: slot.magnetTicks, charges: 0 });
  }
  return out;
}

/** Read remaining Slow-Mo ticks from public player effect snapshots (used by AI). */
export function slowMoRemainingTicksFromEffects(
  a?: readonly ActiveEffectSnapshot[],
  b?: readonly ActiveEffectSnapshot[],
): number {
  let maxTicks = 0;
  if (a !== undefined) {
    for (let i = 0; i < a.length; i += 1) {
      const eff = a[i]!;
      if (eff.item === 'slowmo' && eff.remainingTicks > maxTicks) {
        maxTicks = eff.remainingTicks;
      }
    }
  }
  if (b !== undefined) {
    for (let i = 0; i < b.length; i += 1) {
      const eff = b[i]!;
      if (eff.item === 'slowmo' && eff.remainingTicks > maxTicks) {
        maxTicks = eff.remainingTicks;
      }
    }
  }
  return maxTicks;
}

/** Check whether a player effect snapshot list has an active Magnet effect (used by AI). */
export function hasMagnetInEffects(effects?: readonly ActiveEffectSnapshot[]): boolean {
  if (effects === undefined) {
    return false;
  }
  for (let i = 0; i < effects.length; i += 1) {
    const eff = effects[i]!;
    if (eff.item === 'magnet' && eff.remainingTicks > 0) {
      return true;
    }
  }
  return false;
}
