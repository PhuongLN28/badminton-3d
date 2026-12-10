import * as THREE from 'three';
import type { Equipment } from '@shared/types';
import { getCharacterSpec, getJerseyHex } from '@shared/characters';
import { mergeColoredGeometries } from './geomUtil';
import { MINH_MODEL_DIM } from './modelDimensions';
import {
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
  RIG_DIMENSIONS_MINH,
  createRacketAssembly,
  resolveRigEquipmentAppearance,
  type CharacterRigHandle,
} from './rigTypes';
import { createToonMaterial } from './toonMaterial';

/**
 * Create the 3D plush bear character rig for Minh (1.75 m tall, jersey 07, ≤ 20 meshes),
 * matching GAME_SPEC §15.14 and the stick-figure bone hierarchy (`P9-U02`, `P9-U06`).
 *
 * @param facing `+1` toward +X (P1), `-1` toward -X (P2).
 * @param jerseyIndex Jersey color index in `0..3` (0 = default `#257DE0`).
 * @param equipment Optional Phase 10 equipment loadout affecting racket, shoes, and headband.
 */
export function createBearRig(
  facing: 1 | -1,
  jerseyIndex = 0,
  equipment?: Readonly<Equipment>,
): CharacterRigHandle {
  const spec = getCharacterSpec('minh');
  const jerseyHex = getJerseyHex('minh', jerseyIndex);
  const equipLook = resolveRigEquipmentAppearance(spec, jerseyHex, equipment);
  const dims = RIG_DIMENSIONS_MINH;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const { gradientMap, torsoMat, headMat, vertexToonMat, sleeveMat, furMat } =
    createPlushBaseMaterials(spec, jerseyHex, materials, textures);
  const shortsMat = createToonMaterial({ color: spec.colors.bottom, gradientMap });
  materials.push(shortsMat);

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
  const { pelvis: pDim, torso: tDim, head: hDim, ears: eDim, arms: aDim, legs: lDim, shoes: sDim } =
    MINH_MODEL_DIM;
  const shortsWaistGeom = new THREE.CylinderGeometry(
    pDim.shortsTopRadiusM,
    pDim.shortsBottomRadiusM,
    pDim.shortsHeightM,
    pDim.shortsSegs,
  );
  shortsWaistGeom.translate(0, pDim.shortsOffsetYM, 0);
  const tailGeom = new THREE.SphereGeometry(pDim.tailRadiusM, pDim.tailWidthSegs, pDim.tailHeightSegs);
  tailGeom.translate(pDim.tailOffsetXM, pDim.tailOffsetYM, 0);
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

  const torsoGeom = new THREE.CylinderGeometry(
    tDim.topRadiusM,
    tDim.bottomRadiusM,
    tDim.heightM,
    tDim.segs,
  );
  geometries.push(torsoGeom);
  const torsoMesh = new THREE.Mesh(torsoGeom, torsoMat);
  torsoMesh.name = 'MinhTorso';
  torsoMesh.position.set(0, tDim.offsetYM, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoPivot.add(torsoMesh);

  // 3. Head + muzzle + headband + ears (top of ears reaches y = 1.75 m)
  const headPivot = new THREE.Group();
  headPivot.name = RIG_BONE_NAMES.head;
  headPivot.position.set(0, dims.torsoLengthM, 0);
  torsoPivot.add(headPivot);

  const headGeom = new THREE.SphereGeometry(hDim.radiusM, hDim.widthSegs, hDim.heightSegs);
  headGeom.scale(hDim.scaleX, hDim.scaleY, hDim.scaleZ);
  geometries.push(headGeom);
  const headMesh = new THREE.Mesh(headGeom, headMat);
  headMesh.name = 'MinhHead';
  headMesh.position.set(0, hDim.offsetYM, 0);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  const muzzleGeom = new THREE.SphereGeometry(
    hDim.muzzleRadiusM,
    hDim.muzzleWidthSegs,
    hDim.muzzleHeightSegs,
  );
  muzzleGeom.scale(hDim.muzzleScaleX, hDim.muzzleScaleY, hDim.muzzleScaleZ);
  muzzleGeom.translate(hDim.muzzleOffsetXM, hDim.muzzleOffsetYM, 0);
  const noseGeom = new THREE.SphereGeometry(hDim.noseRadiusM, hDim.noseWidthSegs, hDim.noseHeightSegs);
  noseGeom.scale(hDim.noseScaleX, hDim.noseScaleY, hDim.noseScaleZ);
  noseGeom.translate(hDim.noseOffsetXM, hDim.noseOffsetYM, 0);
  const headbandGeom = new THREE.TorusGeometry(
    hDim.headbandMajorRadiusM,
    hDim.headbandTubeRadiusM,
    hDim.headbandRadialSegs,
    hDim.headbandTubularSegs,
  );
  headbandGeom.rotateX(Math.PI / 2);
  headbandGeom.scale(hDim.headbandScaleX, hDim.headbandScaleY, hDim.headbandScaleZ);
  headbandGeom.rotateZ(hDim.headbandTiltZRad);
  headbandGeom.translate(0, hDim.headbandOffsetYM, 0);
  const headDetailsGeom = mergeColoredGeometries([
    { geometry: muzzleGeom, colorHex: spec.colors.muzzle },
    { geometry: noseGeom, colorHex: '#2A1D15' },
    { geometry: headbandGeom, colorHex: equipLook.headbandColorHex ?? jerseyHex },
  ]);
  geometries.push(headDetailsGeom);
  const headDetailsMesh = new THREE.Mesh(headDetailsGeom, vertexToonMat);
  headDetailsMesh.name = 'MinhHeadDetails';
  headDetailsMesh.castShadow = false;
  headPivot.add(headDetailsMesh);

  const earOuterGeom = new THREE.SphereGeometry(eDim.outerRadiusM, eDim.outerWidthSegs, eDim.outerHeightSegs);
  earOuterGeom.scale(eDim.outerScaleX, eDim.outerScaleY, eDim.outerScaleZ);
  earOuterGeom.translate(0, eDim.outerOffsetYM, 0);
  const earPadGeom = new THREE.SphereGeometry(eDim.padRadiusM, eDim.padWidthSegs, eDim.padHeightSegs);
  earPadGeom.scale(eDim.padScaleX, eDim.padScaleY, eDim.padScaleZ);
  earPadGeom.translate(eDim.padOffsetXM, eDim.padOffsetYM, 0);
  const earGeom = mergeColoredGeometries([
    { geometry: earOuterGeom, colorHex: spec.colors.fur },
    { geometry: earPadGeom, colorHex: spec.colors.earInner },
  ]);
  geometries.push(earGeom);

  const earL = buildPlushEar({
    headPivot,
    boneName: RIG_BONE_NAMES.earL,
    meshName: 'MinhEarLeft',
    geometry: earGeom,
    material: vertexToonMat,
    offsetYM: eDim.pivotOffsetYM,
    offsetZM: -eDim.pivotOffsetZM,
  });
  const earR = buildPlushEar({
    headPivot,
    boneName: RIG_BONE_NAMES.earR,
    meshName: 'MinhEarRight',
    geometry: earGeom,
    material: vertexToonMat,
    offsetYM: eDim.pivotOffsetYM,
    offsetZM: eDim.pivotOffsetZM,
  });

  // 4. Arms (short chibi sleeves + fur forearm + pale paw)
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
  const pawGeom = new THREE.SphereGeometry(aDim.pawRadiusM, aDim.pawWidthSegs, aDim.pawHeightSegs);
  pawGeom.translate(0, -dims.forearmLengthM, 0);
  const forearmMergedGeom = mergeColoredGeometries([
    { geometry: forearmCapGeom, colorHex: spec.colors.fur },
    { geometry: pawGeom, colorHex: spec.colors.muzzle },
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

  // 5. Legs + plump shoes with sole rim (sole bottom at y = 0.00 m)
  const thighGeom = new THREE.CylinderGeometry(
    lDim.thighTopRadiusM,
    lDim.thighBottomRadiusM,
    dims.thighLengthM,
    lDim.thighSegs,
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
    thighMat: shortsMat,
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
    character: 'minh',
    jerseyIndex,
    group,
    applyPose,
    dispose: () => disposeRigResources(geometries, materials, textures),
  };
}
