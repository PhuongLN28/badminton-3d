import { NET_DEFAULT_SERVER_PORT } from '@shared/config';

export interface OnlineServerUrls {
  wsUrl: string;
  httpUrl: string;
}

function normalizeServerUrlPair(rawUrl: string): OnlineServerUrls {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (trimmed.startsWith('http://')) {
    return {
      httpUrl: trimmed,
      wsUrl: `ws://${trimmed.slice('http://'.length)}`,
    };
  }
  if (trimmed.startsWith('https://')) {
    return {
      httpUrl: trimmed,
      wsUrl: `wss://${trimmed.slice('https://'.length)}`,
    };
  }
  if (trimmed.startsWith('wss://')) {
    return {
      wsUrl: trimmed,
      httpUrl: `https://${trimmed.slice('wss://'.length)}`,
    };
  }
  if (trimmed.startsWith('ws://')) {
    return {
      wsUrl: trimmed,
      httpUrl: `http://${trimmed.slice('ws://'.length)}`,
    };
  }
  return {
    wsUrl: `ws://${trimmed}`,
    httpUrl: `http://${trimmed}`,
  };
}

/**
 * Resolve Colyseus WebSocket and HTTP URLs:
 * 1. `?server=` query param override (used in E2E & LAN tests)
 * 2. `import.meta.env.VITE_SERVER_URL`
 * 3. Current page host on `NET_DEFAULT_SERVER_PORT` (2567) for seamless LAN play
 */
export function resolveOnlineServerUrls(
  search: string = window.location.search,
  loc: Pick<Location, 'protocol' | 'hostname'> = window.location,
  envServerUrl: string | undefined = import.meta.env.VITE_SERVER_URL as string | undefined,
): OnlineServerUrls {
  const params = new URLSearchParams(search);
  const queryOverride = params.get('server');
  if (queryOverride && queryOverride.trim() !== '') {
    return normalizeServerUrlPair(queryOverride);
  }
  if (typeof envServerUrl === 'string' && envServerUrl.trim() !== '') {
    return normalizeServerUrlPair(envServerUrl);
  }
  const host = loc.hostname || 'localhost';
  const secure = loc.protocol === 'https:';
  const wsProto = secure ? 'wss:' : 'ws:';
  const httpProto = secure ? 'https:' : 'http:';
  return {
    wsUrl: `${wsProto}//${host}:${NET_DEFAULT_SERVER_PORT}`,
    httpUrl: `${httpProto}//${host}:${NET_DEFAULT_SERVER_PORT}`,
  };
}
