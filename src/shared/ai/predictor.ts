import { CHARACTER_SPECS, isCharacterId, overheadOffsetYForCharacter } from '../characters';
import {
  AI_EMERGENCY_MIN_Y,
  AI_GIFT_PICKUP_BUFFER_S,
  AI_JUMP_APEX_HEIGHT_M,
  AI_JUMP_APEX_TIME_S,
  AI_KIND_HEIGHT_MARGIN_M,
  AI_MOVE_DEADZONE_M,
  AI_PREDICT_MAX_TIME_S,
  AI_REACH_RADIUS_FACTOR,
  DT,
  GIFT_PICKUP_RADIUS_M,
  HITBOX_LATERAL_HALF_LEN,
  HITBOX_MID,
  HITBOX_OVERHEAD,
  HITBOX_UNDERHAND,
  ITEM_MAGNET_HITBOX_MULT,
  ITEM_SLOWMO_TIME_SCALE,
  JUMP_V0,
  PLAYER_ACCEL,
  PLAYER_BACK_LIMIT,
  PLAYER_DECEL,
  PLAYER_GRAVITY,
  PLAYER_MAX_SPEED,
  PLAYER_NET_MARGIN,
  PLAYER_SIDE_LIMIT,
  SPRINT_DRAIN_PER_S,
  SPRINT_SPEED_MULT,
  STAMINA_EPSILON,
  STAMINA_SPRINT_RESUME,
  STAT_JUMP_PER_POINT,
  STAT_MAX,
  STAT_MIN,
  STAT_REF,
  STAT_SPEED_PER_POINT,
  STAT_SWING_WINDUP_PENALTY_S,
  SWING_ACTIVE,
  SWING_MID_MIN_HEIGHT,
  SWING_OVERHEAD_MIN_HEIGHT,
  SWING_PREDICT_LEAD_S,
  SWING_WINDUP,
} from '../config';
import {
  HEADBAND_SPECS,
  RACKET_SPECS,
  SHOE_SPECS,
  isHeadbandId,
  isRacketId,
  isShoeId,
} from '../items/equipment';
import { hasMagnetInEffects } from '../items/powerups';
import { predictUntil } from '../physics/flight';
import {
  DEFAULT_PHYSICS_CONFIG,
  createShuttleScratch,
  createShuttleState,
  shuttleVtForType,
  stepShuttle,
} from '../physics/shuttle';
import type {
  AiDifficultyParams,
  CharacterId,
  GiftBoxSnapshot,
  HitboxSpec,
  PlayerParams,
  PlayerSnapshot,
  ShuttleSnapshot,
} from '../types';
import type { AiSwingKind, FlightPrediction, InterceptCandidate } from './types';

/** Subset of `PlayerParams` needed by AI movement, jump, and intercept planning. */
export interface AiMovementParams {
  maxSpeed: number;
  accel: number;
  decel: number;
  jumpV0: number;
  swingWindupS: number;
  hitboxScale: number;
}

const NEUTRAL_AI_PARAMS: Readonly<AiMovementParams> = {
  maxSpeed: PLAYER_MAX_SPEED,
  accel: PLAYER_ACCEL,
  decel: PLAYER_DECEL,
  jumpV0: JUMP_V0,
  swingWindupS: SWING_WINDUP,
  hitboxScale: 1,
};

function clampAiStat(v: number): number {
  const r = Math.round(v);
  return r < STAT_MIN ? STAT_MIN : r > STAT_MAX ? STAT_MAX : r;
}

/**
 * Resolve AI movement/hitbox/timing parameters from `selfParams` (preferred) or `self.stats`/`self.character`/`self.equipment`
 * into `out` without allocating or importing `src/shared/player` (`P5-U08`).
 */
