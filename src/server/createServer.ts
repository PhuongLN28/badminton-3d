import http, { type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  createEndpoint,
  createRouter,
  defineRoom,
  defineServer,
  type Server,
} from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { NET_DEFAULT_SERVER_PORT } from '../shared/config';
import { createRoomRegistry, type RoomRegistry } from './roomRegistry';
import { createBoundMatchRoom } from './rooms/MatchRoom';

export interface BadmintonServerOptions {
  port?: number;
  hostname?: string;
  greet?: boolean;
  latencyMs?: number;
}

export interface RunningBadmintonServer {
  readonly server: Server;
  readonly httpServer: HttpServer;
  readonly port: number;
  readonly httpUrl: string;
  readonly wsUrl: string;
  readonly registry: RoomRegistry;
  close(): Promise<void>;
}

/** Create, configure, and start a Colyseus Badminton 3D server instance. */
export async function createBadmintonServer(
  options: BadmintonServerOptions = {},
): Promise<RunningBadmintonServer> {
  const port = options.port ?? NET_DEFAULT_SERVER_PORT;
  const hostname = options.hostname ?? '0.0.0.0';
  const registry = createRoomRegistry();
  const httpServer = http.createServer();
  const startedAtMs = Date.now();
  const BoundMatchRoom = createBoundMatchRoom(registry);

  const health = createEndpoint('/health', { method: 'GET' }, async () => {
    const payload = {
      ok: true,
      rooms: registry.size(),
      uptimeS: Math.floor((Date.now() - startedAtMs) / 1000),
    };
    return Response.json(payload, { status: 200 });
  });

  const lookupCode = createEndpoint('/api/code/:code', { method: 'GET' }, async (ctx) => {
    const rawCode = typeof ctx.params.code === 'string' ? ctx.params.code : '';
    const roomId = registry.resolve(rawCode);
    if (roomId === null) {
      return Response.json({ error: 'ROOM_NOT_FOUND' }, { status: 404 });
    }
    return Response.json(
      {
        roomId,
        code: registry.getCode(roomId) ?? rawCode.trim().toUpperCase(),
      },
      { status: 200 },
    );
  });

  const routes = createRouter({ health, lookupCode });

  const server = defineServer({
    transport: new WebSocketTransport({ server: httpServer }),
    rooms: {
      match: defineRoom(BoundMatchRoom),
    },
    routes,
    gracefullyShutdown: false,
    greet: options.greet ?? false,
  });

  if (options.latencyMs !== undefined && options.latencyMs > 0) {
    server.simulateLatency(options.latencyMs);
  }

  await server.listen(port, hostname);
  const address = httpServer.address() as AddressInfo | null;
  const boundPort = address?.port ?? port;
  const urlHost = hostname === '0.0.0.0' || hostname === '::' ? '127.0.0.1' : hostname;

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) {
      return;
    }
    closed = true;
    await server.gracefullyShutdown(false);
    await new Promise<void>((resolve) => {
      if (!httpServer.listening) {
        resolve();
        return;
      }
      httpServer.close(() => resolve());
    });
  };

  return {
    server,
    httpServer,
    port: boundPort,
    httpUrl: `http://${urlHost}:${boundPort}`,
    wsUrl: `ws://${urlHost}:${boundPort}`,
    registry,
    close,
  };
}
