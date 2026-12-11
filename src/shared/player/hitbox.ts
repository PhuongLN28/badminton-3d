import { isCharacterId, overheadOffsetYForCharacter } from '../characters';
import {
  HITBOX_LATERAL_HALF_LEN,
  HITBOX_MID,
  HITBOX_OVERHEAD,
  HITBOX_UNDERHAND,
  HIT_NET_CONTACT_INSET_M,
  SWING_FALLBACK_KIND,
  SWING_MID_MIN_HEIGHT,
  SWING_OVERHEAD_MIN_HEIGHT,
  SWING_PREDICT_LEAD_S,
  SWING_PREDICT_SLACK_TICKS,
  TIME_EPSILON_S,
} from '../config';
import { predictUntil } from '../physics/flight';
import type { PhysicsConfig, ShuttleState } from '../physics/shuttle';
import type { CharacterId, HitboxSpec, ReadonlyVec3, SwingKind, Vec3 } from '../types';
import type { PlayerState } from './playerSim';
import type { SwingState } from './swing';

/** Swing kinds that own a racket hitbox sphere (the serve touches the held shuttle directly). */
export type HitKind = Exclude<SwingKind, 'serve'>;

/** Player fields the hitbox needs. */
type HitboxPlayer = Readonly<Pick<PlayerState, 'x' | 'y' | 'z' | 'facing'>> & {
  readonly character?: CharacterId | null | undefined;
};

/** Hitbox center scratch reused by `detectSwingHit` so it never allocates. */
const centerScratch: Vec3 = { x: 0, y: 0, z: 0 };

/** Net-plane crossing point scratch (start of the own-side sub-segment) reused by `detectSwingHit`. */
const netCrossScratch: Vec3 = { x: 0, y: 0, z: 0 };

function hitboxSpecFor(kind: HitKind): Readonly<HitboxSpec> {
  if (kind === 'overhead') {
    return HITBOX_OVERHEAD;
  }
  if (kind === 'mid') {
    return HITBOX_MID;
  }
  return HITBOX_UNDERHAND;
}

/**
 * Classify the swing kind from the predicted shuttle height, per GAME_SPEC §5.2.
 *
 * @param heightAboveFeetM Predicted shuttle height above the player feet (m).
 * @returns `overhead` from 1.8 m, `mid` from 1.0 m, otherwise `underhand`; a non-finite height gives the fallback kind.
 */
export function classifySwingKind(heightAboveFeetM: number): HitKind {
  if (!Number.isFinite(heightAboveFeetM)) {
    return SWING_FALLBACK_KIND;
  }
  if (heightAboveFeetM >= SWING_OVERHEAD_MIN_HEIGHT) {
    return 'overhead';
  }
  if (heightAboveFeetM >= SWING_MID_MIN_HEIGHT) {
    return 'mid';
  }
  return 'underhand';
}

function reachesDefaultSwingLead(p: ReadonlyVec3, _v: ReadonlyVec3, tS: number): boolean {
  return tS >= SWING_PREDICT_LEAD_S - TIME_EPSILON_S || p.y <= 0;
}

/**
 * Predict the swing kind at the moment a swing button is pressed: simulate the shuttle forward by
 * `predictLeadS` (default `SWING_PREDICT_LEAD_S` = 0.15 s, or until it lands) and classify its height above the player feet.
 * Pure and re-entrant (no mutable module state); runs once per button press.
 *
 * @param shuttle Current shuttle state (not modified).
 * @param player Swinging player; `player.y` is the feet height (m), including jump height.
 * @param dtS Simulation step duration (s).
 * @param cfg Shuttle physics parameters.
 * @param predictLeadS Optional lead time to ACTIVE center (s), defaults to `SWING_PREDICT_LEAD_S`.
 * @returns The predicted kind, or `SWING_FALLBACK_KIND` when the shuttle is not flying.
 */