export function resolveAiParamsOut(
  self: Readonly<PlayerSnapshot>,
  selfParams: Readonly<PlayerParams> | undefined,
  out: AiMovementParams,
): AiMovementParams {
  if (selfParams !== undefined) {
    out.maxSpeed = selfParams.maxSpeed;
    out.accel = selfParams.accel;
    out.decel = selfParams.decel;
    out.jumpV0 = selfParams.jumpV0;
    out.swingWindupS = selfParams.swingWindupS;
    out.hitboxScale = hasMagnetInEffects(self.effects)
      ? selfParams.hitboxScale * ITEM_MAGNET_HITBOX_MULT
      : selfParams.hitboxScale;
    return out;
  }
  const hasChar = isCharacterId(self.character);
  if (self.stats === undefined && self.equipment === undefined && !hasChar) {
    out.maxSpeed = NEUTRAL_AI_PARAMS.maxSpeed;
    out.accel = NEUTRAL_AI_PARAMS.accel;
    out.decel = NEUTRAL_AI_PARAMS.decel;
    out.jumpV0 = NEUTRAL_AI_PARAMS.jumpV0;
    out.swingWindupS = NEUTRAL_AI_PARAMS.swingWindupS;
    out.hitboxScale = hasMagnetInEffects(self.effects)
      ? NEUTRAL_AI_PARAMS.hitboxScale * ITEM_MAGNET_HITBOX_MULT
      : NEUTRAL_AI_PARAMS.hitboxScale;
    return out;
  }
  let speedStat =
    self.stats !== undefined
      ? self.stats.speed
      : hasChar
        ? CHARACTER_SPECS[self.character as CharacterId].baseStats.speed
        : STAT_REF;
  let jumpStat =
    self.stats !== undefined
      ? self.stats.jump
      : hasChar
        ? CHARACTER_SPECS[self.character as CharacterId].baseStats.jump
        : STAT_REF;
  let swingDelta = 0;
  let reachBonus = 0;
  const eq = self.equipment;
  if (eq !== undefined) {
    if (isRacketId(eq.racket)) {
      const m = RACKET_SPECS[eq.racket].modifiers;
      swingDelta += m.swingSpeed;
      reachBonus += m.hitboxReachBonus;
      if (self.stats === undefined) {
        speedStat += m.speed;
        jumpStat += m.jump;
      }
    }
    if (isShoeId(eq.shoe)) {
      const m = SHOE_SPECS[eq.shoe].modifiers;
      if (self.stats === undefined) {
        speedStat += m.speed;
        jumpStat += m.jump;
      }
    }
    if (isHeadbandId(eq.headband)) {
      const m = HEADBAND_SPECS[eq.headband].modifiers;
      if (self.stats === undefined) {
        speedStat += m.speed;
        jumpStat += m.jump;
      }
    }
  }
  speedStat = clampAiStat(speedStat);
  jumpStat = clampAiStat(jumpStat);
  const speedMult = speedStat === STAT_REF ? 1 : 1 + STAT_SPEED_PER_POINT * (speedStat - STAT_REF);
  const jumpMult = jumpStat === STAT_REF ? 1 : 1 + STAT_JUMP_PER_POINT * (jumpStat - STAT_REF);
  out.maxSpeed = speedMult === 1 ? PLAYER_MAX_SPEED : PLAYER_MAX_SPEED * speedMult;
  out.accel = speedMult === 1 ? PLAYER_ACCEL : PLAYER_ACCEL * speedMult;
  out.decel = speedMult === 1 ? PLAYER_DECEL : PLAYER_DECEL * speedMult;
  out.jumpV0 = jumpMult === 1 ? JUMP_V0 : JUMP_V0 * jumpMult;
  out.swingWindupS =
    swingDelta < 0 ? SWING_WINDUP + -swingDelta * STAT_SWING_WINDUP_PENALTY_S : SWING_WINDUP;
  const baseScale = reachBonus === 0 ? 1 : 1 + reachBonus;
  out.hitboxScale = hasMagnetInEffects(self.effects)
    ? baseScale * ITEM_MAGNET_HITBOX_MULT
    : baseScale;
  return out;
}

