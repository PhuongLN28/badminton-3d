import * as THREE from 'three';
import { sanitizeJerseyIndex } from '@shared/characters';
import { RACKET_HANDLE_LENGTH_M, RACKET_HEAD_HEIGHT_M } from '@shared/config';
import { cloneEquipment, equipmentEquals } from '@shared/items/equipment';
import type {
  CharacterId,
  Equipment,
  MatchPhase,
  PlayerIndex,
  SwingKind,
  SwingPhase,
} from '@shared/types';
import { createAnimController, type AnimController } from '../anim/animController';
import { resolveEarAnimState, resolvePlayerAnimState } from '../anim/stateMachine';
import { createBearRig } from './characters/bear';
import { createRabbitRig } from './characters/rabbit';
import { RIG_BONE_NAMES, type CharacterRigHandle } from './characters/rigTypes';

/** Read-only player simulation fields used to evaluate character animation each frame. */
export interface PlayerVisualInput {
  readonly grounded: boolean;
  readonly vx: number;
  readonly vz?: number | undefined;
  readonly facing: 1 | -1;
  readonly swingPhase: SwingPhase;
  readonly swingKind: SwingKind | null;
  readonly swingElapsedTicks: number;
  readonly matchPhase: MatchPhase;
  readonly outcome: 'win' | 'lose' | null;
  readonly shuttleY?: number | undefined;
  readonly shuttleHorizDistM?: number | undefined;
  readonly shuttleRelRightM?: number | undefined;
  readonly character?: CharacterId | null | undefined;
  readonly swingWindupS?: number | undefined;
  readonly maxSpeedMps?: number | undefined;
}

/** Managed Three.js 3D plush-character player mesh and animation handle. */
export interface PlayerMeshHandle {
  readonly group: THREE.Group;
  /** Update world foot position (m) without allocating vectors. */
  setPosition(x: number, y: number, z?: number): void;
  /** Swap active plush character, jersey color, or equipment loadout when changed. */
  setAppearance(
    character: CharacterId,
    jerseyIndex: number,
    equipment?: Readonly<Equipment> | null,
  ): void;
  /** Evaluate animation state machine + crossfading keyframes + ear channel and apply to the 3D rig. */
  updateAnimation(
    input: Readonly<PlayerVisualInput>,
    renderDtS: number,
    stepDtS: number,
    alpha: number,
    paused: boolean,
  ): void;
  /** Snap animation immediately back to idle (e.g. teleport/reset). */
  resetAnimation(): void;
  /** Populate world-space center and orientation of the racket head (zero allocations). */
  getRacketHeadWorldPose(outPos: THREE.Vector3, outQuat: THREE.Quaternion): boolean;
  dispose(): void;
}

function buildRig(
  character: CharacterId,
  facing: 1 | -1,
  jerseyIndex: number,
  equipment?: Readonly<Equipment>,
): CharacterRigHandle {
  const safeJersey = sanitizeJerseyIndex(character, jerseyIndex);
  return character === 'lan'
    ? createRabbitRig(facing, safeJersey, equipment)
    : createBearRig(facing, safeJersey, equipment);
}

/**
 * Create a Phase 9 articulated 3D plush-character player (Minh or Lan) with badminton racket,
 * short-limb keyframes, ear animation channel, and hot-swappable jersey appearance.
 *
 * @param playerIndex `0` for P1, `1` for P2.
 * @param facing `+1` toward +X (P1), `-1` toward -X (P2).
 * @param initialCharacter Initial character (`'minh'` or `'lan'`).
 * @param initialJersey Initial jersey color index (`0..3`).
 */