export function predictSwingKind(
  shuttle: Readonly<ShuttleState>,
  player: HitboxPlayer,
  dtS: number,
  cfg: Readonly<PhysicsConfig>,
  predictLeadS: number = SWING_PREDICT_LEAD_S,
): HitKind {
  if (shuttle.state !== 'flying') {
    return SWING_FALLBACK_KIND;
  }
  const leadS =
    Number.isFinite(predictLeadS) && predictLeadS > 0 ? predictLeadS : SWING_PREDICT_LEAD_S;
  const predicate =
    leadS === SWING_PREDICT_LEAD_S
      ? reachesDefaultSwingLead
      : (p: ReadonlyVec3, _v: ReadonlyVec3, tS: number): boolean =>
          tS >= leadS - TIME_EPSILON_S || p.y <= 0;
  const result = predictUntil(
    shuttle,
    predicate,
    leadS + SWING_PREDICT_SLACK_TICKS * dtS,
    dtS,
    cfg,
  );
  if (result === null) {
    return SWING_FALLBACK_KIND;
  }
  return classifySwingKind(result.p.y - player.y);
}

/**
 * World position of the hitbox sphere center: `(x + facing * offsetX, feetY + offsetY, z)`.
 *
 * @param player Player feet position (m) and facing.
 * @param out Receives the center (m) and is returned.
 */
export function hitboxCenterOut(player: HitboxPlayer, kind: HitKind, out: Vec3): Vec3 {
  const spec = hitboxSpecFor(kind);
  const offsetY =
    kind === 'overhead' && player.character !== undefined && player.character !== null && isCharacterId(player.character)
      ? overheadOffsetYForCharacter(player.character)
      : spec.offsetY;
  out.x = player.x + player.facing * spec.offsetX;
  out.y = player.y + offsetY;
  out.z = player.z;
  return out;
}

/** Hitbox sphere radius of a swing kind (m), optionally scaled by equipment/item reach multiplier. */
export function hitboxRadius(kind: HitKind, reachScale = 1): number {
  return reachScale === 1 ? hitboxSpecFor(kind).radius : hitboxSpecFor(kind).radius * reachScale;
}

/**
 * Entry fraction of the segment `p0 -> p1` into the sphere (center `c`, radius `rM`).
 * Only `+ - * /` and `Math.sqrt`; no allocation.
 *
 * @param p0 Segment start (m).
 * @param p1 Segment end (m).
 * @param c Sphere center (m).
 * @param rM Sphere radius (m).
 * @returns Smallest fraction in [0, 1] at which the segment is inside the sphere (0 when `p0` is already
 *   inside), or `null` when the segment never reaches the sphere.
 */
function sweptSphereEntryCoords(
  p0: ReadonlyVec3,
  p1: ReadonlyVec3,
  cx: number,
  cy: number,
  cz: number,
  rM: number,
): number | null {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const dz = p1.z - p0.z;
  const fx = p0.x - cx;
  const fy = p0.y - cy;
  const fz = p0.z - cz;

  // Solve |f + t d|^2 = r^2 with the start point outside: a t^2 + 2 b t + cc = 0.
  const cc = fx * fx + fy * fy + fz * fz - rM * rM;
  if (cc <= 0) {
    return 0;
  }
  const b = fx * dx + fy * dy + fz * dz;
  if (!(b < 0)) {
    // Moving away from the center, or not moving: both roots are negative or there is none.
    return null;
  }
  const a = dx * dx + dy * dy + dz * dz;
  const disc = b * b - a * cc;
  if (!(disc >= 0)) {
    return null;
  }
  // Stable form of the smaller root: cc / (-b + sqrt(disc)), no cancellation because -b > 0.
  const t = cc / (Math.sqrt(disc) - b);
  return t >= 0 && t <= 1 ? t : null;
}

/**
 * Entry fraction of the segment `p0 -> p1` into the sphere (center `c`, radius `rM`).
 * Only `+ - * /` and `Math.sqrt`; no allocation.
 *
 * @param p0 Segment start (m).
 * @param p1 Segment end (m).
 * @param c Sphere center (m).
 * @param rM Sphere radius (m).
 * @returns Smallest fraction in [0, 1] at which the segment is inside the sphere (0 when `p0` is already
 *   inside), or `null` when the segment never reaches the sphere.
 */