interface TrajectorySample {
  t: number;
  x: number;
  y: number;
  z: number;
}

const SPHERE_STATIC_EPS_SQ = 1e-18;

const HITBOX_BY_KIND: Readonly<Record<AiSwingKind, HitboxSpec>> = {
  overhead: HITBOX_OVERHEAD,
  mid: HITBOX_MID,
  underhand: HITBOX_UNDERHAND,
};

const MAX_HEIGHT_BY_KIND: Readonly<Record<AiSwingKind, number>> = {
  overhead: Infinity,
  mid: SWING_OVERHEAD_MIN_HEIGHT - AI_KIND_HEIGHT_MARGIN_M,
  underhand: SWING_MID_MIN_HEIGHT - AI_KIND_HEIGHT_MARGIN_M,
};

/** Return the racket hitbox spec (m) for an AI swing kind. */
export function hitboxSpecForKind(kind: AiSwingKind): HitboxSpec {
  return HITBOX_BY_KIND[kind];
}

/** Clamp a desired bot standing X coordinate (m) into the legal half-court range for `botFacing`. */
export function clampBotStandX(rawX: number, botFacing: 1 | -1): number {
  const minX = botFacing === 1 ? -PLAYER_BACK_LIMIT : PLAYER_NET_MARGIN;
  const maxX = botFacing === 1 ? -PLAYER_NET_MARGIN : PLAYER_BACK_LIMIT;
  if (!Number.isFinite(rawX)) return botFacing === 1 ? -PLAYER_NET_MARGIN : PLAYER_NET_MARGIN;
  return rawX < minX ? minX : rawX > maxX ? maxX : rawX;
}

/** Clamp a desired bot standing Z coordinate (m) into `[-PLAYER_SIDE_LIMIT, PLAYER_SIDE_LIMIT]`. */
export function clampBotStandZ(rawZ: number): number {
  if (!Number.isFinite(rawZ)) return 0;
  return rawZ < -PLAYER_SIDE_LIMIT ? -PLAYER_SIDE_LIMIT : rawZ > PLAYER_SIDE_LIMIT ? PLAYER_SIDE_LIMIT : rawZ;
}

/** Compute clamped standing X (m) aligning the `kind` hitbox center with `candidateX` (m). */
export function standXForCandidate(
  candidateX: number,
  kind: AiSwingKind,
  botFacing: 1 | -1,
): number {
  return clampBotStandX(candidateX - botFacing * HITBOX_BY_KIND[kind].offsetX, botFacing);
}

/** Estimate horizontal travel time (s) from `(fromX, fromZ)` to `(toX, toZ)` (m) with `speedFactor` (0..1). */
export function estimateTravelTimeS(
  fromX: number,
  toX: number,
  speedFactor: number,
  fromZ = 0,
  toZ = 0,
  maxSpeedMps: number = PLAYER_MAX_SPEED,
  accelMps2: number = PLAYER_ACCEL,
): number {
  const dist = fromZ === 0 && toZ === 0 ? Math.abs(toX - fromX) : Math.hypot(toX - fromX, toZ - fromZ);
  if (dist <= AI_MOVE_DEADZONE_M) return 0;
  const maxV = maxSpeedMps * speedFactor;
  return maxV > 0 ? dist / maxV + maxV / accelMps2 : Infinity;
}

/**
 * Estimate 2D travel time (s) when sprinting is permitted (`canSprint`) and `stamina` is available.
 * Uses only `config.ts` constants and resolved `AiMovementParams` without importing `player/`.
 *
 * @param fromX Current player world X coordinate (m).
 * @param toX Target stand world X coordinate (m).
 * @param speedFactor Difficulty horizontal speed multiplier (dimensionless).
 * @param fromZ Current player world Z coordinate (m).
 * @param toZ Target stand world Z coordinate (m).
 * @param stamina Normalized player stamina in `[0, 1]` (dimensionless).
 * @param canSprint Whether sprinting is enabled for this difficulty preset.
 * @param maxSpeedMps Base max horizontal run speed (m/s), defaults to `PLAYER_MAX_SPEED`.
 * @param accelMps2 Base horizontal acceleration (m/s^2), defaults to `PLAYER_ACCEL`.
 * @returns Estimated 2D travel time to target (s).
 */
