import {
  DT,
  NET_SHUTTLE_CORRECTION_MIN_M,
  NET_SHUTTLE_MAX_FASTFORWARD_TICKS,
  NET_SHUTTLE_SMOOTH_DURATION_S,
  NET_SHUTTLE_SNAP_M,
  PHYSICS_HZ,
} from '@shared/config';
import { copyQuatOut, quatIdentity } from '@shared/math/quat';
import type { DecodedShuttleTuple } from '@shared/net/protocol';
import { initialShuttleOrientation, shuttleOrientation } from '@shared/physics/orientation';
import {
  DEFAULT_PHYSICS_CONFIG,
  copyShuttleState,
  createShuttleScratch,
  createShuttleState,
  shuttleVtForType,
  spawnShuttleState,
  stepShuttle,
  type PhysicsConfig,
  type ShuttleState,
} from '@shared/physics/shuttle';
import type { Quat, ReadonlyVec3, ShuttleType, SimEvent, Vec3 } from '@shared/types';

/** Renderable shuttle output including visual smoothing offset and flight flags. */
export interface OnlineShuttleRenderState {
  readonly pos: Vec3;
  readonly vel: Vec3;
  readonly quat: Quat;
  state: 'idle' | 'flying' | 'grounded';
  type: ShuttleType;
  shuttleHeld: boolean;
  fireball: boolean;
}

/** Deterministic client shuttle simulator synced from `ev.hit` & 30 Hz `snap` (`GAME_SPEC §9.3`). */
export interface OnlineShuttleSync {
  setShuttleType(type: ShuttleType): void;
  setRttMs(rttMs: number): void;
  onHit(
    ev: Extract<SimEvent, { type: 'hit' }>,
    nowMs: number,
    slowMoScale: number,
    fireball: boolean,
  ): void;
  onLand(ev: Extract<SimEvent, { type: 'land' }>): void;
  onSnap(
    snapTick: number,
    decoded: Readonly<DecodedShuttleTuple>,
    nowMs: number,
    slowMoScale: number,
  ): void;
  step(nowMs: number, renderDtS: number, slowMoScale: number): void;
  reset(): void;
  getPhysicsConfig(): Readonly<PhysicsConfig>;
  getAuthoritativeShuttle(): Readonly<ShuttleState>;
  getRenderState(out?: OnlineShuttleRenderState): OnlineShuttleRenderState;
}

