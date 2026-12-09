import {
  MIN_NET_CLEARANCE,
  MIN_NET_CLEARANCE_POWER,
  NET_SHOT_MAX_HITTER_DIST,
  SHOT_PARAMS,
  SMASH_MIN_CONTACT_Y,
} from '../config';
import type { PressedSwingButton, ShotParams, ShotType, SwingKind } from '../types';

/**
 * Classify a swing into a shot type from the swing kind, 2-button input, contact height, hitter X, and airborne state,
 * per GAME_SPEC §15.3 (replaces §5.3).
 *
 * - overhead: high -> SMASH when airborne and contactY >= SMASH_MIN_CONTACT_Y (2.2 m), else CLEAR; soft -> DROP.
 * - mid: high -> DRIVE, soft -> BLOCK.
 * - underhand: high -> LIFT, soft -> NET_SHOT when |x| <= NET_SHOT_MAX_HITTER_DIST (2.5 m), else BLOCK.
 * - serve: high -> HIGH_SERVE, soft -> LOW_SERVE.
 *
 * @param kind swing kind chosen at swing start
 * @param button pressed swing button ('high' | 'soft')
 * @param contactY contact height above the floor (m)
 * @param hitterAbsX distance of the hitter from the net, absolute value of x (m)
 * @param airborne whether the hitter is off the ground at contact
 */
export function classifyShot(
  kind: SwingKind,
  button: PressedSwingButton,
  contactY: number,
  hitterAbsX: number,
  airborne = false,
): ShotType {
  switch (kind) {
    case 'overhead':
      if (button === 'soft') return 'DROP';
      return airborne && contactY >= SMASH_MIN_CONTACT_Y ? 'SMASH' : 'CLEAR';
    case 'mid':
      return button === 'high' ? 'DRIVE' : 'BLOCK';
    case 'underhand':
      if (button === 'high') return 'LIFT';
      return Math.abs(hitterAbsX) <= NET_SHOT_MAX_HITTER_DIST ? 'NET_SHOT' : 'BLOCK';
    case 'serve':
      return button === 'soft' ? 'LOW_SERVE' : 'HIGH_SERVE';
  }
}

/**
 * Parameter set of a shot type (elevation deg, speed m/s, clearance m, depths m), per GAME_SPEC §5.4.
 * @param shot shot type
 */
export function getShotParams(shot: ShotType): ShotParams {
  return SHOT_PARAMS[shot];
}

/**
 * Minimum clearance above the net top required by the assist check (m), per GAME_SPEC §5.5.
 * SMASH and DRIVE use the larger value, every other shot the smaller one.
 * @param shot shot type
 */
export function minNetClearanceFor(shot: ShotType): number {
  return shot === 'SMASH' || shot === 'DRIVE' ? MIN_NET_CLEARANCE_POWER : MIN_NET_CLEARANCE;
}