export function estimateTravelTimeWithSprintS(
  fromX: number,
  toX: number,
  speedFactor: number,
  fromZ: number,
  toZ: number,
  stamina: number,
  canSprint: boolean,
  maxSpeedMps: number = PLAYER_MAX_SPEED,
  accelMps2: number = PLAYER_ACCEL,
): number {
  const dist = fromZ === 0 && toZ === 0 ? Math.abs(toX - fromX) : Math.hypot(toX - fromX, toZ - fromZ);
  if (dist <= AI_MOVE_DEADZONE_M) return 0;
  const vNormal = maxSpeedMps * speedFactor;
  if (vNormal <= 0) return Infinity;
  const normalTime = dist / vNormal + vNormal / accelMps2;
  if (!canSprint || !Number.isFinite(stamina) || stamina <= STAMINA_EPSILON) {
    return normalTime;
  }
  const vSprint = vNormal * SPRINT_SPEED_MULT;
  const accelTime = vSprint / accelMps2;
  const sprintCapS = SPRINT_DRAIN_PER_S > 0 ? stamina / SPRINT_DRAIN_PER_S : Infinity;
  const fullSprintTime = dist / vSprint + accelTime;
  if (fullSprintTime <= sprintCapS) {
    return fullSprintTime;
  }
  const accelDist = 0.5 * accelMps2 * accelTime * accelTime;
  if (sprintCapS <= accelTime) {
    const sprintDist = 0.5 * accelMps2 * sprintCapS * sprintCapS;
    const remDist = dist - sprintDist;
    return remDist > 0 ? sprintCapS + remDist / vNormal : normalTime;
  }
  const sprintDist = accelDist + vSprint * (sprintCapS - accelTime);
  const remDist = dist - sprintDist;
  const combined = remDist > 0 ? sprintCapS + remDist / vNormal : fullSprintTime;
  return combined < normalTime ? combined : normalTime;
}

function clampLinearLeq(v0: number, dv: number, lo: number, hi: number): [number, number] | null {
  if (dv === 0) return v0 <= 0 ? [lo, hi] : null;
  const b = -v0 / dv;
  const nextLo = dv < 0 && b > lo ? b : lo;
  const nextHi = dv > 0 && b < hi ? b : hi;
  return nextLo <= nextHi ? [nextLo, nextHi] : null;
}

