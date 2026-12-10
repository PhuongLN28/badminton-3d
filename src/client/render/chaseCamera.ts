import {
  CHASE_CAM_BACK_M,
  CHASE_CAM_DAMPING_RATE,
  CHASE_CAM_FOV_DEG,
  CHASE_CAM_HEIGHT_M,
  CHASE_CAM_HIGH_EXTRA_BACK_M,
  CHASE_CAM_HIGH_MAX_PITCH_DEG,
  CHASE_CAM_HIGH_PITCH_BASE_LIFT_DEG,
  CHASE_CAM_HIGH_PITCH_PER_M_DEG,
  CHASE_CAM_HIGH_SHUTTLE_Y,
  CHASE_CAM_LOOK_DIST_M,
  CHASE_CAM_PITCH_DEG,
  CHASE_CAM_SHOULDER_M,
  CHASE_CAM_YAW_DAMPING_RATE,
  CHASE_CAM_YAW_OFFSET_DEG,
} from '@shared/config';
import type { CameraMode, GameMode, MatchPhase, ReadonlyVec3, Vec3 } from '@shared/types';

/** Evaluated world-space pose and vertical FOV of the rear-facing chase camera. */
export interface ChaseCameraPose {
  readonly pos: Vec3;
  readonly lookAt: Vec3;
  fovDeg: number;
  pitchDeg: number;
}

/** Allocate a reusable `ChaseCameraPose` container for zero-allocation frame updates. */
export function createChaseCameraPose(): ChaseCameraPose {
  return {
    pos: { x: 0, y: CHASE_CAM_HEIGHT_M, z: 0 },
    lookAt: { x: 0, y: CHASE_CAM_HEIGHT_M, z: 0 },
    fovDeg: CHASE_CAM_FOV_DEG,
    pitchDeg: -CHASE_CAM_PITCH_DEG,
  };
}

/** Compute desired yaw angle (deg) from held `Q` (+30° left) and `E` (-30° right) keys. */
export function computeChaseYawTargetDeg(qHeld: boolean, eHeld: boolean): number {
  return ((qHeld ? 1 : 0) - (eHeld ? 1 : 0)) * CHASE_CAM_YAW_OFFSET_DEG;
}

/**
 * Compute target chase camera position and look-at point behind `player` looking toward the net
 * along `facing`, per GAME_SPEC §15.12. Zero heap allocations; writes into `out`.
 *
 * @param player Tracked player world position in meters (`y` ignored; floor-referenced).
 * @param facing Player horizontal facing direction (`+1` for P1 toward `+X`, `-1` for P2 toward `-X`).
 * @param yawOffsetDeg Horizontal look yaw offset in degrees (clamped to `±CHASE_CAM_YAW_OFFSET_DEG`).
 * @param shuttleY Current shuttlecock height above the court floor in meters.
 * @param out Pre-allocated output pose mutated in place.
 * @returns The same `out` pose reference.
 */
export function computeChaseCamera(
  player: ReadonlyVec3,
  facing: 1 | -1,
  yawOffsetDeg: number,
  shuttleY: number,
  out: ChaseCameraPose,
): ChaseCameraPose {
  const px = Number.isFinite(player.x) ? player.x : 0;
  const pz = Number.isFinite(player.z) ? player.z : 0;
  const rawYaw = Number.isFinite(yawOffsetDeg) ? yawOffsetDeg : 0;
  const clampedYaw =
    rawYaw < -CHASE_CAM_YAW_OFFSET_DEG
      ? -CHASE_CAM_YAW_OFFSET_DEG
      : rawYaw > CHASE_CAM_YAW_OFFSET_DEG
        ? CHASE_CAM_YAW_OFFSET_DEG
        : rawYaw;
  const yawRad = (clampedYaw * Math.PI) / 180;
  const cosYaw = Math.cos(yawRad);
  const sinYaw = Math.sin(yawRad);

  // Local forward (+facing, 0) rotated by +yaw around +Y (left turn for Q = +30°).
  const fx = facing * cosYaw;
  const fz = -facing * sinYaw;
  // Local right-hand unit vector in XZ plane: (+Z for P1 yaw=0, -Z for P2 yaw=0).
  const rx = -fz;
  const rz = fx;

  const isHigh = Number.isFinite(shuttleY) && shuttleY > CHASE_CAM_HIGH_SHUTTLE_Y;
  const backDist = CHASE_CAM_BACK_M + (isHigh ? CHASE_CAM_HIGH_EXTRA_BACK_M : 0);

  out.pos.x = px - fx * backDist + rx * CHASE_CAM_SHOULDER_M;
  out.pos.y = CHASE_CAM_HEIGHT_M;
  out.pos.z = pz - fz * backDist + rz * CHASE_CAM_SHOULDER_M;

  let pitchDeg = -CHASE_CAM_PITCH_DEG;
  if (isHigh) {
    const lifted =
      -CHASE_CAM_PITCH_DEG +
      CHASE_CAM_HIGH_PITCH_BASE_LIFT_DEG +
      (shuttleY - CHASE_CAM_HIGH_SHUTTLE_Y) * CHASE_CAM_HIGH_PITCH_PER_M_DEG;
    pitchDeg = lifted > CHASE_CAM_HIGH_MAX_PITCH_DEG ? CHASE_CAM_HIGH_MAX_PITCH_DEG : lifted;
  }

  const pitchRad = (pitchDeg * Math.PI) / 180;
  const horizDist = Math.cos(pitchRad) * CHASE_CAM_LOOK_DIST_M;
  out.lookAt.x = out.pos.x + fx * horizDist;
  out.lookAt.y = out.pos.y + Math.sin(pitchRad) * CHASE_CAM_LOOK_DIST_M;
  out.lookAt.z = out.pos.z + fz * horizDist;
  out.fovDeg = CHASE_CAM_FOV_DEG;
  out.pitchDeg = pitchDeg;
  return out;
}

