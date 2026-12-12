import { describe, expect, it } from 'vitest';
import { createMatchSim } from '@shared/match/matchSim';
import {
  NET_MSG,
  buildServerSnap,
  clientInputToInputFrame,
  decodeItemTuple,
  decodePlayerTuple,
  decodeShuttleTuple,
  decodeWireMessage,
  encodeItemTuple,
  encodePlayerTuple,
  encodeShuttleTuple,
  encodeWireMessage,
  inputFrameToClientInput,
  utf8ByteLength,
  type ServerEventMsg,
  type ServerPongMsg,
  type ServerSnapMsg,
} from '@shared/net/protocol';
import { checkMessageByteSize, validateClientInput } from '@shared/net/validate';
import type { InputFrame, SimEvent } from '@shared/types';

describe('Online 3D protocol encode/decode & input validation (P12-U01)', () => {
  it('P12-U01: encode/decode giữ nguyên dữ liệu cho input, snap, ev, pong, lobby và item tuple', () => {
    const frame: InputFrame = {
      moveX: 0.6,
      moveZ: -0.8,
      jump: true,
      swing: 'soft',
      aim: -1,
      aimSide: 1,
      sprint: true,
    };
    const wireIn = inputFrameToClientInput(42, frame);
    const jsonIn = encodeWireMessage(NET_MSG.INPUT, wireIn);
    const decodedIn = decodeWireMessage<typeof wireIn>(jsonIn);
    expect(decodedIn).toEqual({ type: 'input', data: wireIn });
    expect(clientInputToInputFrame(decodedIn!.data)).toEqual(frame);

    const sim = createMatchSim({ mode: 'online', ruleset: 'fun', seed: 999 });
    sim.startMatch({ mode: 'online', ruleset: 'fun', seed: 999 });
    for (let i = 0; i < 190; i += 1) {
      sim.step([
        { moveX: 0.5, moveZ: -0.25, jump: false, swing: null, aim: 0, aimSide: 0, sprint: true },
        { moveX: -0.5, moveZ: 0.25, jump: false, swing: null, aim: 0, aimSide: 0, sprint: false },
      ]);
    }
    // Now in SERVE_SETUP / AWAIT_SERVE: check player & shuttle tuple round-trip.
    const snap: ServerSnapMsg = buildServerSnap(sim.state, [12, 9]);
    const snapJson = encodeWireMessage(NET_MSG.SNAP, snap);
    const snapDecoded = decodeWireMessage<ServerSnapMsg>(snapJson);
    expect(snapDecoded?.type).toBe('snap');
    expect(snapDecoded?.data).toEqual(snap);

    const p0Decoded = decodePlayerTuple(snapDecoded!.data.p[0]);
    expect(p0Decoded.x).toBe(sim.state.rally.players[0].x);
    expect(p0Decoded.y).toBe(sim.state.rally.players[0].y);
    expect(p0Decoded.z).toBe(sim.state.rally.players[0].z);
    expect(p0Decoded.vx).toBe(sim.state.rally.players[0].vx);
    expect(p0Decoded.vy).toBe(sim.state.rally.players[0].vy);
    expect(p0Decoded.vz).toBe(sim.state.rally.players[0].vz);
    expect(p0Decoded.stamina).toBe(sim.state.rally.players[0].stamina);
    expect(p0Decoded.grounded).toBe(sim.state.rally.players[0].grounded);
    expect(p0Decoded.sprintLocked).toBe(sim.state.rally.players[0].sprintLocked);
    expect(p0Decoded.swingPhase).toBe(sim.state.rally.swings[0].phase);
    expect(p0Decoded.swingKind).toBe(sim.state.rally.swings[0].kind);
    expect(p0Decoded.swingElapsedTicks).toBe(sim.state.rally.swings[0].elapsedTicks);

    // Explicitly verify non-default player & swing & shuttle & item bit-packing round-trips.
    const packedPlayer = encodePlayerTuple(
      {
        x: -3.25,
        y: 0.42,
        z: 1.75,
        vx: 2.5,
        vy: 1.2,
        vz: -3.1,
        grounded: false,
        sprintLocked: true,
        stamina: 0.125,
      },
      { phase: 'ACTIVE', elapsedTicks: 14, kind: 'overhead' },
    );
    expect(decodePlayerTuple(packedPlayer)).toEqual({
      x: -3.25,
      y: 0.42,
      z: 1.75,
      vx: 2.5,
      vy: 1.2,
      vz: -3.1,
      swingPhase: 'ACTIVE',
      grounded: false,
      sprintLocked: true,
      swingKind: 'overhead',
      swingElapsedTicks: 14,
      stamina: 0.125,
    });

    const packedShuttle = encodeShuttleTuple(
      { pos: { x: 1.2, y: 3.4, z: -0.9 }, vel: { x: 18, y: -4, z: 2.5 }, state: 'flying' },
      false,
      true,
    );
    expect(decodeShuttleTuple(packedShuttle)).toEqual({
      x: 1.2,
      y: 3.4,
      z: -0.9,
      vx: 18,
      vy: -4,
      vz: 2.5,
      state: 'flying',
      shuttleHeld: false,
      fireball: true,
    });

    const fallingItem = encodeItemTuple({
      x: -2.5,
      z: 1.1,
      item: 'slowmo',
      state: 'falling',
      fallRemainingTicks: 75,
      ttlTicks: 960,
    });
    expect(decodeItemTuple(fallingItem)).toEqual({
      x: -2.5,
      z: 1.1,
      item: 'slowmo',
      state: 'falling',
      fallRemainingTicks: 75,
      ttlTicks: 0,
    });

    const groundedItem = encodeItemTuple({
      x: 3.1,
      z: -0.8,
      item: 'magnet',
      state: 'grounded',
      fallRemainingTicks: 0,
      ttlTicks: 480,
    });
    expect(decodeItemTuple(groundedItem)).toEqual({
      x: 3.1,
      z: -0.8,
      item: 'magnet',
      state: 'grounded',
      fallRemainingTicks: 0,
      ttlTicks: 480,
    });

    const events: SimEvent[] = [
      {
        type: 'hit',
        tick: 240,
        hitter: 0,
        shot: 'SMASH',
        swing: 'overhead',
        timing: 'PERFECT',
        contact: { x: -2.1, y: 2.55, z: 0.4 },
        v0: { x: 42.1, y: -9.8, z: -1.5 },
        speedKmh: 155.8,
        targetDepth: 4.5,
        adjusted: false,
        timingOffsetS: 0,
      },
      { type: 'itemSpawn', tick: 245, x: -3.0, z: 0.8, item: 'fireball' },
      { type: 'itemPickup', tick: 300, player: 0, item: 'fireball' },
    ];
    const evMsg: ServerEventMsg = { t: 300, events };
    expect(decodeWireMessage<ServerEventMsg>(encodeWireMessage(NET_MSG.EV, evMsg))?.data).toEqual(evMsg);

    const pongMsg: ServerPongMsg = { c: 12345.5, s: 300 };
    expect(decodeWireMessage<ServerPongMsg>(encodeWireMessage(NET_MSG.PONG, pongMsg))?.data).toEqual(pongMsg);
  });

  it('P12-U01: input sai kiểu / ngoài khoảng (mx=5, mz=NaN, sw="power", sw="hack", >256B) bị kẹp hoặc bỏ', () => {
    // mx = 5 clamped to 1, mz = 0
    const clamped = validateClientInput({
      s: 1,
      mx: 5,
      mz: 0,
      j: false,
      sw: null,
      a: 0,
      as: 0,
      sp: false,
    });
    expect(clamped).not.toBeNull();
    expect(clamped?.mx).toBe(1);
    expect(clamped?.mz).toBe(0);

    // Diagonal (1, 1) normalized to unit length
    const diag = validateClientInput({
      s: 2,
      mx: 1,
      mz: 1,
      j: true,
      sw: 'high',
      a: 1,
      as: -1,
      sp: true,
    });
    expect(diag).not.toBeNull();
    expect(Math.hypot(diag!.mx, diag!.mz)).toBeCloseTo(1, 9);

    // mz = NaN (JSON or JS object) -> rejected
    expect(
      validateClientInput({
        s: 3,
        mx: 0,
        mz: Number.NaN,
        j: false,
        sw: null,
        a: 0,
        as: 0,
        sp: false,
      }),
    ).toBeNull();
    expect(
      validateClientInput({
        s: 3,
        mx: Number.POSITIVE_INFINITY,
        mz: 0,
        j: false,
        sw: null,
        a: 0,
        as: 0,
        sp: false,
      }),
    ).toBeNull();

    // Legacy / invalid swing values 'power' and 'hack' -> rejected
    expect(
      validateClientInput({
        s: 4,
        mx: 0,
        mz: 0,
        j: false,
        sw: 'power',
        a: 0,
        as: 0,
        sp: false,
      }),
    ).toBeNull();
    expect(
      validateClientInput({
        s: 5,
        mx: 0,
        mz: 0,
        j: false,
        sw: 'hack',
        a: 0,
        as: 0,
        sp: false,
      }),
    ).toBeNull();

    // Invalid aim, seq, boolean type -> rejected
    expect(
      validateClientInput({ s: 6, mx: 0, mz: 0, j: false, sw: null, a: 2, as: 0, sp: false }),
    ).toBeNull();
    expect(
      validateClientInput({ s: 6, mx: 0, mz: 0, j: 'yes', sw: null, a: 0, as: 0, sp: false }),
    ).toBeNull();
    expect(
      validateClientInput({ s: -1, mx: 0, mz: 0, j: false, sw: null, a: 0, as: 0, sp: false }),
    ).toBeNull();
    expect(
      validateClientInput({ s: 1.5, mx: 0, mz: 0, j: false, sw: null, a: 0, as: 0, sp: false }),
    ).toBeNull();

    // Message > 256 bytes -> rejected
    const oversized = {
      s: 7,
      mx: 0,
      mz: 0,
      j: false,
      sw: null,
      a: 0,
      as: 0,
      sp: false,
      junk: 'x'.repeat(250),
    };
    expect(utf8ByteLength(JSON.stringify(oversized))).toBeGreaterThan(256);
    expect(checkMessageByteSize(oversized)).toBe(false);
    expect(checkMessageByteSize({ s: 7, mx: 0, mz: 0, j: false, sw: null, a: 0, as: 0, sp: false })).toBe(
      true,
    );
  });
});
