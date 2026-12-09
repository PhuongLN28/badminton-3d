import {
  AI_BASE_X, AI_BRAKE_SLACK_M, AI_DIFFICULTY_PARAMS, AI_JUMP_APEX_TIME_S, AI_JUMP_COMMIT_TOL_M,
  AI_MOVE_DEADZONE_M, AI_MOVE_RAMP_M, AI_MOVE_STOP_SPEED_MS, AI_REPLAN_NOISE_MULT,
  AI_RNG_SEED_XOR_P1, AI_RNG_SEED_XOR_P2, AI_SERVE_DELAY_MAX_S, AI_SERVE_DELAY_MIN_S,
  AI_SERVE_LOW_PROB, COURT_HALF_LENGTH, DT, PLAYER_DECEL, SWING_PREDICT_LEAD_S, SWING_WINDUP,
  TIME_EPSILON_S,
} from '../config';
import { createRng, type SeededRng } from '../math/rng';
import { gaussIrwinHall } from '../shots/timing';
import type {
  AimDirection, DifficultyPreset, InputFrame, PlayerIndex, PressedSwingButton, ShotType,
} from '../types';
import { chooseAim, chooseShotType, shotToSwingButton } from './difficulty';
import { predictIntercepts, selectCandidate, standXForCandidate } from './predictor';
import type { BotController, BotDebugPlan, BotObservation, InterceptCandidate } from './types';

const MAX_CANDIDATE_POOL = 4;

/**
 * Compute braking-aware horizontal movement intent in `[-speedFactor, speedFactor]`.
 * @param currX Current player X coordinate (m).
 * @param currVx Current player horizontal velocity (m/s).
 * @param targetX Target standing X coordinate (m).
 * @param speedFactor Difficulty maximum speed multiplier (0..1).
 */
