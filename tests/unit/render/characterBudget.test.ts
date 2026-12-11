import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CHARACTER_MAX_MESHES,
  CHARACTER_MAX_TRIANGLES,
  OUTER_FLOOR_COLOR,
  OUTER_FLOOR_DEPTH,
  OUTER_FLOOR_WIDTH,
  SCENE_MAX_DRAW_CALLS,
  SCENE_MAX_TRIANGLES,
} from '@shared/config';
import { createBearRig } from '../../../src/client/render/characters/bear';
import { measureRigGeometryStats } from '../../../src/client/render/characters/geomUtil';
import { createRabbitRig } from '../../../src/client/render/characters/rabbit';
import { createCourtGroup } from '../../../src/client/render/court';
import { createDebugDraw } from '../../../src/client/render/debugDraw';
import { createItemVisuals } from '../../../src/client/render/itemVisuals';
import { createLandingIndicator } from '../../../src/client/render/landingIndicator';
import { createNetGroup } from '../../../src/client/render/net';
import { createShuttleMesh } from '../../../src/client/render/shuttleMesh';
import { createShuttleTrail } from '../../../src/client/render/trail';
import { createVfxSystem } from '../../../src/client/render/vfx';

describe('Ngân sách hình học nhân vật và cảnh trận đấu (GAME_SPEC §14, §15.23)', () => {
  it('P9-U06 Ngân sách hình học: mỗi nhân vật <= 12 000 tam giác & <= 20 mesh; cả cảnh < 80 draw call', () => {
    const minh = createBearRig(1, 0);
    const lan = createRabbitRig(-1, 0);
    const floorGeom = new THREE.PlaneGeometry(OUTER_FLOOR_WIDTH, OUTER_FLOOR_DEPTH);
    const floorMat = new THREE.MeshStandardMaterial({ color: OUTER_FLOOR_COLOR });
    const floorMesh = new THREE.Mesh(floorGeom, floorMat);
    const court = createCourtGroup(1);
    const net = createNetGroup(1);
    const shuttle = createShuttleMesh();
    const trail = createShuttleTrail();
    const vfx = createVfxSystem();
    const landingIndicator = createLandingIndicator();
    const debugDraw = createDebugDraw();

    try {
      const minhStats = measureRigGeometryStats(minh.group);
      const lanStats = measureRigGeometryStats(lan.group);

      console.log(
        `P9-U06 Minh: meshes=${minhStats.meshCount} tris=${minhStats.triangleCount} drawCalls=${minhStats.drawCalls} | ` +
          `Lan: meshes=${lanStats.meshCount} tris=${lanStats.triangleCount} drawCalls=${lanStats.drawCalls}`,
      );

      expect(minhStats.meshCount).toBeGreaterThan(5);
      expect(minhStats.meshCount).toBeLessThanOrEqual(CHARACTER_MAX_MESHES);
      expect(minhStats.triangleCount).toBeLessThanOrEqual(CHARACTER_MAX_TRIANGLES);

      expect(lanStats.meshCount).toBeGreaterThan(5);
      expect(lanStats.meshCount).toBeLessThanOrEqual(CHARACTER_MAX_MESHES);
      expect(lanStats.triangleCount).toBeLessThanOrEqual(CHARACTER_MAX_TRIANGLES);

      const scene = new THREE.Scene();
      shuttle.updateTransform({ x: -1, y: 2, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, true);
      landingIndicator.update('flying', 1.5, -2.0, { x: 4.0, z: 0.5 });
      trail.recordSample({ x: -2, y: 2, z: 0 }, 0);
      trail.recordSample({ x: -1, y: 2.1, z: 0 }, 0.05);
      vfx.spawnHitSparks({ x: 0, y: 2, z: 0 }, true, true);
      vfx.spawnSmashStreak({ x: 0, y: 2, z: 0 }, { x: 10, y: -5, z: 0 });
      vfx.spawnLandingDust(4, 0);
      vfx.update(0.016);

      scene.add(
        floorMesh,
        court.group,
        net.group,
        minh.group,
        lan.group,
        shuttle.group,
        shuttle.shadowMesh,
        trail.line,
        vfx.group,
        landingIndicator.group,
        debugDraw.group,
      );

      const sceneStats = measureRigGeometryStats(scene);
      console.log(
        `P9-U06 Full Scene: meshes=${sceneStats.meshCount} tris=${sceneStats.triangleCount} drawCalls=${sceneStats.drawCalls} shadowPass=${sceneStats.shadowPassCalls}`,
      );

      // Real WebGLRenderer.info.render.calls includes the shadow-map pass when shadows are on,
      // so the budget (GAME_SPEC §14) is checked against main pass + shadow pass, debug group included.
      expect(sceneStats.drawCalls + sceneStats.shadowPassCalls).toBeLessThan(SCENE_MAX_DRAW_CALLS);
      expect(sceneStats.drawCalls).toBeLessThan(SCENE_MAX_DRAW_CALLS);
      expect(sceneStats.triangleCount).toBeLessThan(SCENE_MAX_TRIANGLES);
    } finally {
      debugDraw.dispose();
      landingIndicator.dispose();
      vfx.dispose();
      trail.dispose();
      shuttle.dispose();
      net.dispose();
      court.dispose();
      floorGeom.dispose();
      floorMat.dispose();
      lan.dispose();
      minh.dispose();
    }
  });

  it('Ngân sách hình học khi mang đủ trang bị (Minh + Lan + Cầu Nhựa Vàng) và 2x Lan đeo băng đầu vẫn < 80 draw call', () => {
    const fullMinhEq = {
      racket: 'thunder' as const,
      shoe: 'jump_shoes' as const,
      headband: 'endurance_band' as const,
    };
    const fullLanEq = {
      racket: 'feather_light' as const,
      shoe: 'speed_shoes' as const,
      headband: 'endurance_band' as const,
    };
    const minh = createBearRig(1, 0, fullMinhEq);
    const lan1 = createRabbitRig(-1, 0, fullLanEq);
    const lan2 = createRabbitRig(1, 1, fullLanEq);
    const floorGeom = new THREE.PlaneGeometry(OUTER_FLOOR_WIDTH, OUTER_FLOOR_DEPTH);
    const floorMat = new THREE.MeshStandardMaterial({ color: OUTER_FLOOR_COLOR });
    const floorMesh = new THREE.Mesh(floorGeom, floorMat);
    const court = createCourtGroup(1);
    const net = createNetGroup(1);
    const shuttle = createShuttleMesh();
    shuttle.setShuttleType('plastic');
    const trail = createShuttleTrail();
    const vfx = createVfxSystem();
    const landingIndicator = createLandingIndicator();
    const debugDraw = createDebugDraw();

    try {
      const minhStats = measureRigGeometryStats(minh.group);
      const lanStats = measureRigGeometryStats(lan1.group);
      expect(minhStats.meshCount).toBeLessThanOrEqual(CHARACTER_MAX_MESHES);
      expect(minhStats.triangleCount).toBeLessThanOrEqual(CHARACTER_MAX_TRIANGLES);
      expect(lanStats.meshCount).toBeLessThanOrEqual(CHARACTER_MAX_MESHES);
      expect(lanStats.triangleCount).toBeLessThanOrEqual(CHARACTER_MAX_TRIANGLES);

      const scene = new THREE.Scene();
      shuttle.updateTransform({ x: -1, y: 2, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, true);
      landingIndicator.update('flying', 1.5, -2.0, { x: 4.0, z: 0.5 });
      scene.add(
        floorMesh,
        court.group,
        net.group,
        lan2.group,
        lan1.group,
        shuttle.group,
        shuttle.shadowMesh,
        trail.line,
        vfx.group,
        landingIndicator.group,
        debugDraw.group,
      );
      const worstStats = measureRigGeometryStats(scene);
      console.log(
        `P10 Equipped Budget (2x Lan w/ headband + plastic): meshes=${worstStats.meshCount} tris=${worstStats.triangleCount} drawCalls=${worstStats.drawCalls} shadowPass=${worstStats.shadowPassCalls}`,
      );
      expect(worstStats.drawCalls + worstStats.shadowPassCalls).toBeLessThan(SCENE_MAX_DRAW_CALLS);
      expect(worstStats.triangleCount).toBeLessThan(SCENE_MAX_TRIANGLES);
    } finally {
      debugDraw.dispose();
      landingIndicator.dispose();
      vfx.dispose();
      trail.dispose();
      shuttle.dispose();
      net.dispose();
      court.dispose();
      floorGeom.dispose();
      floorMat.dispose();
      lan2.dispose();
      lan1.dispose();
      minh.dispose();
    }
  });

  it('Ngân sách hình học Chế độ Vui (đầy đủ trang bị + hộp quà + khiên lưới + 2x nam châm vợt) vẫn < 80 draw call', () => {
    const fullLanEq = {
      racket: 'feather_light' as const,
      shoe: 'speed_shoes' as const,
      headband: 'endurance_band' as const,
    };
    const lan1 = createRabbitRig(1, 0, fullLanEq);
    const lan2 = createRabbitRig(-1, 1, fullLanEq);
    const floorGeom = new THREE.PlaneGeometry(OUTER_FLOOR_WIDTH, OUTER_FLOOR_DEPTH);
    const floorMat = new THREE.MeshStandardMaterial({ color: OUTER_FLOOR_COLOR });
    const floorMesh = new THREE.Mesh(floorGeom, floorMat);
    const court = createCourtGroup(1);
    const net = createNetGroup(1);
    const shuttle = createShuttleMesh();
    shuttle.setShuttleType('plastic');
    const trail = createShuttleTrail();
    const vfx = createVfxSystem();
    const landingIndicator = createLandingIndicator();
    const itemVisuals = createItemVisuals();

    try {
      const scene = new THREE.Scene();
      shuttle.updateTransform({ x: -1, y: 2, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, true);
      landingIndicator.update('flying', 1.5, -2.0, { x: 4.0, z: 0.5 });
      trail.setFireballHighlight(true);
      trail.recordSample({ x: -2, y: 2, z: 0 }, 0);
      trail.recordSample({ x: -1, y: 2.1, z: 0 }, 0.05);
      vfx.spawnFireEmber({ x: -1, y: 2.1, z: 0 });
      vfx.spawnLandingDust(3.2, 0.4);
      vfx.spawnSmashStreak({ x: -1, y: 2.1, z: 0 }, { x: 1, y: -0.25, z: 0 });
      vfx.update(0.016);
      itemVisuals.update({
        box: { x: -3.0, y: 0, z: 0.8, item: 'fireball', state: 'grounded', ttlTicks: 600 },
        netShield: [true, false],
        magnet: [true, true],
        stepDtS: 1 / 120,
        renderDtS: 0.016,
        getP1RacketPose: (p, q) => {
          p.set(-3, 1.2, 0.3);
          q.identity();
          return true;
        },
        getP2RacketPose: (p, q) => {
          p.set(3, 1.2, -0.3);
          q.identity();
          return true;
        },
      });

      scene.add(
        floorMesh,
        court.group,
        net.group,
        lan1.group,
        lan2.group,
        shuttle.group,
        shuttle.shadowMesh,
        trail.line,
        vfx.group,
        landingIndicator.group,
        itemVisuals.group,
      );

      const funStats = measureRigGeometryStats(scene);
      console.log(
        `P11 Fun Mode Budget (2x Lan equipped + items): meshes=${funStats.meshCount} tris=${funStats.triangleCount} drawCalls=${funStats.drawCalls} shadowPass=${funStats.shadowPassCalls}`,
      );
      expect(funStats.drawCalls + funStats.shadowPassCalls).toBeLessThan(SCENE_MAX_DRAW_CALLS);
      expect(funStats.triangleCount).toBeLessThan(SCENE_MAX_TRIANGLES);
    } finally {
      itemVisuals.dispose();
      landingIndicator.dispose();
      vfx.dispose();
      trail.dispose();
      shuttle.dispose();
      net.dispose();
      court.dispose();
      floorGeom.dispose();
      floorMat.dispose();
      lan2.dispose();
      lan1.dispose();
    }
  });
});
