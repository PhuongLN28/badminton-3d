import * as THREE from 'three';
import {
  CAMERA_CLOSEUP_OFFSET,
  CAMERA_DAMPING_RATE,
  CAMERA_DEFAULT_LOOK_AT,
  CAMERA_DEFAULT_POS,
  CAMERA_FAR,
  CAMERA_FOV_DEG,
  CAMERA_HIGH_SHUTTLE_Y,
  CAMERA_HIGH_SHUTTLE_Z,
  CAMERA_LOOK_Y_MAX,
  CAMERA_LOOK_Y_SHUTTLE_FACTOR,
  CAMERA_MIN_VISIBLE_HALF_X,
  CAMERA_NEAR,
  CHASE_CAM_FOV_DEG,
  CHASE_CAM_YAW_OFFSET_DEG,
  SERVER_X,
} from '@shared/config';
import type { CameraMode, ReadonlyVec3 } from '@shared/types';
import {
  computeChaseCamera,
  createChaseCameraPose,
  stepChaseCameraPose,
  stepChaseCameraYaw,
} from './chaseCamera';

/** Camera viewing mode for debug shuttle lab (`side` gameplay vs `closeup` shuttle inspection). */
export type CameraViewMode = 'side' | 'closeup';

/** Optional tracked player context passed when updating the rear-facing chase camera. */
export interface ChaseCameraTarget {
  readonly playerPos: ReadonlyVec3;
  readonly facing: 1 | -1;
  readonly yawIntent: -1 | 0 | 1;
  readonly snap?: boolean;
}

const CLOSEUP_MIN_CAM_Y_M = 0.45;
const CLOSEUP_MIN_LOOK_Y_M = 0.25;
const DEFAULT_CHASE_PLAYER_POS: ReadonlyVec3 = { x: -SERVER_X, y: 0, z: 0 };

/** Managed perspective camera supporting `'chase'` (3rd-person), `'side'`, and debug `'closeup'`. */
export interface SideCameraController {
  readonly camera: THREE.PerspectiveCamera;
  /** Recompute aspect ratio and pullback distance so court width stays visible without distortion. */
  resize(widthPx: number, heightPx: number): void;
  /** Switch between gameplay view and debug `'closeup'` shuttle inspection view. */
  setMode(mode: CameraViewMode): void;
  /** Return debug shuttle-lab viewing mode (`'side'` or `'closeup'`). */
  getMode(): CameraViewMode;
  /** Set gameplay camera mode (`'chase'` or `'side'`), updating FOV and optionally snapping pose. */
  setGameplayMode(mode: CameraMode, snap?: boolean): void;
  /** Return active gameplay camera mode (`'chase'` or `'side'`). */
  getGameplayMode(): CameraMode;
  /** Current smoothed Q/E yaw offset in chase mode (deg; `0` in side mode). */
  getCurrentYawDeg(): number;
  /** Trigger a short damped camera shake (e.g. on SMASH), per GAME_SPEC §10.6 / §15.12. */
  triggerShake(durationS: number, amplitudeM: number): void;
  /**
   * Update camera position and look-at target for the current frame without heap allocations.
   * @param shuttlePos Current shuttlecock world position in meters.
   * @param shuttleActive True while the shuttlecock is actively in flight.
   * @param frameDtS Elapsed render frame delta in seconds.
   * @param chaseTarget Optional tracked player info for `'chase'` mode.
   */
  update(
    shuttlePos: ReadonlyVec3,
    shuttleActive: boolean,
    frameDtS: number,
    chaseTarget?: Readonly<ChaseCameraTarget>,
  ): void;
}

/**
 * Create side-view PerspectiveCamera centered on the court per GAME_SPEC §10.5.
 * @param widthPx Initial viewport width in CSS pixels.
 * @param heightPx Initial viewport height in CSS pixels.
 */
