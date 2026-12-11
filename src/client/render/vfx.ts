import * as THREE from 'three';
import {
  COURT_SURFACE_Y,
  ITEM_COLOR_FIREBALL,
  VFX_HIT_SPARK_COUNT,
  VFX_HIT_SPARK_DURATION_S,
  VFX_LAND_DUST_COUNT,
  VFX_LAND_DUST_DURATION_S,
  VFX_SMASH_STREAK_DURATION_S,
} from '@shared/config';
import type { ReadonlyVec3 } from '@shared/types';

/** Pre-allocated visual effects pool (hit sparks, smash streak, landing dust). Zero runtime allocations. */
export interface VfxSystem {
  readonly group: THREE.Group;
  spawnHitSparks(pos: ReadonlyVec3, isSmash: boolean, isPerfect: boolean): void;
  spawnFireEmber(pos: ReadonlyVec3): void;
  spawnSmashStreak(origin: ReadonlyVec3, vel: ReadonlyVec3): void;
  spawnLandingDust(x: number, z: number): void;
  update(dtS: number): void;
  clear(): void;
  dispose(): void;
}

const SPARK_POOL_SIZE = VFX_HIT_SPARK_COUNT * 3;
const DUST_POOL_SIZE = VFX_LAND_DUST_COUNT * 2;
const SPARK_GRAVITY = 6.0;
const STREAK_LENGTH_M = 1.6;

interface ParticleSlot {
  active: boolean;
  ageS: number;
  durationS: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
}

function createSlot(): ParticleSlot {
  return {
    active: false,
    ageS: 0,
    durationS: 0.15,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    baseScale: 1,
  };
}

/**
 * Create pre-allocated Three.js VFX pools using `InstancedMesh` for sparks and dust plus one
 * reusable streak mesh for SMASH hits, per GAME_SPEC §10.6.
 */
