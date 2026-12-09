import { CHASE_CAM_YAW_OFFSET_DEG } from '@shared/config';
import {
  IDLE_INPUT_FRAME,
  normalizeInputFrame,
  type AimDirection,
  type CameraMode,
  type InputFrame,
  type PlayerIndex,
  type PressedSwingButton,
  type SwingButton,
} from '@shared/types';

/** 2D horizontal world movement intent returned by `cameraRelativeToWorld`. */
export interface WorldMove2D {
  moveX: number;
  moveZ: number;
}

/**
 * Transform camera-relative arrow axes (`up` forward/back, `right` strafe) into world `(moveX, moveZ)`
 * given player `facing` (`+1` for P1, `-1` for P2) and camera yaw offset `yawOffsetDeg` (`+30°` for Q),
 * per GAME_SPEC §15.11. Normalized when magnitude > 1; allocation-free when `out` is provided.
 */
export function cameraRelativeToWorld(
  up: number,
  right: number,
  facing: 1 | -1,
  yawOffsetDeg = 0,
  out: WorldMove2D = { moveX: 0, moveZ: 0 },
): WorldMove2D {
  const safeUp = Number.isFinite(up) ? (up < -1 ? -1 : up > 1 ? 1 : up) : 0;
  const safeRight = Number.isFinite(right) ? (right < -1 ? -1 : right > 1 ? 1 : right) : 0;
  const rawYaw = Number.isFinite(yawOffsetDeg) ? yawOffsetDeg : 0;
  const clampedYaw =
    rawYaw < -CHASE_CAM_YAW_OFFSET_DEG
      ? -CHASE_CAM_YAW_OFFSET_DEG
      : rawYaw > CHASE_CAM_YAW_OFFSET_DEG
        ? CHASE_CAM_YAW_OFFSET_DEG
        : rawYaw;
  const yawRad = (clampedYaw * Math.PI) / 180;
  const fx = facing * Math.cos(yawRad);
  const fz = -facing * Math.sin(yawRad);
  const rx = -fz;
  const rz = fx;

  let moveX = safeUp * fx + safeRight * rx;
  let moveZ = safeUp * fz + safeRight * rz;
  const lenSq = moveX * moveX + moveZ * moveZ;
  if (lenSq > 1) {
    const invLen = 1 / Math.sqrt(lenSq);
    moveX *= invLen;
    moveZ *= invLen;
  }
  out.moveX = moveX === 0 ? 0 : moveX;
  out.moveZ = moveZ === 0 ? 0 : moveZ;
  return out;
}

/** Minimal keyboard event shape supported by `KeyboardInputController` (DOM or Node test). */
export interface KeyEventLike {
  readonly code: string;
  readonly repeat?: boolean;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
  preventDefault?: () => void;
}

/** Minimal event target interface compatible with `window` and Node `EventTarget`. */
export interface KeyboardListenerTarget {
  addEventListener(type: string, listener: EventListener, capture?: boolean): void;
  removeEventListener(type: string, listener: EventListener, capture?: boolean): void;
}

/** Control profile: `'local'` for Local 2P + MENU sandbox, `'pve'` for side-view PvE (GAME_SPEC §15.11). */
export type KeyboardProfile = 'local' | 'pve';

/** `<input>` types that take no typed text; every other type (and an unknown one) counts as a text field. */
const NON_TEXT_INPUT_TYPES: ReadonlySet<string> = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

/**
 * Whether key presses aimed at `target` are text being typed: a text `<input>`, `<textarea>`, `<select>` or a
 * content-editable element. Game keys and Escape are not game input there (a debug panel field, for example).
 * Buttons, checkboxes and sliders are not text entry, so the game keeps its keys while they have focus.
 * Duck typed, so it also works for a Node `EventTarget` in tests.
 */
export function isTextEntryTarget(target: EventTarget | null): boolean {
  const el = target as { tagName?: unknown; type?: unknown; isContentEditable?: unknown } | null;
  if (el === null || typeof el.tagName !== 'string') {
    return false;
  }
  const tag = el.tagName.toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (tag === 'INPUT') {
    return !NON_TEXT_INPUT_TYPES.has(String(el.type).toLowerCase());
  }
  return el.isContentEditable === true;
}

