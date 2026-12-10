import * as THREE from 'three';
import type { Equipment } from '@shared/types';
import { getCharacterSpec, getJerseyHex } from '@shared/characters';
import { mergeColoredGeometries, type ColoredGeometryPart } from './geomUtil';
import { LAN_MODEL_DIM } from './modelDimensions';
import {
  buildLanHeadbandGeometry,
  buildPlushArm,
  buildPlushEar,
  buildPlushLeg,
  buildPlushShoeGeometry,
  createPlushApplyPose,
  createPlushBaseMaterials,
  disposeRigResources,
} from './rigBuilders';
import {
  RIG_BONE_NAMES,
  RIG_DIMENSIONS_LAN,
  createRacketAssembly,
  resolveRigEquipmentAppearance,
  type CharacterRigHandle,
} from './rigTypes';
import { createSkirtTexture, createToonMaterial } from './toonMaterial';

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
 * @param equipment Optional Phase 10 equipment loadout affecting racket, shoes, and headband.
 */
export function createRabbitRig(
  facing: 1 | -1,
  jerseyIndex = 0,
  equipment?: Readonly<Equipment>,
): CharacterRigHandle {
  const spec = getCharacterSpec('lan');
  const jerseyHex = getJerseyHex('lan', jerseyIndex);
  const equipLook = resolveRigEquipmentAppearance(spec, jerseyHex, equipment);
  const dims = RIG_DIMENSIONS_LAN;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const { gradientMap, torsoMat, headMat, vertexToonMat, sleeveMat, furMat } =
    createPlushBaseMaterials(spec, jerseyHex, materials, textures);
  const skirtTex = createSkirtTexture(spec.colors.bottom, jerseyHex);
  if (skirtTex) textures.push(skirtTex);
  const skirtMat = createToonMaterial({
    color: skirtTex ? 0xffffff : spec.colors.bottom,
    gradientMap,
    map: skirtTex,
    side: THREE.DoubleSide,
  });
  materials.push(skirtMat);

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

  if (equipLook.headbandColorHex !== null) {
    const bandGeom = buildLanHeadbandGeometry(hDim.radiusM, hDim.scaleX, hDim.scaleZ, hDim.offsetYM);
    const bandMat = createToonMaterial({ color: equipLook.headbandColorHex, gradientMap });
    geometries.push(bandGeom);
    materials.push(bandMat);
    const bandMesh = new THREE.Mesh(bandGeom, bandMat);
    bandMesh.name = 'LanHeadband';
    bandMesh.castShadow = false;
    headPivot.add(bandMesh);
  }

  const earLeftGeom = buildRabbitEarGeometry(spec.colors.fur, spec.colors.earInner, jerseyHex);
  const earRightGeom = buildRabbitEarGeometry(spec.colors.fur, spec.colors.earInner, null);
  geometries.push(earLeftGeom, earRightGeom);

  const earL = buildPlushEar({
    headPivot,
    boneName: RIG_BONE_NAMES.earL,
    meshName: 'LanEarLeft',
    geometry: earLeftGeom,
    material: vertexToonMat,
    offsetYM: eDim.pivotOffsetYM,
    offsetZM: -eDim.pivotOffsetZM,
  });
  const earR = buildPlushEar({
    headPivot,
    boneName: RIG_BONE_NAMES.earR,
    meshName: 'LanEarRight',
    geometry: earRightGeom,
    material: vertexToonMat,
    offsetYM: eDim.pivotOffsetYM,
    offsetZM: eDim.pivotOffsetZM,
  });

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

  const armOpts = {
    torsoPivot,
    upperArmGeom,
    forearmGeom: forearmMergedGeom,
    sleeveMat,
    vertexToonMat,
    dims,
  };
  const leftArm = buildPlushArm({ ...armOpts, zOffset: -dims.shoulderOffsetZM, side: 'Left' });
  const rightArm = buildPlushArm({ ...armOpts, zOffset: dims.shoulderOffsetZM, side: 'Right' });

  const racketPivot = createRacketAssembly(
    equipLook.racketFrameHex,
    gradientMap,
    geometries,
    materials,
    textures,
    {
      headScale: equipLook.racketHeadScale,
      accentColorHex: equipLook.racketAccentHex,
    },
  );
  rightArm.handPivot.add(racketPivot);

  // 6. Legs + shoes with sole rim (sole bottom at y = 0.00 m)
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
  const shoeMergedGeom = buildPlushShoeGeometry(
    sDim,
    equipLook.shoeUpperHex,
    equipLook.shoeSoleHex,
    equipLook.soleHeightScale,
  );
  geometries.push(thighGeom, shinGeom, shoeMergedGeom);

  const legOpts = {
    pelvisPivot,
    thighGeom,
    shinGeom,
    shoeGeom: shoeMergedGeom,
    thighMat: furMat,
    furMat,
    vertexToonMat,
    dims,
  };
  const leftLeg = buildPlushLeg({ ...legOpts, zOffset: -dims.hipOffsetZM, side: 'Left' });
  const rightLeg = buildPlushLeg({ ...legOpts, zOffset: dims.hipOffsetZM, side: 'Right' });

  const applyPose = createPlushApplyPose({
    hipHeightM: dims.hipHeightM,
    pelvisPivot,
    torsoPivot,
    headPivot,
    earL,
    earR,
    leftArm,
    rightArm,
    racketPivot,
    leftLeg,
    rightLeg,
  });

  return {
    character: 'lan',
    jerseyIndex,
    group,
    applyPose,
    dispose: () => disposeRigResources(geometries, materials, textures),
  };
}