function earliestCapsuleSliceEntry(
  a: Readonly<TrajectorySample>,
  b: Readonly<TrajectorySample>,
  hx: number,
  hy: number,
  hz: number,
  rSq: number,
  halfLen: number,
  fMin: number,
  fMax: number,
): number | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const zMin = hz - halfLen;
  const zMax = hz + halfLen;
  let bestF = Infinity;

  // 1. Finite Z-axis cylinder for z in [zMin, zMax].
  const lowZ = clampLinearLeq(zMin - a.z, -dz, fMin, fMax);
  const cylSpan = lowZ ? clampLinearLeq(a.z - zMax, dz, lowZ[0], lowZ[1]) : null;
  if (cylSpan) {
    const [cLo, cHi] = cylSpan;
    const ox = a.x - hx;
    const oy = a.y - hy;
    const qA = dx * dx + dy * dy;
    const qB = 2 * (ox * dx + oy * dy);
    const qC = ox * ox + oy * oy - rSq;
    if (qA <= SPHERE_STATIC_EPS_SQ) {
      if (qC <= 0 && cLo < bestF) bestF = cLo;
    } else {
      const disc = qB * qB - 4 * qA * qC;
      if (disc >= 0) {
        const sq = Math.sqrt(disc);
        const inv2A = 0.5 / qA;
        const enterF = Math.max(cLo, (-qB - sq) * inv2A);
        const exitF = Math.min(cHi, (-qB + sq) * inv2A);
        if (enterF <= exitF && enterF < bestF) bestF = enterF;
      }
    }
  }

  // 2. Two Z-axis endcap spheres centered at zMin and zMax (only needed when path moves away from z=hz).
  const ox = a.x - hx;
  const oy = a.y - hy;
  const qA3 = dx * dx + dy * dy + dz * dz;
  for (let capIdx = 0; capIdx < 2; capIdx += 1) {
    const capZ = capIdx === 0 ? zMin : zMax;
    const oz = a.z - capZ;
    const qC3 = ox * ox + oy * oy + oz * oz - rSq;
    if (qA3 <= SPHERE_STATIC_EPS_SQ) {
      if (qC3 <= 0 && fMin < bestF) bestF = fMin;
      continue;
    }
    const qB3 = 2 * (ox * dx + oy * dy + oz * dz);
    const disc3 = qB3 * qB3 - 4 * qA3 * qC3;
    if (disc3 < 0) continue;
    const sq3 = Math.sqrt(disc3);
    const inv2A3 = 0.5 / qA3;
    const enterF3 = Math.max(fMin, (-qB3 - sq3) * inv2A3);
    const exitF3 = Math.min(fMax, (-qB3 + sq3) * inv2A3);
    if (enterF3 <= exitF3 && enterF3 < bestF) bestF = enterF3;
  }

  return bestF <= fMax ? bestF : null;
}

function findEarliestHitboxEntry(
  samples: readonly TrajectorySample[],
  c: Readonly<InterceptCandidate>,
  botFacing: 1 | -1,
  overheadOffsetY: number,
  jumpApexHeightM: number,
  hitboxScale: number,
): number {
  const spec = HITBOX_BY_KIND[c.kind];
  const hx = standXForCandidate(c.x, c.kind, botFacing) + botFacing * spec.offsetX;
  const hy =
    c.kind === 'overhead'
      ? c.jump
        ? overheadOffsetY + jumpApexHeightM
        : overheadOffsetY
      : spec.offsetY;
  const hz = clampBotStandZ(c.z);
  const scaledRadius = spec.radius * hitboxScale;
  const rSq = scaledRadius * scaledRadius;
  const halfLen = HITBOX_LATERAL_HALF_LEN * hitboxScale;
  const maxH = MAX_HEIGHT_BY_KIND[c.kind];

  for (let i = 1; i < samples.length; i += 1) {
    const a = samples[i - 1]!;
    const b = samples[i]!;
    if (a.t > c.t) break;
    const spanT = b.t - a.t;
    if (spanT <= 0) continue;

    let fMin = 0;
    let fMax = b.t > c.t ? (c.t - a.t) / spanT : 1;
    if (fMax < 0) continue;

    const side = clampLinearLeq(a.x * botFacing, (b.x - a.x) * botFacing, fMin, fMax);
    if (!side) continue;
    [fMin, fMax] = side;

    if (Number.isFinite(maxH)) {
      const ht = clampLinearLeq(a.y - maxH, b.y - a.y, fMin, fMax);
      if (!ht) continue;
      [fMin, fMax] = ht;
    }

    const entryF = earliestCapsuleSliceEntry(a, b, hx, hy, hz, rSq, halfLen, fMin, fMax);
    if (entryF !== null) return a.t + spanT * entryF;
  }
  return c.t;
}

const PREDICT_PHYSICS_CFG = { ...DEFAULT_PHYSICS_CONFIG };
const PREDICT_SCRATCH = createShuttleScratch();

/**
 * Predict downward intercept candidates and floor landing in one RK4 pass (`collideNet: true`).
 * Uses active shuttle `vt` (`6.8` for feather, `6.12` for plastic), bot `jumpV0`/`hitboxScale`,
 * and any remaining Fun-mode Slow-Mo ticks (`dt * 0.6`).
 */