const LOCAL_P1_SWING_CODES: Readonly<Record<string, PressedSwingButton>> = {
  KeyF: 'high',
  KeyG: 'soft',
};

const LOCAL_P2_SWING_CODES: Readonly<Record<string, PressedSwingButton>> = {
  Numpad1: 'high',
  Comma: 'high',
  Numpad2: 'soft',
  Period: 'soft',
};

const PVE_P1_SWING_CODES: Readonly<Record<string, PressedSwingButton>> = {
  KeyA: 'high',
  KeyS: 'soft',
};

const GAME_CODES = new Set<string>([
  'KeyA',
  'KeyD',
  'KeyW',
  'KeyS',
  'KeyF',
  'KeyG',
  'KeyQ',
  'KeyE',
  'Space',
  'ShiftLeft',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Numpad0',
  'ControlRight',
  'Numpad1',
  'Comma',
  'Numpad2',
  'Period',
  'ShiftRight',
]);

function computeAxis(negHeld: boolean, posHeld: boolean): number {
  return (posHeld ? 1 : 0) - (negHeld ? 1 : 0);
}

function computeAim(moveAxis: number, facing: 1 | -1): AimDirection {
  if (moveAxis === 0) {
    return 0;
  }
  return moveAxis * facing > 0 ? 1 : -1;
}

/**
 * Stateful keyboard mapper translating `KeyboardEvent.code` into P1 & P2 3D `InputFrame`s
 * per GAME_SPEC §15.2 and §15.11 without per-tick heap allocations on steady reads.
 */
export class KeyboardInputController {
  private readonly pressedCodes = new Set<string>();
  private readonly pendingSwing: [SwingButton, SwingButton] = [null, null];
  private profile: KeyboardProfile = 'local';
  private cameraMode: CameraMode = 'side';
  private cameraYawDeg = 0;
  private primaryPlayer: PlayerIndex = 0;
  private readonly worldMoveScratch: WorldMove2D = { moveX: 0, moveZ: 0 };
  private readonly frames: [InputFrame, InputFrame] = [
    { ...IDLE_INPUT_FRAME },
    { ...IDLE_INPUT_FRAME },
  ];

  /** Switch active keyboard binding profile (`'local'` default vs `'pve'`), releasing stale swings on change. */
  public setProfile(profile: KeyboardProfile): void {
    if (this.profile !== profile) {
      this.profile = profile;
      this.pendingSwing[0] = null;
      this.pendingSwing[1] = null;
    }
  }

  /** Read active keyboard profile. */
  public getProfile(): KeyboardProfile {
    return this.profile;
  }

  /** Set active gameplay camera mode (`'chase'` vs `'side'`) used by PvE/primary bindings. */
  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  /** Read active camera mode used by keyboard mapping. */
  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  /** Set live chase camera yaw offset (deg) used to rotate camera-relative arrow movement. */
  public setCameraYawDeg(yawDeg: number): void {
    this.cameraYawDeg = Number.isFinite(yawDeg) ? yawDeg : 0;
  }

  /** Select which player slot receives the primary PvE/chase controls (`0` default, or `1` for online P2). */
  public setPrimaryPlayer(player: PlayerIndex): void {
    this.primaryPlayer = player;
  }

  /** Desired `Q` (+1 left) / `E` (-1 right) camera rotation intent in chase mode (`0` otherwise). */
  public getCameraYawIntent(): -1 | 0 | 1 {
    if (this.profile !== 'pve' || this.cameraMode !== 'chase') {
      return 0;
    }
    const qHeld = this.pressedCodes.has('KeyQ');
    const eHeld = this.pressedCodes.has('KeyE');
    if (qHeld && !eHeld) return 1;
    if (eHeld && !qHeld) return -1;
    return 0;
  }

  /** Process a key press by `event.code`. */
  public handleKeyDown(event: KeyEventLike): void {
    const { code } = event;
    if (!GAME_CODES.has(code)) {
      return;
    }

    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault?.();
    }

