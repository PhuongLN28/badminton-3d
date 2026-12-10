import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { overheadOffsetYForCharacter } from '@shared/characters';
import {
  ANIM_SERVE_REACH_M,
  DT,
  HITBOX_LATERAL_HALF_LEN,
  HITBOX_MID,
  HITBOX_OVERHEAD,
  HITBOX_UNDERHAND,
  RACKET_HANDLE_LENGTH_M,
  RACKET_HEAD_HEIGHT_M,
  SERVE_CONTACT_OFFSET_X,
  SERVE_CONTACT_Y,
  SWING_ACTIVE,
  SWING_WINDUP,
} from '@shared/config';
import { resolveCharacterPlayerParams } from '@shared/player/stats';
import type { CharacterId } from '@shared/types';
import { createAnimController } from '../../../src/client/anim/animController';
import { createZeroPose, getClipContactTimeS, sampleClipPoseOut } from '../../../src/client/anim/keyframes';
import {
  PLUSH_T_CONTACT,
  computeRacketHeadForRigOut,
  getClipsForCharacter,
  getEffectiveSwingContactTimeS,
  mapSwingAnimTimeS,
} from '../../../src/client/anim/plushKeyframes';
import type { PlayerAnimState, RigPose } from '../../../src/client/anim/types';
import { createBearRig } from '../../../src/client/render/characters/bear';
import { createRabbitRig } from '../../../src/client/render/characters/rabbit';
import { RIG_BONE_NAMES, getRigDimensions } from '../../../src/client/render/characters/rigTypes';

type PlushSwingState = Extract<
  PlayerAnimState,
  'swing_overhead' | 'swing_mid' | 'swing_underhand' | 'serve' | 'lunge'
>;

function maxPoseDiff(a: Readonly<RigPose>, b: Readonly<RigPose>): number {
  let maxDiff = 0;
  for (const key of Object.keys(a) as Array<keyof RigPose>) {
    const d = Math.abs(a[key] - b[key]);
    if (d > maxDiff) maxDiff = d;
  }
  return maxDiff;
}