/** Create an online shuttle synchronizer (`GAME_SPEC §9.3`). */
export function createOnlineShuttleSync(): OnlineShuttleSync {
  const shuttle = createShuttleState();
  const tempShuttle = createShuttleState();
  const scratch = createShuttleScratch();
  const physicsCfg: { -readonly [K in keyof PhysicsConfig]: PhysicsConfig[K] } = {
    ...DEFAULT_PHYSICS_CONFIG,
  };

  let shuttleHeld = false;
  let fireball = false;
  let rttMs = 0;
  let hasRtt = false;
  let hasClockOffset = false;
  let serverTickOffset = 0; // estServerTick - nowMs * 0.12
  let lastHitTick = -1;
  let simClockMs = -1;
  let simAccumS = 0;

  const smoothOffset: Vec3 = { x: 0, y: 0, z: 0 };
  let smoothRemainingS = 0;

  const estimateServerTick = (nowMs: number): number => {
    if (!hasClockOffset) {
      return lastHitTick >= 0 ? lastHitTick : 0;
    }
    return nowMs * (PHYSICS_HZ / 1000) + serverTickOffset;
  };

  const applyCorrectionOffset = (prevX: number, prevY: number, prevZ: number): void => {
    const dx = prevX - shuttle.pos.x;
    const dy = prevY - shuttle.pos.y;
    const dz = prevZ - shuttle.pos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= NET_SHUTTLE_CORRECTION_MIN_M) {
      return;
    }
    if (dist > NET_SHUTTLE_SNAP_M) {
      smoothOffset.x = 0;
      smoothOffset.y = 0;
      smoothOffset.z = 0;
      smoothRemainingS = 0;
      return;
    }
    smoothOffset.x = dx;
    smoothOffset.y = dy;
    smoothOffset.z = dz;
    smoothRemainingS = NET_SHUTTLE_SMOOTH_DURATION_S;
  };

  const fastForwardState = (
    target: ShuttleState,
    ticks: number,
    dtS: number,
    slowMoScale: number,
  ): void => {
    const clamped = Math.max(0, Math.min(NET_SHUTTLE_MAX_FASTFORWARD_TICKS, ticks));
    const whole = Math.floor(clamped);
    const frac = clamped - whole;
    const effDt = dtS * slowMoScale;
    for (let i = 0; i < whole; i += 1) {
      if (target.state !== 'flying') {
        break;
      }
      stepShuttle(target, effDt, physicsCfg, scratch, 0, 0);
      if (target.state === 'flying') {
        shuttleOrientation(target.quat, target.vel, effDt, target.quat);
      }
    }
    if (frac > 1e-4 && target.state === 'flying') {
      const fracDt = effDt * frac;
      stepShuttle(target, fracDt, physicsCfg, scratch, 0, 0);
      if (target.state === 'flying') {
        shuttleOrientation(target.quat, target.vel, fracDt, target.quat);
      }
    }
  };

  const advanceShuttleSimTo = (nowMs: number, slowMoScale: number): void => {
    if (simClockMs < 0) {
      simClockMs = nowMs;
      return;
    }
    if (nowMs > simClockMs) {
      simAccumS += (nowMs - simClockMs) / 1000;
      simClockMs = nowMs;
    }
    if (shuttle.state === 'flying' && !shuttleHeld) {
      const effDt = DT * slowMoScale;
      while (simAccumS + 1e-9 >= DT) {
        simAccumS -= DT;
        if (shuttle.state === 'flying') {
          stepShuttle(shuttle, effDt, physicsCfg, scratch, 0, 0);
          if (shuttle.state === 'flying') {
            shuttleOrientation(shuttle.quat, shuttle.vel, effDt, shuttle.quat);
          }
        }
      }
    } else {
      simAccumS = 0;
    }
  };

  return {
    setShuttleType(type) {
      shuttle.type = type;
      tempShuttle.type = type;
      physicsCfg.vt = shuttleVtForType(type);
    },

    setRttMs(nextRttMs) {
      if (Number.isFinite(nextRttMs) && nextRttMs >= 0) {
        rttMs = nextRttMs;
        if (!hasRtt) {
          hasRtt = true;
          hasClockOffset = false;
        }
      }
    },

    onHit(ev, nowMs, slowMoScale, isFireball) {
      lastHitTick = ev.tick;
      shuttleHeld = false;
      fireball = isFireball;
      spawnShuttleState(shuttle, ev.contact, ev.v0, physicsCfg);
      smoothOffset.x = 0;
      smoothOffset.y = 0;
      smoothOffset.z = 0;
      smoothRemainingS = 0;
      simClockMs = nowMs;
      simAccumS = 0;

      if (hasClockOffset) {
        const estTick = estimateServerTick(nowMs);
        const catchup = Math.max(0, estTick - ev.tick);
        fastForwardState(shuttle, catchup, DT, slowMoScale);
      }
    },

    onLand(ev) {
      shuttleHeld = false;
      fireball = false;
      shuttle.pos.x = ev.x;
      shuttle.pos.y = 0;
      shuttle.pos.z = ev.z;
      shuttle.vel.x = 0;
      shuttle.vel.y = 0;
      shuttle.vel.z = 0;
      shuttle.state = 'grounded';
      smoothOffset.x = 0;
      smoothOffset.y = 0;
      smoothOffset.z = 0;
      smoothRemainingS = 0;
    },

    onSnap(snapTick, decoded, nowMs, slowMoScale) {
      advanceShuttleSimTo(nowMs, slowMoScale);
      const sampleEstTick = snapTick + (Math.max(0, rttMs) / 2000) * PHYSICS_HZ;
      const sampleOffset = sampleEstTick - nowMs * (PHYSICS_HZ / 1000);
      serverTickOffset = hasClockOffset
        ? serverTickOffset * 0.9 + sampleOffset * 0.1
        : sampleOffset;
      hasClockOffset = true;

      shuttleHeld = decoded.shuttleHeld;
      fireball = decoded.fireball;

      const prevVisX = shuttle.pos.x + smoothOffset.x;
      const prevVisY = shuttle.pos.y + smoothOffset.y;
      const prevVisZ = shuttle.pos.z + smoothOffset.z;

      if (decoded.shuttleHeld || decoded.state !== 'flying') {
        shuttle.pos.x = decoded.x;
        shuttle.pos.y = decoded.y;
        shuttle.pos.z = decoded.z;
        shuttle.vel.x = decoded.vx;
        shuttle.vel.y = decoded.vy;
        shuttle.vel.z = decoded.vz;
        shuttle.state = decoded.state;
        if (decoded.shuttleHeld) {
          shuttle.quat.x = 0;
          shuttle.quat.y = 0;
          shuttle.quat.z = 0;
          shuttle.quat.w = 1;
        }
        smoothOffset.x = 0;
        smoothOffset.y = 0;
        smoothOffset.z = 0;
        smoothRemainingS = 0;
        simClockMs = nowMs;
        simAccumS = 0;
        return;
      }

      // Server shuttle is flying: fast-forward server snap to smoothed estimated server tick
      tempShuttle.pos.x = decoded.x;
      tempShuttle.pos.y = decoded.y;
      tempShuttle.pos.z = decoded.z;
      tempShuttle.vel.x = decoded.vx;
      tempShuttle.vel.y = decoded.vy;
      tempShuttle.vel.z = decoded.vz;
      tempShuttle.state = 'flying';
      initialShuttleOrientation(tempShuttle.vel, tempShuttle.quat);

      const forwardTicks = Math.max(0, estimateServerTick(nowMs) - snapTick);
      fastForwardState(tempShuttle, forwardTicks, DT, slowMoScale);

      if (shuttle.state !== 'flying') {
        // Missed ev.hit (e.g. packet loss or late join): adopt server state cleanly
        copyShuttleState(shuttle, tempShuttle);
        smoothOffset.x = 0;
        smoothOffset.y = 0;
        smoothOffset.z = 0;
        smoothRemainingS = 0;
        simClockMs = nowMs;
        simAccumS = 0;
        return;
      }

      // If a newer local hit was already applied ahead of this snapshot, don't overwrite with stale pre-hit state
      if (lastHitTick > snapTick) {
        return;
      }

      const dx = tempShuttle.pos.x - shuttle.pos.x;
      const dy = tempShuttle.pos.y - shuttle.pos.y;
      const dz = tempShuttle.pos.z - shuttle.pos.z;
      const dist = Math.hypot(dx, dy, dz);

      if (dist > NET_SHUTTLE_CORRECTION_MIN_M) {
        copyShuttleState(shuttle, tempShuttle);
        applyCorrectionOffset(prevVisX, prevVisY, prevVisZ);
        simClockMs = nowMs;
        simAccumS = 0;
      }
    },

    step(nowMs, renderDtS, slowMoScale) {
      advanceShuttleSimTo(nowMs, slowMoScale);
      if (smoothRemainingS > 0 && Number.isFinite(renderDtS) && renderDtS > 0) {
        const nextRem = smoothRemainingS - renderDtS;
        if (nextRem <= 0) {
          smoothOffset.x = 0;
          smoothOffset.y = 0;
          smoothOffset.z = 0;
          smoothRemainingS = 0;
        } else {
          const ratio = nextRem / smoothRemainingS;
          smoothOffset.x *= ratio;
          smoothOffset.y *= ratio;
          smoothOffset.z *= ratio;
          smoothRemainingS = nextRem;
        }
      }
    },

    reset() {
      shuttle.pos.x = 0;
      shuttle.pos.y = 0;
      shuttle.pos.z = 0;
      shuttle.vel.x = 0;
      shuttle.vel.y = 0;
      shuttle.vel.z = 0;
      shuttle.quat.x = 0;
      shuttle.quat.y = 0;
      shuttle.quat.z = 0;
      shuttle.quat.w = 1;
      shuttle.state = 'idle';
      shuttleHeld = false;
      fireball = false;
      hasRtt = false;
      hasClockOffset = false;
      serverTickOffset = 0;
      lastHitTick = -1;
      simClockMs = -1;
      simAccumS = 0;
      smoothOffset.x = 0;
      smoothOffset.y = 0;
      smoothOffset.z = 0;
      smoothRemainingS = 0;
    },

    getPhysicsConfig: () => physicsCfg,
    getAuthoritativeShuttle: () => shuttle,

    getRenderState(out) {
      const target: OnlineShuttleRenderState = out ?? {
        pos: { x: 0, y: 0, z: 0 },
        vel: { x: 0, y: 0, z: 0 },
        quat: quatIdentity(),
        state: 'idle',
        type: shuttle.type,
        shuttleHeld: false,
        fireball: false,
      };
      target.pos.x = shuttle.pos.x + smoothOffset.x;
      target.pos.y = Math.max(0, shuttle.pos.y + smoothOffset.y);
      target.pos.z = shuttle.pos.z + smoothOffset.z;
      target.vel.x = shuttle.vel.x;
      target.vel.y = shuttle.vel.y;
      target.vel.z = shuttle.vel.z;
      copyQuatOut(shuttle.quat, target.quat);
      target.state = shuttle.state;
      target.type = shuttle.type;
      target.shuttleHeld = shuttleHeld;
      target.fireball = fireball;
      return target;
    },
  };
}

export type { ReadonlyVec3 };
