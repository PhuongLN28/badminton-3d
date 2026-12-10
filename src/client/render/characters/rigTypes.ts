import * as THREE from 'three';
import {
  RACKET_GRIP_COLOR,
  RACKET_HANDLE_LENGTH_M,
  RACKET_HEAD_HEIGHT_M,
  RACKET_HEAD_WIDTH_M,
  RACKET_STRING_COLOR,
  RIG_FOREARM_LENGTH_M,
  RIG_HIP_HEIGHT_M,
  RIG_HIP_OFFSET_Z_M,
  RIG_LAN_FOREARM_M,
  RIG_LAN_HIP_HEIGHT_M,
  RIG_LAN_HIP_OFFSET_Z_M,
  RIG_LAN_SHIN_M,
  RIG_LAN_SHOULDER_OFFSET_Y_M,
  RIG_LAN_SHOULDER_OFFSET_Z_M,
  RIG_LAN_THIGH_M,
  RIG_LAN_TORSO_LENGTH_M,
  RIG_LAN_UPPER_ARM_M,
  RIG_MINH_FOREARM_M,
  RIG_MINH_HIP_HEIGHT_M,
  RIG_MINH_HIP_OFFSET_Z_M,
  RIG_MINH_SHIN_M,
  RIG_MINH_SHOULDER_OFFSET_Y_M,
  RIG_MINH_SHOULDER_OFFSET_Z_M,
  RIG_MINH_THIGH_M,
  RIG_MINH_TORSO_LENGTH_M,
  RIG_MINH_UPPER_ARM_M,
  RIG_SHIN_LENGTH_M,
  RIG_SHOULDER_OFFSET_Y_M,
  RIG_SHOULDER_OFFSET_Z_M,
  RIG_THIGH_LENGTH_M,
  RIG_TORSO_LENGTH_M,
  RIG_UPPER_ARM_LENGTH_M,
} from '@shared/config';
import type { CharacterId } from '@shared/types';
import type { RigPose } from '../../anim/types';
import { mergeColoredGeometries } from './geomUtil';
import { RACKET_MODEL_DIM } from './modelDimensions';
import { createStringCanvasTexture, createToonMaterial } from './toonMaterial';

/** Canonical bone names shared by `stickFigure.ts`, `bear.ts`, `rabbit.ts`, and tests (`P9-U02`). */
export const RIG_BONE_NAMES = {
  root: 'RigRoot',
  pelvis: 'PelvisPivot',
  torso: 'TorsoPivot',
  head: 'HeadPivot',
  earL: 'ear_L',
  earR: 'ear_R',
  shoulderL: 'LeftShoulderPivot',
  elbowL: 'LeftElbowPivot',
  handL: 'hand_L',
  shoulderR: 'RightShoulderPivot',
  elbowR: 'RightElbowPivot',
  handR: 'hand_R',
  racket: 'RacketPivot',
  hipL: 'LeftHipPivot',
  kneeL: 'LeftKneePivot',
  footL: 'foot_L',
  hipR: 'RightHipPivot',
  kneeR: 'RightKneePivot',
  footR: 'foot_R',
} as const;

/** Joint skeleton dimensions (m) used by both character rigs and FK validation (`P9-U03`). */
export interface RigDimensions {
  readonly hipHeightM: number;
  readonly torsoLengthM: number;
  readonly shoulderOffsetYM: number;
  readonly shoulderOffsetZM: number;
  readonly hipOffsetZM: number;
  readonly upperArmLengthM: number;
  readonly forearmLengthM: number;
  readonly thighLengthM: number;
  readonly shinLengthM: number;
}

/** Phase 6 stick-figure skeleton dimensions (m). */
export const RIG_DIMENSIONS_STICK: Readonly<RigDimensions> = {
  hipHeightM: RIG_HIP_HEIGHT_M,
  torsoLengthM: RIG_TORSO_LENGTH_M,
  shoulderOffsetYM: RIG_SHOULDER_OFFSET_Y_M,
  shoulderOffsetZM: RIG_SHOULDER_OFFSET_Z_M,
  hipOffsetZM: RIG_HIP_OFFSET_Z_M,
  upperArmLengthM: RIG_UPPER_ARM_LENGTH_M,
  forearmLengthM: RIG_FOREARM_LENGTH_M,
  thighLengthM: RIG_THIGH_LENGTH_M,
  shinLengthM: RIG_SHIN_LENGTH_M,
};

/** Plush bear Minh skeleton dimensions (m). */
export const RIG_DIMENSIONS_MINH: Readonly<RigDimensions> = {
  hipHeightM: RIG_MINH_HIP_HEIGHT_M,
  torsoLengthM: RIG_MINH_TORSO_LENGTH_M,
  shoulderOffsetYM: RIG_MINH_SHOULDER_OFFSET_Y_M,
  shoulderOffsetZM: RIG_MINH_SHOULDER_OFFSET_Z_M,
  hipOffsetZM: RIG_MINH_HIP_OFFSET_Z_M,
  upperArmLengthM: RIG_MINH_UPPER_ARM_M,
  forearmLengthM: RIG_MINH_FOREARM_M,
  thighLengthM: RIG_MINH_THIGH_M,
  shinLengthM: RIG_MINH_SHIN_M,
};

