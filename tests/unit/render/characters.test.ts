import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getCharacterSpec } from '@shared/characters';
import { createZeroPose } from '../../../src/client/anim/keyframes';
import { createBearRig } from '../../../src/client/render/characters/bear';
import { createRabbitRig } from '../../../src/client/render/characters/rabbit';
import { RIG_BONE_NAMES } from '../../../src/client/render/characters/rigTypes';
import { createStickFigure } from '../../../src/client/render/stickFigure';

const CORE_BONES = [
  RIG_BONE_NAMES.root,
  RIG_BONE_NAMES.pelvis,
  RIG_BONE_NAMES.torso,
  RIG_BONE_NAMES.head,
  RIG_BONE_NAMES.shoulderL,
  RIG_BONE_NAMES.elbowL,
  RIG_BONE_NAMES.handL,
  RIG_BONE_NAMES.shoulderR,
  RIG_BONE_NAMES.elbowR,
  RIG_BONE_NAMES.handR,
  RIG_BONE_NAMES.racket,
  RIG_BONE_NAMES.hipL,
  RIG_BONE_NAMES.kneeL,
  RIG_BONE_NAMES.footL,
  RIG_BONE_NAMES.hipR,
  RIG_BONE_NAMES.kneeR,
  RIG_BONE_NAMES.footR,
] as const;

describe('Rig nhân vật thú bông Minh và Lan (P9-U02)', () => {
  it('P9-U02 Rig chung: đủ xương stickFigure, vợt gắn hand_R, có ear_L/ear_R, chiều cao khớp ±2 cm', () => {
    const stick = createStickFigure(0, 1);
    const minh = createBearRig(1, 0);
    const lan = createRabbitRig(-1, 0);

    try {
      for (const rig of [stick, minh, lan]) {
        rig.group.updateMatrixWorld(true);
        for (const boneName of CORE_BONES) {
          expect(rig.group.getObjectByName(boneName), boneName).toBeDefined();
        }
        const handR = rig.group.getObjectByName(RIG_BONE_NAMES.handR);
        const racket = rig.group.getObjectByName(RIG_BONE_NAMES.racket);
        expect(handR).toBeDefined();
        expect(racket).toBeDefined();
        expect(racket?.parent).toBe(handR);
      }

      for (const plush of [minh, lan]) {
        const head = plush.group.getObjectByName(RIG_BONE_NAMES.head);
        const earL = plush.group.getObjectByName(RIG_BONE_NAMES.earL);
        const earR = plush.group.getObjectByName(RIG_BONE_NAMES.earR);
        expect(earL).toBeDefined();
        expect(earR).toBeDefined();
        expect(earL?.parent).toBe(head);
        expect(earR?.parent).toBe(head);
      }

      const standingPose = createZeroPose();
      standingPose.rightShoulderZ = 0.45;
      standingPose.rightElbowZ = 1.15;
      standingPose.wristZ = 0.3;

      minh.applyPose(standingPose);
      minh.group.updateMatrixWorld(true);
      const minhBox = new THREE.Box3().setFromObject(minh.group);
      const minhHeight = minhBox.max.y - minhBox.min.y;
      expect(Math.abs(minhBox.min.y)).toBeLessThanOrEqual(0.01);
      expect(Math.abs(minhHeight - getCharacterSpec('minh').heightM)).toBeLessThanOrEqual(0.02);

      lan.applyPose(standingPose);
      lan.group.updateMatrixWorld(true);
      const lanBox = new THREE.Box3().setFromObject(lan.group);
      const lanHeight = lanBox.max.y - lanBox.min.y;
      expect(Math.abs(lanBox.min.y)).toBeLessThanOrEqual(0.01);
      expect(Math.abs(lanHeight - getCharacterSpec('lan').heightM)).toBeLessThanOrEqual(0.02);
    } finally {
      stick.dispose();
      minh.dispose();
      lan.dispose();
    }
  });
});
