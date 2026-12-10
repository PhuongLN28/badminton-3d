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
import type { CharacterId } from '@shared/types';
import { createZeroPose, getClipContactTimeS, sampleClipPoseOut } from '../../../src/client/anim/keyframes';
import {
  computeRacketHeadForRigOut,
  getClipsForCharacter,
} from '../../../src/client/anim/plushKeyframes';
import type { PlayerAnimState, RigPose } from '../../../src/client/anim/types';
import { createBearRig } from '../../../src/client/render/characters/bear';
import { createRabbitRig } from '../../../src/client/render/characters/rabbit';
import { RIG_BONE_NAMES, getRigDimensions } from '../../../src/client/render/characters/rigTypes';

type PlushSwingState = Extract<
  PlayerAnimState,
  'swing_overhead' | 'swing_mid' | 'swing_underhand' | 'serve' | 'lunge'
>;

function expectPoseFinite(pose: Readonly<RigPose>): void {
  for (const val of Object.values(pose)) {
    expect(Number.isFinite(val)).toBe(true);
  }
}

describe('Plush character keyframes & FK reach (P9-U03)', () => {
  it('P9-U03 Khung chạm cầu theo nhân vật: Minh & Lan có khung chạm = tâm ACTIVE (±1 tick) và đầu vợt FK nằm trong hitbox', () => {
    const activeCenterS = SWING_WINDUP + SWING_ACTIVE / 2;
    const headLocalY = -(RACKET_HANDLE_LENGTH_M + RACKET_HEAD_HEIGHT_M * 0.5);
    const chars: readonly CharacterId[] = ['minh', 'lan'];

    for (const charId of chars) {
      const clips = getClipsForCharacter(charId);
      const dims = getRigDimensions(charId);
      const rig = charId === 'minh' ? createBearRig(1, 0) : createRabbitRig(1, 0);

      try {
        const overheadY = overheadOffsetYForCharacter(charId);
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

        const pose = createZeroPose();
        const fkHead = { x: 0, y: 0, z: 0 };
        const worldHead = new THREE.Vector3();
        const racketPivot = rig.group.getObjectByName(RIG_BONE_NAMES.racket);
        expect(racketPivot).toBeDefined();

        for (const c of swingCases) {
          const clip = clips[c.state];
          const contactTimeS = getClipContactTimeS(clip);
          expect(contactTimeS, `${charId}:${c.state}`).not.toBeNull();
          expect(Math.abs(contactTimeS! - activeCenterS), `${charId}:${c.state}`).toBeLessThanOrEqual(
            DT + 1e-9,
          );

          sampleClipPoseOut(clip, contactTimeS!, pose);
          expectPoseFinite(pose);
          computeRacketHeadForRigOut(pose, dims, fkHead);

          // Cross-check pure FK math against actual Three.js scene graph transform
          rig.applyPose(pose);
          rig.group.updateMatrixWorld(true);
          worldHead.set(0, headLocalY, 0);
          racketPivot!.localToWorld(worldHead);
          expect(
            Math.hypot(fkHead.x - worldHead.x, fkHead.y - worldHead.y, fkHead.z - worldHead.z),
            `${charId}:${c.state} FK vs Three.js`,
          ).toBeLessThanOrEqual(0.002);

          // Check distance in sagittal plane + capsule Z clearance
          const dist2d = Math.hypot(fkHead.x - c.targetX, fkHead.y - c.targetY);
          expect(dist2d, `${charId}:${c.state} 2D dist`).toBeLessThanOrEqual(c.maxDistM);
          if (c.checkCapsuleLateral) {
            const zOutside = Math.max(0, Math.abs(fkHead.z) - HITBOX_LATERAL_HALF_LEN);
            const dist3dCapsule = Math.hypot(fkHead.x - c.targetX, fkHead.y - c.targetY, zOutside);
            expect(dist3dCapsule, `${charId}:${c.state} capsule dist`).toBeLessThanOrEqual(c.maxDistM);
          }
        }
      } finally {
        rig.dispose();
      }
    }
  });
});