export function predictIntercepts(
  shuttle: Readonly<ShuttleSnapshot>,
  botFacing: 1 | -1,
  dtS: number = DT,
  character?: CharacterId | null,
  aiParams?: Readonly<AiMovementParams>,
  slowMoRemainingTicks = 0,
): FlightPrediction {
  const { x, y, z, vx, vy, vz } = shuttle;
  if (shuttle.state !== 'flying' || ![x, y, z, vx, vy, vz].every(Number.isFinite)) {
    return {
      candidates: [],
      landX: null,
      landZ: null,
      tLand: null,
      hitsNet: false,
      crossesToBot: false,
    };
  }

  const state = createShuttleState();
  state.pos = { x, y, z };
  state.vel = { x: vx, y: vy, z: vz };
  state.state = 'flying';
  state.type = shuttle.type ?? 'feather';
  PREDICT_PHYSICS_CFG.vt = shuttleVtForType(state.type);

  const overheadOffsetY = overheadOffsetYForCharacter(character);
  const jumpV0 = aiParams?.jumpV0 ?? JUMP_V0;
  const jumpApexHeightM =
    jumpV0 === JUMP_V0 ? AI_JUMP_APEX_HEIGHT_M : (jumpV0 * jumpV0) / (2 * PLAYER_GRAVITY);
  const hitboxScale = aiParams?.hitboxScale ?? 1;

  const samples: TrajectorySample[] = [{ t: 0, x, y, z }];
  const targets: { kind: AiSwingKind; jump: boolean; h: number; found: boolean }[] = [
    { kind: 'overhead', jump: true, h: overheadOffsetY + jumpApexHeightM, found: false },
    { kind: 'overhead', jump: false, h: overheadOffsetY, found: false },
    { kind: 'mid', jump: false, h: HITBOX_MID.offsetY, found: false },
    { kind: 'underhand', jump: false, h: HITBOX_UNDERHAND.offsetY, found: false },
  ];

  const candidates: InterceptCandidate[] = [];
  let [prevX, prevY, prevZ, prevT, prevVx] = [x, y, z, 0, vx];
  let crossesToBot = x * botFacing <= 0;
  let hitsNet = false;
  let landX: number | null = null;
  let landZ: number | null = null;
  let tLand: number | null = null;

  const recordStep = (
    p: { x: number; y: number; z: number },
    v: { x: number; y: number; z: number },
    t: number,
    landFraction?: number,
  ): boolean => {
    samples.push({ t, x: p.x, y: p.y, z: p.z });
    if (p.x * botFacing <= 0) crossesToBot = true;
    if ((prevVx > 0 && v.x < 0) || (prevVx < 0 && v.x > 0)) hitsNet = true;

    if (p.x * botFacing <= 0 && v.y <= 0) {
      for (const tgt of targets) {
        if (!tgt.found && prevY >= tgt.h && p.y < tgt.h) {
          const denom = prevY - p.y;
          const f = denom > 0 ? (prevY - tgt.h) / denom : 0;
          const xCross = prevX + (p.x - prevX) * f;
          if (xCross * botFacing <= 0) {
            const tCross = prevT + (t - prevT) * f;
            const zCross = prevZ + (p.z - prevZ) * f;
            tgt.found = true;
            candidates.push({
              kind: tgt.kind,
              t: tCross,
              x: xCross,
              y: tgt.h,
              z: zCross,
              tContact: tCross,
              jump: tgt.jump,
            });
          }
        }
      }
    }

    if (p.y <= 0) {
      landX = p.x;
      landZ = p.z;
      tLand = landFraction !== undefined ? prevT + (t - prevT) * landFraction : t;
      return true;
    }
    prevX = p.x;
    prevY = p.y;
    prevZ = p.z;
    prevT = t;
    prevVx = v.x;
    return false;
  };

  if (slowMoRemainingTicks > 0) {
    const stepDt = Number.isFinite(dtS) && dtS > 0 ? dtS : DT;
    const maxSteps = Math.max(1, Math.ceil(AI_PREDICT_MAX_TIME_S / stepDt));
    for (let stepIdx = 0; stepIdx < maxSteps && state.state === 'flying'; stepIdx += 1) {
      const physDt = stepIdx < slowMoRemainingTicks ? stepDt * ITEM_SLOWMO_TIME_SCALE : stepDt;
      const res = stepShuttle(state, physDt, PREDICT_PHYSICS_CFG, PREDICT_SCRATCH, stepIdx + 1);
      const tGame = (stepIdx + 1) * stepDt;
      if (recordStep(state.pos, state.vel, tGame, res.landEvent?.subTickFraction)) {
        break;
      }
    }
  } else {
    predictUntil(
      state,
      (p, v, t) => recordStep(p, v, t),
      AI_PREDICT_MAX_TIME_S,
      dtS,
      PREDICT_PHYSICS_CFG,
    );
  }

  const emergencyOk =
    !targets[3]!.found &&
    x * botFacing <= 0 &&
    vy <= 0 &&
    y > AI_EMERGENCY_MIN_Y &&
    y <= HITBOX_UNDERHAND.offsetY;
  if (emergencyOk) {
    candidates.push({ kind: 'underhand', t: 0, x, y, z, tContact: 0, jump: false });
  }
  if (!crossesToBot) hitsNet = true;

  for (const c of candidates) {
    c.tContact = findEarliestHitboxEntry(
      samples,
      c,
      botFacing,
      overheadOffsetY,
      jumpApexHeightM,
      hitboxScale,
    );
  }
  return { candidates, landX, landZ, tLand, hitsNet, crossesToBot };
}

