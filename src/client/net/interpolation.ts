import {
  NET_INTERP_BUFFER_SIZE,
  NET_INTERP_DELAY_MS,
  NET_MAX_EXTRAP_MS,
  STAMINA_MAX,
} from '@shared/config';
import type { DecodedPlayerTuple } from '@shared/net/protocol';
import type { SwingKind, SwingPhase } from '@shared/types';

/** Sampled opponent render pose produced by `RemotePlayerInterpolator`. */
export interface InterpolatedPlayerPose {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  swingPhase: SwingPhase;
  swingKind: SwingKind | null;
  swingElapsedTicks: number;
  stamina: number;
  sprintLocked: boolean;
  extrapolating: boolean;
  frozen: boolean;
}

interface SnapshotEntry {
  timeMs: number;
  player: DecodedPlayerTuple;
}

/** Remote player snapshot interpolator with 100 ms render delay and 250 ms max extrapolation (`GAME_SPEC §9.3`). */
export interface RemotePlayerInterpolator {
  push(timeMs: number, player: Readonly<DecodedPlayerTuple>): void;
  sample(nowMs: number, out?: InterpolatedPlayerPose): InterpolatedPlayerPose;
  reset(initial?: Readonly<DecodedPlayerTuple>, timeMs?: number): void;
  size(): number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function writeDefaultPose(out: InterpolatedPlayerPose): InterpolatedPlayerPose {
  out.x = 0;
  out.y = 0;
  out.z = 0;
  out.vx = 0;
  out.vy = 0;
  out.vz = 0;
  out.grounded = true;
  out.swingPhase = 'READY';
  out.swingKind = null;
  out.swingElapsedTicks = 0;
  out.stamina = STAMINA_MAX;
  out.sprintLocked = false;
  out.extrapolating = false;
  out.frozen = false;
  return out;
}

/** Create an interpolator buffering remote player snapshots (`GAME_SPEC §9.3`, `P12-U04`). */
export function createRemotePlayerInterpolator(): RemotePlayerInterpolator {
  const buffer: SnapshotEntry[] = [];

  return {
    push(timeMs, player) {
      if (!Number.isFinite(timeMs)) {
        return;
      }
      const copy: DecodedPlayerTuple = { ...player };
      if (buffer.length > 0 && timeMs < buffer[buffer.length - 1]!.timeMs) {
        // Ignore out-of-order snapshot
        return;
      }
      if (buffer.length > 0 && timeMs === buffer[buffer.length - 1]!.timeMs) {
        buffer[buffer.length - 1]!.player = copy;
        return;
      }
      buffer.push({ timeMs, player: copy });
      while (buffer.length > NET_INTERP_BUFFER_SIZE) {
        buffer.shift();
      }
    },

    reset(initial, timeMs = 0) {
      buffer.length = 0;
      if (initial !== undefined) {
        buffer.push({ timeMs, player: { ...initial } });
      }
    },

    size: () => buffer.length,

    sample(nowMs, out) {
      const target: InterpolatedPlayerPose = out ?? writeDefaultPose({} as InterpolatedPlayerPose);
      if (buffer.length === 0) {
        return writeDefaultPose(target);
      }

      const renderTimeMs = nowMs - NET_INTERP_DELAY_MS;
      const oldest = buffer[0]!;
      const latest = buffer[buffer.length - 1]!;

      if (renderTimeMs <= oldest.timeMs) {
        const p = oldest.player;
        target.x = p.x;
        target.y = p.y;
        target.z = p.z;
        target.vx = p.vx;
        target.vy = p.vy;
        target.vz = p.vz;
        target.grounded = p.grounded;
        target.swingPhase = p.swingPhase;
        target.swingKind = p.swingKind;
        target.swingElapsedTicks = p.swingElapsedTicks;
        target.stamina = p.stamina;
        target.sprintLocked = p.sprintLocked;
        target.extrapolating = false;
        target.frozen = false;
        return target;
      }

      if (renderTimeMs <= latest.timeMs) {
        // Find bracketing pair [a, b]
        let idx = 0;
        for (let i = 0; i < buffer.length - 1; i += 1) {
          if (buffer[i + 1]!.timeMs >= renderTimeMs) {
            idx = i;
            break;
          }
        }
        const a = buffer[idx]!;
        const b = buffer[Math.min(idx + 1, buffer.length - 1)]!;
        const span = b.timeMs - a.timeMs;
        const t = span > 0 ? Math.max(0, Math.min(1, (renderTimeMs - a.timeMs) / span)) : 0;
        const pa = a.player;
        const pb = b.player;
        const discrete = t >= 0.5 ? pb : pa;

        target.x = lerp(pa.x, pb.x, t);
        target.y = Math.max(0, lerp(pa.y, pb.y, t));
        target.z = lerp(pa.z, pb.z, t);
        target.vx = lerp(pa.vx, pb.vx, t);
        target.vy = lerp(pa.vy, pb.vy, t);
        target.vz = lerp(pa.vz, pb.vz, t);
        target.grounded = discrete.grounded;
        target.swingPhase = discrete.swingPhase;
        target.swingKind = discrete.swingKind;
        target.swingElapsedTicks = discrete.swingElapsedTicks;
        target.stamina = lerp(pa.stamina, pb.stamina, t);
        target.sprintLocked = discrete.sprintLocked;
        target.extrapolating = false;
        target.frozen = false;
        return target;
      }

      // Extrapolation past latest snapshot: cap at NET_MAX_EXTRAP_MS (250 ms) then freeze
      const rawExtraMs = renderTimeMs - latest.timeMs;
      const frozen = rawExtraMs > NET_MAX_EXTRAP_MS;
      const clampedExtraS = (frozen ? NET_MAX_EXTRAP_MS : rawExtraMs) / 1000;
      const p = latest.player;

      target.x = p.x + p.vx * clampedExtraS;
      target.y = Math.max(0, p.y + p.vy * clampedExtraS);
      target.z = p.z + p.vz * clampedExtraS;
      target.vx = frozen ? 0 : p.vx;
      target.vy = frozen ? 0 : p.vy;
      target.vz = frozen ? 0 : p.vz;
      target.grounded = target.y <= 0 ? true : p.grounded;
      target.swingPhase = p.swingPhase;
      target.swingKind = p.swingKind;
      target.swingElapsedTicks = p.swingElapsedTicks;
      target.stamina = p.stamina;
      target.sprintLocked = p.sprintLocked;
      target.extrapolating = !frozen;
      target.frozen = frozen;
      return target;
    },
  };
}
