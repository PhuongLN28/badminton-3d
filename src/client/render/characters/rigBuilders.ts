import * as THREE from 'three';
import type { CharacterSpec } from '@shared/characters';
import type { RigPose } from '../../anim/types';
import { mergeColoredGeometries } from './geomUtil';
import { RIG_BONE_NAMES, type RigDimensions } from './rigTypes';
import {
  createJerseyTexture,
  createPlushHeadTexture,
  createToonMaterial,
  createTwoToneGradientMap,
} from './toonMaterial';

/** Shared toon material set initialized for both plush rigs (`bear.ts`, `rabbit.ts`). */
export interface PlushBaseMaterials {
  readonly gradientMap: THREE.DataTexture;
  readonly torsoMat: THREE.MeshToonMaterial;
  readonly headMat: THREE.MeshToonMaterial;
  readonly vertexToonMat: THREE.MeshToonMaterial;
  readonly sleeveMat: THREE.MeshToonMaterial;
  readonly furMat: THREE.MeshToonMaterial;
}

/** Allocate and register shared 2-tone toon materials and textures for a plush character. */
export function createPlushBaseMaterials(
  spec: Readonly<CharacterSpec>,
  jerseyHex: string,
  materials: THREE.Material[],
  textures: THREE.Texture[],
): PlushBaseMaterials {
  const gradientMap = createTwoToneGradientMap();
  textures.push(gradientMap);

  const jerseyTex = createJerseyTexture(spec, jerseyHex);
  if (jerseyTex) textures.push(jerseyTex);
  const headTex = createPlushHeadTexture(spec);
  if (headTex) textures.push(headTex);

  const torsoMat = createToonMaterial({
    color: jerseyTex ? 0xffffff : jerseyHex,
    gradientMap,
    map: jerseyTex,
  });
  const headMat = createToonMaterial({
    color: headTex ? 0xffffff : spec.colors.fur,
    gradientMap,
    map: headTex,
  });
  const vertexToonMat = createToonMaterial({
    color: 0xffffff,
    gradientMap,
    vertexColors: true,
  });
  const sleeveMat = createToonMaterial({ color: jerseyHex, gradientMap });
  const furMat = createToonMaterial({ color: spec.colors.fur, gradientMap });
  materials.push(torsoMat, headMat, vertexToonMat, sleeveMat, furMat);

  return { gradientMap, torsoMat, headMat, vertexToonMat, sleeveMat, furMat };
}

/** Attach an articulated ear group (`ear_L` / `ear_R`) under `headPivot` with `castShadow = false`. */
export function buildPlushEar(params: {
  readonly headPivot: THREE.Group;
  readonly boneName: string;
  readonly meshName: string;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material;
  readonly offsetYM: number;
  readonly offsetZM: number;
}): THREE.Group {
  const earGroup = new THREE.Group();
  earGroup.name = params.boneName;
  earGroup.position.set(0, params.offsetYM, params.offsetZM);
  const earMesh = new THREE.Mesh(params.geometry, params.material);
  earMesh.name = params.meshName;
  earMesh.castShadow = false;
  earGroup.add(earMesh);
  params.headPivot.add(earGroup);
  return earGroup;
}

/** Articulated joint pivots returned by `buildPlushArm`. */
export interface PlushArmPivots {
  readonly shoulderPivot: THREE.Group;
  readonly elbowPivot: THREE.Group;
  readonly handPivot: THREE.Group;
}

/** Articulated joint pivots returned by `buildPlushLeg`. */
export interface PlushLegPivots {
  readonly hipPivot: THREE.Group;
  readonly kneePivot: THREE.Group;
}

/** Parameter block for `buildPlushShoeGeometry`. */
export interface PlushShoeDimensions {
  readonly upperRadiusM: number;
  readonly upperLenM: number;
  readonly upperCapSegs: number;
  readonly upperRadialSegs: number;
  readonly upperScaleZ: number;
  readonly upperOffsetXM: number;
  readonly upperOffsetYM: number;
  readonly soleTopRadiusM: number;
  readonly soleBottomRadiusM: number;
  readonly soleHeightM: number;
  readonly soleSegs: number;
  readonly soleScaleX: number;
  readonly soleOffsetXM: number;
  readonly soleOffsetYM: number;
}

