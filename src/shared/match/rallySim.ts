import { DT, SWING_ACTIVE } from '../config';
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
): void {
  const swing = s.swings[player];
  advanceSwing(swing, s.playerTicks[player]);
  const button = input.swing;
  if (button === null || swing.phase !== 'READY') {
    return;
  }
  const leadS = s.playerParams[player].swingWindupS + SWING_ACTIVE / 2;
  const kind = predictSwingKind(s.shuttle, s.players[player], dtS, s.physicsCfg, leadS);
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
function considerHit(s: RallyState, player: PlayerIndex, bestFraction: number): number {
  if (s.lastHitter === player) {
    return bestFraction;
  }
  const fraction = detectSwingHit(
    s.players[player],
    s.swings[player],
    s.shuttleScratch.prevPos,
    s.shuttle.pos,
    s.candidateContact,
    s.playerParams[player].hitboxScale,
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
  const ctx: ShotContext = {
    shot: classifyShot(kind, button, s.bestContact.y, Math.abs(hitter.x), airborne),
    swingKind: kind,
    contact: s.bestContact,
    facing: hitter.facing,
    airborne,
    aim: swing.aim,
    aimSide: swing.aimSide,
    vt: s.physicsCfg.vt,
    powerSpeedMult: params.powerSpeedMult,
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
    s.events.push(buildHitEvent(tickNo, player, ctx, outcome, timingOffsetS(contactTimeS)));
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
): readonly SimEvent[] {
  const stepS = Number.isFinite(dtS) && dtS > 0 ? dtS : DT;
  const tickNo = s.tick + 1;
  const out = s.events;
  out.length = 0;
  swingTicksForOut(stepS, s.playerTicks[0], s.playerParams[0].swingWindupS);
  swingTicksForOut(stepS, s.playerTicks[1], s.playerParams[1].swingWindupS);

  updateSwing(s, 0, inputs[0], tickNo, stepS);
  updateSwing(s, 1, inputs[1], tickNo, stepS);
  updatePlayer(s, 0, inputs[0], tickNo, stepS);
  updatePlayer(s, 1, inputs[1], tickNo, stepS);

  const shuttle = s.shuttle;
  let landEvent: LandEvent | null = null;
  if (shuttle.state === 'flying') {
    const result = stepShuttle(shuttle, stepS, s.physicsCfg, s.shuttleScratch, tickNo);
    if (result.netHitEvent !== null) {
      out.push(result.netHitEvent);
    }
    landEvent = result.landEvent;
  }

  let bestFraction = NO_HIT_FRACTION;
  if (s.hitsEnabled && (shuttle.state === 'flying' || landEvent !== null)) {
    let bestPlayer: PlayerIndex = 0;
    bestFraction = considerHit(s, 0, NO_HIT_FRACTION);
    const fractionOfP2 = considerHit(s, 1, bestFraction);
    if (fractionOfP2 < bestFraction) {
      bestFraction = fractionOfP2;
      bestPlayer = 1;
    }
    if (bestFraction < NO_HIT_FRACTION && applyHit(s, bestPlayer, bestFraction, tickNo, stepS)) {
      landEvent = null;
    }
  }
  if (bestFraction >= NO_HIT_FRACTION && s.autoReturnEnabled && shuttle.state === 'flying') {
    resolvePlayerBoxAutoReturn(s.shuttleScratch.prevPos, shuttle, s.players);
  }
  if (landEvent !== null) {
    out.push(landEvent);
    s.lastHitter = null;
  }

  if (shuttle.state === 'flying') {
    shuttleOrientation(shuttle.quat, shuttle.vel, stepS, shuttle.quat);
  }

  s.tick = tickNo;
  return out;
}
