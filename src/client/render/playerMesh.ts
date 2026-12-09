import type * as THREE from 'three';
import type { MatchPhase, PlayerIndex, SwingKind, SwingPhase } from '@shared/types';
import { createAnimController } from '../anim/animController';
import { resolvePlayerAnimState } from '../anim/stateMachine';
import type { AnimStateInput } from '../anim/types';
import { createStickFigure } from './stickFigure';

/** Read-only player simulation fields used to evaluate character animation each frame. */
export interface PlayerVisualInput {
  readonly grounded: boolean;
  readonly vx: number;
  readonly vz?: number;
  readonly facing: 1 | -1;
  readonly swingPhase: SwingPhase;
  readonly swingKind: SwingKind | null;
  readonly swingElapsedTicks: number;
  readonly matchPhase: MatchPhase;
  readonly outcome: 'win' | 'lose' | null;
  readonly shuttleY?: number;
  readonly shuttleHorizDistM?: number;
}

/** Managed Three.js 3D stick-figure player mesh and animation handle. */
export interface PlayerMeshHandle {
  readonly group: THREE.Group;
  /** Update world foot position (m) without allocating vectors. */
  setPosition(x: number, y: number, z?: number): void;
  /** Evaluate animation state machine + crossfading keyframes and apply to the 3D rig. */
  updateAnimation(
    input: Readonly<PlayerVisualInput>,
    renderDtS: number,
    stepDtS: number,
    alpha: number,
    paused: boolean,
  ): void;
  /** Snap animation immediately back to idle (e.g. teleport/reset). */
  resetAnimation(): void;
  dispose(): void;
}

/**
 * Create the Phase 6 articulated 3D stick-figure player with badminton racket and animation controller.
 *
 * @param playerIndex `0` for P1 (blue), `1` for P2 (orange).
 * @param facing `+1` toward +X (P1), `-1` toward -X (P2).
 */
export function createPlayerMesh(playerIndex: PlayerIndex, facing: 1 | -1): PlayerMeshHandle {
  const rig = createStickFigure(playerIndex, facing);
  const anim = createAnimController();
  rig.applyPose(anim.update('idle', 0, 0, null));

  let prevSwingPhase: SwingPhase = 'READY';
  let latchedShuttleY: number | undefined;
  let latchedShuttleHorizDistM: number | undefined;
  const animInputScratch: {
    grounded: boolean;
    vx: number;
    vz: number;
    facing: 1 | -1;
    swingPhase: SwingPhase;
    swingKind: SwingKind | null;
    matchPhase: MatchPhase;
    outcome: 'win' | 'lose' | null;
    shuttleY?: number;
    shuttleHorizDistM?: number;
  } = {
    grounded: true,
    vx: 0,
    vz: 0,
    facing,
    swingPhase: 'READY',
    swingKind: null,
    matchPhase: 'MENU',
    outcome: null,
  };

  const setPosition = (x: number, y: number, z = 0): void => {
    rig.group.position.set(x, y, z);
  };

  const updateAnimation = (
    input: Readonly<PlayerVisualInput>,
    renderDtS: number,
    stepDtS: number,
    alpha: number,
    paused: boolean,
  ): void => {
    if (input.swingPhase === 'READY') {
      latchedShuttleY = undefined;
      latchedShuttleHorizDistM = undefined;
    } else if (prevSwingPhase === 'READY') {
      latchedShuttleY = input.shuttleY;
      latchedShuttleHorizDistM = input.shuttleHorizDistM;
    }
    prevSwingPhase = input.swingPhase;

    animInputScratch.grounded = input.grounded;
    animInputScratch.vx = input.vx;
    animInputScratch.vz = input.vz ?? 0;
    animInputScratch.facing = input.facing;
    animInputScratch.swingPhase = input.swingPhase;
    animInputScratch.swingKind = input.swingKind;
    animInputScratch.matchPhase = input.matchPhase;
    animInputScratch.outcome = input.outcome;
    if (latchedShuttleY !== undefined) {
      animInputScratch.shuttleY = latchedShuttleY;
    } else {
      delete animInputScratch.shuttleY;
    }
    if (latchedShuttleHorizDistM !== undefined) {
      animInputScratch.shuttleHorizDistM = latchedShuttleHorizDistM;
    } else {
      delete animInputScratch.shuttleHorizDistM;
    }

    const nextState = resolvePlayerAnimState(animInputScratch as AnimStateInput);
    const swingTimeS =
      input.swingPhase !== 'READY' ? (input.swingElapsedTicks + alpha) * stepDtS : null;
    const dt = paused ? 0 : renderDtS;
    const speedMs = Math.hypot(input.vx, input.vz ?? 0);
    const pose = anim.update(nextState, dt, speedMs, swingTimeS);
    rig.applyPose(pose);
  };

  const resetAnimation = (): void => {
    prevSwingPhase = 'READY';
    latchedShuttleY = undefined;
    latchedShuttleHorizDistM = undefined;
    anim.reset('idle');
    rig.applyPose(anim.update('idle', 0, 0, null));
  };

  return {
    group: rig.group,
    setPosition,
    updateAnimation,
    resetAnimation,
    dispose: rig.dispose,
  };
}