/** Merge a plump shoe upper and sole rim (`foot_L`/`foot_R` local space), pinning sole bottom to floor. */
export function buildPlushShoeGeometry(
  sDim: Readonly<PlushShoeDimensions>,
  shoeHex: string,
  soleHex: string,
  soleHeightScale = 1,
): THREE.BufferGeometry {
  const safeScale = Number.isFinite(soleHeightScale) && soleHeightScale > 0 ? soleHeightScale : 1;
  const soleBottomY = sDim.soleOffsetYM - sDim.soleHeightM * 0.5;
  const scaledSoleH = sDim.soleHeightM * safeScale;
  const soleOffsetY = soleBottomY + scaledSoleH * 0.5;
  const upperLiftY = Math.max(0, scaledSoleH - sDim.soleHeightM) * 0.5;

  const shoeUpperGeom = new THREE.CapsuleGeometry(
    sDim.upperRadiusM,
    sDim.upperLenM,
    sDim.upperCapSegs,
    sDim.upperRadialSegs,
  );
  shoeUpperGeom.rotateZ(Math.PI / 2);
  shoeUpperGeom.scale(1.0, 1.0, sDim.upperScaleZ);
  shoeUpperGeom.translate(sDim.upperOffsetXM, sDim.upperOffsetYM + upperLiftY, 0);

  const shoeSoleGeom = new THREE.CylinderGeometry(
    sDim.soleTopRadiusM,
    sDim.soleBottomRadiusM,
    scaledSoleH,
    sDim.soleSegs,
  );
  shoeSoleGeom.scale(sDim.soleScaleX, 1.0, 1.0);
  shoeSoleGeom.translate(sDim.soleOffsetXM, soleOffsetY, 0);

  return mergeColoredGeometries([
    { geometry: shoeUpperGeom, colorHex: shoeHex },
    { geometry: shoeSoleGeom, colorHex: soleHex },
  ]);
}

/** Build Lan's optional headband torus fitted around `LAN_MODEL_DIM.head` (`headPivot` local space). */
export function buildLanHeadbandGeometry(
  headRadiusM: number,
  headScaleX: number,
  headScaleZ: number,
  headOffsetYM: number,
): THREE.BufferGeometry {
  const bandGeom = new THREE.TorusGeometry(headRadiusM * 1.01, 0.024, 8, 22);
  bandGeom.rotateX(Math.PI / 2);
  bandGeom.scale(headScaleX * 1.01, 1.0, headScaleZ * 1.01);
  bandGeom.rotateZ(-0.12);
  bandGeom.translate(0, headOffsetYM + 0.085, 0);
  return bandGeom;
}

/** Build an articulated left/right plush arm under `torsoPivot` preserving canonical bone names. */
export function buildPlushArm(params: {
  readonly torsoPivot: THREE.Group;
  readonly upperArmGeom: THREE.BufferGeometry;
  readonly forearmGeom: THREE.BufferGeometry;
  readonly sleeveMat: THREE.Material;
  readonly vertexToonMat: THREE.Material;
  readonly dims: Readonly<RigDimensions>;
  readonly zOffset: number;
  readonly side: 'Left' | 'Right';
}): PlushArmPivots {
  const { torsoPivot, upperArmGeom, forearmGeom, sleeveMat, vertexToonMat, dims, zOffset, side } =
    params;

  const shoulderPivot = new THREE.Group();
  shoulderPivot.name = side === 'Left' ? RIG_BONE_NAMES.shoulderL : RIG_BONE_NAMES.shoulderR;
  shoulderPivot.position.set(0, dims.shoulderOffsetYM, zOffset);
  torsoPivot.add(shoulderPivot);

  const upperArmMesh = new THREE.Mesh(upperArmGeom, sleeveMat);
  upperArmMesh.position.set(0, -dims.upperArmLengthM * 0.5, 0);
  upperArmMesh.castShadow = false;
  shoulderPivot.add(upperArmMesh);

  const elbowPivot = new THREE.Group();
  elbowPivot.name = side === 'Left' ? RIG_BONE_NAMES.elbowL : RIG_BONE_NAMES.elbowR;
  elbowPivot.position.set(0, -dims.upperArmLengthM, 0);
  shoulderPivot.add(elbowPivot);

  const forearmMesh = new THREE.Mesh(forearmGeom, vertexToonMat);
  forearmMesh.castShadow = false;
  elbowPivot.add(forearmMesh);

  const handPivot = new THREE.Group();
  handPivot.name = side === 'Left' ? RIG_BONE_NAMES.handL : RIG_BONE_NAMES.handR;
  handPivot.position.set(0, -dims.forearmLengthM, 0);
  elbowPivot.add(handPivot);

  return { shoulderPivot, elbowPivot, handPivot };
}

