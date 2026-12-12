import { createRng } from '../shared/math/rng';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from '../shared/net/validate';

/** Server-side lookup registry mapping 5-character room codes to Colyseus `roomId`s. */
export interface RoomRegistry {
  allocate(roomId: string): string;
  resolve(rawCode: string): string | null;
  getCode(roomId: string): string | null;
  releaseByRoomId(roomId: string): void;
  size(): number;
}

/**
 * Create an isolated room code registry. Each server instance owns its own registry so
 * parallel/sequential tests do not leak room codes across server lifecycles.
 */
export function createRoomRegistry(
  initialSeed = (Date.now() ^ process.pid) >>> 0 || 1,
): RoomRegistry {
  const codeToRoomId = new Map<string, string>();
  const roomIdToCode = new Map<string, string>();
  const rng = createRng(initialSeed);

  return {
    allocate(roomId: string): string {
      const existing = roomIdToCode.get(roomId);
      if (existing !== undefined) {
        return existing;
      }
      const code = generateRoomCode(rng, new Set(codeToRoomId.keys()));
      codeToRoomId.set(code, roomId);
      roomIdToCode.set(roomId, code);
      return code;
    },

    resolve(rawCode: string): string | null {
      const normalized = normalizeRoomCode(rawCode);
      if (normalized === null || !isValidRoomCode(normalized)) {
        return null;
      }
      return codeToRoomId.get(normalized) ?? null;
    },

    getCode(roomId: string): string | null {
      return roomIdToCode.get(roomId) ?? null;
    },

    releaseByRoomId(roomId: string): void {
      const code = roomIdToCode.get(roomId);
      if (code !== undefined) {
        codeToRoomId.delete(code);
        roomIdToCode.delete(roomId);
      }
    },

    size(): number {
      return roomIdToCode.size;
    },
  };
}
