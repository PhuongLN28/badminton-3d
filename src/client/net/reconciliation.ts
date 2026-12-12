import {
  DT,
  NET_MAX_PENDING_INPUTS,
  NET_RECONCILE_SMOOTH_DURATION_S,
  NET_RECONCILE_SMOOTH_MAX_M,
} from '@shared/config';
import type { DecodedPlayerTuple } from '@shared/net/protocol';
import { createPlayerState, stepPlayer, type PlayerState } from '@shared/player/playerSim';
import {
  createMutablePlayerPhysicsConfig,
  resolveCharacterPlayerParams,
  syncPlayerPhysicsConfig,
  type MutablePlayerPhysicsConfig,
} from '@shared/player/stats';
import {
  advanceSwing,
  createSwingState,
  moveFactorFor,
  swingTicksForOut,
  tryStartSwing,
  type SwingState,
  type SwingTicks,
} from '@shared/player/swing';
import { clampServerX, clampServerZ } from '@shared/rules/serve';
import {
  IDLE_INPUT_FRAME,
  type CharacterId,
  type Equipment,
  type InputFrame,
  type MatchPhase,
  type PlayerIndex,
  type PlayerParams,
  type SwingKind,
  type SwingPhase,
  type Vec3,
} from '@shared/types';

/** Match phase context needed to replicate server movement & serve constraints locally. */
export interface ReconcilePhaseContext {
  phase: MatchPhase;
  isServer: boolean;
  serverSide: 1 | -1;
}

/** Visually smoothed render pose for the local online player. */
export interface ReconciledRenderPose {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  facing: 1 | -1;
  swingState: SwingPhase;
  swingKind: SwingKind | null;
  swingElapsedTicks: number;
  stamina: number;
  sprintLocked: boolean;
}

interface PendingInput {
  seq: number;
  input: InputFrame;
  subSteps: number;
  dtS: number;
  phase: MatchPhase;
  isServer: boolean;
  serverSide: 1 | -1;
}

/** Client-side prediction & authoritative server reconciliation for the local player (`GAME_SPEC §9.3`). */
export interface LocalPlayerReconciler {
  configure(character: CharacterId | null, equipment: Equipment | null): void;
  resetForTeleport(player: Readonly<DecodedPlayerTuple>, ackSeq: number): void;
  predictStep(
    seq: number,
    input: Readonly<InputFrame>,
    subSteps: number,
    dtS: number,
    ctx: Readonly<ReconcilePhaseContext>,
  ): void;
  /** Reconcile against authoritative server snapshot at `ackSeq`; returns prediction error (m). */
  reconcile(serverPlayer: Readonly<DecodedPlayerTuple>, ackSeq: number, dtS: number): number;
  stepVisualSmooth(renderDtS: number): void;
  getAuthoritativeState(): Readonly<PlayerState>;
  getSwingState(): Readonly<SwingState>;
  getSwingWindupS(): number;
  getMaxSpeedMps(): number;
  getRenderPose(out?: ReconciledRenderPose): ReconciledRenderPose;
}

function stepLocalTick(
  player: PlayerState,
  swing: SwingState,
  swingTicks: SwingTicks,
  params: Readonly<PlayerParams>,
  physicsCfg: Readonly<MutablePlayerPhysicsConfig>,
  moveScratch: InputFrame,
  input: Readonly<InputFrame>,
  dtS: number,
  phase: MatchPhase,
  isServer: boolean,
  serverSide: 1 | -1,
): void {
  if (phase === 'PAUSED' || phase === 'MENU') {
    return;
  }

  swingTicksForOut(dtS, swingTicks, params.swingWindupS);
  advanceSwing(swing, swingTicks);

  if (phase === 'MATCH_INTRO' || phase === 'SERVE_SETUP') {
    stepPlayer(player, IDLE_INPUT_FRAME, dtS, physicsCfg, false);
    player.swingState = swing.phase;
    return;
  }

  const allowSwing = phase === 'RALLY' || (phase === 'AWAIT_SERVE' && !isServer);
  if (allowSwing && input.swing !== null && swing.phase === 'READY') {
    tryStartSwing(swing, input.swing, 'mid', input.aim, input.aimSide);
  }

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
  moveScratch.moveX = mx * factor;
  moveScratch.moveZ = mz * factor;
  moveScratch.jump = input.jump;
  moveScratch.sprint = input.sprint;

  const canJump = phase !== 'AWAIT_SERVE' || !isServer;
  stepPlayer(player, moveScratch, dtS, physicsCfg, canJump);
  player.swingState = swing.phase;

  if (phase === 'AWAIT_SERVE' && isServer) {
    const clampedX = clampServerX(player.playerIndex, player.x);
    if (clampedX !== player.x) {
      player.x = clampedX;
      player.vx = 0;
    }
    const clampedZ = clampServerZ(player.z, serverSide);
    if (clampedZ !== player.z) {
      player.z = clampedZ;
      player.vz = 0;
    }
  }
}

