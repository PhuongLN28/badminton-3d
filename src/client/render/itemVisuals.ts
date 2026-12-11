import * as THREE from 'three';
import {
  COURT_HALF_WIDTH_DOUBLES,
  COURT_SURFACE_Y,
  GIFT_BOX_BASE_COLOR,
  GIFT_BOX_BOB_AMP_M,
  GIFT_BOX_EXPIRE_BLINK_S,
  GIFT_BOX_RIBBON_COLOR,
  GIFT_BOX_SIZE_M,
  GIFT_BOX_SPIN_RAD_S,
  GIFT_PICKUP_RADIUS_M,
  ITEM_COLOR_FIREBALL,
  ITEM_COLOR_MAGNET,
  ITEM_COLOR_NET_SHIELD,
  ITEM_COLOR_SLOWMO,
  ITEM_MAGNET_RING_OPACITY,
  ITEM_MAGNET_RING_RADIUS_M,
  ITEM_MAGNET_RING_TUBE_M,
  ITEM_NET_SHIELD_VEIL_OFFSET_X_M,
  ITEM_NET_SHIELD_VEIL_OPACITY,
  NET_DEPTH,
  NET_HEIGHT_CENTER,
} from '@shared/config';
import type { GiftBoxSnapshot, ItemId } from '@shared/types';
import { mergeColoredGeometries } from './characters/geomUtil';
import { createToonMaterial, createTwoToneGradientMap } from './characters/toonMaterial';

const ITEM_COLOR_HEX: Readonly<Record<ItemId, number>> = {
  fireball: ITEM_COLOR_FIREBALL,
  slowmo: ITEM_COLOR_SLOWMO,
  net_shield: ITEM_COLOR_NET_SHIELD,
  magnet: ITEM_COLOR_MAGNET,
};

const ALL_ITEMS: readonly ItemId[] = ['fireball', 'slowmo', 'net_shield', 'magnet'];

/** Read-only per-frame input consumed by `ItemVisualsHandle.update()`. */
export interface ItemVisualsInput {
  readonly box: Readonly<Pick<GiftBoxSnapshot, 'x' | 'y' | 'z' | 'item' | 'state' | 'ttlTicks'>> | null;
  readonly netShield: readonly [boolean, boolean];
  readonly magnet: readonly [boolean, boolean];
  readonly stepDtS: number;
  readonly renderDtS: number;
  readonly getP1RacketPose?: (outPos: THREE.Vector3, outQuat: THREE.Quaternion) => boolean;
  readonly getP2RacketPose?: (outPos: THREE.Vector3, outQuat: THREE.Quaternion) => boolean;
}

/** Managed 3D visuals for Fun-mode gift boxes, Khiên Lưới net veil, and Nam Châm Vợt rings (max 4 WebGL calls). */
export interface ItemVisualsHandle {
  readonly group: THREE.Group;
  update(input: Readonly<ItemVisualsInput>): void;
  reset(): void;
  dispose(): void;
}

function buildGiftBoxGeometry(itemColorHex: number): THREE.BufferGeometry {
  const s = GIFT_BOX_SIZE_M;
  const ribbonThick = s * 1.05;
  const ribbonWidth = s * 0.24;
  const baseCube = new THREE.BoxGeometry(s, s, s);
  const bandX = new THREE.BoxGeometry(ribbonThick, s * 1.03, ribbonWidth);
  const bandZ = new THREE.BoxGeometry(ribbonWidth, s * 1.03, ribbonThick);
  const bow = new THREE.OctahedronGeometry(s * 0.22, 0);
  bow.translate(0, s * 0.62, 0);

  return mergeColoredGeometries([
    { geometry: baseCube, colorHex: GIFT_BOX_BASE_COLOR },
    { geometry: bandX, colorHex: itemColorHex },
    { geometry: bandZ, colorHex: GIFT_BOX_RIBBON_COLOR },
    { geometry: bow, colorHex: itemColorHex },
  ]);
}

