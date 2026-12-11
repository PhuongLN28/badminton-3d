import { DT, ITEM_FIREBALL_SPEED_MULT, SWING_ACTIVE } from '../config';
import { resolvePlayerBoxAutoReturn } from '../physics/collision';
import { shuttleOrientation } from '../physics/orientation';
import { sanitizeAndClampShuttle, stepShuttle } from '../physics/shuttle';
import { detectSwingHit, predictSwingKind } from '../player/hitbox';
import { stepPlayer } from '../player/playerSim';
import {
  activeElapsedTicks,
  advanceSwing,
  moveFactorFor,
  swingTicksForOut,
  tryStartSwing,
} from '../player/swing';
import { buildHitEvent, resolveShot, type ShotContext } from '../shots/resolveShot';
import { classifyShot } from '../shots/shotTypes';
import { gradeTiming, timingOffsetS } from '../shots/timing';
import type { InputFrame, PlayerIndex, SimEvent } from '../types';
import type { RallyState } from './rallyState';

export {
  createRallyState,
  resetRallyForServe,
  setRallyPlayerParams,
  setRallyPlayerPos,
  setRallyPlayerX,
  setRallySeed,
  setRallyShuttleType,
  spawnRallyShuttle,
  tossPracticeShuttle,
  type MutablePhysicsConfig,
  type RallyState,
} from './rallyState';

/** Pre-allocated Fun-mode item modifiers passed into `stepRally` (allocation-free). */
export interface RallyPowerupModifiers {
  /** Shuttle physics time multiplier (`0.6` during Slow-Mo, otherwise `1`). */
  shuttleTimeScale: number;
  /** Remaining Slow-Mo duration (ticks; 0 when inactive), used to predict swing kind accurately. */
  slowMoRemainingTicks: number;
  /** Bitmask of players protected by Khiên Lưới (bit 0 = P1, bit 1 = P2). */
  netShieldMask: number;
  /** Hitbox reach multiplier per player (`1.25` during Magnet, otherwise `1`). */
  readonly magnetMult: [number, number];
  /** Whether each player holds an active Cầu Lửa charge (`SMASH` × 1.20). */
  readonly fireballReady: [boolean, boolean];
  /** Output: player whose Cầu Lửa charge was consumed this tick, or `null`. */
  fireballUsedBy: PlayerIndex | null;
  /** Output: player whose Khiên Lưới charge was consumed this tick, or `null`. */
  netShieldUsedBy: PlayerIndex | null;
}

/** The `land` event of a shuttle step. */
type LandEvent = Extract<SimEvent, { type: 'land' }>;

/** Entry fraction larger than any valid one in [0, 1], used as "no hit yet" (dimensionless). */
const NO_HIT_FRACTION = 2;

/** Advance a swing, then start a new one when the player presses a button while READY. */
function updateSwing(
  s: RallyState,
  player: PlayerIndex,
  input: Readonly<InputFrame>,
  tickNo: number,
  dtS: number,
  mods?: Readonly<RallyPowerupModifiers>,
): void {
  const swing = s.swings[player];
  advanceSwing(swing, s.playerTicks[player]);
  const button = input.swing;
  if (button === null || swing.phase !== 'READY') {
    return;
  }
  const baseLeadS = s.playerParams[player].swingWindupS + SWING_ACTIVE / 2;
  let predictLeadS = baseLeadS;
  if (mods !== undefined && mods.shuttleTimeScale !== 1 && mods.slowMoRemainingTicks > 0) {
    const slowS = mods.slowMoRemainingTicks * dtS;
    predictLeadS =
      baseLeadS <= slowS
        ? baseLeadS * mods.shuttleTimeScale
        : slowS * mods.shuttleTimeScale + (baseLeadS - slowS);
  }
  const kind = predictSwingKind(s.shuttle, s.players[player], dtS, s.physicsCfg, predictLeadS);
  if (tryStartSwing(swing, button, kind, input.aim, input.aimSide)) {
    s.events.push({ type: 'swing', tick: tickNo, player, kind, button });
  }
}