function isReachable(c: Readonly<InterceptCandidate>, botFacing: 1 | -1, hitboxScale: number): boolean {
  const spec = HITBOX_BY_KIND[c.kind];
  const hitboxX = standXForCandidate(c.x, c.kind, botFacing) + botFacing * spec.offsetX;
  const standZ = clampBotStandZ(c.z);
  return (
    Math.abs(hitboxX - c.x) <= spec.radius * hitboxScale * AI_REACH_RADIUS_FACTOR &&
    Math.abs(standZ - c.z) <= (HITBOX_LATERAL_HALF_LEN + spec.radius) * hitboxScale * AI_REACH_RADIUS_FACTOR
  );
}

const priorityRank = (c: Readonly<InterceptCandidate>): number =>
  c.kind === 'overhead' ? (c.jump ? 0 : 1) : c.kind === 'mid' ? 2 : 3;

/**
 * Select the best intercept candidate from `candidates` given bot `(x, z)` (m),
 * remaining reaction delay (s), difficulty `params`, `allowJumpSmash`, and optional `aiParams`.
 */
export function selectCandidate(
  candidates: readonly InterceptCandidate[],
  botX: number,
  botFacing: 1 | -1,
  reactionRemainingS: number,
  params: Readonly<AiDifficultyParams>,
  allowJumpSmash: boolean,
  botZ = 0,
  selfStamina = 0,
  aiParams?: Readonly<AiMovementParams>,
): InterceptCandidate | null {
  const maxSpeedMps = aiParams?.maxSpeed ?? PLAYER_MAX_SPEED;
  const accelMps2 = aiParams?.accel ?? PLAYER_ACCEL;
  const hitboxScale = aiParams?.hitboxScale ?? 1;
  const jumpV0 = aiParams?.jumpV0 ?? JUMP_V0;
  const windupS = aiParams?.swingWindupS ?? SWING_WINDUP;
  const jumpApexTimeS = jumpV0 === JUMP_V0 ? AI_JUMP_APEX_TIME_S : jumpV0 / PLAYER_GRAVITY;
  const swingLeadS = windupS === SWING_WINDUP ? SWING_PREDICT_LEAD_S : windupS + SWING_ACTIVE / 2;

  const reachable: InterceptCandidate[] = [];
  const feasible: InterceptCandidate[] = [];

  for (const c of candidates) {
    if ((c.jump && !allowJumpSmash) || !isReachable(c, botFacing, hitboxScale)) continue;
    reachable.push(c);
    const standX = standXForCandidate(c.x, c.kind, botFacing);
    const standZ = clampBotStandZ(c.z);
    const travelNormal = estimateTravelTimeS(
      botX,
      standX,
      params.speedFactor,
      botZ,
      standZ,
      maxSpeedMps,
      accelMps2,
    );
    const canTrySprint = params.canSprint && selfStamina >= STAMINA_SPRINT_RESUME;
    const travel = canTrySprint
      ? estimateTravelTimeWithSprintS(
          botX,
          standX,
          params.speedFactor,
          botZ,
          standZ,
          selfStamina,
          true,
          maxSpeedMps,
          accelMps2,
        )
      : travelNormal;
    const leadS = c.jump ? jumpApexTimeS : swingLeadS;
    if (travel + reactionRemainingS <= c.tContact - leadS) feasible.push(c);
  }

  if (params.preferLatestCandidate) {
    if (allowJumpSmash) {
      const jumping = feasible.find((c) => c.jump);
      if (jumping) return jumping;
    }
    const standing = feasible.filter((c) => !c.jump);
    if (standing.length > 0) {
      return standing.reduce((best, c) =>
        c.tContact > best.tContact ||
        (c.tContact === best.tContact && priorityRank(c) > priorityRank(best))
          ? c
          : best,
      );
    }
  } else if (feasible.length > 0) {
    return feasible.reduce((best, c) => (priorityRank(c) < priorityRank(best) ? c : best));
  }

  return reachable.reduce<InterceptCandidate | null>((best, c) => {
    if (c.tContact < windupS) return best;
    const better =
      best === null ||
      c.tContact > best.tContact ||
      (c.tContact === best.tContact && !c.jump && best.jump);
    return better ? c : best;
  }, null);
}