export function createPlayerMesh(
  playerIndex: PlayerIndex,
  facing: 1 | -1,
  initialCharacter: CharacterId = playerIndex === 0 ? 'minh' : 'lan',
  initialJersey = 0,
  initialEquipment?: Readonly<Equipment> | null,
): PlayerMeshHandle {
  const outerGroup = new THREE.Group();
  outerGroup.name = playerIndex === 0 ? 'Player1Root' : 'Player2Root';

  let activeChar: CharacterId = initialCharacter;
  let activeJersey = sanitizeJerseyIndex(activeChar, initialJersey);
  let activeEquipment: Equipment | null = initialEquipment ? cloneEquipment(initialEquipment) : null;
  let rig: CharacterRigHandle = buildRig(
    activeChar,
    facing,
    activeJersey,
    activeEquipment ?? undefined,
  );
  let racketObj: THREE.Object3D | null = rig.group.getObjectByName(RIG_BONE_NAMES.racket) ?? null;
  let anim: AnimController = createAnimController(activeChar);
  outerGroup.add(rig.group);
  rig.applyPose(anim.update('idle', 0, 0, null, 'ears_idle'));

  let prevSwingPhase: SwingPhase = 'READY';
  let latchedShuttleY: number | undefined;
  let latchedShuttleHorizDistM: number | undefined;
  let latchedShuttleRelRightM: number | undefined;

  const animInputScratch: {
    grounded: boolean;
    vx: number;
    vz: number;
    facing: 1 | -1;
    swingPhase: SwingPhase;
    swingKind: SwingKind | null;
    matchPhase: MatchPhase;
    outcome: 'win' | 'lose' | null;
    shuttleY: number | undefined;
    shuttleHorizDistM: number | undefined;
    character: CharacterId;
  } = {
    grounded: true,
    vx: 0,
    vz: 0,
    facing,
    swingPhase: 'READY',
    swingKind: null,
    matchPhase: 'MENU',
    outcome: null,
    shuttleY: undefined,
    shuttleHorizDistM: undefined,
    character: activeChar,
  };

  const earInputScratch: {
    matchPhase: MatchPhase;
    swingPhase: SwingPhase;
    outcome: 'win' | 'lose' | null;
  } = {
    matchPhase: 'MENU',
    swingPhase: 'READY',
    outcome: null,
  };

  const setPosition = (x: number, y: number, z = 0): void => {
    outerGroup.position.set(x, y, z);
  };

  const setAppearance = (
    nextCharacter: CharacterId,
    nextJersey: number,
    nextEquipment?: Readonly<Equipment> | null,
  ): void => {
    const cleanJersey = sanitizeJerseyIndex(nextCharacter, nextJersey);
    const resolvedEquipment = nextEquipment ? cloneEquipment(nextEquipment) : null;
    const sameEquipment =
      (activeEquipment === null && resolvedEquipment === null) ||
      (activeEquipment !== null &&
        resolvedEquipment !== null &&
        equipmentEquals(activeEquipment, resolvedEquipment));
    if (nextCharacter === activeChar && cleanJersey === activeJersey && sameEquipment) {
      return;
    }
    outerGroup.remove(rig.group);
    rig.dispose();
    activeChar = nextCharacter;
    activeJersey = cleanJersey;
    activeEquipment = resolvedEquipment;
    rig = buildRig(activeChar, facing, activeJersey, activeEquipment ?? undefined);
    racketObj = rig.group.getObjectByName(RIG_BONE_NAMES.racket) ?? null;
    anim = createAnimController(activeChar);
    outerGroup.add(rig.group);
    prevSwingPhase = 'READY';
    latchedShuttleY = undefined;
    latchedShuttleHorizDistM = undefined;
    latchedShuttleRelRightM = undefined;
    rig.applyPose(anim.update('idle', 0, 0, null, 'ears_idle'));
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
      latchedShuttleRelRightM = undefined;
    } else if (prevSwingPhase === 'READY') {
      latchedShuttleY = input.shuttleY;
      latchedShuttleHorizDistM = input.shuttleHorizDistM;
      latchedShuttleRelRightM = input.shuttleRelRightM;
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
    animInputScratch.shuttleY = latchedShuttleY;
    animInputScratch.shuttleHorizDistM = latchedShuttleHorizDistM;
    animInputScratch.character = input.character ?? activeChar;

    earInputScratch.matchPhase = input.matchPhase;
    earInputScratch.swingPhase = input.swingPhase;
    earInputScratch.outcome = input.outcome;

    const nextState = resolvePlayerAnimState(animInputScratch);
    const earState = resolveEarAnimState(earInputScratch);
    const swingTimeS =
      input.swingPhase !== 'READY' ? (input.swingElapsedTicks + alpha) * stepDtS : null;
    const dt = paused ? 0 : renderDtS;
    const speedMs = Math.hypot(input.vx, input.vz ?? 0);
    const pose = anim.update(
      nextState,
      dt,
      speedMs,
      swingTimeS,
      earState,
      latchedShuttleRelRightM,
      input.swingWindupS,
      input.maxSpeedMps,
    );
    rig.applyPose(pose);
  };

  const resetAnimation = (): void => {
    prevSwingPhase = 'READY';
    latchedShuttleY = undefined;
    latchedShuttleHorizDistM = undefined;
    latchedShuttleRelRightM = undefined;
    anim.reset('idle');
    rig.applyPose(anim.update('idle', 0, 0, null, 'ears_idle'));
  };

  const getRacketHeadWorldPose = (outPos: THREE.Vector3, outQuat: THREE.Quaternion): boolean => {
    if (racketObj === null) {
      return false;
    }
    outerGroup.updateWorldMatrix(true, true);
    outPos.set(0, -(RACKET_HANDLE_LENGTH_M + RACKET_HEAD_HEIGHT_M * 0.5), 0);
    outPos.applyMatrix4(racketObj.matrixWorld);
    racketObj.getWorldQuaternion(outQuat);
    return true;
  };

  return {
    group: outerGroup,
    setPosition,
    setAppearance,
    updateAnimation,
    resetAnimation,
    getRacketHeadWorldPose,
    dispose: () => rig.dispose(),
  };
}