/** Move one player with the swing slowdown and mirror the swing phase into the player state. */
function updatePlayer(
  s: RallyState,
  player: PlayerIndex,
  input: Readonly<InputFrame>,
  tickNo: number,
  dtS: number,
): void {
  const swing = s.swings[player];
  const moveInput = s.moveInputs[player];
  let mx = Number.isFinite(input.moveX) ? input.moveX : 0;
  let mz = Number.isFinite(input.moveZ) ? input.moveZ : 0;
  if (mx < -1) mx = -1;
  else if (mx > 1) mx = 1;
  if (mz < -1) mz = -1;
  else if (mz > 1) mz = 1;
  const lenSq = mx * mx + mz * mz;
  if (lenSq > 1) {
    const invLen = 1 / Math.sqrt(lenSq);
    mx *= invLen;
    mz *= invLen;
  }
  const factor = moveFactorFor(swing);
  moveInput.moveX = mx * factor;
  moveInput.moveZ = mz * factor;
  moveInput.jump = input.jump;
  moveInput.sprint = input.sprint;
  const state = s.players[player];
  const squeaked = stepPlayer(state, moveInput, dtS, s.playerPhysicsCfg[player], s.canJump[player]);
  state.swingState = swing.phase;
  if (squeaked) {
    s.events.push({ type: 'squeak', tick: tickNo, player, x: state.x });
  }
}

/**
 * Test one player's racket against the shuttle step `prevPos -> pos`. A candidate earlier than the
 * current best (strictly smaller entry fraction) replaces it, so a tie goes to the lower index.
 *
 * @returns The player's entry fraction when it beats `bestFraction`, otherwise `bestFraction`.
 */
function considerHit(
  s: RallyState,
  player: PlayerIndex,
  bestFraction: number,
  mods?: Readonly<RallyPowerupModifiers>,
): number {
  if (s.lastHitter === player) {
    return bestFraction;
  }
  const magnet = mods !== undefined ? mods.magnetMult[player] : 1;
  const reachScale = magnet === 1 ? s.playerParams[player].hitboxScale : s.playerParams[player].hitboxScale * magnet;
  const fraction = detectSwingHit(
    s.players[player],
    s.swings[player],
    s.shuttleScratch.prevPos,
    s.shuttle.pos,
    s.candidateContact,
    reachScale,
  );
  if (fraction === null || fraction >= bestFraction) {
    return bestFraction;
  }
  s.bestContact.x = s.candidateContact.x;
  s.bestContact.y = s.candidateContact.y;
  s.bestContact.z = s.candidateContact.z;
  return fraction;
}

/**
 * Solve and apply the hit of `player` at `s.bestContact`; the shuttle leaves with the new velocity and
 * is `flying` again, also when it had just landed this tick (D-038).
 *
 * @returns `true` when the shuttle was launched, `false` when the shot could not be resolved (hit ignored).
 */
function applyHit(
  s: RallyState,
  player: PlayerIndex,
  fraction: number,
  tickNo: number,
  dtS: number,
  mods?: RallyPowerupModifiers,
): boolean {
  const swing = s.swings[player];
  const hitter = s.players[player];
  const kind = swing.kind;
  const button = swing.button;
  swing.hasHit = true;
  if (kind === null || button === null) {
    return false;
  }

  const params = s.playerParams[player];
  const contactTimeS = (activeElapsedTicks(swing, s.playerTicks[player]) + fraction) * dtS;
  const airborne = !hitter.grounded;
  const shot = classifyShot(kind, button, s.bestContact.y, Math.abs(hitter.x), airborne);
  const useFireball = shot === 'SMASH' && mods !== undefined && mods.fireballReady[player];
  const ctx: ShotContext = {
    shot,
    swingKind: kind,
    contact: s.bestContact,
    facing: hitter.facing,
    airborne,
    aim: swing.aim,
    aimSide: swing.aimSide,
    vt: s.physicsCfg.vt,
    powerSpeedMult: params.powerSpeedMult,
    ...(useFireball ? { smashExtraSpeedMult: ITEM_FIREBALL_SPEED_MULT } : {}),
    controlSigmaMult: params.controlSigmaMult,
    grade: gradeTiming(contactTimeS),
    rng: s.rng,
    dtS,
  };
  try {
    const outcome = resolveShot(ctx);
    const shuttle = s.shuttle;
    shuttle.pos.x = s.bestContact.x;
    shuttle.pos.y = s.bestContact.y;
    shuttle.pos.z = s.bestContact.z;
    shuttle.vel.x = outcome.v0.x;
    shuttle.vel.y = outcome.v0.y;
    shuttle.vel.z = outcome.v0.z;
    sanitizeAndClampShuttle(shuttle, s.physicsCfg);
    shuttle.state = 'flying';
    s.lastHitter = player;
    s.shuttleFireball = useFireball;
    s.events.push(buildHitEvent(tickNo, player, ctx, outcome, timingOffsetS(contactTimeS)));
    if (useFireball && mods !== undefined) {
      mods.fireballUsedBy = player;
      s.events.push({ type: 'itemUse', tick: tickNo, player, item: 'fireball' });
    }
    return true;
  } catch (error) {
    console.warn('rallySim: shot resolution failed, hit ignored', error);
    return false;
  }
}

