import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import { NET_MSG, type ServerEventMsg, type ServerSnapMsg } from '@shared/net/protocol';
import { createBadmintonServer, type RunningBadmintonServer } from '../../src/server/createServer';
import type { MatchRoomState } from '../../src/server/rooms/MatchRoomState';

async function waitFor(predicate: () => boolean, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error(`waitFor timed out after ${timeoutMs} ms`);
}

describe('Real Colyseus MatchRoom server & matchmaking (P12-I02, P12-I03)', () => {
  let running: RunningBadmintonServer;

  beforeAll(async () => {
    running = await createBadmintonServer({ port: 0, hostname: '127.0.0.1' });
  });

  afterAll(async () => {
    await running.close();
  });

  it('P12-I02: tạo phòng -> mã -> vào bằng mã -> ready -> AWAIT_SERVE -> P1 giao -> forceLanding -> cùng tỷ số', async () => {
    const healthRes = await fetch(`${running.httpUrl}/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean };
    expect(health.ok).toBe(true);

    const clientA = new Client(running.wsUrl);
    const clientB = new Client(running.wsUrl);

    const eventsA: ServerEventMsg['events'] = [];
    const eventsB: ServerEventMsg['events'] = [];
    let latestSnapA: ServerSnapMsg | null = null;
    let latestSnapB: ServerSnapMsg | null = null;
    const roomA = await clientA.create<MatchRoomState>('match', { mode: 'private', seed: 20261212 });
    roomA.onMessage(NET_MSG.EV, (msg: ServerEventMsg) => eventsA.push(...msg.events));
    roomA.onMessage(NET_MSG.SNAP, (snap: ServerSnapMsg) => {
      latestSnapA = snap;
    });
    await waitFor(() => (roomA.state?.roomCode?.length ?? 0) === 5);
    const code = roomA.state.roomCode;

    const codeRes = await fetch(`${running.httpUrl}/api/code/${code.toLowerCase()}`);
    expect(codeRes.status).toBe(200);
    const codeJson = (await codeRes.json()) as { roomId: string; code: string };
    expect(codeJson.roomId).toBe(roomA.roomId);
    expect(codeJson.code).toBe(code);

    const roomB = await clientB.joinById<MatchRoomState>(codeJson.roomId);
    roomB.onMessage(NET_MSG.EV, (msg: ServerEventMsg) => eventsB.push(...msg.events));
    roomB.onMessage(NET_MSG.SNAP, (snap: ServerSnapMsg) => {
      latestSnapB = snap;
    });

    await waitFor(
      () =>
        Boolean(roomA.state?.seat0?.connected) &&
        Boolean(roomA.state?.seat1?.connected) &&
        Boolean(roomB.state?.seat0?.connected) &&
        Boolean(roomB.state?.seat1?.connected),
    );

    roomA.send(NET_MSG.READY, { ready: true });
    roomB.send(NET_MSG.READY, { ready: true });

    await waitFor(
      () => roomA.state.phase === 'AWAIT_SERVE' && roomB.state.phase === 'AWAIT_SERVE',
      6000,
    );

    // P1 serves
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

    await waitFor(
      () =>
        eventsA.some((e) => e.type === 'hit') &&
        eventsB.some((e) => e.type === 'hit') &&
        roomA.state.phase === 'RALLY' &&
        roomB.state.phase === 'RALLY',
      6000,
    );

    // Force landing deep inside P2 court (x = 4.0, z = 0) -> point for P1
    roomA.send(NET_MSG.DEBUG_FORCE_LANDING, { x: 4.0, z: 0 });

    await waitFor(
      () =>
        roomA.state.scoreP1 === 1 &&
        roomA.state.scoreP2 === 0 &&
        roomB.state.scoreP1 === 1 &&
        roomB.state.scoreP2 === 0 &&
        eventsA.some((e) => e.type === 'score') &&
        eventsB.some((e) => e.type === 'score'),
      5000,
    );

    expect(latestSnapA).not.toBeNull();
    expect(latestSnapB).not.toBeNull();
    expect([roomA.state.scoreP1, roomA.state.scoreP2]).toEqual([1, 0]);
    expect([roomB.state.scoreP1, roomB.state.scoreP2]).toEqual([1, 0]);

    await roomA.leave(true);
    await roomB.leave(true);
  }, 15_000);

  it('P12-I03: client thứ 3 vào phòng đủ người bị từ chối với lỗi ROOM_FULL', async () => {
    const clientA = new Client(running.wsUrl);
    const clientB = new Client(running.wsUrl);
    const clientC = new Client(running.wsUrl);

    const roomA = await clientA.create<MatchRoomState>('match', { mode: 'private' });
    roomA.onMessage(NET_MSG.SNAP, () => {});
    const roomB = await clientB.joinById<MatchRoomState>(roomA.roomId);
    roomB.onMessage(NET_MSG.SNAP, () => {});

    await expect(clientC.joinById<MatchRoomState>(roomA.roomId)).rejects.toThrow(/ROOM_FULL/);

    await roomA.leave(true);
    await roomB.leave(true);
  }, 15_000);
});
