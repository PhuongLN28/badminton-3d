import { ANIM_CROSSFADE_S, ANIM_RUN_SPEED_RATIO_MAX, PLAYER_MAX_SPEED } from '@shared/config';
import {
  ANIM_CLIPS,
  blendPoseOut,
  copyPose,
  createZeroPose,
  sampleClipPoseOut,
} from './keyframes';
import type { PlayerAnimState, RigPose } from './types';

/** Crossfading pose evaluator for one character rig. Pre-allocates all scratch poses. */
export interface AnimController {
  /**
   * Advance or sync the current clip and evaluate the blended `RigPose`.
   * @param nextState Target animation state resolved from simulation.
   * @param renderDtS Elapsed render time (s) for non-swing loops and crossfade.
   * @param vx Current horizontal velocity (m/s), used to scale run cadence.
   * @param swingTimeS Elapsed time within active swing clip (s), or `null` when not swinging.
   */
  update(
    nextState: PlayerAnimState,
    renderDtS: number,
    vx: number,
    swingTimeS: number | null,
  ): Readonly<RigPose>;
  /** Snap immediately to a state (used on teleport/reset). */
  reset(state?: PlayerAnimState): void;
  /** Current active state name. */
  getState(): PlayerAnimState;
}

/** Create a zero-allocation `AnimController` with `ANIM_CROSSFADE_S` (0.10 s) blending. */
export function createAnimController(): AnimController {
  let currentState: PlayerAnimState = 'idle';
  let stateElapsedS = 0;
  let blendElapsedS = ANIM_CROSSFADE_S;

  const fromPose = createZeroPose();
  const targetPose = createZeroPose();
  const outPose = createZeroPose();
  sampleClipPoseOut(ANIM_CLIPS.idle, 0, outPose);
  copyPose(fromPose, outPose);

  const reset = (state: PlayerAnimState = 'idle'): void => {
    currentState = state;
    stateElapsedS = 0;
    blendElapsedS = ANIM_CROSSFADE_S;
    sampleClipPoseOut(ANIM_CLIPS[state], 0, outPose);
    copyPose(fromPose, outPose);
    copyPose(targetPose, outPose);
  };

  const update = (
    nextState: PlayerAnimState,
    renderDtS: number,
    vx: number,
    swingTimeS: number | null,
  ): Readonly<RigPose> => {
    const dt = Number.isFinite(renderDtS) && renderDtS > 0 ? renderDtS : 0;

    if (nextState !== currentState) {
      copyPose(fromPose, outPose);
      currentState = nextState;
      stateElapsedS = 0;
      blendElapsedS = 0;
    }

    const clip = ANIM_CLIPS[currentState];
    if (swingTimeS !== null && Number.isFinite(swingTimeS)) {
      stateElapsedS = swingTimeS;
    } else {
      const isRun =
        currentState === 'run_forward' ||
        currentState === 'run_back' ||
        currentState === 'run_side_left' ||
        currentState === 'run_side_right';
      const speedRatio = isRun
        ? Math.max(0.35, Math.min(ANIM_RUN_SPEED_RATIO_MAX, (vx < 0 ? -vx : vx) / PLAYER_MAX_SPEED))
        : 1;
      stateElapsedS += dt * speedRatio;
    }

    sampleClipPoseOut(clip, stateElapsedS, targetPose);

    if (blendElapsedS < ANIM_CROSSFADE_S && ANIM_CROSSFADE_S > 0) {
      blendElapsedS = Math.min(ANIM_CROSSFADE_S, blendElapsedS + dt);
      const frac = blendElapsedS / ANIM_CROSSFADE_S;
      blendPoseOut(fromPose, targetPose, frac, outPose);
    } else {
      copyPose(outPose, targetPose);
    }

    return outPose;
  };

  return {
    update,
    reset,
    getState: () => currentState,
  };
}