export function sweptSphereEntry(
  p0: ReadonlyVec3,
  p1: ReadonlyVec3,
  c: ReadonlyVec3,
  rM: number,
): number | null {
  return sweptSphereEntryCoords(p0, p1, c.x, c.y, c.z, rM);
}

/**
 * Entry fraction of segment `p0 -> p1` into the horizontal Z-axis capsule centered at `(cx, cy, cz)`
 * with segment `z ∈ [cz - halfLen, cz + halfLen]` and radius `radiusM` (GAME_SPEC §15.8).
 * Computed as the exact union of the finite Z-cylinder and the two endcap spheres using only
 * `+ - * /` and `Math.sqrt` with zero allocations. Reduces bit-for-bit to `sweptSphereEntry` in `z = cz`.
 */
export function sweptCapsuleEntry(
  p0: ReadonlyVec3,
  p1: ReadonlyVec3,
  cx: number,
  cy: number,
  cz: number,
  radiusM: number,
  halfLen: number,
): number | null {
  const zMin = cz - halfLen;
  const zMax = cz + halfLen;
  const dz = p1.z - p0.z;

  // 1. Finite Z-cylinder: interval t in [0, 1] where z(t) in [zMin, zMax] and (x-cx)^2+(y-cy)^2 <= r^2.
  let bestT = 2;
  let tZLo = 0;
  let tZHi = 1;
  let zSlabNonEmpty = true;
  if (dz === 0) {
    if (p0.z < zMin || p0.z > zMax) {
      zSlabNonEmpty = false;
    }
  } else {
    const invDz = 1 / dz;
    let za = (zMin - p0.z) * invDz;
    let zb = (zMax - p0.z) * invDz;
    if (za > zb) {
      const tmp = za;
      za = zb;
      zb = tmp;
    }
    if (za > tZLo) tZLo = za;
    if (zb < tZHi) tZHi = zb;
    if (tZLo > tZHi) {
      zSlabNonEmpty = false;
    }
  }

  if (zSlabNonEmpty) {
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const fx = p0.x - cx;
    const fy = p0.y - cy;
    const cXY = fx * fx + fy * fy - radiusM * radiusM;
    const aXY = dx * dx + dy * dy;

    if (aXY === 0) {
      if (cXY <= 0) {
        bestT = tZLo;
      }
    } else {
      const bXY = fx * dx + fy * dy;
      const discXY = bXY * bXY - aXY * cXY;
      if (discXY >= 0) {
        const sqXY = Math.sqrt(discXY);
        let tDiskLo = 0;
        let tDiskHi = 1;
        let diskValid = true;
        if (cXY <= 0) {
          tDiskLo = 0;
          tDiskHi = (sqXY - bXY) / aXY;
        } else if (bXY < 0) {
          tDiskLo = cXY / (sqXY - bXY);
          tDiskHi = (-bXY + sqXY) / aXY;
        } else {
          diskValid = false;
        }
        if (diskValid) {
          const tEnter = tDiskLo > tZLo ? tDiskLo : tZLo;
          const tExit = tDiskHi < tZHi ? tDiskHi : tZHi;
          if (tEnter <= tExit && tEnter >= 0 && tEnter <= 1) {
            bestT = tEnter;
          }
        }
      }
    }
  }

  // 2. Endcap spheres at z = cz - halfLen and z = cz + halfLen.
  if (halfLen > 0) {
    const tNeg = sweptSphereEntryCoords(p0, p1, cx, cy, zMin, radiusM);
    if (tNeg !== null && tNeg < bestT) {
      bestT = tNeg;
    }
    const tPos = sweptSphereEntryCoords(p0, p1, cx, cy, zMax, radiusM);
    if (tPos !== null && tPos < bestT) {
      bestT = tPos;
    }
  }

  return bestT <= 1 ? bestT : null;
}

/** Push a contact on the net plane `HIT_NET_CONTACT_INSET_M` into the own half (x only), see `detectSwingHit`. */
function insetFromNetOut(contact: Vec3, facing: number): void {
  if (contact.x * facing > -HIT_NET_CONTACT_INSET_M) {
    contact.x = -facing * HIT_NET_CONTACT_INSET_M;
  }
}

