import { createRng, type SeededRng } from '../math/rng';
import { utf8ByteLength } from './protocol';
import type { NetByteStats, NetTransport } from './transport';

/** Configuration for the deterministic in-memory mock transport pair. */
export interface MockTransportOptions {
  /** Base one-way network latency in milliseconds (e.g., 40 ms = 80 ms RTT). */
  oneWayLatencyMs: number;
  /** Symmetric uniform one-way jitter in milliseconds (e.g., ±10 ms => ±20 ms RTT). */
  oneWayJitterMs: number;
  /** Probability in `[0, 1]` of dropping each transmitted packet. */
  packetLossRate: number;
  /** Deterministic RNG seed controlling jitter and packet loss. */
  seed: number;
}

interface QueuedPacket {
  deliverAtMs: number;
  seqOrder: number;
  targetSide: 'client' | 'server';
  type: string;
  payloadJson: string;
  byteLen: number;
}

/** Pair of linked deterministic `NetTransport` endpoints plus a manual simulation clock. */
export interface MockTransportPair {
  readonly client: NetTransport;
  readonly server: NetTransport;
  /** Advance mock network clock by `dtMs` and deliver any packets due up to the new time. */
  advanceMs(dtMs: number): void;
  /** Current simulated mock network time (ms). */
  nowMs(): number;
  /** Advance clock far enough to deliver every currently queued packet. */
  flush(): void;
  /** Packet drop/delivery counters for diagnostics. */
  getStats(): {
    sentPackets: number;
    droppedPackets: number;
    deliveredPackets: number;
    clientBytes: Readonly<NetByteStats>;
    serverBytes: Readonly<NetByteStats>;
  };
}

/**
 * Create a deterministic in-memory bidirectional `NetTransport` pair with configurable
 * one-way latency, jitter, and packet loss (`P12-I01`). Purely deterministic (zero timers or wall clocks).
 */
export function createMockTransportPair(options: Readonly<MockTransportOptions>): MockTransportPair {
  const rng: SeededRng = createRng(options.seed);
  const latencyMs = Math.max(0, options.oneWayLatencyMs);
  const jitterMs = Math.max(0, options.oneWayJitterMs);
  const lossRate = Math.max(0, Math.min(1, options.packetLossRate));

  let clockMs = 0;
  let seqCounter = 0;
  let sentPackets = 0;
  let droppedPackets = 0;
  let deliveredPackets = 0;
  let isClosed = false;

  const queue: QueuedPacket[] = [];
  const clientBytes: NetByteStats = { sentBytes: 0, receivedBytes: 0 };
  const serverBytes: NetByteStats = { sentBytes: 0, receivedBytes: 0 };

  const clientMsgHandlers = new Set<(type: string, data: unknown) => void>();
  const serverMsgHandlers = new Set<(type: string, data: unknown) => void>();
  const clientCloseHandlers = new Set<(code?: number, reason?: string) => void>();
  const serverCloseHandlers = new Set<(code?: number, reason?: string) => void>();

  const enqueue = (targetSide: 'client' | 'server', type: string, data: unknown): void => {
    if (isClosed) {
      return;
    }
    const payloadJson = JSON.stringify(data === undefined ? null : data);
    const byteLen = utf8ByteLength(type) + utf8ByteLength(payloadJson);
    if (targetSide === 'server') {
      clientBytes.sentBytes += byteLen;
    } else {
      serverBytes.sentBytes += byteLen;
    }
    sentPackets += 1;

    if (lossRate > 0 && rng.next() < lossRate) {
      droppedPackets += 1;
      return;
    }

    const jitter = jitterMs > 0 ? (rng.next() * 2 - 1) * jitterMs : 0;
    const delay = Math.max(0, latencyMs + jitter);
    seqCounter += 1;
    queue.push({
      deliverAtMs: clockMs + delay,
      seqOrder: seqCounter,
      targetSide,
      type,
      payloadJson,
      byteLen,
    });
    queue.sort((a, b) =>
      a.deliverAtMs !== b.deliverAtMs ? a.deliverAtMs - b.deliverAtMs : a.seqOrder - b.seqOrder,
    );
  };

  const deliverDue = (): void => {
    while (queue.length > 0 && queue[0]!.deliverAtMs <= clockMs) {
      const pkt = queue.shift()!;
      if (isClosed) {
        continue;
      }
      deliveredPackets += 1;
      const parsed: unknown = JSON.parse(pkt.payloadJson);
      if (pkt.targetSide === 'client') {
        clientBytes.receivedBytes += pkt.byteLen;
        for (const h of clientMsgHandlers) {
          h(pkt.type, parsed);
        }
      } else {
        serverBytes.receivedBytes += pkt.byteLen;
        for (const h of serverMsgHandlers) {
          h(pkt.type, parsed);
        }
      }
    }
  };

  const closeBoth = (): void => {
    if (isClosed) {
      return;
    }
    isClosed = true;
    queue.length = 0;
    for (const h of clientCloseHandlers) {
      h(1000, 'closed');
    }
    for (const h of serverCloseHandlers) {
      h(1000, 'closed');
    }
  };

  const makeEndpoint = (
    side: 'client' | 'server',
    msgSet: Set<(type: string, data: unknown) => void>,
    closeSet: Set<(code?: number, reason?: string) => void>,
    bytes: NetByteStats,
  ): NetTransport => ({
    get connected(): boolean {
      return !isClosed;
    },
    send(type, data) {
      enqueue(side === 'client' ? 'server' : 'client', type, data);
    },
    onMessage(handler) {
      msgSet.add(handler);
      return () => {
        msgSet.delete(handler);
      };
    },
    onClose(handler) {
      closeSet.add(handler);
      return () => {
        closeSet.delete(handler);
      };
    },
    close: closeBoth,
    getByteStats: () => ({ ...bytes }),
  });

  const client = makeEndpoint('client', clientMsgHandlers, clientCloseHandlers, clientBytes);
  const server = makeEndpoint('server', serverMsgHandlers, serverCloseHandlers, serverBytes);

  return {
    client,
    server,
    advanceMs(dtMs) {
      if (!Number.isFinite(dtMs) || dtMs < 0) {
        return;
      }
      clockMs += dtMs;
      deliverDue();
    },
    nowMs: () => clockMs,
    flush() {
      if (queue.length === 0) {
        return;
      }
      const maxDeliver = queue[queue.length - 1]!.deliverAtMs;
      if (maxDeliver > clockMs) {
        clockMs = maxDeliver;
      }
      deliverDue();
    },
    getStats: () => ({
      sentPackets,
      droppedPackets,
      deliveredPackets,
      clientBytes: { ...clientBytes },
      serverBytes: { ...serverBytes },
    }),
  };
}
