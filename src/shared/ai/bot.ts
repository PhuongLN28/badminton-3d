import {
  AI_BASE_X, AI_BASE_Z, AI_BRAKE_SLACK_M, AI_DIFFICULTY_PARAMS, AI_DISTANCE_EPSILON_M,
  AI_JUMP_APEX_TIME_S, AI_JUMP_COMMIT_TOL_M,
  AI_MOVE_DEADZONE_M, AI_MOVE_RAMP_M, AI_MOVE_STOP_SPEED_MS, AI_REPLAN_NOISE_MULT,
  AI_RNG_SEED_XOR_P1, AI_RNG_SEED_XOR_P2, AI_SERVE_DELAY_MAX_S, AI_SERVE_DELAY_MIN_S,
  AI_SERVE_LOW_PROB, AI_SPRINT_STOP_MARGIN_S, COURT_HALF_LENGTH, COURT_HALF_WIDTH_SINGLES, DT,
  JUMP_V0, PLAYER_ACCEL, PLAYER_DECEL, PLAYER_GRAVITY, PLAYER_MAX_SPEED, STAMINA_EPSILON,
  STAMINA_SPRINT_RESUME, SWING_ACTIVE, SWING_PREDICT_LEAD_S, SWING_WINDUP, TIME_EPSILON_S,
} from '../config';
import { createRng, type SeededRng } from '../math/rng';
import { slowMoRemainingTicksFromEffects } from '../items/powerups';
import { serviceCourtSide } from '../rules/serve';
import { gaussIrwinHall } from '../shots/timing';
import type {
  AimDirection, DifficultyPreset, InputFrame, PlayerIndex, PressedSwingButton, ShotType,
} from '../types';
import { chooseAim2D, chooseShotType, shotToSwingButton } from './difficulty';
import {
  clampBotStandX,
  clampBotStandZ,
  predictIntercepts,
  resolveAiParamsOut,
  selectCandidate,
  selectChasableGiftBox,
  standXForCandidate,
  type AiMovementParams,
} from './predictor';
import type { BotController, BotDebugPlan, BotObservation, InterceptCandidate } from './types';

const MAX_CANDIDATE_POOL = 4;

/**
 * Compute braking-aware 2D horizontal movement intent clamped to `speedFactor` in (x, z),
 * preserving D-049 deadzone and predictive deceleration along the target direction.
 */
function steerMove2D(
  currX: number,
  currZ: number,
  currVx: number,
  currVz: number,
  targetX: number,
  targetZ: number,
  speedFactor: number,
  out: InputFrame,
  decelMps2: number = PLAYER_DECEL,
): void {
  if (
    !Number.isFinite(currX) ||
    !Number.isFinite(currZ) ||
    !Number.isFinite(currVx) ||
    !Number.isFinite(currVz) ||
    !Number.isFinite(targetX) ||
    !Number.isFinite(targetZ)
  ) {
    out.moveX = 0;
    out.moveZ = 0;
    return;
  }
  const dx = targetX - currX;
  const dz = targetZ - currZ;
  const dist = Math.hypot(dx, dz);
  const speed = Math.hypot(currVx, currVz);
  if (dist <= AI_MOVE_DEADZONE_M && speed <= AI_MOVE_STOP_SPEED_MS) {
    out.moveX = 0;
    out.moveZ = 0;
    return;
  }
  if (dist <= AI_DISTANCE_EPSILON_M) {
    out.moveX = 0;
    out.moveZ = 0;
    return;
  }
  const ux = dx / dist;
  const uz = dz / dist;
  const vAlong = currVx * ux + currVz * uz;
  if (vAlong > 0 && (vAlong * vAlong) / (2 * decelMps2) >= dist - AI_BRAKE_SLACK_M) {
    out.moveX = 0;
    out.moveZ = 0;
    return;
  }
  const raw = dist / AI_MOVE_RAMP_M;
  const cap = speedFactor < 1 ? speedFactor : 1;
  const mag = raw < cap ? raw : cap;
  out.moveX = ux * mag;
  out.moveZ = uz * mag;
}