/**
 * Select a reachable Fun-mode gift box on the bot's own half-court that the bot can collect before expiry.
 * Returns `null` when `params.chasesItems` is false or no box qualifies.
 */
export function selectChasableGiftBox(
  items: readonly GiftBoxSnapshot[] | undefined,
  botX: number,
  botZ: number,
  botFacing: 1 | -1,
  dtS: number,
  params: Readonly<AiDifficultyParams>,
  selfStamina: number,
  aiParams: Readonly<AiMovementParams>,
): GiftBoxSnapshot | null {
  if (!params.chasesItems || items === undefined || items.length === 0) {
    return null;
  }
  const stepDt = Number.isFinite(dtS) && dtS > 0 ? dtS : DT;
  const maxRadiusSq = GIFT_PICKUP_RADIUS_M * GIFT_PICKUP_RADIUS_M;
  for (let i = 0; i < items.length; i += 1) {
    const box = items[i]!;
    if (box.x * botFacing >= 0) {
      continue;
    }
    const standX = clampBotStandX(box.x, botFacing);
    const standZ = clampBotStandZ(box.z);
    const dx = standX - box.x;
    const dz = standZ - box.z;
    if (dx * dx + dz * dz > maxRadiusSq) {
      continue;
    }
    const canTrySprint = params.canSprint && selfStamina >= STAMINA_SPRINT_RESUME;
    const travelS = canTrySprint
      ? estimateTravelTimeWithSprintS(
          botX,
          standX,
          params.speedFactor,
          botZ,
          standZ,
          selfStamina,
          true,
          aiParams.maxSpeed,
          aiParams.accel,
        )
      : estimateTravelTimeS(
          botX,
          standX,
          params.speedFactor,
          botZ,
          standZ,
          aiParams.maxSpeed,
          aiParams.accel,
        );
    const remainingS = (box.fallRemainingTicks + box.ttlTicks) * stepDt;
    if (travelS <= remainingS - AI_GIFT_PICKUP_BUFFER_S) {
      return box;
    }
  }
  return null;
}