function steerMoveX(currX: number, currVx: number, targetX: number, speedFactor: number): number {
  if (!Number.isFinite(currX) || !Number.isFinite(currVx) || !Number.isFinite(targetX)) return 0;
  const diff = targetX - currX;
  const absDiff = diff < 0 ? -diff : diff;
  const absVx = currVx < 0 ? -currVx : currVx;
  if (absDiff <= AI_MOVE_DEADZONE_M && absVx <= AI_MOVE_STOP_SPEED_MS) return 0;
  const stopDist = (currVx * absVx) / (2 * PLAYER_DECEL);
  if (currVx * diff > 0 && Math.abs(stopDist) >= absDiff - AI_BRAKE_SLACK_M) return 0;
  const raw = diff / AI_MOVE_RAMP_M;
  const clamped = raw < -speedFactor ? -speedFactor : raw > speedFactor ? speedFactor : raw;
  return clamped < -1 ? -1 : clamped > 1 ? 1 : clamped;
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
  const interceptScratch = { x: 0, y: 0 };
  const debugPlan: BotDebugPlan = {
    state: 'IDLE', difficulty: activeDifficulty, standX: null, intercept: null,
    predictedLandX: null, candidateKind: null, intendedShot: null, jumpSmash: false, planStage: 0,
  };
  const candidatePool: InterceptCandidate[] = Array.from({ length: MAX_CANDIDATE_POOL }, () => ({
    kind: 'overhead', t: 0, x: 0, y: 0, tContact: 0, jump: false,
  }));
  const shiftedCandidates: InterceptCandidate[] = [];

  const serve = { active: false, sent: false, waitTicks: 0, delayTicks: 0 };
  const plan = {
    active: false, awaitingOppHit: false, keepReturn: false, reactionTicks: 0,
    stage: 0 as 0 | 1 | 2, timingNoiseS: 0, allowJump: false,
    button: null as PressedSwingButton | null, aim: 0 as AimDirection, jumpSmash: false,
    pressTick: 0, jumpTick: 0, swung: false, jumped: false,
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

  const clearNonInterceptPlan = (state: BotDebugPlan['state'], standX: number | null): void => {
    debugPlan.state = state; debugPlan.standX = standX; debugPlan.intercept = null;
    debugPlan.candidateKind = null; debugPlan.intendedShot = null; debugPlan.jumpSmash = false;
    plan.button = null; plan.aim = 0; plan.jumpSmash = false;
  };

  const clearRallyPlan = (): void => {
    plan.active = false; plan.keepReturn = false; plan.reactionTicks = 0; plan.stage = 0;
    plan.timingNoiseS = 0; plan.allowJump = false; plan.pressTick = 0; plan.jumpTick = 0;
    plan.swung = false; plan.jumped = false; debugPlan.predictedLandX = null; debugPlan.planStage = 0;
    clearNonInterceptPlan('IDLE', null);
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

  const runPlan = (obs: Readonly<BotObservation>, dtS: number, shuttleOnBotSide: boolean): void => {
    const prediction = predictIntercepts(obs.shuttle, botFacing, dtS);
    const noiseScale = shuttleOnBotSide ? AI_REPLAN_NOISE_MULT : 1.0;
    plan.stage = shuttleOnBotSide ? 2 : 1;
    debugPlan.planStage = plan.stage;

    const noiseX = gaussIrwinHall(rng) * params.predictNoiseM * noiseScale;
    const noisyLandX = prediction.landX !== null ? prediction.landX + noiseX : null;
    debugPlan.predictedLandX = noisyLandX;

    if (
      noisyLandX !== null && prediction.crossesToBot &&
      Math.abs(noisyLandX) > COURT_HALF_LENGTH + params.leaveMarginM
    ) {
      clearNonInterceptPlan('LEAVE', baseX);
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
      dst.tContact = src.tContact;
      dst.jump = src.jump;
      shiftedCandidates.push(dst);
    }

    const chosen = selectCandidate(shiftedCandidates, obs.self.x, botFacing, 0, params, plan.allowJump);
    if (chosen === null) {
      clearNonInterceptPlan('RETURN_BASE', baseX);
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
    plan.aim = chooseAim(shot, Math.abs(obs.opponent.x), params.aimSmart, rng);
    plan.jumpSmash = chosen.jump;

    const contactTick = obs.tick + Math.round(chosen.tContact / dtS);
    const rawPressTick = obs.tick + Math.round((chosen.tContact - SWING_PREDICT_LEAD_S + plan.timingNoiseS) / dtS);
    const windupTicks = Math.round(SWING_WINDUP / dtS);
    plan.pressTick = rawPressTick < obs.tick && obs.tick + windupTicks <= contactTick ? obs.tick : rawPressTick;
    plan.jumpTick = obs.tick + Math.round((chosen.tContact - AI_JUMP_APEX_TIME_S) / dtS);

    debugPlan.state = 'INTERCEPT';
    debugPlan.standX = standXForCandidate(chosen.x, chosen.kind, botFacing);
    interceptScratch.x = chosen.x;
    interceptScratch.y = chosen.y;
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
    if (!serve.sent) {
      if (serve.waitTicks >= serve.delayTicks) {
        const shot: ShotType = rng.next() < AI_SERVE_LOW_PROB[activeDifficulty] ? 'LOW_SERVE' : 'HIGH_SERVE';
        output.swing = shotToSwingButton(shot);
        output.aim = chooseAim(shot, Math.abs(obs.opponent.x), params.aimSmart, rng);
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

    let oppHit = false;
    let ownHit = false;
    for (let i = 0; i < obs.events.length; i += 1) {
      const ev = obs.events[i];
      if (ev !== undefined && ev.type === 'hit') {
        if (ev.hitter === player) ownHit = true;
        else oppHit = true;
      }
    }

    if (ownHit) {
      clearRallyPlan();
      plan.awaitingOppHit = true;
      debugPlan.state = 'RETURN_BASE';
      debugPlan.standX = baseX;
    } else if (oppHit) {
      beginReaction(dtS, debugPlan.state === 'RETURN_BASE');
    } else if (obs.shuttle.state !== 'flying') {
      clearRallyPlan();
      plan.awaitingOppHit = false;
      return output;
    } else if (!plan.awaitingOppHit && !plan.active && (obs.shuttle.vx * botFacing < 0 || obs.shuttle.x * botFacing <= 0)) {
      beginReaction(dtS, debugPlan.state === 'RETURN_BASE');
    }

    if (plan.reactionTicks > 0) {
      plan.reactionTicks -= 1;
      debugPlan.state = 'REACTING';
      output.moveX = plan.keepReturn ? steerMoveX(obs.self.x, obs.self.vx, baseX, params.speedFactor) : 0;
      return output;
    }
    if (plan.awaitingOppHit) {
      debugPlan.state = 'RETURN_BASE';
      debugPlan.standX = baseX;
      output.moveX = steerMoveX(obs.self.x, obs.self.vx, baseX, params.speedFactor);
      return output;
    }

    const shuttleOnBotSide = obs.shuttle.x * botFacing <= 0;
    if (obs.shuttle.state === 'flying' && plan.active && !plan.swung && !plan.jumped && (plan.stage === 0 || (plan.stage === 1 && shuttleOnBotSide))) {
      runPlan(obs, dtS, shuttleOnBotSide);
    }

    if (debugPlan.state === 'INTERCEPT' && debugPlan.standX !== null) {
      output.moveX = steerMoveX(obs.self.x, obs.self.vx, debugPlan.standX, params.speedFactor);
      if (plan.jumpSmash && !plan.jumped && obs.self.grounded && obs.tick >= plan.jumpTick && Math.abs(obs.self.x - debugPlan.standX) <= AI_JUMP_COMMIT_TOL_M) {
        output.jump = true;
        plan.jumped = true;
      }
      if (!plan.swung && plan.button !== null && obs.self.swingState === 'READY' && obs.shuttle.state === 'flying' && obs.tick >= plan.pressTick) {
        output.swing = plan.button;
        output.aim = plan.aim;
        plan.swung = true;
      }
    } else if (debugPlan.state === 'RETURN_BASE' || debugPlan.state === 'LEAVE') {
      output.moveX = steerMoveX(obs.self.x, obs.self.vx, baseX, params.speedFactor);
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