/**
 * Create pre-allocated Three.js Fun-mode item visuals (`castShadow = false`, max 4 draw calls total).
 */
export function createItemVisuals(): ItemVisualsHandle {
  const group = new THREE.Group();
  group.name = 'FunItemVisuals';

  const gradientMap = createTwoToneGradientMap();
  const boxGeoms: Record<ItemId, THREE.BufferGeometry> = {
    fireball: buildGiftBoxGeometry(ITEM_COLOR_FIREBALL),
    slowmo: buildGiftBoxGeometry(ITEM_COLOR_SLOWMO),
    net_shield: buildGiftBoxGeometry(ITEM_COLOR_NET_SHIELD),
    magnet: buildGiftBoxGeometry(ITEM_COLOR_MAGNET),
  };
  const boxMat = createToonMaterial({
    color: 0xffffff,
    gradientMap,
    vertexColors: true,
  });
  const boxMesh = new THREE.Mesh(boxGeoms.fireball, boxMat);
  boxMesh.name = 'GiftBoxMesh';
  boxMesh.castShadow = false;
  boxMesh.receiveShadow = false;
  boxMesh.visible = false;

  const floorRingGeom = new THREE.RingGeometry(
    Math.max(0.05, GIFT_PICKUP_RADIUS_M - 0.06),
    GIFT_PICKUP_RADIUS_M,
    28,
  );
  floorRingGeom.rotateX(-Math.PI / 2);
  const floorRingMat = new THREE.MeshBasicMaterial({
    color: ITEM_COLOR_FIREBALL,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const floorRingMesh = new THREE.Mesh(floorRingGeom, floorRingMat);
  floorRingMesh.name = 'GiftPickupRing';
  floorRingMesh.castShadow = false;
  floorRingMesh.receiveShadow = false;
  floorRingMesh.visible = false;

  const netShieldGeom = new THREE.PlaneGeometry(COURT_HALF_WIDTH_DOUBLES * 2, NET_DEPTH);
  netShieldGeom.rotateY(Math.PI / 2);
  const netShieldMat = new THREE.MeshBasicMaterial({
    color: ITEM_COLOR_NET_SHIELD,
    transparent: true,
    opacity: ITEM_NET_SHIELD_VEIL_OPACITY,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const netShieldMesh = new THREE.Mesh(netShieldGeom, netShieldMat);
  netShieldMesh.name = 'NetShieldVeil';
  netShieldMesh.position.set(0, NET_HEIGHT_CENTER - NET_DEPTH * 0.5, 0);
  netShieldMesh.castShadow = false;
  netShieldMesh.visible = false;

  const magnetGeom = new THREE.TorusGeometry(
    ITEM_MAGNET_RING_RADIUS_M,
    ITEM_MAGNET_RING_TUBE_M,
    8,
    24,
  );
  const magnetMat = new THREE.MeshBasicMaterial({
    color: ITEM_COLOR_MAGNET,
    transparent: true,
    opacity: ITEM_MAGNET_RING_OPACITY,
    depthWrite: false,
  });
  const magnetMesh = new THREE.InstancedMesh(magnetGeom, magnetMat, 2);
  magnetMesh.name = 'MagnetRacketRings';
  magnetMesh.frustumCulled = false;
  magnetMesh.castShadow = false;
  magnetMesh.count = 0;
  magnetMesh.visible = false;

  group.add(boxMesh, floorRingMesh, netShieldMesh, magnetMesh);

  let animTimeS = 0;
  let activeBoxItem: ItemId = 'fireball';
  const dummy = new THREE.Object3D();
  const posePos = new THREE.Vector3();
  const poseQuat = new THREE.Quaternion();
  const spinQuat = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);

  const update = (input: Readonly<ItemVisualsInput>): void => {
    const dt = Number.isFinite(input.renderDtS) && input.renderDtS > 0 ? input.renderDtS : 0;
    animTimeS += dt;

    // 1. Gift box & pickup-radius floor ring
    const box = input.box;
    if (box === null) {
      boxMesh.visible = false;
      floorRingMesh.visible = false;
    } else {
      if (box.item !== activeBoxItem) {
        activeBoxItem = box.item;
        boxMesh.geometry = boxGeoms[activeBoxItem];
        floorRingMat.color.setHex(ITEM_COLOR_HEX[activeBoxItem]);
      }
      const blinkTicks = Math.max(1, Math.round(GIFT_BOX_EXPIRE_BLINK_S / (input.stepDtS || 1 / 120)));
      const blinking = box.state === 'grounded' && box.ttlTicks <= blinkTicks;
      const blinkVisible = !blinking || Math.floor(animTimeS * 10) % 2 === 0;
      boxMesh.visible = blinkVisible;
      const bobY =
        box.state === 'grounded' ? GIFT_BOX_BOB_AMP_M * (0.5 + 0.5 * Math.sin(animTimeS * 4.2)) : 0;
      boxMesh.position.set(box.x, box.y + GIFT_BOX_SIZE_M * 0.5 + bobY, box.z);
      boxMesh.rotation.y = animTimeS * GIFT_BOX_SPIN_RAD_S;

      floorRingMesh.visible = true;
      floorRingMesh.position.set(box.x, COURT_SURFACE_Y + 0.015, box.z);
      floorRingMat.opacity = box.state === 'falling' ? 0.36 + 0.16 * Math.sin(animTimeS * 6) : 0.78;
    }

    // 2. Khiên Lưới net veil
    const s0 = input.netShield[0];
    const s1 = input.netShield[1];
    if (s0 || s1) {
      netShieldMesh.visible = true;
      netShieldMesh.position.x =
        s0 && s1 ? 0 : s0 ? -ITEM_NET_SHIELD_VEIL_OFFSET_X_M : ITEM_NET_SHIELD_VEIL_OFFSET_X_M;
      netShieldMat.opacity = ITEM_NET_SHIELD_VEIL_OPACITY + 0.06 * Math.sin(animTimeS * 4.5);
    } else {
      netShieldMesh.visible = false;
    }

    // 3. Nam Châm Vợt racket rings (InstancedMesh capacity 2)
    let magnetCount = 0;
    spinQuat.setFromAxisAngle(zAxis, animTimeS * 3.5);
    if (input.magnet[0] && input.getP1RacketPose?.(posePos, poseQuat)) {
      dummy.position.copy(posePos);
      dummy.quaternion.copy(poseQuat).multiply(spinQuat);
      dummy.scale.setScalar(1 + 0.08 * Math.sin(animTimeS * 6));
      dummy.updateMatrix();
      magnetMesh.setMatrixAt(magnetCount, dummy.matrix);
      magnetCount += 1;
    }
    if (input.magnet[1] && input.getP2RacketPose?.(posePos, poseQuat)) {
      dummy.position.copy(posePos);
      dummy.quaternion.copy(poseQuat).multiply(spinQuat);
      dummy.scale.setScalar(1 + 0.08 * Math.sin(animTimeS * 6));
      dummy.updateMatrix();
      magnetMesh.setMatrixAt(magnetCount, dummy.matrix);
      magnetCount += 1;
    }
    magnetMesh.count = magnetCount;
    magnetMesh.visible = magnetCount > 0;
    if (magnetCount > 0) {
      magnetMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const reset = (): void => {
    animTimeS = 0;
    boxMesh.visible = false;
    floorRingMesh.visible = false;
    netShieldMesh.visible = false;
    magnetMesh.count = 0;
    magnetMesh.visible = false;
  };

  const dispose = (): void => {
    group.removeFromParent();
    for (const id of ALL_ITEMS) {
      boxGeoms[id].dispose();
    }
    boxMat.dispose();
    gradientMap.dispose();
    floorRingGeom.dispose();
    floorRingMat.dispose();
    netShieldGeom.dispose();
    netShieldMat.dispose();
    magnetGeom.dispose();
    magnetMat.dispose();
    magnetMesh.dispose();
  };

  return { group, update, reset, dispose };
}