/**
 * Advance the rally by one tick. Order within a tick:
 * 1. swings advance and new presses start (swing event);
 * 2. players move (half speed while swinging);
 * 3. the shuttle steps (netHit event); a landing is held back for step 4;
 * 4. racket hits are tested while `hitsEnabled`, earliest contact first, P1 on a tie (hit event), on the
 *    step `prevPos -> pos` also on the tick the shuttle lands (D-038). A hit on the landing tick sets the
 *    shuttle flying again and the held back `land` is dropped; without a hit it is emitted and releases
 *    the double-hit lock;
 * 5. the temporary player-box bounce runs when enabled and nobody hit;
 * 6. the shuttle nose turns toward its velocity.
 * Allocates only when a swing starts or a hit is resolved. Never throws.
 *
 * @param inputs Input frame of P1 and P2.
 * @param dtS Step duration (s), `1 / 120 s` times the game speed; invalid values fall back to `DT`.
 * @returns The events of this tick in a reused array.
 */
export function stepRally(
  s: RallyState,
  inputs: readonly [Readonly<InputFrame>, Readonly<InputFrame>],
  dtS: number = DT,
  mods?: RallyPowerupModifiers,
): readonly SimEvent[] {
  const stepS = Number.isFinite(dtS) && dtS > 0 ? dtS : DT;
  const tickNo = s.tick + 1;
  const out = s.events;
  out.length = 0;
  if (mods !== undefined) {
    mods.fireballUsedBy = null;
    mods.netShieldUsedBy = null;
  }
  swingTicksForOut(stepS, s.playerTicks[0], s.playerParams[0].swingWindupS);
  swingTicksForOut(stepS, s.playerTicks[1], s.playerParams[1].swingWindupS);

  updateSwing(s, 0, inputs[0], tickNo, stepS, mods);
  updateSwing(s, 1, inputs[1], tickNo, stepS, mods);
  updatePlayer(s, 0, inputs[0], tickNo, stepS);
  updatePlayer(s, 1, inputs[1], tickNo, stepS);

  const shuttle = s.shuttle;
  const shuttleDtS =
    mods !== undefined && mods.shuttleTimeScale !== 1 ? stepS * mods.shuttleTimeScale : stepS;
  const netShieldMask = mods !== undefined ? mods.netShieldMask : 0;
  let landEvent: LandEvent | null = null;
  if (shuttle.state === 'flying') {
    const result = stepShuttle(shuttle, shuttleDtS, s.physicsCfg, s.shuttleScratch, tickNo, netShieldMask);
    if (result.netHitEvent !== null) {
      out.push(result.netHitEvent);
    }
    if (result.netShieldUsedBy !== null) {
      if (mods !== undefined) {
        mods.netShieldUsedBy = result.netShieldUsedBy;
      }
      out.push({ type: 'itemUse', tick: tickNo, player: result.netShieldUsedBy, item: 'net_shield' });
    }
    landEvent = result.landEvent;
  }

  let bestFraction = NO_HIT_FRACTION;
  if (s.hitsEnabled && (shuttle.state === 'flying' || landEvent !== null)) {
    let bestPlayer: PlayerIndex = 0;
    bestFraction = considerHit(s, 0, NO_HIT_FRACTION, mods);
    const fractionOfP2 = considerHit(s, 1, bestFraction, mods);
    if (fractionOfP2 < bestFraction) {
      bestFraction = fractionOfP2;
      bestPlayer = 1;
    }
    if (bestFraction < NO_HIT_FRACTION && applyHit(s, bestPlayer, bestFraction, tickNo, stepS, mods)) {
      landEvent = null;
    }
  }
  if (bestFraction >= NO_HIT_FRACTION && s.autoReturnEnabled && shuttle.state === 'flying') {
    resolvePlayerBoxAutoReturn(s.shuttleScratch.prevPos, shuttle, s.players);
  }
  if (landEvent !== null) {
    out.push(landEvent);
    s.lastHitter = null;
    s.shuttleFireball = false;
  }

  if (shuttle.state === 'flying') {
    shuttleOrientation(shuttle.quat, shuttle.vel, shuttleDtS, shuttle.quat);
  }

  s.tick = tickNo;
  return out;
}