/**
 * Create a deterministic AI controller that observes `BotObservation` and emits `InputFrame`.
 * Never mutates match or player state and reuses internal buffers to avoid per-tick allocations.
 * @param player Player slot controlled by this bot (`0` for P1, `1` for P2).
 * @param difficulty Initial AI difficulty preset (`'easy' | 'normal' | 'hard'`).
 * @param seed 32-bit deterministic RNG seed.
 */
export function createBotController(
  player: PlayerIndex,
  difficulty: DifficultyPreset,
  seed: number,
): BotController {
  const botFacing: 1 | -1 = player === 0 ? 1 : -1;
  const baseX = -botFacing * AI_BASE_X;
  const seedXor = player === 0 ? AI_RNG_SEED_XOR_P1 : AI_RNG_SEED_XOR_P2;

  let activeDifficulty: DifficultyPreset = difficulty;
  let params = AI_DIFFICULTY_PARAMS[activeDifficulty];
  let baseSeed = seed >>> 0;
  let rng: SeededRng = createRng((baseSeed ^ seedXor) >>> 0);

  const output: InputFrame = {
    moveX: 0,
    moveZ: 0,
    jump: false,
    swing: null,
    aim: 0,
    aimSide: 0,
    sprint: false,
  };
  const interceptScratch = { x: 0, y: 0, z: 0 };
  const aimScratch: { aim: AimDirection; aimSide: AimDirection } = { aim: 0, aimSide: 0 };
  const aiParamsScratch: AiMovementParams = {
    maxSpeed: PLAYER_MAX_SPEED,
    accel: PLAYER_ACCEL,
    decel: PLAYER_DECEL,
    jumpV0: JUMP_V0,
    swingWindupS: SWING_WINDUP,
    hitboxScale: 1,
  };
  const debugPlan: BotDebugPlan = {
    state: 'IDLE', difficulty: activeDifficulty, standX: null, standZ: null, intercept: null,
    predictedLandX: null, predictedLandZ: null, candidateKind: null, intendedShot: null,
    jumpSmash: false, planStage: 0,
  };
  const candidatePool: InterceptCandidate[] = Array.from({ length: MAX_CANDIDATE_POOL }, () => ({
    kind: 'overhead', t: 0, x: 0, y: 0, z: 0, tContact: 0, jump: false,
  }));
  const shiftedCandidates: InterceptCandidate[] = [];

  const serve = { active: false, sent: false, waitTicks: 0, delayTicks: 0 };
  const plan = {
    active: false, awaitingOppHit: false, keepReturn: false, reactionTicks: 0,
    stage: 0 as 0 | 1 | 2, timingNoiseS: 0, allowJump: false,
    button: null as PressedSwingButton | null, aim: 0 as AimDirection, aimSide: 0 as AimDirection,
    jumpSmash: false, pressTick: 0, jumpTick: 0, contactTick: 0, sprinting: false, swung: false, jumped: false,
  };

  const resetNeutralOutput = (): void => {
    output.moveX = 0;
    output.moveZ = 0;
    output.jump = false;
    output.swing = null;
    output.aim = 0;
    output.aimSide = 0;
    output.sprint = false;
  };

  const clearNonInterceptPlan = (
    state: BotDebugPlan['state'],
    standX: number | null,
    standZ: number | null,
  ): void => {
    debugPlan.state = state; debugPlan.standX = standX; debugPlan.standZ = standZ;
    debugPlan.intercept = null; debugPlan.candidateKind = null; debugPlan.intendedShot = null;
    debugPlan.jumpSmash = false; plan.button = null; plan.aim = 0; plan.aimSide = 0;
    plan.jumpSmash = false;
  };

  const clearRallyPlan = (): void => {
    plan.active = false; plan.keepReturn = false; plan.reactionTicks = 0; plan.stage = 0;
    plan.timingNoiseS = 0; plan.allowJump = false; plan.pressTick = 0; plan.jumpTick = 0;
    plan.contactTick = 0; plan.sprinting = false; plan.swung = false; plan.jumped = false;
    debugPlan.predictedLandX = null;
    debugPlan.predictedLandZ = null; debugPlan.planStage = 0;
    clearNonInterceptPlan('IDLE', null, null);
  };

  const clearAllPlanState = (): void => {
    serve.active = false; serve.sent = false; serve.waitTicks = 0; serve.delayTicks = 0;
    plan.awaitingOppHit = false;
    clearRallyPlan();
  };

  const beginReaction = (dtS: number, wasReturningBase: boolean): void => {
    clearRallyPlan();
    plan.active = true;
    plan.awaitingOppHit = false;
    plan.keepReturn = wasReturningBase;
    plan.timingNoiseS = gaussIrwinHall(rng) * params.timingSigmaS;
    plan.allowJump = rng.next() < params.jumpSmashChance;
    plan.reactionTicks = Math.max(0, Math.ceil(params.reactionMs / 1000 / dtS - TIME_EPSILON_S));
  };

  const runPlan = (
    obs: Readonly<BotObservation>,
    dtS: number,
    shuttleOnBotSide: boolean,
    aiParams: Readonly<AiMovementParams>,
    slowMoTicks: number,
  ): void => {
    const prediction = predictIntercepts(
      obs.shuttle,
      botFacing,
      dtS,
      obs.self.character,
      aiParams,
      slowMoTicks,
    );
    const noiseScale = shuttleOnBotSide ? AI_REPLAN_NOISE_MULT : 1.0;
    plan.stage = shuttleOnBotSide ? 2 : 1;
    debugPlan.planStage = plan.stage;

    const noiseX = gaussIrwinHall(rng) * params.predictNoiseM * noiseScale;
    const noiseZ = gaussIrwinHall(rng) * params.predictNoiseM * noiseScale;
    const noisyLandX = prediction.landX !== null ? prediction.landX + noiseX : null;
    const noisyLandZ = prediction.landZ !== null ? prediction.landZ + noiseZ : null;
    debugPlan.predictedLandX = noisyLandX;
    debugPlan.predictedLandZ = noisyLandZ;

    if (
      noisyLandX !== null &&
      prediction.crossesToBot &&
      (Math.abs(noisyLandX) > COURT_HALF_LENGTH + params.leaveMarginM ||
        (noisyLandZ !== null && Math.abs(noisyLandZ) > COURT_HALF_WIDTH_SINGLES + params.leaveMarginM))
    ) {
      clearNonInterceptPlan('LEAVE', baseX, AI_BASE_Z);
      return;
    }

    shiftedCandidates.length = 0;
    const count = Math.min(prediction.candidates.length, MAX_CANDIDATE_POOL);
    for (let i = 0; i < count; i += 1) {
      const src = prediction.candidates[i]!;
      const dst = candidatePool[i]!;
      dst.kind = src.kind;
      dst.t = src.t;
      dst.x = prediction.crossesToBot ? src.x + noiseX : src.x;
      dst.y = src.y;
      dst.z = prediction.crossesToBot ? src.z + noiseZ : src.z;
      dst.tContact = src.tContact;
      dst.jump = src.jump;
      shiftedCandidates.push(dst);
    }

    const chosen = selectCandidate(
      shiftedCandidates,
      obs.self.x,
      botFacing,
      0,
      params,
      plan.allowJump,
      obs.self.z,
      obs.self.stamina,
      aiParams,
    );
    if (chosen === null) {
      clearNonInterceptPlan('RETURN_BASE', baseX, AI_BASE_Z);
      return;
    }

    const shot = chooseShotType(
      chosen.kind,
      Math.abs(chosen.x),
      chosen.y,
      params.smashWeightMult,
      rng,
      chosen.jump,
    );
    plan.button = shotToSwingButton(shot);
    chooseAim2D(
      shot,
      Math.abs(obs.opponent.x),
      obs.opponent.z,
      botFacing,
      params.aimSmart,
      rng,
      aimScratch,
    );
    plan.aim = aimScratch.aim;
    plan.aimSide = aimScratch.aimSide;
    plan.jumpSmash = chosen.jump;

    const swingLeadS =
      aiParams.swingWindupS === SWING_WINDUP
        ? SWING_PREDICT_LEAD_S
        : aiParams.swingWindupS + SWING_ACTIVE / 2;
    const jumpApexTimeS =
      aiParams.jumpV0 === JUMP_V0 ? AI_JUMP_APEX_TIME_S : aiParams.jumpV0 / PLAYER_GRAVITY;
    const contactTick = obs.tick + Math.round(chosen.tContact / dtS);
    const rawPressTick = obs.tick + Math.round((chosen.tContact - swingLeadS + plan.timingNoiseS) / dtS);
    const windupTicks = Math.round(aiParams.swingWindupS / dtS);
    plan.contactTick = contactTick;
    plan.pressTick = rawPressTick < obs.tick && obs.tick + windupTicks <= contactTick ? obs.tick : rawPressTick;
    plan.jumpTick = obs.tick + Math.round((chosen.tContact - jumpApexTimeS) / dtS);

    debugPlan.state = 'INTERCEPT';
    debugPlan.standX = standXForCandidate(chosen.x, chosen.kind, botFacing);
    debugPlan.standZ = clampBotStandZ(chosen.z);
    interceptScratch.x = chosen.x;
    interceptScratch.y = chosen.y;
    interceptScratch.z = chosen.z;
    debugPlan.intercept = interceptScratch;
    debugPlan.candidateKind = chosen.kind;
    debugPlan.intendedShot = shot;
    debugPlan.jumpSmash = chosen.jump;
  };

  const handleAwaitServe = (obs: Readonly<BotObservation>, dtS: number): Readonly<InputFrame> => {
    clearRallyPlan();
    plan.awaitingOppHit = false;
    resetNeutralOutput();
    if (obs.server !== player) {
      serve.active = true;
      serve.sent = false;
      debugPlan.state = 'IDLE';
      debugPlan.standX = obs.self.x;
      debugPlan.standZ = obs.self.z;
      return output;
    }
    if (!serve.active) {
      serve.active = true;
      serve.sent = false;
      serve.waitTicks = 0;
      const delayS = AI_SERVE_DELAY_MIN_S + rng.next() * (AI_SERVE_DELAY_MAX_S - AI_SERVE_DELAY_MIN_S);
      serve.delayTicks = Math.round(delayS / dtS);
    }
    debugPlan.state = 'SERVING';
    debugPlan.standX = obs.self.x;
    debugPlan.standZ = obs.self.z;
    if (!serve.sent) {
      if (serve.waitTicks >= serve.delayTicks) {
        const shot: ShotType = rng.next() < AI_SERVE_LOW_PROB[activeDifficulty] ? 'LOW_SERVE' : 'HIGH_SERVE';
        const serverSide = serviceCourtSide(player, obs.score.points[player]);
        chooseAim2D(
          shot,
          Math.abs(obs.opponent.x),
          obs.opponent.z,
          botFacing,
          params.aimSmart,
          rng,
          aimScratch,
          serverSide,
        );
        output.swing = shotToSwingButton(shot);
        output.aim = aimScratch.aim;
        output.aimSide = aimScratch.aimSide;
        debugPlan.intendedShot = shot;
        serve.sent = true;
      }
      serve.waitTicks += 1;
    }
    return output;
  };

  const handleRally = (obs: Readonly<BotObservation>, dtS: number): Readonly<InputFrame> => {
    serve.active = false;
    serve.sent = false;
    resetNeutralOutput();
    const aiParams = resolveAiParamsOut(obs.self, obs.selfParams, aiParamsScratch);

    let oppHit = false;
    let ownHit = false;
    let slowMoPickedUp = false;
    let netShieldUsed = false;
    for (let i = 0; i < obs.events.length; i += 1) {
      const ev = obs.events[i];
      if (ev === undefined) continue;
      if (ev.type === 'hit') {
        if (ev.hitter === player) ownHit = true;
        else oppHit = true;
      } else if (ev.type === 'itemPickup' && ev.item === 'slowmo') {
        slowMoPickedUp = true;
      } else if (ev.type === 'itemUse' && ev.item === 'net_shield' && ev.player !== player) {
        netShieldUsed = true;
      }
    }

    if (ownHit) {
      clearRallyPlan();
      plan.awaitingOppHit = true;
      debugPlan.state = 'RETURN_BASE';
      debugPlan.standX = baseX;
      debugPlan.standZ = AI_BASE_Z;
    } else if (oppHit) {
      beginReaction(dtS, debugPlan.state === 'RETURN_BASE');
    } else if (obs.shuttle.state !== 'flying') {
      clearRallyPlan();
      plan.awaitingOppHit = false;
      return output;
    } else if (!plan.awaitingOppHit && !plan.active && (obs.shuttle.vx * botFacing < 0 || obs.shuttle.x * botFacing <= 0)) {
      beginReaction(dtS, debugPlan.state === 'RETURN_BASE');
    }
    if (netShieldUsed && !ownHit && plan.active && !plan.swung && !plan.jumped) {
      plan.stage = 0;
    }

    if (plan.reactionTicks > 0) {
      plan.reactionTicks -= 1;
      debugPlan.state = 'REACTING';
      if (plan.keepReturn) {
        steerMove2D(obs.self.x, obs.self.z, obs.self.vx, obs.self.vz, baseX, AI_BASE_Z, params.speedFactor, output, aiParams.decel);
      }
      return output;
    }
    if (plan.awaitingOppHit) {
      const box = selectChasableGiftBox(
        obs.items,
        obs.self.x,
        obs.self.z,
        botFacing,
        dtS,
        params,
        obs.self.stamina,
        aiParams,
      );
      if (box !== null) {
        const tx = clampBotStandX(box.x, botFacing);
        const tz = clampBotStandZ(box.z);
        debugPlan.state = 'PICKUP_ITEM';
        debugPlan.standX = tx;
        debugPlan.standZ = tz;
        steerMove2D(obs.self.x, obs.self.z, obs.self.vx, obs.self.vz, tx, tz, params.speedFactor, output, aiParams.decel);
        return output;
      }
      debugPlan.state = 'RETURN_BASE';
      debugPlan.standX = baseX;
      debugPlan.standZ = AI_BASE_Z;
      steerMove2D(obs.self.x, obs.self.z, obs.self.vx, obs.self.vz, baseX, AI_BASE_Z, params.speedFactor, output, aiParams.decel);
      return output;
    }

    const slowMoTicks = slowMoRemainingTicksFromEffects(obs.self.effects, obs.opponent.effects);
    const shuttleOnBotSide = obs.shuttle.x * botFacing <= 0;
    if (
      obs.shuttle.state === 'flying' &&
      plan.active &&
      !plan.swung &&
      !plan.jumped &&
      (plan.stage === 0 || (plan.stage === 1 && shuttleOnBotSide) || slowMoPickedUp)
    ) {
      runPlan(obs, dtS, shuttleOnBotSide, aiParams, slowMoTicks);
    }

    if (debugPlan.state === 'INTERCEPT' && debugPlan.standX !== null && debugPlan.standZ !== null) {
      steerMove2D(
        obs.self.x,
        obs.self.z,
        obs.self.vx,
        obs.self.vz,
        debugPlan.standX,
        debugPlan.standZ,
        params.speedFactor,
        output,
        aiParams.decel,
      );
      if (params.canSprint && obs.self.grounded && (output.moveX !== 0 || output.moveZ !== 0)) {
        const dx = debugPlan.standX - obs.self.x;
        const dz = debugPlan.standZ - obs.self.z;
        const dist = Math.hypot(dx, dz);
        const vNormal = aiParams.maxSpeed * params.speedFactor;
        const vAlong = dist > AI_DISTANCE_EPSILON_M ? (obs.self.vx * dx + obs.self.vz * dz) / dist : 0;
        const vAlongPos = vAlong > 0 ? vAlong : 0;
        const accelGap = vNormal > vAlongPos ? (vNormal - vAlongPos) / aiParams.accel : 0;
        const normalNeededS = vNormal > 0 ? dist / vNormal + accelGap : Infinity;
        const swingLeadS =
          aiParams.swingWindupS === SWING_WINDUP
            ? SWING_PREDICT_LEAD_S
            : aiParams.swingWindupS + SWING_ACTIVE / 2;
        const jumpApexTimeS =
          aiParams.jumpV0 === JUMP_V0 ? AI_JUMP_APEX_TIME_S : aiParams.jumpV0 / PLAYER_GRAVITY;
        const leadS = plan.jumpSmash ? jumpApexTimeS : swingLeadS;
        const timeLeftS = Math.max(0, (plan.contactTick - obs.tick) * dtS - leadS);
        if (plan.sprinting) {
          plan.sprinting =
            obs.self.stamina > STAMINA_EPSILON && normalNeededS > timeLeftS - AI_SPRINT_STOP_MARGIN_S;
        } else {
          plan.sprinting =
            obs.self.stamina >= STAMINA_SPRINT_RESUME && normalNeededS > timeLeftS;
        }
        output.sprint = plan.sprinting;
      } else {
        plan.sprinting = false;
        output.sprint = false;
      }
      if (
        plan.jumpSmash &&
        !plan.jumped &&
        obs.self.grounded &&
        obs.tick >= plan.jumpTick &&
        Math.hypot(obs.self.x - debugPlan.standX, obs.self.z - debugPlan.standZ) <= AI_JUMP_COMMIT_TOL_M
      ) {
        output.jump = true;
        plan.jumped = true;
      }
      if (!plan.swung && plan.button !== null && obs.self.swingState === 'READY' && obs.shuttle.state === 'flying' && obs.tick >= plan.pressTick) {
        output.swing = plan.button;
        output.aim = plan.aim;
        output.aimSide = plan.aimSide;
        plan.swung = true;
      }
    } else if (debugPlan.state === 'RETURN_BASE' || debugPlan.state === 'LEAVE') {
      const box = selectChasableGiftBox(
        obs.items,
        obs.self.x,
        obs.self.z,
        botFacing,
        dtS,
        params,
        obs.self.stamina,
        aiParams,
      );
      if (box !== null) {
        const tx = clampBotStandX(box.x, botFacing);
        const tz = clampBotStandZ(box.z);
        debugPlan.state = 'PICKUP_ITEM';
        debugPlan.standX = tx;
        debugPlan.standZ = tz;
        steerMove2D(obs.self.x, obs.self.z, obs.self.vx, obs.self.vz, tx, tz, params.speedFactor, output, aiParams.decel);
      } else {
        steerMove2D(obs.self.x, obs.self.z, obs.self.vx, obs.self.vz, baseX, AI_BASE_Z, params.speedFactor, output, aiParams.decel);
      }
    }
    return output;
  };

  return {
    get player() { return player; },
    get difficulty() { return activeDifficulty; },
    update(obs: Readonly<BotObservation>): Readonly<InputFrame> {
      const dtS = Number.isFinite(obs.stepDtS) && obs.stepDtS > 0 ? obs.stepDtS : DT;
      if (obs.phase === 'AWAIT_SERVE') return handleAwaitServe(obs, dtS);
      if (obs.phase === 'RALLY') return handleRally(obs, dtS);
      clearAllPlanState();
      resetNeutralOutput();
      return output;
    },
    reset(newSeed?: number, newDifficulty?: DifficultyPreset): void {
      if (newDifficulty !== undefined) {
        activeDifficulty = newDifficulty;
        params = AI_DIFFICULTY_PARAMS[activeDifficulty];
        debugPlan.difficulty = activeDifficulty;
      }
      if (newSeed !== undefined) {
        baseSeed = newSeed >>> 0;
        rng = createRng((baseSeed ^ seedXor) >>> 0);
      }
      clearAllPlanState();
      resetNeutralOutput();
    },
    getDebugPlan(): Readonly<BotDebugPlan> { return debugPlan; },
  };
}