/**
 * Detect a racket hit for one tick: the swing must be ACTIVE, not yet have hit, own a hitbox kind
 * (not `serve`), and the part of the shuttle segment `prevPos -> currPos` that lies on the player's
 * own half (`x * facing <= 0`, GAME_SPEC §5.2) must reach the hitbox sphere. A segment that starts on
 * the opponent half and crosses the net is tested from the net-plane crossing (x = 0) onward, so a
 * fast shuttle that is already inside the sphere at the net is hit there instead of being missed.
 * The caller sets `swing.hasHit`.
 *
 * A contact closer to the net plane than `HIT_NET_CONTACT_INSET_M` is pushed to exactly that distance
 * inside the own half (x only; y and z and the returned fraction are unchanged). The shot solver needs a
 * start strictly on the own side to see the net crossing, so the contact deviates by at most 1 mm.
 *
 * Contact time since the ACTIVE span began is `(activeElapsedTicks + fraction) * dtS` (s), where the
 * returned fraction is the sub-tick position of the contact inside this tick's shuttle step
 * (measured from `prevPos`, also for a net-crossing segment).
 * No allocation; `outContact` is left untouched when the result is `null`.
 *
 * @param player Swinging player (feet position in m, facing).
 * @param prevPos Shuttle position before this tick's step (m).
 * @param currPos Shuttle position after this tick's step (m).
 * @param outContact Receives the contact point (m); always on the player's own half, at least
 *   `HIT_NET_CONTACT_INSET_M` away from the net plane.
 * @returns Entry fraction in [0, 1] of the shuttle step, or `null` for no hit.
 */
export function detectSwingHit(
  player: HitboxPlayer,
  swing: Readonly<SwingState>,
  prevPos: ReadonlyVec3,
  currPos: ReadonlyVec3,
  outContact: Vec3,
  reachScale = 1,
): number | null {
  const kind = swing.kind;
  if (swing.phase !== 'ACTIVE' || swing.hasHit || kind === null || kind === 'serve') {
    return null;
  }
  hitboxCenterOut(player, kind, centerScratch);
  const radiusM = hitboxRadius(kind) * reachScale;
  const halfLen = HITBOX_LATERAL_HALF_LEN * reachScale;
  const facing = player.facing;

  if (prevPos.x * facing <= 0) {
    // Starts on the own half: the entry point must itself be on the own half.
    const fraction = sweptCapsuleEntry(
      prevPos,
      currPos,
      centerScratch.x,
      centerScratch.y,
      centerScratch.z,
      radiusM,
      halfLen,
    );
    if (fraction === null) {
      return null;
    }
    const cx = prevPos.x + (currPos.x - prevPos.x) * fraction;
    if (cx * facing > 0) {
      return null;
    }
    outContact.x = cx;
    outContact.y = prevPos.y + (currPos.y - prevPos.y) * fraction;
    outContact.z = prevPos.z + (currPos.z - prevPos.z) * fraction;
    insetFromNetOut(outContact, facing);
    return fraction;
  }
  if (currPos.x * facing > 0) {
    // Both ends on the opponent half: nothing to hit.
    return null;
  }

  // Crosses the net plane from the opponent half: test only the own-half part, net crossing -> currPos.
  const fNet = prevPos.x / (prevPos.x - currPos.x);
  netCrossScratch.x = 0;
  netCrossScratch.y = prevPos.y + (currPos.y - prevPos.y) * fNet;
  netCrossScratch.z = prevPos.z + (currPos.z - prevPos.z) * fNet;
  const t = sweptCapsuleEntry(
    netCrossScratch,
    currPos,
    centerScratch.x,
    centerScratch.y,
    centerScratch.z,
    radiusM,
    halfLen,
  );
  if (t === null) {
    return null;
  }
  outContact.x = (currPos.x - netCrossScratch.x) * t;
  outContact.y = netCrossScratch.y + (currPos.y - netCrossScratch.y) * t;
  outContact.z = netCrossScratch.z + (currPos.z - netCrossScratch.z) * t;
  insetFromNetOut(outContact, facing);
  const fraction = fNet + t * (1 - fNet);
  return fraction > 1 ? 1 : fraction;
}