    this.pressedCodes.add(code);

    if (event.repeat) {
      return;
    }

    if (this.profile === 'pve') {
      const p1Swing = PVE_P1_SWING_CODES[code];
      if (p1Swing !== undefined) {
        this.pendingSwing[this.primaryPlayer] = p1Swing;
      }
      return;
    }

    const p1Swing = LOCAL_P1_SWING_CODES[code];
    if (p1Swing !== undefined) {
      this.pendingSwing[0] = p1Swing;
    }

    const p2Swing = LOCAL_P2_SWING_CODES[code];
    if (p2Swing !== undefined) {
      this.pendingSwing[1] = p2Swing;
    }
  }

  /** Process a key release by `event.code`. */
  public handleKeyUp(event: KeyEventLike): void {
    this.pressedCodes.delete(event.code);
  }

  /** Release every held key and queued swing (called on `blur` or hidden tab). */
  public handleBlur(): void {
    this.pressedCodes.clear();
    this.pendingSwing[0] = null;
    this.pendingSwing[1] = null;
  }

  /** Inspect current input frames without clearing one-shot swing presses. */
  public peekFrames(): readonly [InputFrame, InputFrame] {
    this.refreshFrames(false);
    return this.frames;
  }

  /** Read current input frames for one simulation tick and consume one-shot swing presses. */
  public consumeFrames(): readonly [InputFrame, InputFrame] {
    this.refreshFrames(true);
    return this.frames;
  }

  private refreshFrames(consumeSwing: boolean): void {
    if (this.profile === 'pve') {
      const primary = this.primaryPlayer;
      const other: PlayerIndex = primary === 0 ? 1 : 0;
      const facing: 1 | -1 = primary === 0 ? 1 : -1;
      const leftHeld = this.pressedCodes.has('ArrowLeft');
      const rightHeld = this.pressedCodes.has('ArrowRight');
      const upHeld = this.pressedCodes.has('ArrowUp');
      const downHeld = this.pressedCodes.has('ArrowDown');
      const jumpHeld = this.pressedCodes.has('Space');
      const sprintHeld = this.pressedCodes.has('ShiftLeft') || this.pressedCodes.has('ShiftRight');

      if (this.cameraMode === 'chase') {
        const upAxis = computeAxis(downHeld, upHeld);
        const rightAxis = computeAxis(leftHeld, rightHeld);
        cameraRelativeToWorld(
          upAxis,
          rightAxis,
          facing,
          this.cameraYawDeg,
          this.worldMoveScratch,
        );
        const aim: AimDirection = upAxis === 1 ? 1 : upAxis === -1 ? -1 : 0;
        const aimSide: AimDirection = rightAxis === 1 ? 1 : rightAxis === -1 ? -1 : 0;
        this.writeResolvedFrame(
          primary,
          this.worldMoveScratch.moveX,
          this.worldMoveScratch.moveZ,
          jumpHeld,
          aim,
          aimSide,
          sprintHeld,
          consumeSwing,
        );
      } else {
        this.writeFrame(
          primary,
          leftHeld,
          rightHeld,
          upHeld,
          downHeld,
          jumpHeld,
          sprintHeld,
          facing,
          consumeSwing,
        );
      }
      this.writeIdleFrame(other, consumeSwing);
      return;
    }

    this.writeFrame(
      0,
      this.pressedCodes.has('KeyA'),
      this.pressedCodes.has('KeyD'),
      this.pressedCodes.has('KeyW'),
      this.pressedCodes.has('KeyS'),
      this.pressedCodes.has('Space'),
      this.pressedCodes.has('ShiftLeft'),
      1,
      consumeSwing,
    );
    this.writeFrame(
      1,
      this.pressedCodes.has('ArrowLeft'),
      this.pressedCodes.has('ArrowRight'),
      this.pressedCodes.has('ArrowUp'),
      this.pressedCodes.has('ArrowDown'),
      this.pressedCodes.has('Numpad0') || this.pressedCodes.has('ControlRight'),
      this.pressedCodes.has('ShiftRight'),
      -1,
      consumeSwing,
    );
  }

  private writeIdleFrame(index: PlayerIndex, consumeSwing: boolean): void {
    const frame = this.frames[index];
    frame.moveX = 0;
    frame.moveZ = 0;
    frame.jump = false;
    frame.swing = null;
    frame.aim = 0;
    frame.aimSide = 0;
    frame.sprint = false;
    if (consumeSwing) {
      this.pendingSwing[index] = null;
    }
  }

  private writeResolvedFrame(
    index: PlayerIndex,
    moveX: number,
    moveZ: number,
    jumpHeld: boolean,
    aim: AimDirection,
    aimSide: AimDirection,
    sprintHeld: boolean,
    consumeSwing: boolean,
  ): void {
    const normalized = normalizeInputFrame({
      moveX,
      moveZ,
      jump: jumpHeld,
      swing: this.pendingSwing[index],
      aim,
      aimSide,
      sprint: sprintHeld,
    });
    const frame = this.frames[index];
    frame.moveX = normalized.moveX;
    frame.moveZ = normalized.moveZ;
    frame.jump = normalized.jump;
    frame.swing = normalized.swing;
    frame.aim = normalized.aim;
    frame.aimSide = normalized.aimSide;
    frame.sprint = normalized.sprint;
    if (consumeSwing) {
      this.pendingSwing[index] = null;
    }
  }

  private writeFrame(
    index: PlayerIndex,
    leftHeld: boolean,
    rightHeld: boolean,
    intoScreenHeld: boolean,
    towardCamHeld: boolean,
    jumpHeld: boolean,
    sprintHeld: boolean,
    facing: 1 | -1,
    consumeSwing: boolean,
  ): void {
    const rawMoveX = computeAxis(leftHeld, rightHeld);
    const rawMoveZ = computeAxis(intoScreenHeld, towardCamHeld);
    this.writeResolvedFrame(
      index,
      rawMoveX,
      rawMoveZ,
      jumpHeld,
      computeAim(rawMoveX, facing),
      computeAim(rawMoveZ, facing),
      sprintHeld,
      consumeSwing,
    );
  }
}

