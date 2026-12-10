import * as THREE from 'three';
import { getCharacterSpec, getJerseyHex } from '@shared/characters';
import type { RigPose } from '../../anim/types';
import { mergeColoredGeometries, type ColoredGeometryPart } from './geomUtil';
import { LAN_MODEL_DIM } from './modelDimensions';
import {
  RIG_BONE_NAMES,
  RIG_DIMENSIONS_LAN,
  createRacketAssembly,
  type CharacterRigHandle,
} from './rigTypes';
import {
  createJerseyTexture,
  createPlushHeadTexture,
  createSkirtTexture,
  createToonMaterial,
  createTwoToneGradientMap,
} from './toonMaterial';

function buildRabbitEarGeometry(
  furHex: string,
  earInnerHex: string,
  bowHex: string | null,
): THREE.BufferGeometry {
  const eDim = LAN_MODEL_DIM.ears;
  const outerGeom = new THREE.CapsuleGeometry(
    eDim.outerRadiusM,
    eDim.outerLenM,
    eDim.outerCapSegs,
    eDim.outerRadialSegs,
  );
  outerGeom.scale(eDim.outerScaleX, eDim.outerScaleY, eDim.outerScaleZ);
  outerGeom.translate(0, eDim.outerOffsetYM, 0);

  const innerGeom = new THREE.CapsuleGeometry(
    eDim.innerRadiusM,
    eDim.innerLenM,
    eDim.innerCapSegs,
    eDim.innerRadialSegs,
  );
  innerGeom.scale(eDim.innerScaleX, eDim.innerScaleY, eDim.innerScaleZ);
  innerGeom.translate(eDim.innerOffsetXM, eDim.innerOffsetYM, 0);

  const parts: ColoredGeometryPart[] = [
    { geometry: outerGeom, colorHex: furHex },
    { geometry: innerGeom, colorHex: earInnerHex },
  ];

  if (bowHex !== null) {
    const wingLeft = new THREE.ConeGeometry(
      eDim.bowWingRadiusM,
      eDim.bowWingHeightM,
      eDim.bowWingSegs,
    );
    wingLeft.rotateZ(Math.PI / 2);
    wingLeft.rotateY(-eDim.bowWingYawRad);
    wingLeft.translate(eDim.bowWingOffsetXM, eDim.bowOffsetYM, eDim.bowLeftWingOffsetZM);

    const wingRight = new THREE.ConeGeometry(
      eDim.bowWingRadiusM,
      eDim.bowWingHeightM,
      eDim.bowWingSegs,
    );
    wingRight.rotateZ(-Math.PI / 2);
    wingRight.rotateY(eDim.bowWingYawRad);
    wingRight.translate(eDim.bowWingOffsetXM, eDim.bowOffsetYM, eDim.bowRightWingOffsetZM);

    const knot = new THREE.SphereGeometry(
      eDim.bowKnotRadiusM,
      eDim.bowKnotWidthSegs,
      eDim.bowKnotHeightSegs,
    );
    knot.translate(eDim.bowKnotOffsetXM, eDim.bowOffsetYM, eDim.bowKnotOffsetZM);

    parts.push(
      { geometry: wingLeft, colorHex: bowHex },
      { geometry: wingRight, colorHex: bowHex },
      { geometry: knot, colorHex: bowHex },
    );
  }

  return mergeColoredGeometries(parts);
}

/**
 * Create the 3D plush rabbit character rig for Lan (1.65 m tall, jersey 12, ≤ 20 meshes),
 * matching GAME_SPEC §15.14 and the stick-figure bone hierarchy (`P9-U02`, `P9-U06`).
 *
 * @param facing `+1` toward +X (P1), `-1` toward -X (P2).
 * @param jerseyIndex Jersey color index in `0..3` (0 = default `#F47230`).
 */
