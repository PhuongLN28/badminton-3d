import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import { NET_BANDWIDTH_BUDGET_BYTES_PER_S } from '@shared/config';
import { NET_MSG } from '@shared/net/protocol';
import { createBadmintonServer, type RunningBadmintonServer } from '../../src/server/createServer';
import type { MatchRoomState } from '../../src/server/rooms/MatchRoomState';

async function waitFor(predicate: () => boolean, timeoutMs = 8000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`waitFor timed out after ${timeoutMs} ms`);
}

function attachWsByteMeter(room: { connection: { transport: unknown } }): {
  sentBytes: () => number;
  receivedBytes: () => number;
} {
  let tx = 0;
  let rx = 0;
  const transport = room.connection.transport as {
    ws?: {
      addEventListener?: (ev: string, cb: (evt: { data: unknown }) => void) => void;
      on?: (ev: string, cb: (data: Buffer | ArrayBuffer | Uint8Array | string) => void) => void;
      send?: (data: Buffer | ArrayBuffer | Uint8Array | string) => void;
    };
  };
  const ws = transport.ws;
  if (!ws) {
    throw new Error('Expected underlying WebSocket instance on transport');
  }

  const byteLenOf = (data: unknown): number => {
    if (typeof data === 'string') return Buffer.byteLength(data);
    if (data instanceof Uint8Array) return data.byteLength;
    if (data instanceof ArrayBuffer) return data.byteLength;
    if (Buffer.isBuffer(data)) return data.byteLength;
    return 0;
  };

  if (typeof ws.on === 'function') {
    ws.on('message', (data) => {
      rx += byteLenOf(data);
    });
  } else if (typeof ws.addEventListener === 'function') {
    ws.addEventListener('message', (evt) => {
      rx += byteLenOf(evt.data);
    });
  }

  if (typeof ws.send === 'function') {
    const origSend = ws.send.bind(ws);
    ws.send = (data) => {
      tx += byteLenOf(data);
      origSend(data);
    };
  }

  return {
    sentBytes: () => tx,
    receivedBytes: () => rx,
  };
}

describe('Online Fun-mode WebSocket bandwidth (P12-I06)', () => {
  let running: RunningBadmintonServer;

  beforeAll(async () => {
    running = await createBadmintonServer({ port: 0, hostname: '127.0.0.1' });
  });

  afterAll(async () => {
    await running.close();
  });

  it('P12-I06: đo băng thông 30s ở chế độ Vui < 15 KB/s mỗi client', async () => {
    const clientA = new Client(running.wsUrl);
    const clientB = new Client(running.wsUrl);

    const roomA = await clientA.create<MatchRoomState>('match', { mode: 'private', seed: 20261212 });
    roomA.onMessage(NET_MSG.SNAP, () => {});
    roomA.onMessage(NET_MSG.EV, () => {});
    roomA.onMessage(NET_MSG.PONG, () => {});
    const roomB = await clientB.joinById<MatchRoomState>(roomA.roomId);
    roomB.onMessage(NET_MSG.SNAP, () => {});
    roomB.onMessage(NET_MSG.EV, () => {});
    roomB.onMessage(NET_MSG.PONG, () => {});

    const meterA = attachWsByteMeter(roomA);
    const meterB = attachWsByteMeter(roomB);

    await waitFor(
      () => Boolean(roomA.state?.seat0?.connected) && Boolean(roomA.state?.seat1?.connected),
    );

    roomA.send(NET_MSG.LOBBY, {
      ruleset: 'fun',
      pointsToWin: 21,
      gamesToWin: 3,
      character: 'minh',
    });
    roomB.send(NET_MSG.LOBBY, { character: 'lan' });
    await waitFor(() => roomA.state.ruleset === 'fun' && roomB.state.ruleset === 'fun');

    roomA.send(NET_MSG.READY, { ready: true });
    roomB.send(NET_MSG.READY, { ready: true });
    await waitFor(() => roomA.state.phase === 'AWAIT_SERVE');

    const startRxA = meterA.receivedBytes();
    const startTxA = meterA.sentBytes();
    const startRxB = meterB.receivedBytes();
    const startTxB = meterB.sentBytes();

    const durationMs = 30_000;
    const stepMs = 1000 / 60;
    let seqA = 0;
    let seqB = 0;
    const tStart = Date.now();
    let tickIdx = 0;

    while (Date.now() - tStart < durationMs) {
      tickIdx += 1;
      seqA += 1;
      seqB += 1;
      const dir = (tickIdx % 120) < 60 ? 1 : -1;
      const swing = tickIdx % 45 === 1 ? 'high' : null;
      roomA.send(NET_MSG.INPUT, {
        s: seqA,
        mx: dir * 0.5,
        mz: (tickIdx % 80) < 40 ? 0.5 : -0.5,
        j: false,
        sw: swing,
        a: 0,
        as: 0,
        sp: false,
      });
      roomB.send(NET_MSG.INPUT, {
        s: seqB,
        mx: -dir * 0.5,
        mz: (tickIdx % 90) < 45 ? -0.5 : 0.5,
        j: false,
        sw: swing,
        a: 0,
        as: 0,
        sp: false,
      });
      if (tickIdx % 120 === 0) {
        roomA.send(NET_MSG.PING, { c: Date.now() });
        roomB.send(NET_MSG.PING, { c: Date.now() });
      }
      await new Promise((r) => setTimeout(r, stepMs));
    }

    const elapsedS = (Date.now() - tStart) / 1000;
    const aTotalBps = ((meterA.receivedBytes() - startRxA) + (meterA.sentBytes() - startTxA)) / elapsedS;
    const bTotalBps = ((meterB.receivedBytes() - startRxB) + (meterB.sentBytes() - startTxB)) / elapsedS;
    const aRxBps = (meterA.receivedBytes() - startRxA) / elapsedS;
    const bRxBps = (meterB.receivedBytes() - startRxB) / elapsedS;

    console.info(
      `[P12-I06] elapsed=${elapsedS.toFixed(1)}s clientA=${(aTotalBps / 1000).toFixed(2)} KB/s (rx=${(aRxBps / 1000).toFixed(2)}), clientB=${(bTotalBps / 1000).toFixed(2)} KB/s (rx=${(bRxBps / 1000).toFixed(2)})`,
    );

    expect(aTotalBps).toBeLessThan(NET_BANDWIDTH_BUDGET_BYTES_PER_S);
    expect(bTotalBps).toBeLessThan(NET_BANDWIDTH_BUDGET_BYTES_PER_S);

    await roomA.leave(true);
    await roomB.leave(true);
  }, 45_000);
});
