import { NET_DEFAULT_SERVER_PORT } from '../shared/config';
import { createBadmintonServer } from './createServer';

function parsePort(raw: string | undefined): number {
  const parsed = raw !== undefined ? Number(raw) : NaN;
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535
    ? parsed
    : NET_DEFAULT_SERVER_PORT;
}

function parseLatency(raw: string | undefined): number | undefined {
  if (raw === undefined || raw === '') {
    return undefined;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

async function main(): Promise<void> {
  const port = parsePort(process.env.PORT);
  const hostname = process.env.HOST || '0.0.0.0';
  const latencyMs = parseLatency(process.env.COLYSEUS_LATENCY);

  const running = await createBadmintonServer({
    port,
    hostname,
    greet: true,
    ...(latencyMs !== undefined ? { latencyMs } : {}),
  });

  console.info(
    `[badminton-server] listening on ${hostname}:${running.port} (ws://localhost:${running.port})`,
  );

  const shutdown = (): void => {
    void running.close().finally(() => {
      process.exit(0);
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

const isEntrypoint =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));

if (isEntrypoint) {
  void main();
}
