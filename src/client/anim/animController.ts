import {
  ANIM_CROSSFADE_S,
  ANIM_EAR_TRANSITION_RATE,
  ANIM_RUN_SPEED_RATIO_MAX,
  ANIM_RUN_SPEED_RATIO_MIN,
  PLAYER_MAX_SPEED,
  SWING_WINDUP,
} from '@shared/config';
import type { CharacterId } from '@shared/types';
import { blendPoseOut, copyPose, createZeroPose, sampleClipPoseOut } from './keyframes';
import {
  applyLateralReachOut,
  evaluateEarTargetOut,
  getClipsForCharacter,
  mapSwingAnimTimeS,
  type EarTargetAngles,
} from './plushKeyframes';
import type { EarAnimState, PlayerAnimState, RigPose } from './types';

/** Crossfading pose evaluator for one character rig. Pre-allocates all scratch poses. */
export interface AnimController {
  /**
   * Advance or sync the current clip and evaluate the blended `RigPose`.
   * @param nextState Target animation state resolved from simulation.
   * @param renderDtS Elapsed render time (s) for non-swing loops and crossfade.
   * @param vx Current horizontal speed (m/s), used to scale run cadence.
   * @param swingTimeS Elapsed time within active swing clip (s), or `null` when not swinging.
   * @param earState Optional ear channel state (`ears_up` / `ears_down` / `ears_idle`).
   * @param shuttleRelRightM Optional lateral shuttle offset relative to player facing (m).
   */
  update(
    nextState: PlayerAnimState,
    renderDtS: number,
    vx: number,
    swingTimeS: number | null,
    earState?: EarAnimState,
    shuttleRelRightM?: number,
    swingWindupS?: number,
    maxSpeedMps?: number,
  ): Readonly<RigPose>;
  /** Snap immediately to a state (used on teleport/reset). */
  reset(state?: PlayerAnimState): void;
  /** Current active state name. */
  getState(): PlayerAnimState;
}

/** Create a zero-allocation `AnimController` with `ANIM_CROSSFADE_S` (0.10 s) blending. */
export function createAnimController(character?: CharacterId | null): AnimController {
  const clips = getClipsForCharacter(character);
  let currentState: PlayerAnimState = 'idle';
  let stateElapsedS = 0;
  let blendElapsedS = ANIM_CROSSFADE_S;
  let earElapsedS = 0;

  const fromPose = createZeroPose();
  const targetPose = createZeroPose();
  const outPose = createZeroPose();
  const earTarget: EarTargetAngles = { leftEarZ: 0, leftEarX: 0, rightEarZ: 0, rightEarX: 0 };
  const currentEars: EarTargetAngles = { leftEarZ: 0, leftEarX: 0, rightEarZ: 0, rightEarX: 0 };
  sampleClipPoseOut(clips.idle, 0, outPose);
  copyPose(fromPose, outPose);

  const reset = (state: PlayerAnimState = 'idle'): void => {
    currentState = state;
    stateElapsedS = 0;
    blendElapsedS = ANIM_CROSSFADE_S;
    earElapsedS = 0;
    sampleClipPoseOut(clips[state], 0, outPose);
    copyPose(fromPose, outPose);
    copyPose(targetPose, outPose);
    currentEars.leftEarZ = outPose.leftEarZ;
    currentEars.leftEarX = outPose.leftEarX;
    currentEars.rightEarZ = outPose.rightEarZ;
    currentEars.rightEarX = outPose.rightEarX;
  };

  const update = (
    nextState: PlayerAnimState,
    renderDtS: number,
    vx: number,
    swingTimeS: number | null,
    earState: EarAnimState = 'ears_idle',
    shuttleRelRightM?: number,
    swingWindupS: number = SWING_WINDUP,
    maxSpeedMps: number = PLAYER_MAX_SPEED,
  ): Readonly<RigPose> => {
    const dt = Number.isFinite(renderDtS) && renderDtS > 0 ? renderDtS : 0;

    if (nextState !== currentState) {
      copyPose(fromPose, outPose);
      currentState = nextState;
      stateElapsedS = 0;
      blendElapsedS = 0;
    }

    const clip = clips[currentState];
    const hasSwingTime = swingTimeS !== null && Number.isFinite(swingTimeS);
    const mappedSwingTimeS = hasSwingTime ? mapSwingAnimTimeS(swingTimeS, swingWindupS) : null;
    if (mappedSwingTimeS !== null) {
      stateElapsedS = mappedSwingTimeS;
    } else {
      const isRun =
        currentState === 'run_forward' ||
        currentState === 'run_back' ||
        currentState === 'run_side_left' ||
        currentState === 'run_side_right';
      const refSpeed = Number.isFinite(maxSpeedMps) && maxSpeedMps > 0 ? maxSpeedMps : PLAYER_MAX_SPEED;
      const speedRatio = isRun
        ? Math.max(ANIM_RUN_SPEED_RATIO_MIN, Math.min(ANIM_RUN_SPEED_RATIO_MAX, (vx < 0 ? -vx : vx) / refSpeed))
        : 1;
      stateElapsedS += dt * speedRatio;
    }

    sampleClipPoseOut(clip, stateElapsedS, targetPose);
    applyLateralReachOut(targetPose, mappedSwingTimeS, shuttleRelRightM);

    if (blendElapsedS < ANIM_CROSSFADE_S && ANIM_CROSSFADE_S > 0) {
      blendElapsedS = Math.min(ANIM_CROSSFADE_S, blendElapsedS + dt);
      const frac = blendElapsedS / ANIM_CROSSFADE_S;
      blendPoseOut(fromPose, targetPose, frac, outPose);
    } else {
      copyPose(outPose, targetPose);
    }

    earElapsedS += dt;
    evaluateEarTargetOut(
      earState,
      earElapsedS,
      character,
      currentState === 'celebrate_ears',
      earTarget,
    );
    const earAlpha = dt > 0 ? 1 - Math.exp(-ANIM_EAR_TRANSITION_RATE * dt) : 1;
    currentEars.leftEarZ += (earTarget.leftEarZ - currentEars.leftEarZ) * earAlpha;
    currentEars.leftEarX += (earTarget.leftEarX - currentEars.leftEarX) * earAlpha;
    currentEars.rightEarZ += (earTarget.rightEarZ - currentEars.rightEarZ) * earAlpha;
    currentEars.rightEarX += (earTarget.rightEarX - currentEars.rightEarX) * earAlpha;

    outPose.leftEarZ = currentEars.leftEarZ;
    outPose.leftEarX = currentEars.leftEarX;
    outPose.rightEarZ = currentEars.rightEarZ;
    outPose.rightEarX = currentEars.rightEarX;

    return outPose;
  };

  return {
    update,
    reset,
    getState: () => currentState,
  };
}
