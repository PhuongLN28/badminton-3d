import * as THREE from 'three';
import { SHUTTLE_OFFSCREEN_TOP_NDC } from '@shared/config';
import type { ReadonlyVec3 } from '@shared/types';

/** Top-edge screen indicator shown when a high shuttle flies above the camera frustum, per GAME_SPEC §10.3. */
export interface OffscreenIndicator {
  update(
    shuttlePos: ReadonlyVec3,
    shuttleVisible: boolean,
    camera: THREE.Camera,
    viewportWidthPx: number,
  ): void;
  dispose(): void;
}

const EDGE_MARGIN_PX = 28;

/**
 * Create a lightweight DOM indicator (`data-testid="shuttle-offscreen-indicator"`) at the top edge
 * showing horizontal position and height when the shuttle climbs above the viewport.
 */
export function createOffscreenIndicator(
  parent: HTMLElement,
  labelTemplate: string,
): OffscreenIndicator {
  const root = document.createElement('div');
  root.className = 'offscreen-indicator';
  root.setAttribute('data-testid', 'shuttle-offscreen-indicator');
  root.setAttribute('aria-hidden', 'true');
  root.hidden = true;

  const arrowEl = document.createElement('span');
  arrowEl.className = 'offscreen-indicator__arrow';
  arrowEl.textContent = '▲';

  const labelEl = document.createElement('span');
  labelEl.className = 'offscreen-indicator__label';

  root.append(arrowEl, labelEl);
  parent.appendChild(root);

  const projected = new THREE.Vector3();
  let lastVisible = false;
  let lastLeftPx = -1;
  let lastText = '';

  const hide = (): void => {
    if (lastVisible) {
      lastVisible = false;
      root.hidden = true;
    }
  };

  const update = (
    shuttlePos: ReadonlyVec3,
    shuttleVisible: boolean,
    camera: THREE.Camera,
    viewportWidthPx: number,
  ): void => {
    if (
      !shuttleVisible ||
      !Number.isFinite(shuttlePos.x) ||
      !Number.isFinite(shuttlePos.y) ||
      !Number.isFinite(shuttlePos.z) ||
      viewportWidthPx <= 0
    ) {
      hide();
      return;
    }

    projected.set(shuttlePos.x, shuttlePos.y, shuttlePos.z).project(camera);
    const aboveTop =
      projected.y > SHUTTLE_OFFSCREEN_TOP_NDC && projected.z >= -1 && projected.z <= 1;
    if (!aboveTop) {
      hide();
      return;
    }

    const rawX = (projected.x * 0.5 + 0.5) * viewportWidthPx;
    const clampedX = Math.round(
      Math.max(EDGE_MARGIN_PX, Math.min(viewportWidthPx - EDGE_MARGIN_PX, rawX)),
    );
    const heightText = labelTemplate.replace('{y}', shuttlePos.y.toFixed(1));

    if (!lastVisible) {
      lastVisible = true;
      root.hidden = false;
    }
    if (clampedX !== lastLeftPx) {
      lastLeftPx = clampedX;
      root.style.left = `${clampedX}px`;
    }
    if (heightText !== lastText) {
      lastText = heightText;
      labelEl.textContent = heightText;
    }
  };

  const dispose = (): void => {
    root.remove();
  };

  return { update, dispose };
}
