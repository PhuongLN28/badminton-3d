import * as THREE from 'three';
import { sanitizeJerseyIndex } from '@shared/characters';
import { cloneEquipment, equipmentEquals } from '@shared/items/equipment';
import type { CharacterId, Equipment } from '@shared/types';
import { createAnimController, type AnimController } from '../anim/animController';
import { copyPose, createZeroPose } from '../anim/keyframes';
import { createBearRig } from '../render/characters/bear';
import { createRabbitRig } from '../render/characters/rabbit';
import type { CharacterRigHandle } from '../render/characters/rigTypes';

/** Canonical turnaround camera presets matching PDF pages 2–3. */
export type PreviewAngle = 'front' | 'side' | 'back';

/** Managed 3D character turnaround preview canvas inside the Character Select screen. */
export interface CharacterPreview {
  readonly element: HTMLElement;
  setVisible(visible: boolean): void;
  setCharacter(character: CharacterId, jerseyIndex: number): void;
  setEquipment(equipment?: Readonly<Equipment> | null): void;
  setAngle(angle: PreviewAngle, snap?: boolean): void;
  dispose(): void;
}

const PREVIEW_W = 250;
const PREVIEW_H = 310;
const STUDIO_BG_HEX = 0xf4f6f8;
const PEDESTAL_COLOR_HEX = 0xe2e8f0;
const TURNTABLE_DAMP_RATE = 14.0;
const DRAG_SENSITIVITY_RAD_PER_PX = 0.012;

function targetYawForAngle(angle: PreviewAngle): number {
  if (angle === 'side') return Math.PI / 2;
  if (angle === 'back') return Math.PI;
  return 0;
}

/**
 * Create a lazily initialized, single-renderer 3D turnaround preview for Minh and Lan.
 * Runs `requestAnimationFrame` only while visible and degrades gracefully if WebGL is unavailable.
 */