/** Create a client-side prediction & reconciliation tracker for `seat` (`0` = P1, `1` = P2). */
export function createLocalPlayerReconciler(seat: PlayerIndex): LocalPlayerReconciler {
  const player = createPlayerState(seat);
  const swing = createSwingState();
  const swingTicks: SwingTicks = { windup: 0, active: 0, recovery: 0 };
  let params: PlayerParams = resolveCharacterPlayerParams(null, null);
  const physicsCfg = createMutablePlayerPhysicsConfig(params);
  const moveScratch: InputFrame = { ...IDLE_INPUT_FRAME };

  const pending: PendingInput[] = [];
  const smoothOffset: Vec3 = { x: 0, y: 0, z: 0 };
  let smoothTotalS = NET_RECONCILE_SMOOTH_DURATION_S;
  let smoothRemainingS = 0;
  let latestReconciledPhase: MatchPhase = 'MENU';
  let latestAckSeq = 0;

  const applyServerTuple = (snap: Readonly<DecodedPlayerTuple>): void => {
    player.x = snap.x;
    player.y = snap.y;
    player.z = snap.z;
    player.vx = snap.vx;
    player.vy = snap.vy;
    player.vz = snap.vz;
    player.grounded = snap.grounded;
    player.sprintLocked = snap.sprintLocked;
    player.stamina = snap.stamina;
    player.swingState = snap.swingPhase;
    swing.phase = snap.swingPhase;
    swing.elapsedTicks = snap.swingElapsedTicks;
    swing.kind = snap.swingKind;
  };

  return {
    configure(character, equipment) {
      params = resolveCharacterPlayerParams(character, equipment);
      syncPlayerPhysicsConfig(physicsCfg, params);
      player.character = character;
      player.stats = params.stats;
      player.equipment = equipment;
    },

    resetForTeleport(snap, ackSeq) {
      applyServerTuple(snap);
      pending.length = 0;
      latestAckSeq = ackSeq;
      smoothOffset.x = 0;
      smoothOffset.y = 0;
      smoothOffset.z = 0;
      smoothRemainingS = 0;
    },

    predictStep(seq, input, subSteps, dtS, ctx) {
      latestReconciledPhase = ctx.phase;
      const safeSteps = subSteps > 0 ? Math.floor(subSteps) : 1;
      const safeDt = Number.isFinite(dtS) && dtS > 0 ? dtS : DT;
      const copy: InputFrame = {
        moveX: input.moveX,
        moveZ: input.moveZ,
        jump: input.jump,
        swing: input.swing,
        aim: input.aim,
        aimSide: input.aimSide,
        sprint: input.sprint,
      };
      pending.push({
        seq,
        input: copy,
        subSteps: safeSteps,
        dtS: safeDt,
        phase: ctx.phase,
        isServer: ctx.isServer,
        serverSide: ctx.serverSide,
      });
      while (pending.length > NET_MAX_PENDING_INPUTS) {
        pending.shift();
      }
      for (let sub = 0; sub < safeSteps; sub += 1) {
        const stepIn: InputFrame = sub === 0 ? copy : { ...copy, swing: null };
        stepLocalTick(
          player,
          swing,
          swingTicks,
          params,
          physicsCfg,
          moveScratch,
          stepIn,
          safeDt,
          ctx.phase,
          ctx.isServer,
          ctx.serverSide,
        );
      }
    },

    reconcile(serverPlayer, ackSeq, dtS) {
      const prevPredX = player.x;
      const prevPredY = player.y;
      const prevPredZ = player.z;
      const prevVisX = prevPredX + smoothOffset.x;
      const prevVisY = prevPredY + smoothOffset.y;
      const prevVisZ = prevPredZ + smoothOffset.z;

      if (ackSeq > latestAckSeq) {
        latestAckSeq = ackSeq;
      }

      while (pending.length > 0 && pending[0]!.seq <= latestAckSeq) {
        pending.shift();
      }

      applyServerTuple(serverPlayer);

      const safeDt = Number.isFinite(dtS) && dtS > 0 ? dtS : DT;
      for (let i = 0; i < pending.length; i += 1) {
        const entry = pending[i]!;
        const stepPhase = entry.phase === 'MENU' ? latestReconciledPhase : entry.phase;
        for (let sub = 0; sub < entry.subSteps; sub += 1) {
          const stepIn: InputFrame = sub === 0 ? entry.input : { ...entry.input, swing: null };
          stepLocalTick(
            player,
            swing,
            swingTicks,
            params,
            physicsCfg,
            moveScratch,
            stepIn,
            entry.dtS > 0 ? entry.dtS : safeDt,
            stepPhase,
            entry.isServer,
            entry.serverSide,
          );
        }
      }

      const predErrorM = Math.hypot(
        player.x - prevPredX,
        player.y - prevPredY,
        player.z - prevPredZ,
      );

      const dx = prevVisX - player.x;
      const dy = prevVisY - player.y;
      const dz = prevVisZ - player.z;
      const visDist = Math.hypot(dx, dy, dz);

      if (visDist > 1e-6 && visDist < NET_RECONCILE_SMOOTH_MAX_M) {
        smoothOffset.x = dx;
        smoothOffset.y = dy;
        smoothOffset.z = dz;
        smoothTotalS = NET_RECONCILE_SMOOTH_DURATION_S;
        smoothRemainingS = NET_RECONCILE_SMOOTH_DURATION_S;
      } else {
        smoothOffset.x = 0;
        smoothOffset.y = 0;
        smoothOffset.z = 0;
        smoothRemainingS = 0;
      }

      return predErrorM;
    },

    stepVisualSmooth(renderDtS) {
      if (smoothRemainingS <= 0 || !Number.isFinite(renderDtS) || renderDtS <= 0) {
        return;
      }
      const nextRem = smoothRemainingS - renderDtS;
      if (nextRem <= 0) {
        smoothOffset.x = 0;
        smoothOffset.y = 0;
        smoothOffset.z = 0;
        smoothRemainingS = 0;
        return;
      }
      const ratio = nextRem / smoothRemainingS;
      smoothOffset.x *= ratio;
      smoothOffset.y *= ratio;
      smoothOffset.z *= ratio;
      smoothRemainingS = nextRem;
      void smoothTotalS;
    },

    getAuthoritativeState: () => player,
    getSwingState: () => swing,
    getSwingWindupS: () => params.swingWindupS,
    getMaxSpeedMps: () => params.maxSpeed,

    getRenderPose(out) {
      const target: ReconciledRenderPose = out ?? {
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
        facing: player.facing,
        swingState: 'READY',
        swingKind: null,
        swingElapsedTicks: 0,
        stamina: 1,
        sprintLocked: false,
      };
      target.x = player.x + smoothOffset.x;
      target.y = Math.max(0, player.y + smoothOffset.y);
      target.z = player.z + smoothOffset.z;
      target.vx = player.vx;
      target.vy = player.vy;
      target.vz = player.vz;
      target.grounded = player.grounded;
      target.facing = player.facing;
      target.swingState = swing.phase;
      target.swingKind = swing.kind;
      target.swingElapsedTicks = swing.elapsedTicks;
      target.stamina = player.stamina;
      target.sprintLocked = player.sprintLocked;
      return target;
    },
  };
}