describe('Equipment Swing Wind-up Timing Warp (P10-U04)', () => {
  it('P10-U04 Với Vợt Sấm Sét (windup = 0.06 s, ACTIVE giữ 0.20 s): cả 5 clip của Minh & Lan chạm đúng tâm ACTIVE 0.16 s (±1 tick) và đầu vợt FK nằm trong hitbox', () => {
    const defaultContactS = SWING_WINDUP + SWING_ACTIVE / 2;
    expect(defaultContactS).toBeCloseTo(0.15, 6);

    const headLocalY = -(RACKET_HANDLE_LENGTH_M + RACKET_HEAD_HEIGHT_M * 0.5);
    const thunderEq = { racket: 'thunder' as const, shoe: null, headband: null };
    const chars: readonly CharacterId[] = ['minh', 'lan'];

    for (const charId of chars) {
      const thunderParams = resolveCharacterPlayerParams(charId, thunderEq);
      expect(thunderParams.swingWindupS).toBeCloseTo(0.06, 6);
      const effectiveContactS = getEffectiveSwingContactTimeS(thunderParams.swingWindupS);
      expect(effectiveContactS).toBeCloseTo(0.16, 6);
      expect(mapSwingAnimTimeS(effectiveContactS, thunderParams.swingWindupS)).toBeCloseTo(
        PLUSH_T_CONTACT,
        9,
      );
      expect(mapSwingAnimTimeS(0.1, SWING_WINDUP)).toBe(0.1);

      const clips = getClipsForCharacter(charId);
      const dims = getRigDimensions(charId);
      const rig = charId === 'minh' ? createBearRig(1, 0, thunderEq) : createRabbitRig(1, 0, thunderEq);
      const overheadY = overheadOffsetYForCharacter(charId);

      try {
        const swingCases: Array<{
          state: PlushSwingState;
          targetX: number;
          targetY: number;
          maxDistM: number;
          checkCapsuleLateral: boolean;
        }> = [
          {
            state: 'swing_overhead',
            targetX: HITBOX_OVERHEAD.offsetX,
            targetY: overheadY,
            maxDistM: HITBOX_OVERHEAD.radius,
            checkCapsuleLateral: true,
          },
          {
            state: 'swing_mid',
            targetX: HITBOX_MID.offsetX,
            targetY: HITBOX_MID.offsetY,
            maxDistM: HITBOX_MID.radius,
            checkCapsuleLateral: true,
          },
          {
            state: 'swing_underhand',
            targetX: HITBOX_UNDERHAND.offsetX,
            targetY: HITBOX_UNDERHAND.offsetY,
            maxDistM: HITBOX_UNDERHAND.radius,
            checkCapsuleLateral: true,
          },
          {
            state: 'lunge',
            targetX: HITBOX_UNDERHAND.offsetX,
            targetY: HITBOX_UNDERHAND.offsetY,
            maxDistM: HITBOX_UNDERHAND.radius,
            checkCapsuleLateral: true,
          },
          {
            state: 'serve',
            targetX: SERVE_CONTACT_OFFSET_X,
            targetY: SERVE_CONTACT_Y,
            maxDistM: ANIM_SERVE_REACH_M,
            checkCapsuleLateral: false,
          },
        ];

        const basePose = createZeroPose();
        const fkHead = { x: 0, y: 0, z: 0 };
        const worldHead = new THREE.Vector3();
        const racketPivot = rig.group.getObjectByName(RIG_BONE_NAMES.racket);
        expect(racketPivot).toBeDefined();

        for (const c of swingCases) {
          const clip = clips[c.state];
          const rawContactS = getClipContactTimeS(clip);
          expect(rawContactS, `${charId}:${c.state}`).not.toBeNull();
          expect(Math.abs(rawContactS! - PLUSH_T_CONTACT)).toBeLessThanOrEqual(DT + 1e-9);
          sampleClipPoseOut(clip, PLUSH_T_CONTACT, basePose);

          const anim = createAnimController(charId);
          anim.reset(c.state);
          // Scan around 0.16 s in 1-tick steps to find where warped pose matches PLUSH_T_CONTACT closest.
          let bestTimeS = 0;
          let bestDiff = Infinity;
          let bestPose: Readonly<RigPose> | null = null;
          for (let tick = 12; tick <= 26; tick += 1) {
            const t = tick * DT;
            anim.reset(c.state);
            const warpedPose = anim.update(
              c.state,
              0,
              0,
              t,
              'ears_idle',
              undefined,
              thunderParams.swingWindupS,
              thunderParams.maxSpeed,
            );
            const d = maxPoseDiff(warpedPose, basePose);
            if (d < bestDiff) {
              bestDiff = d;
              bestTimeS = t;
              bestPose = { ...warpedPose };
            }
          }

          expect(Math.abs(bestTimeS - effectiveContactS), `${charId}:${c.state}`).toBeLessThanOrEqual(
            DT + 1e-9,
          );
          expect(bestDiff, `${charId}:${c.state}`).toBeLessThan(0.08);
          expect(bestPose).not.toBeNull();

          computeRacketHeadForRigOut(bestPose!, dims, fkHead);
          rig.applyPose(bestPose!);
          rig.group.updateMatrixWorld(true);
          worldHead.set(0, headLocalY, 0);
          racketPivot!.localToWorld(worldHead);
          expect(Math.abs(worldHead.x - fkHead.x)).toBeLessThan(0.01);
          expect(Math.abs(worldHead.y - fkHead.y)).toBeLessThan(0.01);

          const distToTarget = Math.hypot(worldHead.x - c.targetX, worldHead.y - c.targetY);
          expect(distToTarget, `${charId}:${c.state}`).toBeLessThanOrEqual(c.maxDistM);
          if (c.checkCapsuleLateral) {
            expect(Math.abs(worldHead.z)).toBeLessThanOrEqual(c.maxDistM + HITBOX_LATERAL_HALF_LEN);
          }
        }
      } finally {
        rig.dispose();
      }
    }
  });
});
