import { Client, CloseCode, type Room } from '@colyseus/sdk';
import { NET_MSG } from '@shared/net/protocol';
import type { NetTransport } from '@shared/net/transport';
import { normalizeRoomCode } from '@shared/net/validate';
import type { MatchRoomState } from '../../server/rooms/MatchRoomState';

export type OnlineConnectErrorCode =
  | 'ROOM_FULL'
  | 'ROOM_NOT_FOUND'
  | 'INVALID_CODE'
  | 'CONNECT_FAILED';

export class OnlineNetError extends Error {
  public readonly code: OnlineConnectErrorCode;

  public constructor(code: OnlineConnectErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
  }
}

export function mapColyseusError(err: unknown): OnlineNetError {
  if (err instanceof OnlineNetError) {
    return err;
  }
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : String(err ?? '');

  if (message.includes('ROOM_FULL') || message.includes('is locked')) {
    return new OnlineNetError('ROOM_FULL', message);
  }
  if (message.includes('ROOM_NOT_FOUND') || message.includes('not found')) {
    return new OnlineNetError('ROOM_NOT_FOUND', message);
  }
  return new OnlineNetError('CONNECT_FAILED', message);
}

/** Wrap a Colyseus SDK `Room` as a `NetTransport` for `createOnlineSession`. */
export function createColyseusTransport(room: Room<unknown, MatchRoomState>): NetTransport {
  const msgHandlers = new Set<(type: string, data: unknown) => void>();
  const closeHandlers = new Set<(code?: number, reason?: string) => void>();
  const dropHandlers = new Set<() => void>();
  const reconnectHandlers = new Set<() => void>();
  let open = true;

  const forward = (type: string, payload: unknown): void => {
    for (const h of msgHandlers) {
      h(type, payload);
    }
  };

  const unsubs: Array<() => void> = [
    room.onMessage(NET_MSG.SNAP, (data) => forward(NET_MSG.SNAP, data)),
    room.onMessage(NET_MSG.EV, (data) => forward(NET_MSG.EV, data)),
    room.onMessage(NET_MSG.PONG, (data) => forward(NET_MSG.PONG, data)),
  ];

  const dropSub = room.onDrop(() => {
    open = false;
    for (const h of dropHandlers) h();
  });
  const reconnectSub = room.onReconnect(() => {
    open = true;
    for (const h of reconnectHandlers) h();
  });
  const leaveSub = room.onLeave((code, reason) => {
    open = false;
    for (const h of closeHandlers) h(code, reason);
  });

  const unsubAll = (): void => {
    for (const u of unsubs) u();
    dropSub.clear();
    reconnectSub.clear();
    leaveSub.clear();
  };

  return {
    get connected(): boolean {
      return open && room.connection.isOpen;
    },
    send(type: string, data: unknown): void {
      if (!open || !room.connection.isOpen) {
        return;
      }
      room.send(type, data);
    },
    onMessage(handler): () => void {
      msgHandlers.add(handler);
      return () => msgHandlers.delete(handler);
    },
    onClose(handler): () => void {
      closeHandlers.add(handler);
      return () => closeHandlers.delete(handler);
    },
    onDrop(handler): () => void {
      dropHandlers.add(handler);
      return () => dropHandlers.delete(handler);
    },
    onReconnect(handler): () => void {
      reconnectHandlers.add(handler);
      return () => reconnectHandlers.delete(handler);
    },
    close(): void {
      open = false;
      unsubAll();
      if (room.connection.isOpen) {
        void room.leave(true).catch(() => {});
      }
    },
  };
}

export async function createPrivateRoom(
  wsUrl: string,
  options?: { seed?: number },
): Promise<Room<unknown, MatchRoomState>> {
  try {
    const client = new Client(wsUrl);
    return await client.create<MatchRoomState>('match', {
      mode: 'private',
      ...(options?.seed !== undefined ? { seed: options.seed } : {}),
    });
  } catch (err) {
    throw mapColyseusError(err);
  }
}

export async function joinRoomByCode(
  wsUrl: string,
  httpUrl: string,
  rawCode: string,
): Promise<Room<unknown, MatchRoomState>> {
  const code = normalizeRoomCode(rawCode);
  if (code === null) {
    throw new OnlineNetError('INVALID_CODE');
  }
  let res: Response;
  try {
    res = await fetch(`${httpUrl}/api/code/${encodeURIComponent(code)}`);
  } catch (err) {
    throw mapColyseusError(err);
  }
  if (res.status === 404) {
    throw new OnlineNetError('ROOM_NOT_FOUND');
  }
  if (!res.ok) {
    throw new OnlineNetError('CONNECT_FAILED');
  }
  const body = (await res.json()) as { roomId?: unknown };
  if (typeof body.roomId !== 'string' || body.roomId === '') {
    throw new OnlineNetError('ROOM_NOT_FOUND');
  }
  try {
    const client = new Client(wsUrl);
    return await client.joinById<MatchRoomState>(body.roomId);
  } catch (err) {
    throw mapColyseusError(err);
  }
}

export async function joinQuickMatch(wsUrl: string): Promise<Room<unknown, MatchRoomState>> {
  try {
    const client = new Client(wsUrl);
    return await client.joinOrCreate<MatchRoomState>('match', { mode: 'quick' });
  } catch (err) {
    throw mapColyseusError(err);
  }
}

export async function reconnectToRoom(
  wsUrl: string,
  reconnectionToken: string,
): Promise<Room<unknown, MatchRoomState>> {
  try {
    const client = new Client(wsUrl);
    return await client.reconnect<MatchRoomState>(reconnectionToken);
  } catch (err) {
    throw mapColyseusError(err);
  }
}

export { CloseCode };
