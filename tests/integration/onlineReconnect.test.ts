import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import { NET_MSG } from '@shared/net/protocol';
import { createBadmintonServer, type RunningBadmintonServer } from '../../src/server/createServer';
import type { MatchRoomState } from '../../src/server/rooms/MatchRoomState';

async function waitFor(predicate: () => boolean, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`waitFor timed out after ${timeoutMs} ms`);
}

function forceDropClientSocket(room: { connection: { transport: unknown; close: (c?: number) => void } }): void {
  const transport = room.connection.transport as { ws?: { terminate?: () => void } };
  if (typeof transport?.ws?.terminate === 'function') {
    transport.ws.terminate();
  } else {
    room.connection.close(3001);
  }
}

describe('Online reconnect 20s window & forfeit (P12-I04)', () => {
  let running: RunningBadmintonServer;

  beforeAll(async () => {
    running = await createBadmintonServer({ port: 0, hostname: '127.0.0.1' });
  });

  afterAll(async () => {
    await running.close();
  });

  it('P12-I04: P2 mất kết nối -> phòng PAUSED -> vào lại trong 20s tiếp tục đúng tỷ số -> quá 20s P1 thắng bỏ cuộc', async () => {
    const clientA = new Client(running.wsUrl);
    const clientB = new Client(running.wsUrl);

    const roomA = await clientA.create<MatchRoomState>('match', { mode: 'private', seed: 20261212 });
    roomA.onMessage(NET_MSG.SNAP, () => {});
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

    // P1 serves & scores 1-0 before disconnect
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
    roomA.send(NET_MSG.DEBUG_FORCE_LANDING, { x: 4.0, z: 0 });
    await waitFor(() => roomA.state.scoreP1 === 1 && roomA.state.scoreP2 === 0);

    // Part 1: Drop P2 unexpectedly -> PAUSED with disconnect reason, then reconnect within 20 s
    const token = roomB.reconnectionToken;
    forceDropClientSocket(roomB);

    await waitFor(
      () =>
        roomA.state.phase === 'PAUSED' &&
        roomA.state.pauseReason === 'disconnect' &&
        !roomA.state.seat1.connected,
    );

    const reconnectedB = await new Client(running.wsUrl).reconnect<MatchRoomState>(token);
    reconnectedB.onMessage(NET_MSG.SNAP, () => {});
    reconnectedB.onMessage(NET_MSG.EV, () => {});
    await waitFor(
      () =>
        roomA.state.phase !== 'PAUSED' &&
        roomA.state.pauseReason === '' &&
        roomA.state.seat1.connected &&
        reconnectedB.state.scoreP1 === 1 &&
        reconnectedB.state.scoreP2 === 0,
    );

    expect([roomA.state.scoreP1, roomA.state.scoreP2]).toEqual([1, 0]);
    expect([reconnectedB.state.scoreP1, reconnectedB.state.scoreP2]).toEqual([1, 0]);

    // Part 2: Drop P2 again and wait past the real 20 s grace window -> P1 wins by forfeit
    forceDropClientSocket(reconnectedB);

    await waitFor(
      () => roomA.state.phase === 'PAUSED' && roomA.state.pauseReason === 'disconnect',
      5000,
    );

    await waitFor(
      () => roomA.state.phase === 'MATCH_END' && roomA.state.matchWinner === 0,
      25_000,
    );

    expect(roomA.state.phase).toBe('MATCH_END');
    expect(roomA.state.matchWinner).toBe(0);

    await roomA.leave(true);
  }, 45_000);
});