export function createSideCamera(widthPx: number, heightPx: number): SideCameraController {
  const safeHeight = Math.max(1, heightPx);
  const aspect = Math.max(0.1, widthPx / safeHeight);
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, aspect, CAMERA_NEAR, CAMERA_FAR);

  const currentLookAt = new THREE.Vector3(
    CAMERA_DEFAULT_LOOK_AT.x,
    CAMERA_DEFAULT_LOOK_AT.y,
    CAMERA_DEFAULT_LOOK_AT.z,
  );
  const basePos = new THREE.Vector3(
    CAMERA_DEFAULT_POS.x,
    CAMERA_DEFAULT_POS.y,
    CAMERA_DEFAULT_POS.z,
  );
  const targetPos = new THREE.Vector3(
    CAMERA_DEFAULT_POS.x,
    CAMERA_DEFAULT_POS.y,
    CAMERA_DEFAULT_POS.z,
  );
  const targetLookAt = new THREE.Vector3(
    CAMERA_DEFAULT_LOOK_AT.x,
    CAMERA_DEFAULT_LOOK_AT.y,
    CAMERA_DEFAULT_LOOK_AT.z,
  );

  let mode: CameraViewMode = 'side';
  let gameplayMode: CameraMode = 'side';
  let minAspectDistanceZ: number = CAMERA_DEFAULT_POS.z;
  let highShuttleActive = false;
  let shakeElapsedS = 0;
  let shakeDurationS = 0;
  let shakeAmplitudeM = 0;
  let currentYawDeg = 0;
  let chaseSnapPending = true;
  const chaseCurrent = createChaseCameraPose();
  const chaseTargetPose = createChaseCameraPose();

  camera.position.copy(basePos);
  camera.lookAt(currentLookAt);

  const applyFovForActiveView = (): void => {
    const desiredFov =
      mode === 'closeup'
        ? CAMERA_FOV_DEG
        : gameplayMode === 'chase'
          ? CHASE_CAM_FOV_DEG
          : CAMERA_FOV_DEG;
    if (camera.fov !== desiredFov) {
      camera.fov = desiredFov;
      camera.updateProjectionMatrix();
    }
  };

  const triggerShake = (durationS: number, amplitudeM: number): void => {
    if (!Number.isFinite(durationS) || durationS <= 0 || !Number.isFinite(amplitudeM) || amplitudeM <= 0) {
      return;
    }
    shakeElapsedS = 0;
    shakeDurationS = durationS;
    shakeAmplitudeM = amplitudeM;
  };

  const halfVerticalRad = (CAMERA_FOV_DEG * Math.PI) / 360;
  const tanHalfVertical = Math.tan(halfVerticalRad);

  const resize = (nextWidthPx: number, nextHeightPx: number): void => {
    const h = Math.max(1, nextHeightPx);
    const nextAspect = Math.max(0.1, nextWidthPx / h);
    camera.aspect = nextAspect;

    const tanHalfHorizontal = tanHalfVertical * nextAspect;
    const minDistanceForCourt = CAMERA_MIN_VISIBLE_HALF_X / Math.max(0.05, tanHalfHorizontal);
    minAspectDistanceZ = Math.max(CAMERA_DEFAULT_POS.z, minDistanceForCourt);

    if (mode === 'side' && gameplayMode === 'side') {
      const desiredZ = highShuttleActive
        ? Math.max(minAspectDistanceZ, CAMERA_HIGH_SHUTTLE_Z)
        : minAspectDistanceZ;
      basePos.z = desiredZ;
      camera.position.copy(basePos);
      camera.lookAt(currentLookAt);
    }
    camera.updateProjectionMatrix();
  };

  const setMode = (nextMode: CameraViewMode): void => {
    if (mode === nextMode) {
      return;
    }
    mode = nextMode;
    applyFovForActiveView();
    if (mode === 'side' && gameplayMode === 'side') {
      const desiredZ = highShuttleActive
        ? Math.max(minAspectDistanceZ, CAMERA_HIGH_SHUTTLE_Z)
        : minAspectDistanceZ;
      basePos.set(CAMERA_DEFAULT_POS.x, CAMERA_DEFAULT_POS.y, desiredZ);
      camera.position.copy(basePos);
      currentLookAt.set(
        CAMERA_DEFAULT_LOOK_AT.x,
        CAMERA_DEFAULT_LOOK_AT.y,
        CAMERA_DEFAULT_LOOK_AT.z,
      );
      camera.lookAt(currentLookAt);
    } else if (mode === 'side' && gameplayMode === 'chase') {
      chaseSnapPending = true;
    }
  };

  const getMode = (): CameraViewMode => mode;

  const setGameplayMode = (nextMode: CameraMode, snap = true): void => {
    const changed = gameplayMode !== nextMode;
    gameplayMode = nextMode;
    if (changed) {
      currentYawDeg = 0;
      if (gameplayMode === 'side' && mode === 'side') {
        const desiredZ = highShuttleActive
          ? Math.max(minAspectDistanceZ, CAMERA_HIGH_SHUTTLE_Z)
          : minAspectDistanceZ;
        basePos.set(CAMERA_DEFAULT_POS.x, CAMERA_DEFAULT_POS.y, desiredZ);
        currentLookAt.set(
          CAMERA_DEFAULT_LOOK_AT.x,
          CAMERA_DEFAULT_LOOK_AT.y,
          CAMERA_DEFAULT_LOOK_AT.z,
        );
      }
    }
    if (snap && gameplayMode === 'chase') {
      chaseSnapPending = true;
    }
    applyFovForActiveView();
  };

  const getGameplayMode = (): CameraMode => gameplayMode;

  const getCurrentYawDeg = (): number => (gameplayMode === 'chase' ? currentYawDeg : 0);

  const applyShake = (safeDtS: number): void => {
    if (shakeDurationS > 0 && shakeElapsedS < shakeDurationS) {
      const stepS = safeDtS > 0 && safeDtS < 1 ? safeDtS : 0;
      shakeElapsedS += stepS;
      if (shakeElapsedS < shakeDurationS) {
        const decay = 1 - shakeElapsedS / shakeDurationS;
        const amp = shakeAmplitudeM * decay;
        camera.position.x += Math.sin(shakeElapsedS * 95) * amp;
        camera.position.y += Math.cos(shakeElapsedS * 125) * amp * 0.85;
      } else {
        shakeDurationS = 0;
      }
    }
  };

  const update = (
    shuttlePos: ReadonlyVec3,
    shuttleActive: boolean,
    frameDtS: number,
    chaseTarget?: Readonly<ChaseCameraTarget>,
  ): void => {
    const posFinite =
      Number.isFinite(shuttlePos.x) &&
      Number.isFinite(shuttlePos.y) &&
      Number.isFinite(shuttlePos.z);

    if (mode === 'closeup') {
      const sx = posFinite ? shuttlePos.x : 0;
      const sy = posFinite ? shuttlePos.y : 0;
      const sz = posFinite ? shuttlePos.z : 0;

      camera.position.set(
        sx + CAMERA_CLOSEUP_OFFSET.x,
        Math.max(CLOSEUP_MIN_CAM_Y_M, sy + CAMERA_CLOSEUP_OFFSET.y),
        sz + CAMERA_CLOSEUP_OFFSET.z,
      );
      currentLookAt.set(sx, Math.max(CLOSEUP_MIN_LOOK_Y_M, sy), sz);
      camera.lookAt(currentLookAt);
      camera.updateMatrixWorld();
      return;
    }

    const safeDtS = Number.isFinite(frameDtS) ? frameDtS : 1;

    if (gameplayMode === 'chase') {
      const playerPos = chaseTarget?.playerPos ?? DEFAULT_CHASE_PLAYER_POS;
      const facing = chaseTarget?.facing ?? 1;
      const yawIntent = chaseTarget?.yawIntent ?? 0;
      const shouldSnap = Boolean(chaseTarget?.snap) || chaseSnapPending || safeDtS >= 1;
      const targetYawDeg = yawIntent * CHASE_CAM_YAW_OFFSET_DEG;
      currentYawDeg = shouldSnap
        ? targetYawDeg
        : stepChaseCameraYaw(currentYawDeg, targetYawDeg, safeDtS);
      const shuttleY = shuttleActive && posFinite ? shuttlePos.y : 0;
      computeChaseCamera(playerPos, facing, currentYawDeg, shuttleY, chaseTargetPose);
      stepChaseCameraPose(chaseCurrent, chaseTargetPose, shouldSnap ? 1 : safeDtS);
      chaseSnapPending = false;

      camera.position.set(chaseCurrent.pos.x, chaseCurrent.pos.y, chaseCurrent.pos.z);
      applyShake(safeDtS);
      currentLookAt.set(chaseCurrent.lookAt.x, chaseCurrent.lookAt.y, chaseCurrent.lookAt.z);
      camera.lookAt(currentLookAt);
      camera.updateMatrixWorld();
      return;
    }

    const activeAndFinite = shuttleActive && posFinite;
    highShuttleActive = activeAndFinite && shuttlePos.y > CAMERA_HIGH_SHUTTLE_Y;

    const targetLookY = activeAndFinite
      ? Math.min(
          CAMERA_LOOK_Y_MAX,
          Math.max(CAMERA_DEFAULT_LOOK_AT.y, shuttlePos.y * CAMERA_LOOK_Y_SHUTTLE_FACTOR),
        )
      : CAMERA_DEFAULT_LOOK_AT.y;

    const targetZ = Math.max(
      minAspectDistanceZ,
      highShuttleActive ? CAMERA_HIGH_SHUTTLE_Z : CAMERA_DEFAULT_POS.z,
    );

    targetPos.set(CAMERA_DEFAULT_POS.x, CAMERA_DEFAULT_POS.y, targetZ);
    targetLookAt.set(CAMERA_DEFAULT_LOOK_AT.x, targetLookY, CAMERA_DEFAULT_LOOK_AT.z);

    const alpha = safeDtS >= 1 || safeDtS <= 0 ? 1 : 1 - Math.exp(-CAMERA_DAMPING_RATE * safeDtS);

    basePos.lerp(targetPos, alpha);
    currentLookAt.lerp(targetLookAt, alpha);

    camera.position.copy(basePos);
    applyShake(safeDtS);
    camera.lookAt(currentLookAt);
    camera.updateMatrixWorld();
  };

  resize(widthPx, heightPx);

  return {
    camera,
    resize,
    setMode,
    getMode,
    setGameplayMode,
    getGameplayMode,
    getCurrentYawDeg,
    triggerShake,
    update,
  };
}
