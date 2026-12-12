import { NET_RECONNECT_STORAGE_KEY, NET_RECONNECT_TIMEOUT_S } from '@shared/config';
import type { PlayerIndex } from '@shared/types';

export interface PendingOnlineReconnect {
  wsUrl: string;
  roomId: string;
  roomCode: string;
  reconnectionToken: string;
  localSeat: PlayerIndex;
  droppedAtMs: number;
}

export function savePendingReconnect(entry: PendingOnlineReconnect): void {
  try {
    window.localStorage.setItem(NET_RECONNECT_STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore storage quota/private mode errors.
  }
}

export function clearPendingReconnect(): void {
  try {
    window.localStorage.removeItem(NET_RECONNECT_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function consumePendingReconnect(nowMs: number = Date.now()): PendingOnlineReconnect | null {
  try {
    const raw = window.localStorage.getItem(NET_RECONNECT_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    window.localStorage.removeItem(NET_RECONNECT_STORAGE_KEY);
    const parsed = JSON.parse(raw) as Partial<PendingOnlineReconnect> | null;
    if (
      !parsed ||
      typeof parsed.wsUrl !== 'string' ||
      typeof parsed.roomId !== 'string' ||
      typeof parsed.roomCode !== 'string' ||
      typeof parsed.reconnectionToken !== 'string' ||
      (parsed.localSeat !== 0 && parsed.localSeat !== 1) ||
      typeof parsed.droppedAtMs !== 'number' ||
      !Number.isFinite(parsed.droppedAtMs)
    ) {
      return null;
    }
    const ageMs = nowMs - parsed.droppedAtMs;
    if (ageMs < 0 || ageMs >= NET_RECONNECT_TIMEOUT_S * 1000) {
      return null;
    }
    return parsed as PendingOnlineReconnect;
  } catch {
    return null;
  }
}
