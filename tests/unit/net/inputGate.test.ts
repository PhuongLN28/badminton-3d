import { describe, expect, it } from 'vitest';
import { NET_MAX_INPUTS_PER_SEC, NET_RATE_WINDOW_MS } from '@shared/config';
import { createInputGate } from '@shared/net/validate';

describe('Online input ordering & rate limiting (P12-U02)', () => {
  it('P12-U02: seq cũ hơn hoặc bằng seq đã xử lý bị bỏ; > 120 input/s bị cắt', () => {
    const gate = createInputGate();

    expect(gate.accept(1, 1000)).toBe(true);
    expect(gate.lastSeq()).toBe(1);
    expect(gate.accept(2, 1008)).toBe(true);
    expect(gate.lastSeq()).toBe(2);

    // Duplicate & out-of-order seq rejected
    expect(gate.accept(2, 1010)).toBe(false);
    expect(gate.accept(1, 1012)).toBe(false);
    expect(gate.accept(0, 1014)).toBe(false);
    expect(gate.lastSeq()).toBe(2);

    // Jump forward accepted
    expect(gate.accept(5, 1016)).toBe(true);
    expect(gate.lastSeq()).toBe(5);

    // Reset and verify strict 120 inputs/sec cap within 1000 ms sliding window
    gate.reset();
    let accepted = 0;
    let dropped = 0;
    const baseMs = 5000;
    for (let seq = 1; seq <= 150; seq += 1) {
      if (gate.accept(seq, baseMs + seq * 5)) {
        accepted += 1;
      } else {
        dropped += 1;
      }
    }
    expect(accepted).toBe(NET_MAX_INPUTS_PER_SEC);
    expect(dropped).toBe(150 - NET_MAX_INPUTS_PER_SEC);
    expect(gate.lastSeq()).toBe(NET_MAX_INPUTS_PER_SEC);

    // Once the 1000 ms window expires, new seq > lastSeq is accepted again
    expect(gate.accept(151, baseMs + NET_RATE_WINDOW_MS + 100)).toBe(true);
    expect(gate.lastSeq()).toBe(151);
  });
});
