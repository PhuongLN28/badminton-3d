import { describe, expect, it } from 'vitest';
import { NET_ROOM_CODE_ALPHABET, NET_ROOM_CODE_LENGTH } from '@shared/config';
import { createRng } from '@shared/math/rng';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from '@shared/net/validate';

describe('Online room code generation (P12-U05)', () => {
  it('P12-U05: mã phòng đúng 5 ký tự trong bảng cho phép (bỏ 0/O/1/I) và không trùng giữa các phòng mở', () => {
    const rng = createRng(20261212);
    const active = new Set<string>();
    const forbidden = new Set(['0', 'O', '1', 'I']);

    for (let i = 0; i < 500; i += 1) {
      const code = generateRoomCode(rng, active);
      expect(code).toHaveLength(NET_ROOM_CODE_LENGTH);
      expect(isValidRoomCode(code)).toBe(true);
      for (const ch of code) {
        expect(NET_ROOM_CODE_ALPHABET).toContain(ch);
        expect(forbidden.has(ch)).toBe(false);
      }
      expect(active.has(code)).toBe(false);
      active.add(code);
    }

    // Collision avoidance when RNG produces identical sequence twice
    const existing = new Set<string>();
    const code1 = generateRoomCode(createRng(777), existing);
    existing.add(code1);
    const code2 = generateRoomCode(createRng(777), existing);
    expect(code2).not.toBe(code1);
    expect(isValidRoomCode(code2)).toBe(true);

    // Normalize helper trims & uppercases valid codes, rejects ambiguous/invalid ones
    expect(normalizeRoomCode(`  ${code1.toLowerCase()}  `)).toBe(code1);
    expect(normalizeRoomCode('AB0DE')).toBeNull();
    expect(normalizeRoomCode('ABO1I')).toBeNull();
    expect(normalizeRoomCode('ABCD')).toBeNull();
  });
});