export function createVfxSystem(): VfxSystem {
  const group = new THREE.Group();
  group.name = 'MatchVfxGroup';

  // Hit sparks
  const sparkGeom = new THREE.OctahedronGeometry(0.045, 0);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparkMesh = new THREE.InstancedMesh(sparkGeom, sparkMat, SPARK_POOL_SIZE);
  sparkMesh.name = 'HitSparks';
  sparkMesh.frustumCulled = false;
  sparkMesh.count = 0;
  sparkMesh.visible = false;
  group.add(sparkMesh);

  // Landing dust
  const dustGeom = new THREE.SphereGeometry(0.065, 8, 6);
  const dustMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const dustMesh = new THREE.InstancedMesh(dustGeom, dustMat, DUST_POOL_SIZE);
  dustMesh.name = 'LandingDust';
  dustMesh.frustumCulled = false;
  dustMesh.count = 0;
  dustMesh.visible = false;
  group.add(dustMesh);

  // Smash streak
  const streakGeom = new THREE.BoxGeometry(STREAK_LENGTH_M, 0.036, 0.036);
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const streakMesh = new THREE.Mesh(streakGeom, streakMat);
  streakMesh.name = 'SmashStreak';
  streakMesh.visible = false;
  group.add(streakMesh);

  const sparks: ParticleSlot[] = Array.from({ length: SPARK_POOL_SIZE }, createSlot);
  const dusts: ParticleSlot[] = Array.from({ length: DUST_POOL_SIZE }, createSlot);
  let sparkCursor = 0;
  let dustCursor = 0;
  let streakRemainingS = 0;

  const dummyObj = new THREE.Object3D();
  const dirVec = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);

  const spawnHitSparks = (pos: ReadonlyVec3, isSmash: boolean, isPerfect: boolean): void => {
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) {
      return;
    }
    const speedBase = isSmash ? 4.4 : isPerfect ? 3.4 : 2.5;
    const scaleBase = isSmash ? 1.45 : isPerfect ? 1.2 : 0.9;
    sparkMat.color.setHex(isSmash ? 0xffffff : isPerfect ? 0xfbbf24 : 0xbae6fd);

    for (let i = 0; i < VFX_HIT_SPARK_COUNT; i += 1) {
      const slot = sparks[sparkCursor]!;
      sparkCursor = (sparkCursor + 1) % SPARK_POOL_SIZE;
      const angle = (i / VFX_HIT_SPARK_COUNT) * Math.PI * 2;
      const zSpread = ((i % 3) - 1) * 0.45;
      const speed = speedBase * (0.7 + ((i * 37) % 10) * 0.05);
      slot.active = true;
      slot.ageS = 0;
      slot.durationS = VFX_HIT_SPARK_DURATION_S;
      slot.x = pos.x;
      slot.y = pos.y;
      slot.z = pos.z;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = Math.sin(angle) * speed + 0.8;
      slot.vz = zSpread * speed;
      slot.baseScale = scaleBase;
    }
  };

  const spawnFireEmber = (pos: ReadonlyVec3): void => {
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) {
      return;
    }
    sparkMat.color.setHex(ITEM_COLOR_FIREBALL);
    for (let i = 0; i < 2; i += 1) {
      const slot = sparks[sparkCursor]!;
      sparkCursor = (sparkCursor + 1) % SPARK_POOL_SIZE;
      const sign = i === 0 ? 1 : -1;
      slot.active = true;
      slot.ageS = 0;
      slot.durationS = VFX_HIT_SPARK_DURATION_S * 1.4;
      slot.x = pos.x;
      slot.y = pos.y;
      slot.z = pos.z;
      slot.vx = sign * 0.35;
      slot.vy = 0.75 + i * 0.3;
      slot.vz = -sign * 0.35;
      slot.baseScale = 1.15;
    }
  };

  const spawnSmashStreak = (origin: ReadonlyVec3, vel: ReadonlyVec3): void => {
    if (
      !Number.isFinite(origin.x) ||
      !Number.isFinite(origin.y) ||
      !Number.isFinite(origin.z) ||
      !Number.isFinite(vel.x) ||
      !Number.isFinite(vel.y) ||
      !Number.isFinite(vel.z)
    ) {
      return;
    }
    dirVec.set(vel.x, vel.y, vel.z);
    if (dirVec.lengthSq() < 1e-6) {
      return;
    }
    dirVec.normalize();
    streakMesh.position.set(
      origin.x + dirVec.x * (STREAK_LENGTH_M * 0.45),
      origin.y + dirVec.y * (STREAK_LENGTH_M * 0.45),
      origin.z + dirVec.z * (STREAK_LENGTH_M * 0.45),
    );
    streakMesh.quaternion.setFromUnitVectors(xAxis, dirVec);
    streakMesh.scale.set(1, 1, 1);
    streakMat.opacity = 0.92;
    streakMesh.visible = true;
    streakRemainingS = VFX_SMASH_STREAK_DURATION_S;
  };

  const spawnLandingDust = (x: number, z: number): void => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      return;
    }
    for (let i = 0; i < VFX_LAND_DUST_COUNT; i += 1) {
      const slot = dusts[dustCursor]!;
      dustCursor = (dustCursor + 1) % DUST_POOL_SIZE;
      const angle = (i / VFX_LAND_DUST_COUNT) * Math.PI * 2;
      const speed = 1.1 + ((i * 23) % 7) * 0.16;
      slot.active = true;
      slot.ageS = 0;
      slot.durationS = VFX_LAND_DUST_DURATION_S;
      slot.x = x;
      slot.y = COURT_SURFACE_Y + 0.04;
      slot.z = z;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = 0.55 + (i % 3) * 0.2;
      slot.vz = Math.sin(angle) * speed * 0.7;
      slot.baseScale = 0.65 + (i % 2) * 0.25;
    }
  };

  const update = (dtS: number): void => {
    const dt = Number.isFinite(dtS) && dtS > 0 ? dtS : 0;

    let activeSparks = 0;
    for (let i = 0; i < SPARK_POOL_SIZE; i += 1) {
      const slot = sparks[i]!;
      if (!slot.active) {
        continue;
      }
      slot.ageS += dt;
      if (slot.ageS >= slot.durationS) {
        slot.active = false;
        continue;
      }
      slot.x += slot.vx * dt;
      slot.y += slot.vy * dt;
      slot.z += slot.vz * dt;
      slot.vy -= SPARK_GRAVITY * dt;
      const life = 1 - slot.ageS / slot.durationS;
      const sc = slot.baseScale * life;
      dummyObj.position.set(slot.x, slot.y, slot.z);
      dummyObj.scale.setScalar(sc);
      dummyObj.updateMatrix();
      sparkMesh.setMatrixAt(activeSparks, dummyObj.matrix);
      activeSparks += 1;
    }
    sparkMesh.count = activeSparks;
    sparkMesh.visible = activeSparks > 0;
    if (activeSparks > 0) {
      sparkMesh.instanceMatrix.needsUpdate = true;
    }

    let activeDust = 0;
    for (let i = 0; i < DUST_POOL_SIZE; i += 1) {
      const slot = dusts[i]!;
      if (!slot.active) {
        continue;
      }
      slot.ageS += dt;
      if (slot.ageS >= slot.durationS) {
        slot.active = false;
        continue;
      }
      slot.x += slot.vx * dt;
      slot.y += slot.vy * dt;
      slot.z += slot.vz * dt;
      slot.vx *= 0.94;
      slot.vz *= 0.94;
      const frac = slot.ageS / slot.durationS;
      const sc = slot.baseScale * (1 + frac * 0.9) * (1 - frac * 0.75);
      dummyObj.position.set(slot.x, slot.y, slot.z);
      dummyObj.scale.setScalar(Math.max(0.01, sc));
      dummyObj.updateMatrix();
      dustMesh.setMatrixAt(activeDust, dummyObj.matrix);
      activeDust += 1;
    }
    dustMesh.count = activeDust;
    dustMesh.visible = activeDust > 0;
    if (activeDust > 0) {
      dustMesh.instanceMatrix.needsUpdate = true;
    }

    if (streakRemainingS > 0) {
      streakRemainingS = Math.max(0, streakRemainingS - dt);
      const life = streakRemainingS / VFX_SMASH_STREAK_DURATION_S;
      streakMat.opacity = 0.92 * life;
      streakMesh.scale.set(1, Math.max(0.1, life), Math.max(0.1, life));
      if (streakRemainingS <= 0) {
        streakMesh.visible = false;
      }
    }
  };

  const clear = (): void => {
    for (const s of sparks) s.active = false;
    for (const d of dusts) d.active = false;
    sparkMesh.count = 0;
    sparkMesh.visible = false;
    dustMesh.count = 0;
    dustMesh.visible = false;
    streakRemainingS = 0;
    streakMesh.visible = false;
  };

  const dispose = (): void => {
    sparkGeom.dispose();
    sparkMat.dispose();
    dustGeom.dispose();
    dustMat.dispose();
    streakGeom.dispose();
    streakMat.dispose();
  };

  return {
    group,
    spawnHitSparks,
    spawnFireEmber,
    spawnSmashStreak,
    spawnLandingDust,
    update,
    clear,
    dispose,
  };
}
