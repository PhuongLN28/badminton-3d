import { SERVE_TIMING_GRADE } from '../config';
import { judgeServeContact } from '../rules/rallyJudge';
import { clampServerX, clampServerZ, serveContactOut } from '../rules/serve';
import {
  buildHitEvent,
  resolveShot,
  type ShotContext,
  type ShotOutcome,
} from '../shots/resolveShot';
import { classifyShot } from '../shots/shotTypes';
import { tryStartSwing } from '../player/swing';
import type { InputFrame, PlayerIndex } from '../types';
import { changePhase, endRally } from './matchFlow';
import {
  clearServe,
  copyInputFrame,
  holdShuttle,
  otherPlayer,
  type MatchState,
} from './matchState';
import { recordMatchHit } from './matchStats';
import { spawnRallyShuttle, stepRally } from './rallySim';
import { serveWindupTicks } from './stateMachine';

/** Keep the server inside the serving area (GAME_SPEC §7.3, §15.9); a clamped server stops. */
function clampServer(m: MatchState): void {
  const server = m.rally.players[m.server];
  const clampedX = clampServerX(m.server, server.x);
  if (clampedX !== server.x) {
    server.x = clampedX;
    server.vx = 0;
  }
  const clampedZ = clampServerZ(server.z, m.serveServerSide);
  if (clampedZ !== server.z) {
    server.z = clampedZ;
    server.vz = 0;
  }
}

/**
 * Begin the serve swing of `m.server`: the first button pressed starts a wind-up and the `swing` event.
 * Runs after `stepRally` so the press tick has `elapsedTicks = 0`, like every other swing.
 */
function startServe(m: MatchState, server: PlayerIndex, input: Readonly<InputFrame>): void {
  const button = input.swing;
  if (button === null) {
    return;
  }
  const rally = m.rally;
  const swing = rally.swings[server];
  if (!tryStartSwing(swing, button, 'serve', input.aim, input.aimSide)) {
    return;
  }
  rally.players[server].swingState = swing.phase;
  m.serve.pending = true;
  m.serve.button = button;
  m.serve.aim = input.aim;
  m.serve.aimSide = input.aimSide;
  m.serve.windupTicks = 0;
  m.serve.windupTotalTicks = serveWindupTicks(m.stepDtS);
  rally.events.push({ type: 'swing', tick: rally.tick, player: server, kind: 'serve', button });
}

/**
 * One tick of AWAIT_SERVE (GAME_SPEC §7.3, D-027, D-028, D-030). The server may walk inside the serving
 * area but not jump and cannot start a normal swing; the first swing button pressed starts the serve,
 * `serveWindupTicks` ticks later the racket meets the held shuttle by itself (`launchServe`).
 * The receiver's input passes through. The shuttle follows the hand of the server every tick.
 * Events go to `m.rally.events`.
 */
export function stepAwaitServe(
  m: MatchState,
  inputs: readonly [Readonly<InputFrame>, Readonly<InputFrame>],
): void {
  const rally = m.rally;
  const server = m.server;
  const receiver = otherPlayer(server);
  const serverInput = inputs[server];
  copyInputFrame(m.maskedInputs[server], serverInput, false);
  copyInputFrame(m.maskedInputs[receiver], inputs[receiver], true);
  const wasPending = m.serve.pending;

  stepRally(rally, m.maskedInputs, m.stepDtS);
  clampServer(m);
  holdShuttle(m);

  if (wasPending) {
    m.serve.windupTicks += 1;
  } else {
    startServe(m, server, serverInput);
  }
  if (m.serve.pending && m.serve.windupTicks >= m.serve.windupTotalTicks) {
    launchServe(m);
  }
}

/**
 * The serve racket contact (D-027). The contact point is the held shuttle, `(x + facing * 0.35, y + 1.00)`.
 * - Too high (`judgeServeContact`): the server loses the rally (`SERVE_TOO_HIGH`) and the shuttle drops.
 * - Otherwise `resolveShot` with the fixed serve grade `SERVE_TIMING_GRADE` and `airborne = false`
 *   launches the shuttle, which makes the server the last hitter and the serve "in play" until the
 *   receiver touches it. Emits `serve` and `hit` (`swing: 'serve'`, offset 0) and moves to RALLY.
 * A shot that cannot be resolved cancels the serve (warning) and the server may serve again.
 */
export function launchServe(m: MatchState): void {
  const rally = m.rally;
  const server = m.server;
  const holder = rally.players[server];
  const button = m.serve.button;
  const swing = rally.swings[server];
  if (button === null) {
    clearServe(m.serve);
    return;
  }
  const contact = serveContactOut(holder.x, holder.y, holder.facing, m.serveContact, holder.z);
  const fault = judgeServeContact(contact.y);
  if (fault !== null) {
    clearServe(m.serve);
    spawnRallyShuttle(rally, contact, { x: 0, y: 0, z: 0 });
    endRally(m, otherPlayer(server), fault);
    return;
  }

  const ctx: ShotContext = {
    shot: classifyShot('serve', button, contact.y, Math.abs(holder.x), false),
    swingKind: 'serve',
    contact,
    facing: holder.facing,
    airborne: false,
    aim: m.serve.aim,
    aimSide: m.serve.aimSide,
    serveServerSide: m.serveServerSide,
    grade: SERVE_TIMING_GRADE,
    rng: rally.rng,
    dtS: m.stepDtS,
    vt: rally.physicsCfg.vt,
  };
  let outcome: ShotOutcome;
  try {
    outcome = resolveShot(ctx);
  } catch (error) {
    console.warn('servePhase: serve could not be resolved, serve cancelled', error);
    clearServe(m.serve);
    swing.phase = 'READY';
    swing.elapsedTicks = 0;
    swing.button = null;
    swing.kind = null;
    swing.aim = 0;
    swing.aimSide = 0;
    holder.swingState = 'READY';
    return;
  }

  spawnRallyShuttle(rally, contact, outcome.v0);
  swing.hasHit = true;
  rally.lastHitter = server;
  m.lastHitter = server;
  m.serveInPlay = true;
  m.netTouched = false;
  clearServe(m.serve);
  const shot = ctx.shot === 'LOW_SERVE' ? 'LOW_SERVE' : 'HIGH_SERVE';
  rally.events.push({ type: 'serve', tick: rally.tick, server, shot });
  const hitEv = buildHitEvent(rally.tick, server, ctx, outcome, 0);
  recordMatchHit(m.stats, hitEv);
  rally.events.push(hitEv);
  changePhase(m, 'RALLY');
}
