import type { CharacterId, MatchPhase, SwingKind, SwingPhase } from '@shared/types';

/** High-level character animation state names, per GAME_SPEC §6.3 and §15.14. */
export type PlayerAnimState =
  | 'idle'
  | 'run_forward'
  | 'run_back'
  | 'run_side_left'
  | 'run_side_right'
  | 'jump'
  | 'swing_overhead'
  | 'swing_mid'
  | 'swing_underhand'
  | 'lunge'
  | 'serve'
  | 'celebrate'
  | 'celebrate_belly'
  | 'celebrate_ears'
  | 'disappointed';

/** Independent ear animation channel states, per GAME_SPEC §15.14. */
export type EarAnimState = 'ears_up' | 'ears_down' | 'ears_idle';

/** Simulation fields read (never mutated) to evaluate the independent ear animation channel. */
export interface EarStateInput {
  readonly matchPhase: MatchPhase;
  readonly swingPhase: SwingPhase;
  readonly outcome: 'win' | 'lose' | null;
}

/** Simulation fields read (never mutated) to pick the active animation state. */
export interface AnimStateInput {
  readonly grounded: boolean;
  /** Horizontal world velocity along X (m/s). */
  readonly vx: number;
  /** Optional lateral world velocity along Z (m/s). */
  readonly vz?: number | undefined;
  /** Facing along world X (+1 for P1, -1 for P2). */
  readonly facing: 1 | -1;
  readonly swingPhase: SwingPhase;
  readonly swingKind: SwingKind | null;
  readonly matchPhase: MatchPhase;
  /** Latest rally outcome for this player during POINT_END/GAME_END/MATCH_END, or null. */
  readonly outcome: 'win' | 'lose' | null;
  /** Shuttle height above court (m) captured at swing start, used to trigger `lunge`. */
  readonly shuttleY?: number | undefined;
  /** Horizontal 2D distance from player to shuttle (m) captured at swing start, used to trigger `lunge`. */
  readonly shuttleHorizDistM?: number | undefined;
  /** Optional character id to select character-specific victory animations (`celebrate_belly` / `celebrate_ears`). */
  readonly character?: CharacterId | null | undefined;
}

/**
 * Joint angles (rad) and vertical pelvis offset (m) in local facing space (+X forward, +Y up, +Z right).
 * Rotation conventions match Three.js default Euler `'XYZ'` order in `stickFigure.ts`.
 */
export interface RigPose {
  /** Vertical pelvis shift relative to standing hip height (m). */
  hipOffsetY: number;
  /** Torso forward/back lean around Z (rad); negative leans forward (+X). */
  torsoLeanZ: number;
  /** Torso yaw around Y (rad). */
  torsoTwistY: number;
  /** Head tilt around Z (rad). */
  headPitchZ: number;
  /** Left shoulder swing around Z (rad); positive swings forward (+X). */
  leftShoulderZ: number;
  /** Left shoulder abduction/adduction around X (rad). */
  leftShoulderX: number;
  /** Left elbow flexion around Z (rad); positive bends forearm forward. */
  leftElbowZ: number;
  /** Right (racket) shoulder swing around Z (rad); positive swings forward (+X), PI points up. */
  rightShoulderZ: number;
  /** Right shoulder adduction around X (rad); positive brings arm toward centerline. */
  rightShoulderX: number;
  /** Right elbow flexion around Z (rad). */
  rightElbowZ: number;
  /** Racket wrist angle around Z (rad). */
  wristZ: number;
  /** Left hip swing around Z (rad); positive swings leg forward (+X). */
  leftHipZ: number;
  /** Left knee flexion around Z (rad); negative bends shin backward. */
  leftKneeZ: number;
  /** Right hip swing around Z (rad); positive swings leg forward (+X). */
  rightHipZ: number;
  /** Right knee flexion around Z (rad); negative bends shin backward. */
  rightKneeZ: number;
  /** Left ear forward/back pitch around Z (rad); negative droops forward/back. */
  leftEarZ: number;
  /** Left ear lateral tilt around X (rad). */
  leftEarX: number;
  /** Right ear forward/back pitch around Z (rad). */
  rightEarZ: number;
  /** Right ear lateral tilt around X (rad). */
  rightEarX: number;
}

/** Single keyframe inside an `AnimClip`. */
export interface AnimKeyframe {
  /** Timestamp within clip `[0, durationS]` (s). */
  readonly timeS: number;
  readonly pose: Readonly<RigPose>;
  /** Marks the keyframe whose pose corresponds to the racket contact instant. */
  readonly isContact?: boolean;
}

/** Reusable keyframe clip definition for one animation state. */
export interface AnimClip {
  readonly state: PlayerAnimState;
  readonly durationS: number;
  readonly loop: boolean;
  readonly contactTimeS?: number;
  readonly keyframes: readonly AnimKeyframe[];
}