/** Plush rabbit Lan skeleton dimensions (m). */
export const RIG_DIMENSIONS_LAN: Readonly<RigDimensions> = {
  hipHeightM: RIG_LAN_HIP_HEIGHT_M,
  torsoLengthM: RIG_LAN_TORSO_LENGTH_M,
  shoulderOffsetYM: RIG_LAN_SHOULDER_OFFSET_Y_M,
  shoulderOffsetZM: RIG_LAN_SHOULDER_OFFSET_Z_M,
  hipOffsetZM: RIG_LAN_HIP_OFFSET_Z_M,
  upperArmLengthM: RIG_LAN_UPPER_ARM_M,
  forearmLengthM: RIG_LAN_FOREARM_M,
  thighLengthM: RIG_LAN_THIGH_M,
  shinLengthM: RIG_LAN_SHIN_M,
};

/** Return skeleton dimensions (m) for a character (defaults to stick-figure dimensions when null). */
export function getRigDimensions(character?: CharacterId | null): Readonly<RigDimensions> {
  if (character === 'minh') return RIG_DIMENSIONS_MINH;
  if (character === 'lan') return RIG_DIMENSIONS_LAN;
  return RIG_DIMENSIONS_STICK;
}

/** Managed 3D articulated rig handle shared by stick figure and plush characters. */
export interface ArticulatedRigHandle {
  readonly group: THREE.Group;
  applyPose(pose: Readonly<RigPose>): void;
  dispose(): void;
}

/** Plush character rig handle carrying its character and jersey selection. */
export interface CharacterRigHandle extends ArticulatedRigHandle {
  readonly character: CharacterId;
  readonly jerseyIndex: number;
}

/**
 * Build the 2-mesh badminton racket (`RacketFrame` + `RacketStrings`) under `RacketPivot`,
 * ready to attach at `(0, 0, 0)` of `hand_R`.
 */
export function createRacketAssembly(
  frameColorHex: string | number,
  gradientMap: THREE.DataTexture,
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
  textures: THREE.Texture[],
): THREE.Group {
  const racketPivot = new THREE.Group();
  racketPivot.name = RIG_BONE_NAMES.racket;

  const rDim = RACKET_MODEL_DIM;
  const gripLen = rDim.gripLengthM;
  const shaftLen = RACKET_HANDLE_LENGTH_M - gripLen;
  const headCenterY = -(RACKET_HANDLE_LENGTH_M + RACKET_HEAD_HEIGHT_M * 0.5);

  const gripGeom = new THREE.CylinderGeometry(
    rDim.gripTopRadiusM,
    rDim.gripBottomRadiusM,
    gripLen,
    rDim.gripSegs,
  );
  gripGeom.translate(0, -gripLen * 0.5, 0);

  const shaftGeom = new THREE.CylinderGeometry(
    rDim.shaftTopRadiusM,
    rDim.shaftBottomRadiusM,
    shaftLen,
    rDim.shaftSegs,
  );
  shaftGeom.translate(0, -(gripLen + shaftLen * 0.5), 0);

  const frameGeom = new THREE.TorusGeometry(
    rDim.frameUnitRadius,
    rDim.frameTubeRadiusM,
    rDim.frameRadialSegs,
    rDim.frameTubularSegs,
  );
  frameGeom.scale(RACKET_HEAD_WIDTH_M, RACKET_HEAD_HEIGHT_M, 1);
  frameGeom.translate(0, headCenterY, 0);

  const mergedFrameGeom = mergeColoredGeometries([
    { geometry: gripGeom, colorHex: RACKET_GRIP_COLOR },
    { geometry: shaftGeom, colorHex: frameColorHex },
    { geometry: frameGeom, colorHex: frameColorHex },
  ]);
  const frameMat = createToonMaterial({
    color: 0xffffff,
    gradientMap,
    vertexColors: true,
  });
  geometries.push(mergedFrameGeom);
  materials.push(frameMat);

  const frameMesh = new THREE.Mesh(mergedFrameGeom, frameMat);
  frameMesh.name = 'RacketFrame';
  frameMesh.castShadow = true;
  racketPivot.add(frameMesh);

  const stringTex = createStringCanvasTexture();
  if (stringTex) {
    textures.push(stringTex);
  }
  const stringGeom = new THREE.CircleGeometry(rDim.stringUnitRadius, rDim.stringSegs);
  stringGeom.scale(
    RACKET_HEAD_WIDTH_M * rDim.stringScaleRatio,
    RACKET_HEAD_HEIGHT_M * rDim.stringScaleRatio,
    1,
  );
  stringGeom.translate(0, headCenterY, 0);
  const stringMat = new THREE.MeshBasicMaterial({
    color: RACKET_STRING_COLOR,
    map: stringTex,
    transparent: true,
    opacity: stringTex ? rDim.stringOpacityTextured : rDim.stringOpacityFallback,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  geometries.push(stringGeom);
  materials.push(stringMat);

  const stringMesh = new THREE.Mesh(stringGeom, stringMat);
  stringMesh.name = 'RacketStrings';
  racketPivot.add(stringMesh);

  return racketPivot;
}
