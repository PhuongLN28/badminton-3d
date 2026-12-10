import * as THREE from 'three';
import { getCharacterSpec, getJerseyHex } from '@shared/characters';
import type { RigPose } from '../../anim/types';
import { mergeColoredGeometries } from './geomUtil';
import {
  RIG_BONE_NAMES,
  RIG_DIMENSIONS_MINH,
  createRacketAssembly,
  type CharacterRigHandle,
} from './rigTypes';
import {
  createJerseyTexture,
  createPlushHeadTexture,
  createToonMaterial,
  createTwoToneGradientMap,
} from './toonMaterial';

/**
 * Create the 3D plush bear character rig for Minh (1.75 m tall, jersey 07, ≤ 20 meshes),
 * matching GAME_SPEC §15.14 and the stick-figure bone hierarchy (`P9-U02`, `P9-U06`).
 *
 * @param facing `+1` toward +X (P1), `-1` toward -X (P2).
 * @param jerseyIndex Jersey color index in `0..3` (0 = default `#257DE0`).
 */
export function createBearRig(facing: 1 | -1, jerseyIndex = 0): CharacterRigHandle {
  const spec = getCharacterSpec('minh');
  const jerseyHex = getJerseyHex('minh', jerseyIndex);
  const dims = RIG_DIMENSIONS_MINH;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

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
  const shortsMat = createToonMaterial({ color: spec.colors.bottom, gradientMap });
  const furMat = createToonMaterial({ color: spec.colors.fur, gradientMap });
  materials.push(torsoMat, headMat, vertexToonMat, sleeveMat, shortsMat, furMat);

  const group = new THREE.Group();
  group.name = 'Character_Minh';

  const rigRoot = new THREE.Group();
  rigRoot.name = RIG_BONE_NAMES.root;
  rigRoot.rotation.y = facing === 1 ? 0 : Math.PI;
  group.add(rigRoot);

  const pelvisPivot = new THREE.Group();
  pelvisPivot.name = RIG_BONE_NAMES.pelvis;
  pelvisPivot.position.set(0, dims.hipHeightM, 0);
  rigRoot.add(pelvisPivot);

  // 1. Pelvis: navy shorts waist (tucked safely inside shirt bottom to prevent Z-fighting) + round tail
  const shortsWaistGeom = new THREE.CylinderGeometry(0.168, 0.165, 0.13, 16);
  shortsWaistGeom.translate(0, 0.015, 0);
  const tailGeom = new THREE.SphereGeometry(0.064, 10, 8);
  tailGeom.translate(-0.185, -0.02, 0);
  const pelvisGeom = mergeColoredGeometries([
    { geometry: shortsWaistGeom, colorHex: spec.colors.bottom },
    { geometry: tailGeom, colorHex: spec.colors.fur },
  ]);
  geometries.push(pelvisGeom);
  const pelvisMesh = new THREE.Mesh(pelvisGeom, vertexToonMat);
  pelvisMesh.name = 'MinhPelvis';
  pelvisMesh.castShadow = false;
  pelvisPivot.add(pelvisMesh);

  // 2. Torso
  const torsoPivot = new THREE.Group();
  torsoPivot.name = RIG_BONE_NAMES.torso;
  pelvisPivot.add(torsoPivot);

  const torsoGeom = new THREE.CylinderGeometry(0.158, 0.195, 0.44, 20);
  geometries.push(torsoGeom);
  const torsoMesh = new THREE.Mesh(torsoGeom, torsoMat);
  torsoMesh.name = 'MinhTorso';
  torsoMesh.position.set(0, 0.24, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoPivot.add(torsoMesh);

  // 3. Head + muzzle + headband + ears (top of ears reaches y = 1.75 m)
  const headPivot = new THREE.Group();
  headPivot.name = RIG_BONE_NAMES.head;
  headPivot.position.set(0, dims.torsoLengthM, 0);
  torsoPivot.add(headPivot);

  const headGeom = new THREE.SphereGeometry(0.295, 22, 16);
  headGeom.scale(0.86, 0.98, 1.02);
  geometries.push(headGeom);
  const headMesh = new THREE.Mesh(headGeom, headMat);
  headMesh.name = 'MinhHead';
  headMesh.position.set(0, 0.31, 0);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  const muzzleGeom = new THREE.SphereGeometry(0.095, 14, 10);
  muzzleGeom.scale(0.82, 0.72, 1.15);
  muzzleGeom.translate(0.215, 0.255, 0);
  const noseGeom = new THREE.SphereGeometry(0.032, 10, 8);
  noseGeom.scale(0.85, 0.65, 1.15);
  noseGeom.translate(0.29, 0.285, 0);
  const headbandGeom = new THREE.TorusGeometry(0.26, 0.025, 8, 22);
  headbandGeom.rotateX(Math.PI / 2);
  headbandGeom.scale(0.86, 1.0, 1.02);
  headbandGeom.rotateZ(-0.14);
  headbandGeom.translate(0, 0.45, 0);
  const headDetailsGeom = mergeColoredGeometries([
    { geometry: muzzleGeom, colorHex: spec.colors.muzzle },
    { geometry: noseGeom, colorHex: '#2A1D15' },
    { geometry: headbandGeom, colorHex: jerseyHex },
  ]);
  geometries.push(headDetailsGeom);
  const headDetailsMesh = new THREE.Mesh(headDetailsGeom, vertexToonMat);
  headDetailsMesh.name = 'MinhHeadDetails';
  headDetailsMesh.castShadow = false;
  headPivot.add(headDetailsMesh);

  const earOuterGeom = new THREE.SphereGeometry(0.115, 14, 10);
  earOuterGeom.scale(0.76, 0.96, 1.0);
  earOuterGeom.translate(0, 0.07, 0);
  const earPadGeom = new THREE.SphereGeometry(0.072, 10, 8);
  earPadGeom.scale(0.62, 0.84, 0.86);
  earPadGeom.translate(0.042, 0.07, 0);
  const earGeom = mergeColoredGeometries([
    { geometry: earOuterGeom, colorHex: spec.colors.fur },
    { geometry: earPadGeom, colorHex: spec.colors.earInner },
  ]);
  geometries.push(earGeom);

  const earL = new THREE.Group();
  earL.name = RIG_BONE_NAMES.earL;
  earL.position.set(0, 0.565, -0.205);
  const earLMesh = new THREE.Mesh(earGeom, vertexToonMat);
  earLMesh.name = 'MinhEarLeft';
  earLMesh.castShadow = false;
  earL.add(earLMesh);
  headPivot.add(earL);

  const earR = new THREE.Group();
  earR.name = RIG_BONE_NAMES.earR;
  earR.position.set(0, 0.565, 0.205);
  const earRMesh = new THREE.Mesh(earGeom, vertexToonMat);
  earRMesh.name = 'MinhEarRight';
  earRMesh.castShadow = false;
  earR.add(earRMesh);
  headPivot.add(earR);

  // 4. Arms (short chibi sleeves + fur forearm + pale paw)
  const upperArmGeom = new THREE.CapsuleGeometry(0.068, Math.max(0.02, dims.upperArmLengthM - 0.12), 4, 10);
  const forearmCapGeom = new THREE.CapsuleGeometry(0.056, Math.max(0.02, dims.forearmLengthM - 0.11), 4, 10);
  forearmCapGeom.translate(0, -dims.forearmLengthM * 0.5, 0);
  const pawGeom = new THREE.SphereGeometry(0.062, 10, 8);
  pawGeom.translate(0, -dims.forearmLengthM, 0);
  const forearmMergedGeom = mergeColoredGeometries([
    { geometry: forearmCapGeom, colorHex: spec.colors.fur },
    { geometry: pawGeom, colorHex: spec.colors.muzzle },
  ]);
  geometries.push(upperArmGeom, forearmMergedGeom);

  const buildArm = (zOffset: number, side: 'Left' | 'Right') => {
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

    const forearmMesh = new THREE.Mesh(forearmMergedGeom, vertexToonMat);
    forearmMesh.castShadow = false;
    elbowPivot.add(forearmMesh);

    const handPivot = new THREE.Group();
    handPivot.name = side === 'Left' ? RIG_BONE_NAMES.handL : RIG_BONE_NAMES.handR;
    handPivot.position.set(0, -dims.forearmLengthM, 0);
    elbowPivot.add(handPivot);

    return { shoulderPivot, elbowPivot, handPivot };
  };

  const leftArm = buildArm(-dims.shoulderOffsetZM, 'Left');
  const rightArm = buildArm(dims.shoulderOffsetZM, 'Right');

  const racketPivot = createRacketAssembly(
    spec.colors.racketFrame,
    gradientMap,
    geometries,
    materials,
    textures,
  );
  rightArm.handPivot.add(racketPivot);

  // 5. Legs + plump white shoes with jersey-colored sole rim (sole bottom at y = 0.00 m)
  const thighGeom = new THREE.CylinderGeometry(0.082, 0.072, dims.thighLengthM, 12);
  const shinGeom = new THREE.CapsuleGeometry(0.058, Math.max(0.02, dims.shinLengthM - 0.116), 4, 10);

  const shoeUpperGeom = new THREE.CapsuleGeometry(0.052, 0.1, 4, 10);
  shoeUpperGeom.rotateZ(Math.PI / 2);
  shoeUpperGeom.scale(1.0, 1.0, 1.25);
  shoeUpperGeom.translate(0.042, -0.032, 0);
  const shoeSoleGeom = new THREE.CylinderGeometry(0.074, 0.078, 0.024, 14);
  shoeSoleGeom.scale(1.42, 1.0, 1.0);
  shoeSoleGeom.translate(0.042, -0.088, 0);
  const shoeMergedGeom = mergeColoredGeometries([
    { geometry: shoeUpperGeom, colorHex: spec.colors.shoe },
    { geometry: shoeSoleGeom, colorHex: jerseyHex },
  ]);
  geometries.push(thighGeom, shinGeom, shoeMergedGeom);

  const buildLeg = (zOffset: number, side: 'Left' | 'Right') => {
    const hipPivot = new THREE.Group();
    hipPivot.name = side === 'Left' ? RIG_BONE_NAMES.hipL : RIG_BONE_NAMES.hipR;
    hipPivot.position.set(0, 0, zOffset);
    pelvisPivot.add(hipPivot);

    const thighMesh = new THREE.Mesh(thighGeom, shortsMat);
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

    const shoeMesh = new THREE.Mesh(shoeMergedGeom, vertexToonMat);
    shoeMesh.castShadow = false;
    footPivot.add(shoeMesh);

    return { hipPivot, kneePivot };
  };

  const leftLeg = buildLeg(-dims.hipOffsetZM, 'Left');
  const rightLeg = buildLeg(dims.hipOffsetZM, 'Right');

  const applyPose = (pose: Readonly<RigPose>): void => {
    pelvisPivot.position.y = dims.hipHeightM + pose.hipOffsetY;
    torsoPivot.rotation.set(0, pose.torsoTwistY, pose.torsoLeanZ);
    headPivot.rotation.set(0, 0, pose.headPitchZ);
    earL.rotation.set(pose.leftEarX, 0, pose.leftEarZ);
    earR.rotation.set(pose.rightEarX, 0, pose.rightEarZ);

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

  return {
    character: 'minh',
    jerseyIndex,
    group,
    applyPose,
    dispose,
  };
}
