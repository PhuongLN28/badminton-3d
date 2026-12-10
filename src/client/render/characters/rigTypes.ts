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
import type { CharacterSpec } from '@shared/characters';
import {
  HEADBAND_SPECS,
  RACKET_SPECS,
  SHOE_SPECS,
  isHeadbandId,
  isRacketId,
  isShoeId,
} from '@shared/items/equipment';
import type { CharacterId, Equipment } from '@shared/types';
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

/** Optional visual overrides for `createRacketAssembly` (head scale and neck accent ring). */
export interface RacketVisualOptions {
  readonly headScale?: number | undefined;
  readonly accentColorHex?: string | number | null | undefined;
}

/** Resolved 3D colors/scales derived from a character spec and optional `Equipment`. */
export interface RigEquipmentAppearance {
  readonly racketFrameHex: string;
  readonly racketAccentHex: string | null;
  readonly racketHeadScale: number;
  readonly shoeUpperHex: string;
  readonly shoeSoleHex: string;
  readonly soleHeightScale: number;
  readonly headbandColorHex: string | null;
}

/** Resolve visual equipment colors/scales cleanly without duplicating logic across rigs. */
export function resolveRigEquipmentAppearance(
  spec: Readonly<CharacterSpec>,
  jerseyHex: string,
  equipment?: Readonly<Equipment>,
): RigEquipmentAppearance {
  if (equipment === undefined) {
    return {
      racketFrameHex: spec.colors.racketFrame,
      racketAccentHex: null,
      racketHeadScale: 1,
      shoeUpperHex: spec.colors.shoe,
      shoeSoleHex: jerseyHex,
      soleHeightScale: 1,
      headbandColorHex: null,
    };
  }
  const racketSpec = isRacketId(equipment.racket) ? RACKET_SPECS[equipment.racket] : null;
  const shoeSpec = isShoeId(equipment.shoe) ? SHOE_SPECS[equipment.shoe] : null;
  const headbandSpec = isHeadbandId(equipment.headband) ? HEADBAND_SPECS[equipment.headband] : null;
  return {
    racketFrameHex: racketSpec ? racketSpec.frameHex : spec.colors.racketFrame,
    racketAccentHex: racketSpec ? racketSpec.accentHex : null,
    racketHeadScale: racketSpec ? racketSpec.headScale : 1,
    shoeUpperHex: shoeSpec ? shoeSpec.upperHex : spec.colors.shoe,
    shoeSoleHex: shoeSpec ? shoeSpec.soleHex : jerseyHex,
    soleHeightScale: shoeSpec ? shoeSpec.soleHeightScale : 1,
    headbandColorHex: headbandSpec ? headbandSpec.colorHex : null,
  };
}

/**
 * Create the 2-mesh badminton racket assembly attached to `hand_R` (frame+grip merged + string plane).
 */
export function createRacketAssembly(
  frameColorHex: string | number,
  gradientMap: THREE.DataTexture,
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
  textures: THREE.Texture[],
  opts?: Readonly<RacketVisualOptions>,
): THREE.Group {
  const racketPivot = new THREE.Group();
  racketPivot.name = RIG_BONE_NAMES.racket;

  const headScale =
    opts?.headScale !== undefined && Number.isFinite(opts.headScale) && opts.headScale > 0
      ? opts.headScale
      : 1;
  const headWidth = RACKET_HEAD_WIDTH_M * headScale;
  const headHeight = RACKET_HEAD_HEIGHT_M * headScale;

  const rDim = RACKET_MODEL_DIM;
  const gripLen = rDim.gripLengthM;
  const shaftLen = RACKET_HANDLE_LENGTH_M - gripLen;
  const headCenterY = -(RACKET_HANDLE_LENGTH_M + headHeight * 0.5);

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
  frameGeom.scale(headWidth, headHeight, 1);
  frameGeom.translate(0, headCenterY, 0);

  const frameParts: Array<{ geometry: THREE.BufferGeometry; colorHex: string | number }> = [
    { geometry: gripGeom, colorHex: RACKET_GRIP_COLOR },
    { geometry: shaftGeom, colorHex: frameColorHex },
    { geometry: frameGeom, colorHex: frameColorHex },
  ];
  if (opts?.accentColorHex !== undefined && opts.accentColorHex !== null) {
    const collarGeom = new THREE.CylinderGeometry(
      rDim.shaftTopRadiusM * 2.2,
      rDim.shaftTopRadiusM * 2.5,
      0.024,
      rDim.shaftSegs,
    );
    collarGeom.translate(0, -RACKET_HANDLE_LENGTH_M + 0.008, 0);
    frameParts.push({ geometry: collarGeom, colorHex: opts.accentColorHex });
  }

  const mergedFrameGeom = mergeColoredGeometries(frameParts);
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
    headWidth * rDim.stringScaleRatio,
    headHeight * rDim.stringScaleRatio,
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