export function createRabbitRig(facing: 1 | -1, jerseyIndex = 0): CharacterRigHandle {
  const spec = getCharacterSpec('lan');
  const jerseyHex = getJerseyHex('lan', jerseyIndex);
  const dims = RIG_DIMENSIONS_LAN;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const gradientMap = createTwoToneGradientMap();
  textures.push(gradientMap);

  const jerseyTex = createJerseyTexture(spec, jerseyHex);
  if (jerseyTex) textures.push(jerseyTex);
  const headTex = createPlushHeadTexture(spec);
  if (headTex) textures.push(headTex);
  const skirtTex = createSkirtTexture(spec.colors.bottom, jerseyHex);
  if (skirtTex) textures.push(skirtTex);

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
  const skirtMat = createToonMaterial({
    color: skirtTex ? 0xffffff : spec.colors.bottom,
    gradientMap,
    map: skirtTex,
    side: THREE.DoubleSide,
  });
  const vertexToonMat = createToonMaterial({
    color: 0xffffff,
    gradientMap,
    vertexColors: true,
  });
  const sleeveMat = createToonMaterial({ color: jerseyHex, gradientMap });
  const furMat = createToonMaterial({ color: spec.colors.fur, gradientMap });
  materials.push(torsoMat, headMat, skirtMat, vertexToonMat, sleeveMat, furMat);

  const group = new THREE.Group();
  group.name = 'Character_Lan';

  const rigRoot = new THREE.Group();
  rigRoot.name = RIG_BONE_NAMES.root;
  rigRoot.rotation.y = facing === 1 ? 0 : Math.PI;
  group.add(rigRoot);

  const pelvisPivot = new THREE.Group();
  pelvisPivot.name = RIG_BONE_NAMES.pelvis;
  pelvisPivot.position.set(0, dims.hipHeightM, 0);
  rigRoot.add(pelvisPivot);

  // 1. Pleated white skirt with jersey-colored hem trim (top tucked inside shirt bottom) + round cream tail
  const { pelvis: pDim, torso: tDim, head: hDim, ears: eDim, arms: aDim, legs: lDim, shoes: sDim } =
    LAN_MODEL_DIM;
  const skirtGeom = new THREE.CylinderGeometry(
    pDim.skirtTopRadiusM,
    pDim.skirtBottomRadiusM,
    pDim.skirtHeightM,
    pDim.skirtSegs,
  );
  geometries.push(skirtGeom);
  const skirtMesh = new THREE.Mesh(skirtGeom, skirtMat);
  skirtMesh.name = 'LanSkirt';
  skirtMesh.position.set(0, pDim.skirtOffsetYM, 0);
  skirtMesh.castShadow = false;
  pelvisPivot.add(skirtMesh);

  const tailGeom = new THREE.SphereGeometry(pDim.tailRadiusM, pDim.tailWidthSegs, pDim.tailHeightSegs);
  geometries.push(tailGeom);
  const tailMesh = new THREE.Mesh(tailGeom, furMat);
  tailMesh.name = 'LanTail';
  tailMesh.position.set(pDim.tailOffsetXM, pDim.tailOffsetYM, 0);
  tailMesh.castShadow = false;
  pelvisPivot.add(tailMesh);

  // 3. Torso
  const torsoPivot = new THREE.Group();
  torsoPivot.name = RIG_BONE_NAMES.torso;
  pelvisPivot.add(torsoPivot);

  const torsoGeom = new THREE.CylinderGeometry(
    tDim.topRadiusM,
    tDim.bottomRadiusM,
    tDim.heightM,
    tDim.segs,
  );
  geometries.push(torsoGeom);
  const torsoMesh = new THREE.Mesh(torsoGeom, torsoMat);
  torsoMesh.name = 'LanTorso';
  torsoMesh.position.set(0, tDim.offsetYM, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoPivot.add(torsoMesh);

  // 4. Head + long ears (ear_L carries the matching jersey-colored bow; top reaches y = 1.65 m)
  const headPivot = new THREE.Group();
  headPivot.name = RIG_BONE_NAMES.head;
  headPivot.position.set(0, dims.torsoLengthM, 0);
  torsoPivot.add(headPivot);

  const headGeom = new THREE.SphereGeometry(hDim.radiusM, hDim.widthSegs, hDim.heightSegs);
  headGeom.scale(hDim.scaleX, hDim.scaleY, hDim.scaleZ);
  geometries.push(headGeom);
  const headMesh = new THREE.Mesh(headGeom, headMat);
  headMesh.name = 'LanHead';
  headMesh.position.set(0, hDim.offsetYM, 0);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  const earLeftGeom = buildRabbitEarGeometry(spec.colors.fur, spec.colors.earInner, jerseyHex);
  const earRightGeom = buildRabbitEarGeometry(spec.colors.fur, spec.colors.earInner, null);
  geometries.push(earLeftGeom, earRightGeom);

  const earL = new THREE.Group();
  earL.name = RIG_BONE_NAMES.earL;
  earL.position.set(0, eDim.pivotOffsetYM, -eDim.pivotOffsetZM);
  const earLMesh = new THREE.Mesh(earLeftGeom, vertexToonMat);
  earLMesh.name = 'LanEarLeft';
  earLMesh.castShadow = false;
  earL.add(earLMesh);
  headPivot.add(earL);

  const earR = new THREE.Group();
  earR.name = RIG_BONE_NAMES.earR;
  earR.position.set(0, eDim.pivotOffsetYM, eDim.pivotOffsetZM);
  const earRMesh = new THREE.Mesh(earRightGeom, vertexToonMat);
  earRMesh.name = 'LanEarRight';
  earRMesh.castShadow = false;
  earR.add(earRMesh);
  headPivot.add(earR);

  // 5. Arms (short sleeve + cream forearm + white wristband + paw)
  const upperArmGeom = new THREE.CapsuleGeometry(
    aDim.upperRadiusM,
    Math.max(aDim.minCapsuleLenM, dims.upperArmLengthM - aDim.upperCapTrimM),
    aDim.capSegs,
    aDim.radialSegs,
  );
  const forearmCapGeom = new THREE.CapsuleGeometry(
    aDim.forearmRadiusM,
    Math.max(aDim.minCapsuleLenM, dims.forearmLengthM - aDim.forearmCapTrimM),
    aDim.capSegs,
    aDim.radialSegs,
  );
  forearmCapGeom.translate(0, -dims.forearmLengthM * 0.5, 0);
  const wristbandGeom = new THREE.CylinderGeometry(
    aDim.wristbandRadiusM,
    aDim.wristbandRadiusM,
    aDim.wristbandHeightM,
    aDim.wristbandSegs,
  );
  wristbandGeom.translate(0, -dims.forearmLengthM * aDim.wristbandOffsetRatio, 0);
  const pawGeom = new THREE.SphereGeometry(aDim.pawRadiusM, aDim.pawWidthSegs, aDim.pawHeightSegs);
  pawGeom.translate(0, -dims.forearmLengthM, 0);
  const forearmMergedGeom = mergeColoredGeometries([
    { geometry: forearmCapGeom, colorHex: spec.colors.fur },
    { geometry: wristbandGeom, colorHex: '#FFFFFF' },
    { geometry: pawGeom, colorHex: spec.colors.fur },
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

  // 6. Legs + white shoes with jersey-colored sole rim (sole bottom at y = 0.00 m)
  const thighGeom = new THREE.CapsuleGeometry(
    lDim.thighRadiusM,
    Math.max(lDim.minCapsuleLenM, dims.thighLengthM - lDim.thighCapTrimM),
    lDim.capSegs,
    lDim.radialSegs,
  );
  const shinGeom = new THREE.CapsuleGeometry(
    lDim.shinRadiusM,
    Math.max(lDim.minCapsuleLenM, dims.shinLengthM - lDim.shinCapTrimM),
    lDim.capSegs,
    lDim.radialSegs,
  );

  const shoeUpperGeom = new THREE.CapsuleGeometry(
    sDim.upperRadiusM,
    sDim.upperLenM,
    sDim.upperCapSegs,
    sDim.upperRadialSegs,
  );
  shoeUpperGeom.rotateZ(Math.PI / 2);
  shoeUpperGeom.scale(1.0, 1.0, sDim.upperScaleZ);
  shoeUpperGeom.translate(sDim.upperOffsetXM, sDim.upperOffsetYM, 0);
  const shoeSoleGeom = new THREE.CylinderGeometry(
    sDim.soleTopRadiusM,
    sDim.soleBottomRadiusM,
    sDim.soleHeightM,
    sDim.soleSegs,
  );
  shoeSoleGeom.scale(sDim.soleScaleX, 1.0, 1.0);
  shoeSoleGeom.translate(sDim.soleOffsetXM, sDim.soleOffsetYM, 0);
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

    const thighMesh = new THREE.Mesh(thighGeom, furMat);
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
    character: 'lan',
    jerseyIndex,
    group,
    applyPose,
    dispose,
  };
}
