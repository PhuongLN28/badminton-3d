import * as THREE from 'three';
import {
  COURT_SURFACE_Y,
  DT,
  FLIGHT_DEFAULT_MAX_TIME_S,
  LANDING_INDICATOR_COLOR,
  LANDING_INDICATOR_FILL_OPACITY,
  LANDING_INDICATOR_INNER_RADIUS,
  LANDING_INDICATOR_NET_PAST_M,
  LANDING_INDICATOR_OUTER_RADIUS,
  LANDING_INDICATOR_RING_OPACITY,
} from '@shared/config';
import { predictUntil } from '@shared/physics/flight';
import type { PhysicsConfig, ShuttleState } from '@shared/physics/shuttle';

const RING_SEGMENTS = 32;
const INDICATOR_Y_OFFSET_M = 0.0028;

/**
 * Predict floor landing `(x, z)` (m) for a flying shuttle using `predictUntil` (GAME_SPEC §15.12).
 * Returns `null` when idle, grounded, or gravity is disabled.
 */
export function predictShuttleLanding(
  shuttle: Readonly<ShuttleState>,
  cfg: Readonly<PhysicsConfig>,
): { x: number; z: number } | null {
  if (shuttle.state !== 'flying' || !cfg.gravityEnabled) {
    return null;
  }
  const hit = predictUntil(
    shuttle,
    (p) => p.y <= 0,
    FLIGHT_DEFAULT_MAX_TIME_S,
    DT,
    cfg,
  );
  if (hit === null) {
    return null;
  }
  return { x: hit.p.x, z: hit.p.z };
}

/** Inputs used to decide whether the gameplay predicted landing circle should be visible. */
export interface LandingIndicatorInput {
  readonly shuttleState: 'idle' | 'flying' | 'grounded';
  /** Current shuttle world X coordinate (m). */
  readonly shuttleX: number;
  /** World X coordinate (m) where the current flight launched. */
  readonly launchX: number;
  /** Predicted floor landing `(x, z)` (m), or `null` when unavailable. */
  readonly predictedLand: { readonly x: number; readonly z: number } | null;
  /** Optional override for distance past the net before showing (m); defaults to `LANDING_INDICATOR_NET_PAST_M`. */
  readonly netPastM?: number;
}

/**
 * Pure check deciding whether the gameplay landing indicator is visible:
 * shows only for cross-net flights once the shuttle has passed `netPastM` onto the target half
 * (scaled down to `0.5 * |land.x|` for ultra-short net shots).
 */
export function shouldShowLandingIndicator(input: Readonly<LandingIndicatorInput>): boolean {
  if (input.shuttleState !== 'flying' || input.predictedLand === null) {
    return false;
  }
  const { shuttleX, launchX, predictedLand } = input;
  if (
    !Number.isFinite(shuttleX) ||
    !Number.isFinite(launchX) ||
    !Number.isFinite(predictedLand.x) ||
    !Number.isFinite(predictedLand.z)
  ) {
    return false;
  }
  if (launchX * predictedLand.x >= 0) {
    return false;
  }
  const netPastM = input.netPastM ?? LANDING_INDICATOR_NET_PAST_M;
  const thresholdM = Math.min(netPastM, Math.abs(predictedLand.x) * 0.5);
  return shuttleX * predictedLand.x > 0 && Math.abs(shuttleX) >= thresholdM;
}

/** Pre-allocated floor circle highlighting predicted shuttle landing during normal gameplay. */
export interface LandingIndicatorHandle {
  readonly group: THREE.Group;
  /** Update visibility and world `(x, z)` position without allocations; returns current visibility. */
  update(
    shuttleState: 'idle' | 'flying' | 'grounded',
    shuttleX: number,
    launchX: number,
    predictedLand: { readonly x: number; readonly z: number } | null,
  ): boolean;
  /** Whether the floor ring is currently visible. */
  isVisible(): boolean;
  /** Immediately hide the indicator. */
  hide(): void;
  /** Release GPU geometries and materials. */
  dispose(): void;
}

/**
 * Create the always-available gameplay landing indicator (independent of `?debug=1` / `F3`).
 */
export function createLandingIndicator(): LandingIndicatorHandle {
  const group = new THREE.Group();
  group.name = 'GameplayLandingIndicator';
  group.visible = false;

  const ringGeometry = new THREE.RingGeometry(
    LANDING_INDICATOR_INNER_RADIUS,
    LANDING_INDICATOR_OUTER_RADIUS,
    RING_SEGMENTS,
  );
  ringGeometry.rotateX(-Math.PI / 2);

  const ringMaterial = new THREE.MeshBasicMaterial({
    color: LANDING_INDICATOR_COLOR,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: LANDING_INDICATOR_RING_OPACITY,
    depthWrite: false,
  });

  const ringMesh = new THREE.Mesh(ringGeometry, ringMaterial);
  ringMesh.name = 'GameplayLandingRing';
  group.add(ringMesh);

  const fillGeometry = new THREE.CircleGeometry(LANDING_INDICATOR_INNER_RADIUS, RING_SEGMENTS);
  fillGeometry.rotateX(-Math.PI / 2);

  const fillMaterial = new THREE.MeshBasicMaterial({
    color: LANDING_INDICATOR_COLOR,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: LANDING_INDICATOR_FILL_OPACITY,
    depthWrite: false,
  });

  const fillMesh = new THREE.Mesh(fillGeometry, fillMaterial);
  fillMesh.name = 'GameplayLandingFill';
  group.add(fillMesh);

  group.position.set(0, COURT_SURFACE_Y + INDICATOR_Y_OFFSET_M, 0);

  const indicatorInput = {
    shuttleState: 'idle' as 'idle' | 'flying' | 'grounded',
    shuttleX: 0,
    launchX: 0,
    predictedLand: null as { readonly x: number; readonly z: number } | null,
  };

  const update = (
    shuttleState: 'idle' | 'flying' | 'grounded',
    shuttleX: number,
    launchX: number,
    predictedLand: { readonly x: number; readonly z: number } | null,
  ): boolean => {
    indicatorInput.shuttleState = shuttleState;
    indicatorInput.shuttleX = shuttleX;
    indicatorInput.launchX = launchX;
    indicatorInput.predictedLand = predictedLand;
    if (!shouldShowLandingIndicator(indicatorInput) || predictedLand === null) {
      group.visible = false;
      return false;
    }
    group.position.set(predictedLand.x, COURT_SURFACE_Y + INDICATOR_Y_OFFSET_M, predictedLand.z);
    group.visible = true;
    return true;
  };

  const hide = (): void => {
    group.visible = false;
  };

  const isVisible = (): boolean => group.visible;

  const dispose = (): void => {
    group.removeFromParent();
    ringGeometry.dispose();
    ringMaterial.dispose();
    fillGeometry.dispose();
    fillMaterial.dispose();
  };

  return { group, update, isVisible, hide, dispose };
}