/** Build an articulated left/right plush leg under `pelvisPivot` preserving canonical bone names. */
export function buildPlushLeg(params: {
  readonly pelvisPivot: THREE.Group;
  readonly thighGeom: THREE.BufferGeometry;
  readonly shinGeom: THREE.BufferGeometry;
  readonly shoeGeom: THREE.BufferGeometry;
  readonly thighMat: THREE.Material;
  readonly furMat: THREE.Material;
  readonly vertexToonMat: THREE.Material;
  readonly dims: Readonly<RigDimensions>;
  readonly zOffset: number;
  readonly side: 'Left' | 'Right';
}): PlushLegPivots {
  const {
    pelvisPivot,
    thighGeom,
    shinGeom,
    shoeGeom,
    thighMat,
    furMat,
    vertexToonMat,
    dims,
    zOffset,
    side,
  } = params;

  const hipPivot = new THREE.Group();
  hipPivot.name = side === 'Left' ? RIG_BONE_NAMES.hipL : RIG_BONE_NAMES.hipR;
  hipPivot.position.set(0, 0, zOffset);
  pelvisPivot.add(hipPivot);

  const thighMesh = new THREE.Mesh(thighGeom, thighMat);
  thighMesh.position.set(0, -dims.thighLengthM * 0.5, 0);
  thighMesh.castShadow = false;
  hipPivot.add(thighMesh);

  const kneePivot = new THREE.Group();
  kneePivot.name = side === 'Left' ? RIG_BONE_NAMES.kneeL : RIG_BONE_NAMES.kneeR;
  kneePivot.position.set(0, -dims.thighLengthM, 0);
  hipPivot.add(kneePivot);

  const shinMesh = new THREE.Mesh(shinGeom, furMat);
  shinMesh.position.set(0, -dims.shinLengthM * 0.5, 0);
  shinMesh.castShadow = true;
  kneePivot.add(shinMesh);

  const footPivot = new THREE.Group();
  footPivot.name = side === 'Left' ? RIG_BONE_NAMES.footL : RIG_BONE_NAMES.footR;
  footPivot.position.set(0, -dims.shinLengthM, 0);
  kneePivot.add(footPivot);

  const shoeMesh = new THREE.Mesh(shoeGeom, vertexToonMat);
  shoeMesh.castShadow = false;
  footPivot.add(shoeMesh);

  return { hipPivot, kneePivot };
}

/** Bind joint rotations and pelvis height offset for a plush character rig (`P9-U02`). */
export function createPlushApplyPose(pivots: {
  readonly hipHeightM: number;
  readonly pelvisPivot: THREE.Group;
  readonly torsoPivot: THREE.Group;
  readonly headPivot: THREE.Group;
  readonly earL: THREE.Group;
  readonly earR: THREE.Group;
  readonly leftArm: Readonly<PlushArmPivots>;
  readonly rightArm: Readonly<PlushArmPivots>;
  readonly racketPivot: THREE.Group;
  readonly leftLeg: Readonly<PlushLegPivots>;
  readonly rightLeg: Readonly<PlushLegPivots>;
}): (pose: Readonly<RigPose>) => void {
  return (pose: Readonly<RigPose>): void => {
    pivots.pelvisPivot.position.y = pivots.hipHeightM + pose.hipOffsetY;
    pivots.torsoPivot.rotation.set(0, pose.torsoTwistY, pose.torsoLeanZ);
    pivots.headPivot.rotation.set(0, 0, pose.headPitchZ);
    pivots.earL.rotation.set(pose.leftEarX, 0, pose.leftEarZ);
    pivots.earR.rotation.set(pose.rightEarX, 0, pose.rightEarZ);

    pivots.leftArm.shoulderPivot.rotation.set(pose.leftShoulderX, 0, pose.leftShoulderZ);
    pivots.leftArm.elbowPivot.rotation.set(0, 0, pose.leftElbowZ);

    pivots.rightArm.shoulderPivot.rotation.set(pose.rightShoulderX, 0, pose.rightShoulderZ);
    pivots.rightArm.elbowPivot.rotation.set(0, 0, pose.rightElbowZ);
    pivots.racketPivot.rotation.set(0, 0, pose.wristZ);

    pivots.leftLeg.hipPivot.rotation.set(0, 0, pose.leftHipZ);
    pivots.leftLeg.kneePivot.rotation.set(0, 0, pose.leftKneeZ);

    pivots.rightLeg.hipPivot.rotation.set(0, 0, pose.rightHipZ);
    pivots.rightLeg.kneePivot.rotation.set(0, 0, pose.rightKneeZ);
  };
}

/** Dispose all Three.js geometries, materials, and textures owned by a character rig. */
export function disposeRigResources(
  geometries: readonly THREE.BufferGeometry[],
  materials: readonly THREE.Material[],
  textures: readonly THREE.Texture[],
): void {
  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
  for (const t of textures) t.dispose();
}