/** Smoothly damp chase camera `Q`/`E` yaw offset toward `targetYawDeg`. */
export function stepChaseCameraYaw(
  currentYawDeg: number,
  targetYawDeg: number,
  dtS: number,
): number {
  const cur = Number.isFinite(currentYawDeg) ? currentYawDeg : 0;
  const tgt = Number.isFinite(targetYawDeg) ? targetYawDeg : 0;
  if (!Number.isFinite(dtS) || dtS >= 1) {
    return tgt;
  }
  if (dtS <= 0) {
    return cur;
  }
  const alpha = 1 - Math.exp(-CHASE_CAM_YAW_DAMPING_RATE * dtS);
  return cur + (tgt - cur) * alpha;
}

/** Smoothly damp `current` chase camera pose toward `target` in place without allocations. */
export function stepChaseCameraPose(
  current: ChaseCameraPose,
  target: Readonly<ChaseCameraPose>,
  dtS: number,
): void {
  if (!Number.isFinite(dtS) || dtS >= 1) {
    current.pos.x = target.pos.x;
    current.pos.y = target.pos.y;
    current.pos.z = target.pos.z;
    current.lookAt.x = target.lookAt.x;
    current.lookAt.y = target.lookAt.y;
    current.lookAt.z = target.lookAt.z;
    current.fovDeg = target.fovDeg;
    current.pitchDeg = target.pitchDeg;
    return;
  }
  if (dtS <= 0) {
    return;
  }
  const alpha = 1 - Math.exp(-CHASE_CAM_DAMPING_RATE * dtS);
  current.pos.x += (target.pos.x - current.pos.x) * alpha;
  current.pos.y += (target.pos.y - current.pos.y) * alpha;
  current.pos.z += (target.pos.z - current.pos.z) * alpha;
  current.lookAt.x += (target.lookAt.x - current.lookAt.x) * alpha;
  current.lookAt.y += (target.lookAt.y - current.lookAt.y) * alpha;
  current.lookAt.z += (target.lookAt.z - current.lookAt.z) * alpha;
  current.fovDeg = target.fovDeg;
  current.pitchDeg += (target.pitchDeg - current.pitchDeg) * alpha;
}

/** Whether pressing `C` may switch between `'chase'` and `'side'` in the current match state. */
export function canToggleCameraMode(
  phase: MatchPhase,
  mode: GameMode,
  practiceActive = false,
): boolean {
  return (phase !== 'MENU' || practiceActive) && mode !== 'local';
}

/** Resolve active gameplay camera mode (`MENU` outside Practice and `local` 2P are locked to `'side'`, D-056/D-057). */
export function resolveEffectiveCameraMode(
  preferred: CameraMode,
  phase: MatchPhase,
  mode: GameMode,
  practiceActive = false,
): CameraMode {
  return canToggleCameraMode(phase, mode, practiceActive) ? preferred : 'side';
}

/** Toggle user camera preference when allowed; otherwise return `preferred` unchanged. */
export function togglePreferredCameraMode(
  preferred: CameraMode,
  phase: MatchPhase,
  mode: GameMode,
  practiceActive = false,
): CameraMode {
  if (!canToggleCameraMode(phase, mode, practiceActive)) {
    return preferred;
  }
  return preferred === 'chase' ? 'side' : 'chase';
}
