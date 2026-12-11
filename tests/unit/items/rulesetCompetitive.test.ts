import { afterEach, describe, expect, it, vi } from 'vitest';
import { RULESET_STORAGE_KEY } from '@shared/config';
import { createRng } from '@shared/math/rng';
import { createMatchSim } from '@shared/match/matchSim';
import { IDLE_INPUT_FRAME, type AimDirection, type InputFrame, type PressedSwingButton } from '@shared/types';
import { loadRuleset, saveRuleset, sanitizeRuleset } from '../../../src/client/ui/rulesetStore';
import { servePoint } from '../match/matchTestUtils';

afterEach(() => {
  vi.restoreAllMocks();
});

function createRandomInputs(seed: number): () => readonly [InputFrame, InputFrame] {
  const rng = createRng(seed);
  const buttons: readonly PressedSwingButton[] = ['high', 'soft'];
  const frames: [InputFrame, InputFrame] = [
    { ...IDLE_INPUT_FRAME },
    { ...IDLE_INPUT_FRAME },
  ];
  let tick = 0;
  return () => {
    for (const frame of frames) {
      if (tick % 12 === 0) {
        frame.moveX = rng.int(-1, 1);
        frame.moveZ = rng.int(-1, 1);
      }
      frame.jump = rng.next() < 0.02;
      if (rng.next() < 0.03) {
        frame.swing = buttons[rng.int(0, 1)] ?? 'high';
        frame.aim = rng.int(-1, 1) as AimDirection;
        frame.aimSide = rng.int(-1, 1) as AimDirection;
      } else {
        frame.swing = null;
        frame.aim = 0;
        frame.aimSide = 0;
      }
    }
    tick += 1;
    return frames;
  };
}

describe('Chế độ Thi đấu tắt hoàn toàn vật phẩm (P11-U01)', () => {
  it('P11-U01 Thi đấu không có vật phẩm: competitive 20 000 tick có 0 itemSpawn và từ chối spawnGiftBox', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const sim = createMatchSim({ ruleset: 'competitive', pointsToWin: 5, gamesToWin: 1, seed: 7773 });
    expect(sim.state.cfg.ruleset).toBe('competitive');
    sim.startMatch();

    const nextInputs = createRandomInputs(7773 ^ 0x13579bdf);
    let itemEventCount = 0;
    for (let t = 0; t < 20_000; t += 1) {
      if (sim.state.phase === 'MATCH_END') {
        sim.rematch();
      }
      const events = sim.step(nextInputs());
      for (const ev of events) {
        if (
          ev.type === 'itemSpawn' ||
          ev.type === 'itemPickup' ||
          ev.type === 'itemUse' ||
          ev.type === 'itemExpire'
        ) {
          itemEventCount += 1;
        }
      }
      expect(sim.state.giftBox.box.active).toBe(false);
    }
    expect(itemEventCount).toBe(0);
    expect(warn).not.toHaveBeenCalled();

    // spawnGiftBox must warn and refuse in competitive mode even during RALLY
    sim.startMatch({ ruleset: 'competitive', seed: 101 });
    servePoint(sim, 'high');
    expect(sim.state.phase).toBe('RALLY');
    expect(sim.spawnGiftBox(-3, 0, 'magnet')).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(sim.state.giftBox.box.active).toBe(false);
  }, 30_000);

  it('Lưu và đọc luật chơi qua rulesetStore giữ nguyên lựa chọn Vui / Thi đấu và chống dữ liệu hỏng', () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
    };
    expect(loadRuleset(storage)).toBe('competitive');
    saveRuleset('fun', storage);
    expect(map.get(RULESET_STORAGE_KEY)).toBe('fun');
    expect(loadRuleset(storage)).toBe('fun');

    map.set(RULESET_STORAGE_KEY, 'corrupt_value');
    expect(loadRuleset(storage)).toBe('competitive');
    expect(sanitizeRuleset('fun')).toBe('fun');
    expect(sanitizeRuleset('bad')).toBe('competitive');
  });
});
