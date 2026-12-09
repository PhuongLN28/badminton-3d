import * as THREE from 'three';
import type { BotDebugPlan } from '@shared/ai/types';
import {
  AI_DEBUG_INTERCEPT_COLOR,
  AI_DEBUG_LEAVE_COLOR,
  AI_DEBUG_STAND_COLOR,
  COURT_SURFACE_Y,
  LANDING_MARKER_INNER_RADIUS,
  LANDING_MARKER_OUTER_RADIUS,
} from '@shared/config';

const STAND_RING_Y_OFFSET_M = 0.0035;
const STAND_RING_SEGMENTS = 32;
const INTERCEPT_SPHERE_RADIUS_M = 0.12;
const INTERCEPT_SPHERE_WIDTH_SEGMENTS = 12;
const INTERCEPT_SPHERE_HEIGHT_SEGMENTS = 8;
const PATH_LINE_Y_M = 0.05;
const DEBUG_RENDER_ORDER = 10;

/** Managed Three.js debug overlay for the AI bot's current target, intercept, and path (`?debug=1`). */
export interface AiDebugHandle {
  readonly group: THREE.Group;
  /** Show or hide the AI debug overlay group. */
  setVisible(visible: boolean): void;
  /**
   * Update ring, intercept sphere, and target path line from the bot's debug plan without allocations.
   * @param plan Read-only snapshot of the bot's current decision plan, or `null` to hide all markers.
   * @param botX Current bot world X coordinate in meters.
   * @param botZ Current bot world Z coordinate in meters (defaults to `0`).
   */
  update(plan: Readonly<BotDebugPlan> | null, botX: number, botZ?: number): void;
  /** Release all GPU geometries and materials. */
  dispose(): void;
}

/**
 * Create pre-allocated 3D debug markers for the AI bot (`?debug=1`):
 * floor target ring (`standX`), intercept wireframe sphere, and bot-to-target path line.
 */
export function createAiDebug(): AiDebugHandle {
  const group = new THREE.Group();
  group.name = 'AiDebugDraw';
  group.visible = false;

  const ringGeometry = new THREE.RingGeometry(
    LANDING_MARKER_INNER_RADIUS,
    LANDING_MARKER_OUTER_RADIUS,
    STAND_RING_SEGMENTS,
  );
  ringGeometry.rotateX(-Math.PI / 2);

  const ringMaterial = new THREE.MeshBasicMaterial({
    color: AI_DEBUG_STAND_COLOR,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });

  const standRing = new THREE.Mesh(ringGeometry, ringMaterial);
  standRing.name = 'AiDebugStandRing';
  standRing.position.set(0, COURT_SURFACE_Y + STAND_RING_Y_OFFSET_M, 0);
  standRing.visible = false;
  group.add(standRing);

  const sphereSource = new THREE.SphereGeometry(
    INTERCEPT_SPHERE_RADIUS_M,
    INTERCEPT_SPHERE_WIDTH_SEGMENTS,
    INTERCEPT_SPHERE_HEIGHT_SEGMENTS,
  );
  const interceptGeometry = new THREE.WireframeGeometry(sphereSource);
  sphereSource.dispose();

  const interceptMaterial = new THREE.LineBasicMaterial({
    color: AI_DEBUG_INTERCEPT_COLOR,
    transparent: true,
    opacity: 0.9,
    depthTest: false,
    depthWrite: false,
  });

  const interceptSphere = new THREE.LineSegments(interceptGeometry, interceptMaterial);
  interceptSphere.name = 'AiDebugInterceptSphere';
  interceptSphere.renderOrder = DEBUG_RENDER_ORDER;
  interceptSphere.frustumCulled = false;
  interceptSphere.visible = false;
  group.add(interceptSphere);

  const pathPositions = new Float32Array(6);
  const pathGeometry = new THREE.BufferGeometry();
  const pathAttr = new THREE.BufferAttribute(pathPositions, 3);
  pathAttr.setUsage(THREE.DynamicDrawUsage);
  pathGeometry.setAttribute('position', pathAttr);
  pathGeometry.setDrawRange(0, 2);

  const pathMaterial = new THREE.LineBasicMaterial({
    color: AI_DEBUG_STAND_COLOR,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });

  const pathLine = new THREE.Line(pathGeometry, pathMaterial);
  pathLine.name = 'AiDebugTargetPath';
  pathLine.frustumCulled = false;
  pathLine.visible = false;
  group.add(pathLine);

  const setVisible = (visible: boolean): void => {
    group.visible = visible;
  };

  const update = (plan: Readonly<BotDebugPlan> | null, botX: number, botZ = 0): void => {
    if (plan === null) {
      standRing.visible = false;
      interceptSphere.visible = false;
      pathLine.visible = false;
      return;
    }

    const hasStandX = plan.standX !== null && Number.isFinite(plan.standX);
    if (hasStandX && plan.standX !== null) {
      const targetZ = plan.standZ !== null && Number.isFinite(plan.standZ) ? plan.standZ : 0;
      const colorHex = plan.state === 'LEAVE' ? AI_DEBUG_LEAVE_COLOR : AI_DEBUG_STAND_COLOR;
      ringMaterial.color.setHex(colorHex);
      standRing.position.set(plan.standX, COURT_SURFACE_Y + STAND_RING_Y_OFFSET_M, targetZ);
      standRing.visible = true;

      if (Number.isFinite(botX) && Number.isFinite(botZ)) {
        pathPositions[0] = botX;
        pathPositions[1] = PATH_LINE_Y_M;
        pathPositions[2] = botZ;
        pathPositions[3] = plan.standX;
        pathPositions[4] = PATH_LINE_Y_M;
        pathPositions[5] = targetZ;
        pathAttr.needsUpdate = true;
        pathMaterial.color.setHex(colorHex);
        pathLine.visible = true;
      } else {
        pathLine.visible = false;
      }
    } else {
      standRing.visible = false;
      pathLine.visible = false;
    }

    if (
      plan.intercept !== null &&
      Number.isFinite(plan.intercept.x) &&
      Number.isFinite(plan.intercept.y) &&
      Number.isFinite(plan.intercept.z)
    ) {
      interceptSphere.position.set(plan.intercept.x, plan.intercept.y, plan.intercept.z);
      interceptSphere.visible = true;
    } else {
      interceptSphere.visible = false;
    }
  };

  const dispose = (): void => {
    group.removeFromParent();
    ringGeometry.dispose();
    ringMaterial.dispose();
    interceptGeometry.dispose();
    interceptMaterial.dispose();
    pathGeometry.dispose();
    pathMaterial.dispose();
  };

  return { group, setVisible, update, dispose };
}