/**
 * Attach DOM `keydown`, `keyup`, `blur`, and optional `visibilitychange` listeners
 * to drive a `KeyboardInputController`, returning a cleanup function.
 */
export function attachKeyboardListeners(
  target: KeyboardListenerTarget,
  controller: KeyboardInputController,
  visibilityTarget?: {
    readonly hidden?: boolean;
    addEventListener(type: string, listener: EventListener): void;
    removeEventListener(type: string, listener: EventListener): void;
  },
): () => void {
  const onKeyDown: EventListener = (rawEvent) => {
    const event = rawEvent as Event & Partial<KeyEventLike>;
    if (typeof event.code === 'string' && !isTextEntryTarget(rawEvent.target)) {
      controller.handleKeyDown({
        code: event.code,
        repeat: event.repeat ?? false,
        ctrlKey: event.ctrlKey ?? false,
        metaKey: event.metaKey ?? false,
        altKey: event.altKey ?? false,
        preventDefault: () => rawEvent.preventDefault(),
      });
    }
  };

  const onKeyUp: EventListener = (rawEvent) => {
    const event = rawEvent as Event & Partial<KeyEventLike>;
    if (typeof event.code === 'string') {
      controller.handleKeyUp({ code: event.code });
    }
  };

  const onBlur: EventListener = () => {
    controller.handleBlur();
  };

  const onVisibilityChange: EventListener = () => {
    if (visibilityTarget?.hidden) {
      controller.handleBlur();
    }
  };

  target.addEventListener('keydown', onKeyDown, true);
  target.addEventListener('keyup', onKeyUp, true);
  target.addEventListener('blur', onBlur);
  visibilityTarget?.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    target.removeEventListener('keydown', onKeyDown, true);
    target.removeEventListener('keyup', onKeyUp, true);
    target.removeEventListener('blur', onBlur);
    visibilityTarget?.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