export function createCharacterPreview(): CharacterPreview {
  const element = document.createElement('div');
  element.className = 'char-preview-box';
  element.setAttribute('data-testid', 'char-preview-canvas');

  let visible = false;
  let disposed = false;
  let webglFailed = false;
  let initialized = false;

  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let turntable: THREE.Group | null = null;
  let pedestalGeom: THREE.BufferGeometry | null = null;
  let pedestalMat: THREE.Material | null = null;

  let activeChar: CharacterId = 'minh';
  let activeJersey = 0;
  let activeEquipment: Equipment | null = null;
  let rig: CharacterRigHandle | null = null;
  let anim: AnimController | null = null;

  let currentYaw = 0;
  let targetYaw = 0;
  let dragging = false;
  let lastPointerX = 0;
  let rafId = 0;
  let lastTimeMs = 0;
  const showcasePose = createZeroPose();

  const rebuildRig = (): void => {
    if (!turntable) {
      return;
    }
    if (rig) {
      turntable.remove(rig.group);
      rig.dispose();
      rig = null;
    }
    rig =
      activeChar === 'lan'
        ? createRabbitRig(1, activeJersey, activeEquipment ?? undefined)
        : createBearRig(1, activeJersey, activeEquipment ?? undefined);
    anim = createAnimController(activeChar);
    turntable.add(rig.group);
    rig.applyPose(anim.update('idle', 0, 0, null, 'ears_idle'));
  };

  const renderFrame = (dtS: number): void => {
    if (!renderer || !scene || !camera || !turntable || !rig || !anim) {
      return;
    }
    const basePose = anim.update('idle', dtS, 0, null, 'ears_idle');
    copyPose(showcasePose, basePose);
    // Relaxed standing showcase pose for Character Select turnaround (arms at sides, racket lowered)
    showcasePose.torsoLeanZ = 0;
    showcasePose.torsoTwistY = 0;
    showcasePose.headPitchZ = 0;
    showcasePose.hipOffsetY = 0;
    showcasePose.leftHipZ = 0;
    showcasePose.leftKneeZ = 0;
    showcasePose.rightHipZ = 0;
    showcasePose.rightKneeZ = 0;
    showcasePose.leftShoulderZ = 0;
    showcasePose.leftShoulderX = 0.2;
    showcasePose.leftElbowZ = 0.08;
    showcasePose.rightShoulderZ = -0.08;
    showcasePose.rightShoulderX = -0.22;
    showcasePose.rightElbowZ = 0.14;
    showcasePose.wristZ = -0.18;
    rig.applyPose(showcasePose);
    if (!dragging) {
      const alpha = dtS > 0 ? 1 - Math.exp(-TURNTABLE_DAMP_RATE * dtS) : 1;
      currentYaw += (targetYaw - currentYaw) * alpha;
    }
    turntable.rotation.y = currentYaw;
    renderer.render(scene, camera);
  };

  const ensureInit = (): boolean => {
    if (initialized) {
      return !webglFailed;
    }
    initialized = true;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(PREVIEW_W, PREVIEW_H);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.domElement.className = 'char-preview-canvas';
      element.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      scene.background = new THREE.Color(STUDIO_BG_HEX);

      camera = new THREE.PerspectiveCamera(35, PREVIEW_W / PREVIEW_H, 0.1, 20);
      camera.position.set(3.48, 0.89, 0);
      camera.lookAt(0, 0.85, 0);

      const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.05);
      scene.add(hemi);
      const key = new THREE.DirectionalLight(0xffffff, 1.25);
      key.position.set(3.2, 4.5, 2.5);
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xf8fafc, 0.75);
      fill.position.set(-2.5, 2.2, -2.0);
      scene.add(fill);

      pedestalGeom = new THREE.CircleGeometry(0.62, 28);
      pedestalGeom.rotateX(-Math.PI / 2);
      pedestalMat = new THREE.MeshBasicMaterial({ color: PEDESTAL_COLOR_HEX });
      const pedestal = new THREE.Mesh(pedestalGeom, pedestalMat);
      pedestal.position.y = -0.003;
      scene.add(pedestal);

      turntable = new THREE.Group();
      scene.add(turntable);
      rebuildRig();
      renderFrame(0);
      return true;
    } catch {
      webglFailed = true;
      return false;
    }
  };

  const tick = (nowMs: number): void => {
    if (!visible || disposed || webglFailed) {
      rafId = 0;
      return;
    }
    const rawDt = lastTimeMs > 0 ? (nowMs - lastTimeMs) / 1000 : 1 / 60;
    lastTimeMs = nowMs;
    renderFrame(Math.min(0.05, Math.max(0, rawDt)));
    rafId = window.requestAnimationFrame(tick);
  };

  const stopLoop = (): void => {
    if (rafId !== 0) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTimeMs = 0;
  };

  const startLoop = (): void => {
    if (rafId === 0 && visible && !disposed && ensureInit()) {
      lastTimeMs = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const onPointerDown = (ev: PointerEvent): void => {
    dragging = true;
    lastPointerX = ev.clientX;
    element.setPointerCapture?.(ev.pointerId);
  };

  const onPointerMove = (ev: PointerEvent): void => {
    if (!dragging) return;
    const dx = ev.clientX - lastPointerX;
    lastPointerX = ev.clientX;
    currentYaw += dx * DRAG_SENSITIVITY_RAD_PER_PX;
    targetYaw = currentYaw;
    renderFrame(0);
  };

  const onPointerUp = (ev: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    element.releasePointerCapture?.(ev.pointerId);
  };

  element.addEventListener('pointerdown', onPointerDown);
  element.addEventListener('pointermove', onPointerMove);
  element.addEventListener('pointerup', onPointerUp);
  element.addEventListener('pointercancel', onPointerUp);

  return {
    element,
    setVisible(nextVisible) {
      if (nextVisible === visible && (!visible || (renderer !== null && renderer.domElement.parentNode === element))) {
        return;
      }
      visible = nextVisible;
      if (visible) {
        if (ensureInit()) {
          if (renderer && renderer.domElement.parentNode !== element) {
            element.appendChild(renderer.domElement);
          }
          renderFrame(0);
          startLoop();
        }
      } else {
        stopLoop();
        renderer?.domElement.remove();
      }
    },
    setCharacter(character, jerseyIndex) {
      const cleanJersey = sanitizeJerseyIndex(character, jerseyIndex);
      if (character === activeChar && cleanJersey === activeJersey && rig !== null) {
        return;
      }
      activeChar = character;
      activeJersey = cleanJersey;
      if (initialized && !webglFailed) {
        rebuildRig();
        renderFrame(0);
      }
    },
    setEquipment(equipment) {
      const resolved = equipment ? cloneEquipment(equipment) : null;
      const same =
        (activeEquipment === null && resolved === null) ||
        (activeEquipment !== null && resolved !== null && equipmentEquals(activeEquipment, resolved));
      if (same && rig !== null) {
        return;
      }
      activeEquipment = resolved;
      if (initialized && !webglFailed) {
        rebuildRig();
        renderFrame(0);
      }
    },
    setAngle(angle, snap = false) {
      targetYaw = targetYawForAngle(angle);
      if (snap) {
        currentYaw = targetYaw;
      }
      if (initialized && !webglFailed) {
        renderFrame(0);
      }
    },
    dispose() {
      disposed = true;
      stopLoop();
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', onPointerUp);
      element.removeEventListener('pointercancel', onPointerUp);
      rig?.dispose();
      pedestalGeom?.dispose();
      pedestalMat?.dispose();
      renderer?.dispose();
      renderer?.domElement.remove();
    },
  };
}
