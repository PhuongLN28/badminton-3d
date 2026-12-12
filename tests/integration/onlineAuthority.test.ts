import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import { NET_MSG, type ServerSnapMsg } from '@shared/net/protocol';
import { createBadmintonServer, type RunningBadmintonServer } from '../../src/server/createServer';
import type { MatchRoomState } from '../../src/server/rooms/MatchRoomState';

async function waitFor(predicate: () => boolean, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`waitFor timed out after ${timeoutMs} ms`);
}

describe('Online server authority against tampered packets (P12-I05)', () => {
  let running: RunningBadmintonServer;

  beforeAll(async () => {
    running = await createBadmintonServer({ port: 0, hostname: '127.0.0.1' });
  });

  afterAll(async () => {
    await running.close();
  });

  it('P12-I05: client gửi message lạ (setScore, pos, pickup) hoặc debug khi không phải test -> bị bỏ qua, state không đổi', async () => {
    const clientA = new Client(running.wsUrl);
    const clientB = new Client(running.wsUrl);
    let lastSnapA: ServerSnapMsg | null = null;
    const roomA = await clientA.create<MatchRoomState>('match', { mode: 'private', seed: 20261212 });
    roomA.onMessage(NET_MSG.SNAP, (snap: ServerSnapMsg) => {
      lastSnapA = snap;
    });
    roomA.onMessage(NET_MSG.EV, () => {});
    const roomB = await clientB.joinById<MatchRoomState>(roomA.roomId);
    roomB.onMessage(NET_MSG.SNAP, () => {});
    roomB.onMessage(NET_MSG.EV, () => {});

    await waitFor(
      () => Boolean(roomA.state?.seat0?.connected) && Boolean(roomA.state?.seat1?.connected),
    );
    roomA.send(NET_MSG.READY, { ready: true });
    roomB.send(NET_MSG.READY, { ready: true });
    await waitFor(() => roomA.state.phase === 'AWAIT_SERVE', 6000);

    // Client attempts tampered/cheat messages
    roomB.send('setScore', { score: [0, 21] });
    roomB.send('pos', { x: -1, y: 0, z: 0 });
    roomB.send('pickup', { item: 'fireball' });
    // Invalid swing kind & non-finite numbers
    roomB.send(NET_MSG.INPUT, { s: 1, mx: NaN, mz: 0, j: false, sw: 'hack', a: 0, as: 0, sp: false });
    // Oversized packet (> 256 bytes)
    roomB.send(NET_MSG.INPUT, {
      s: 2,
      mx: 0,
      mz: 0,
      j: false,
      sw: null,
      a: 0,
      as: 0,
      sp: false,
      pad: 'x'.repeat(300),
    });

    await new Promise((r) => setTimeout(r, 250));

    // Connections remain healthy and authoritative score/pos stayed intact
    expect(roomA.state.scoreP1).toBe(0);
    expect(roomA.state.scoreP2).toBe(0);
    expect(roomA.state.phase).toBe('AWAIT_SERVE');
    expect(lastSnapA).not.toBeNull();
    expect(lastSnapA!.p[1][0]).toBeGreaterThan(0);

    // P1 serves, then verify debug:forceLanding is rejected when NODE_ENV !== 'test'
    roomA.send(NET_MSG.INPUT, {
      s: 1,
      mx: 0,
      mz: 0,
      j: false,
      sw: 'high',
      a: 0,
      as: 0,
      sp: false,
    });
    await waitFor(() => roomA.state.phase === 'RALLY', 6000);

    const prevEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      roomB.send(NET_MSG.DEBUG_FORCE_LANDING, { x: -4.0, z: 0 });
      await new Promise((r) => setTimeout(r, 250));
      expect(roomA.state.scoreP2).toBe(0);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }

    await roomA.leave(true);
    await roomB.leave(true);
  }, 15_000);
});
