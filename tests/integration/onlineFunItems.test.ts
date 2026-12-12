import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import { NET_MSG, type ServerEventMsg, type ServerSnapMsg } from '@shared/net/protocol';
import { createBadmintonServer, type RunningBadmintonServer } from '../../src/server/createServer';
import type { MatchRoomState } from '../../src/server/rooms/MatchRoomState';

async function waitFor(predicate: () => boolean, timeoutMs = 6000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`waitFor timed out after ${timeoutMs} ms`);
}

describe('Online Fun-mode gift box & powerup sync (P12-I07)', () => {
  let running: RunningBadmintonServer;

  beforeAll(async () => {
    running = await createBadmintonServer({ port: 0, hostname: '127.0.0.1' });
  });

  afterAll(async () => {
    await running.close();
  });

  it('P12-I07: chế độ Vui: hộp sinh, nhặt, hiệu ứng do server quyết; hai client nhận cùng itemSpawn/itemPickup', async () => {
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
    const roomB = await clientB.joinById<MatchRoomState>(roomA.roomId);
    roomB.onMessage(NET_MSG.EV, (msg: ServerEventMsg) => eventsB.push(...msg.events));
    roomB.onMessage(NET_MSG.SNAP, (snap: ServerSnapMsg) => {
      latestSnapB = snap;
    });

    await waitFor(
      () => Boolean(roomA.state?.seat0?.connected) && Boolean(roomA.state?.seat1?.connected),
    );

    roomA.send(NET_MSG.LOBBY, { ruleset: 'fun' });
    await waitFor(() => roomA.state.ruleset === 'fun' && roomB.state.ruleset === 'fun');

    roomA.send(NET_MSG.READY, { ready: true });
    roomB.send(NET_MSG.READY, { ready: true });
    await waitFor(() => roomA.state.phase === 'AWAIT_SERVE');

    // P1 serves into RALLY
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
    await waitFor(() => roomA.state.phase === 'RALLY');

    // Server spawns a gift box on P1's court
    await waitFor(() => latestSnapA !== null);
    const p1x = latestSnapA!.p[0][0];
    const p1z = latestSnapA!.p[0][2];
    roomA.send(NET_MSG.DEBUG_SPAWN_GIFT_BOX, { x: p1x, z: p1z, item: 'fireball' });

    await waitFor(
      () =>
        eventsA.some((e) => e.type === 'itemSpawn' && e.item === 'fireball') &&
        eventsB.some((e) => e.type === 'itemSpawn' && e.item === 'fireball'),
    );

    // Wait for box to land at P1's position and P1 to pick it up
    let seqA = 1;
    const pickupTimer = setInterval(() => {
      seqA += 1;
      roomA.send(NET_MSG.INPUT, {
        s: seqA,
        mx: 0,
        mz: 0,
        j: false,
        sw: null,
        a: 0,
        as: 0,
        sp: false,
      });
    }, 30);

    try {
      await waitFor(
        () =>
          eventsA.some((e) => e.type === 'itemPickup' && e.item === 'fireball') &&
          eventsB.some((e) => e.type === 'itemPickup' && e.item === 'fireball'),
        8000,
      );
    } finally {
      clearInterval(pickupTimer);
    }

    const spawnA = eventsA.find((e) => e.type === 'itemSpawn');
    const spawnB = eventsB.find((e) => e.type === 'itemSpawn');
    const pickupA = eventsA.find((e) => e.type === 'itemPickup');
    const pickupB = eventsB.find((e) => e.type === 'itemPickup');

    expect(spawnA).toEqual(spawnB);
    expect(pickupA).toEqual(pickupB);
    expect(latestSnapB).not.toBeNull();

    await roomA.leave(true);
    await roomB.leave(true);
  }, 15_000);
});
