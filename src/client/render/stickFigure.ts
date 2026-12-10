import * as THREE from 'three';
import {
  PLAYER_1_COLOR,
  PLAYER_2_COLOR,
  RACKET_FRAME_COLOR,
  RACKET_GRIP_COLOR,
  RACKET_HANDLE_LENGTH_M,
  RACKET_HEAD_HEIGHT_M,
  RACKET_HEAD_WIDTH_M,
  RACKET_STRING_COLOR,
  RIG_FOREARM_LENGTH_M,
  RIG_HEAD_RADIUS_M,
  RIG_HIP_HEIGHT_M,
  RIG_HIP_OFFSET_Z_M,
  RIG_SHIN_LENGTH_M,
  RIG_SHOULDER_OFFSET_Y_M,
  RIG_SHOULDER_OFFSET_Z_M,
  RIG_THIGH_LENGTH_M,
  RIG_TORSO_LENGTH_M,
  RIG_UPPER_ARM_LENGTH_M,
} from '@shared/config';
import type { PlayerIndex } from '@shared/types';
import type { RigPose } from '../anim/types';
import { RIG_BONE_NAMES, type ArticulatedRigHandle } from './characters/rigTypes';

/** Managed articulated 3D stick figure + racket handle. Zero allocations in `applyPose`. */
export type StickFigureHandle = ArticulatedRigHandle;

const HEAD_SKIN_COLOR = 0xfde68a;
const SHORTS_COLOR = 0x1e293b;
const SHOE_COLOR = 0xf8fafc;
const STRING_TEX_SIZE = 128;

function createStringTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = STRING_TEX_SIZE;
  canvas.height = STRING_TEX_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.clearRect(0, 0, STRING_TEX_SIZE, STRING_TEX_SIZE);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.lineWidth = 3;
  const step = STRING_TEX_SIZE / 8;
  ctx.beginPath();
  for (let i = 1; i < 8; i += 1) {
    const p = i * step;
    ctx.moveTo(p, 0);
    ctx.lineTo(p, STRING_TEX_SIZE);
    ctx.moveTo(0, p);
    ctx.lineTo(STRING_TEX_SIZE, p);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCapsuleSegment(
  radius: number,
  totalLength: number,
  material: THREE.Material,
  geometries: THREE.BufferGeometry[],
): THREE.Mesh {
  const innerLen = Math.max(0.02, totalLength - radius * 2);
  const geom = new THREE.CapsuleGeometry(radius, innerLen, 4, 10);
  geometries.push(geom);
  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Create an articulated 3D stick figure (1.75 m tall) with capsule limbs, spherical joints,
 * jersey accent color, directional visor, and oval badminton racket, per GAME_SPEC §10.4.
 */
export function createStickFigure(
  playerIndex: PlayerIndex,
  facing: 1 | -1,
): StickFigureHandle {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const jerseyColor = playerIndex === 0 ? PLAYER_1_COLOR : PLAYER_2_COLOR;
  const jerseyMat = new THREE.MeshStandardMaterial({
    color: jerseyColor,
    roughness: 0.45,
    metalness: 0.08,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: SHORTS_COLOR,
    roughness: 0.65,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: HEAD_SKIN_COLOR,
    roughness: 0.55,
    metalness: 0.04,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: SHOE_COLOR,
    roughness: 0.5,
    metalness: 0.05,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: RACKET_GRIP_COLOR,
    roughness: 0.7,
    metalness: 0.1,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: RACKET_FRAME_COLOR,
    roughness: 0.3,
    metalness: 0.45,
  });
  const stringTex = createStringTexture();
  if (stringTex) {
    textures.push(stringTex);
  }
  const stringMat = new THREE.MeshStandardMaterial({
    color: RACKET_STRING_COLOR,
    map: stringTex,
    transparent: true,
    opacity: stringTex ? 0.85 : 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
    roughness: 0.5,
  });
  materials.push(jerseyMat, shortsMat, skinMat, shoeMat, gripMat, frameMat, stringMat);

  const group = new THREE.Group();
  group.name = playerIndex === 0 ? 'Player1StickFigure' : 'Player2StickFigure';

  const rigRoot = new THREE.Group();
  rigRoot.name = RIG_BONE_NAMES.root;
  rigRoot.rotation.y = facing === 1 ? 0 : Math.PI;
  group.add(rigRoot);

  const pelvisPivot = new THREE.Group();
  pelvisPivot.name = RIG_BONE_NAMES.pelvis;
  pelvisPivot.position.set(0, RIG_HIP_HEIGHT_M, 0);
  rigRoot.add(pelvisPivot);

  const pelvisGeom = new THREE.SphereGeometry(0.11, 10, 8);
  geometries.push(pelvisGeom);
  const pelvisMesh = new THREE.Mesh(pelvisGeom, shortsMat);
  pelvisMesh.castShadow = true;
  pelvisPivot.add(pelvisMesh);

  // Torso + Head
  const torsoPivot = new THREE.Group();
  torsoPivot.name = RIG_BONE_NAMES.torso;
  pelvisPivot.add(torsoPivot);

  const torsoMesh = makeCapsuleSegment(0.105, RIG_TORSO_LENGTH_M, jerseyMat, geometries);
  torsoMesh.position.set(0, RIG_TORSO_LENGTH_M * 0.5, 0);
  torsoPivot.add(torsoMesh);

  const headPivot = new THREE.Group();
  headPivot.name = RIG_BONE_NAMES.head;
  headPivot.position.set(0, RIG_TORSO_LENGTH_M + RIG_HEAD_RADIUS_M * 0.55, 0);
  torsoPivot.add(headPivot);

  const headGeom = new THREE.SphereGeometry(RIG_HEAD_RADIUS_M, 14, 10);
  geometries.push(headGeom);
  const headMesh = new THREE.Mesh(headGeom, skinMat);
  headMesh.position.set(0, RIG_HEAD_RADIUS_M * 0.7, 0);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  const bandGeom = new THREE.TorusGeometry(RIG_HEAD_RADIUS_M * 0.96, 0.022, 6, 16);
  geometries.push(bandGeom);
  const bandMesh = new THREE.Mesh(bandGeom, jerseyMat);
  bandMesh.rotation.x = Math.PI / 2;
  bandMesh.position.set(0, RIG_HEAD_RADIUS_M * 1.05, 0);
  headPivot.add(bandMesh);

  const visorGeom = new THREE.BoxGeometry(0.08, 0.024, 0.14);
  geometries.push(visorGeom);
  const visorMesh = new THREE.Mesh(visorGeom, shortsMat);
  visorMesh.position.set(RIG_HEAD_RADIUS_M * 0.85, RIG_HEAD_RADIUS_M * 0.95, 0);
  headPivot.add(visorMesh);

  // Legs (shared geometries)
  const thighGeom = new THREE.CapsuleGeometry(0.062, Math.max(0.02, RIG_THIGH_LENGTH_M - 0.124), 4, 8);
  const shinGeom = new THREE.CapsuleGeometry(0.048, Math.max(0.02, RIG_SHIN_LENGTH_M - 0.096), 4, 8);
  const jointGeom = new THREE.SphereGeometry(0.052, 8, 6);
  const shoeGeom = new THREE.CapsuleGeometry(0.042, 0.11, 4, 8);
  geometries.push(thighGeom, shinGeom, jointGeom, shoeGeom);

  const buildLeg = (zOffset: number, side: string) => {
    const hipPivot = new THREE.Group();
    hipPivot.name = `${side}HipPivot`;
    hipPivot.position.set(0, 0, zOffset);
    pelvisPivot.add(hipPivot);

    const thighMesh = new THREE.Mesh(thighGeom, shortsMat);
    thighMesh.position.set(0, -RIG_THIGH_LENGTH_M * 0.5, 0);
    thighMesh.castShadow = true;
    hipPivot.add(thighMesh);

    const kneePivot = new THREE.Group();
    kneePivot.name = `${side}KneePivot`;
    kneePivot.position.set(0, -RIG_THIGH_LENGTH_M, 0);
    hipPivot.add(kneePivot);

    const kneeBall = new THREE.Mesh(jointGeom, skinMat);
    kneePivot.add(kneeBall);

    const shinMesh = new THREE.Mesh(shinGeom, skinMat);
    shinMesh.position.set(0, -RIG_SHIN_LENGTH_M * 0.5, 0);
    shinMesh.castShadow = true;
    kneePivot.add(shinMesh);

    const shoeMesh = new THREE.Mesh(shoeGeom, shoeMat);
    shoeMesh.rotation.z = Math.PI / 2;
    shoeMesh.position.set(0.045, -0.015, 0);
    shoeMesh.castShadow = true;

    const footPivot = new THREE.Group();
    footPivot.name = side === 'Left' ? RIG_BONE_NAMES.footL : RIG_BONE_NAMES.footR;
    footPivot.position.set(0, -RIG_SHIN_LENGTH_M, 0);
    footPivot.add(shoeMesh);
    kneePivot.add(footPivot);

    return { hipPivot, kneePivot };
  };

  const leftLeg = buildLeg(-RIG_HIP_OFFSET_Z_M, 'Left');
  const rightLeg = buildLeg(RIG_HIP_OFFSET_Z_M, 'Right');

  // Arms (shared geometries)
  const upperArmGeom = new THREE.CapsuleGeometry(
    0.045,
    Math.max(0.02, RIG_UPPER_ARM_LENGTH_M - 0.09),
    4,
    8,
  );
  const forearmGeom = new THREE.CapsuleGeometry(
    0.038,
    Math.max(0.02, RIG_FOREARM_LENGTH_M - 0.076),
    4,
    8,
  );
  const handGeom = new THREE.SphereGeometry(0.044, 8, 6);
  geometries.push(upperArmGeom, forearmGeom, handGeom);

  const buildArm = (zOffset: number, side: string) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.name = `${side}ShoulderPivot`;
    shoulderPivot.position.set(0, RIG_SHOULDER_OFFSET_Y_M, zOffset);
    torsoPivot.add(shoulderPivot);

    const shoulderBall = new THREE.Mesh(jointGeom, jerseyMat);
    shoulderPivot.add(shoulderBall);

    const upperArmMesh = new THREE.Mesh(upperArmGeom, jerseyMat);
    upperArmMesh.position.set(0, -RIG_UPPER_ARM_LENGTH_M * 0.5, 0);
    upperArmMesh.castShadow = true;
    shoulderPivot.add(upperArmMesh);

    const elbowPivot = new THREE.Group();
    elbowPivot.name = `${side}ElbowPivot`;
    elbowPivot.position.set(0, -RIG_UPPER_ARM_LENGTH_M, 0);
    shoulderPivot.add(elbowPivot);

    const elbowBall = new THREE.Mesh(handGeom, skinMat);
    elbowPivot.add(elbowBall);

    const forearmMesh = new THREE.Mesh(forearmGeom, skinMat);
    forearmMesh.position.set(0, -RIG_FOREARM_LENGTH_M * 0.5, 0);
    forearmMesh.castShadow = true;
    elbowPivot.add(forearmMesh);

    const handPivot = new THREE.Group();
    handPivot.name = side === 'Left' ? RIG_BONE_NAMES.handL : RIG_BONE_NAMES.handR;
    handPivot.position.set(0, -RIG_FOREARM_LENGTH_M, 0);
    elbowPivot.add(handPivot);

    const handBall = new THREE.Mesh(handGeom, skinMat);
    handPivot.add(handBall);

    return { shoulderPivot, elbowPivot, handPivot };
  };

  const leftArm = buildArm(-RIG_SHOULDER_OFFSET_Z_M, 'Left');
  const rightArm = buildArm(RIG_SHOULDER_OFFSET_Z_M, 'Right');

  // Badminton racket attached to right wrist (`hand_R`)
  const racketPivot = new THREE.Group();
  racketPivot.name = RIG_BONE_NAMES.racket;
  rightArm.handPivot.add(racketPivot);

  const gripLen = 0.13;
  const shaftLen = RACKET_HANDLE_LENGTH_M - gripLen;
  const gripGeom = new THREE.CylinderGeometry(0.015, 0.017, gripLen, 8);
  const shaftGeom = new THREE.CylinderGeometry(0.007, 0.008, shaftLen, 8);
  const frameGeom = new THREE.TorusGeometry(0.5, 0.032, 6, 20);
  const stringGeom = new THREE.CircleGeometry(0.5, 20);
  geometries.push(gripGeom, shaftGeom, frameGeom, stringGeom);

  const gripMesh = new THREE.Mesh(gripGeom, gripMat);
  gripMesh.position.set(0, -gripLen * 0.5, 0);
  racketPivot.add(gripMesh);

  const shaftMesh = new THREE.Mesh(shaftGeom, frameMat);
  shaftMesh.position.set(0, -(gripLen + shaftLen * 0.5), 0);
  racketPivot.add(shaftMesh);

  const headCenterY = -(RACKET_HANDLE_LENGTH_M + RACKET_HEAD_HEIGHT_M * 0.5);
  const frameMesh = new THREE.Mesh(frameGeom, frameMat);
  frameMesh.name = 'RacketFrame';
  frameMesh.position.set(0, headCenterY, 0);
  frameMesh.scale.set(RACKET_HEAD_WIDTH_M, RACKET_HEAD_HEIGHT_M, 1);
  frameMesh.castShadow = true;
  racketPivot.add(frameMesh);

  const stringMesh = new THREE.Mesh(stringGeom, stringMat);
  stringMesh.name = 'RacketStrings';
  stringMesh.position.set(0, headCenterY, 0);
  stringMesh.scale.set(RACKET_HEAD_WIDTH_M * 0.94, RACKET_HEAD_HEIGHT_M * 0.94, 1);
  racketPivot.add(stringMesh);

  const applyPose = (pose: Readonly<RigPose>): void => {
    pelvisPivot.position.y = RIG_HIP_HEIGHT_M + pose.hipOffsetY;
    torsoPivot.rotation.set(0, pose.torsoTwistY, pose.torsoLeanZ);
    headPivot.rotation.set(0, 0, pose.headPitchZ);

    leftArm.shoulderPivot.rotation.set(pose.leftShoulderX, 0, pose.leftShoulderZ);
    leftArm.elbowPivot.rotation.set(0, 0, pose.leftElbowZ);

    rightArm.shoulderPivot.rotation.set(pose.rightShoulderX, 0, pose.rightShoulderZ);
    rightArm.elbowPivot.rotation.set(0, 0, pose.rightElbowZ);
    racketPivot.rotation.set(0, 0, pose.wristZ);

    leftLeg.hipPivot.rotation.set(0, 0, pose.leftHipZ);
    leftLeg.kneePivot.rotation.set(0, 0, pose.leftKneeZ);

    rightLeg.hipPivot.rotation.set(0, 0, pose.rightHipZ);
    rightLeg.kneePivot.rotation.set(0, 0, pose.rightKneeZ);
  };

  const dispose = (): void => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return { group, applyPose, dispose };
}
