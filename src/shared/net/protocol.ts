import type { MatchState } from '../match/matchState';
import type {
  AimDirection,
  CharacterId,
  Equipment,
  GamesToWin,
  InputFrame,
  ItemId,
  PointsToWin,
  Ruleset,
  ShuttleType,
  SimEvent,
  SwingButton,
  SwingKind,
  SwingPhase,
} from '../types';

/** Wire message types between client and server (GAME_SPEC §9.2, §15.22). */
export const NET_MSG = {
  INPUT: 'input',
  LOBBY: 'lobby',
  READY: 'ready',
  REMATCH: 'rematch',
  PING: 'ping',
  SNAP: 'snap',
  EV: 'ev',
  PONG: 'pong',
  DEBUG_FORCE_LANDING: 'debug:forceLanding',
  DEBUG_SPAWN_GIFT_BOX: 'debug:spawnGiftBox',
} as const;

export type NetMessageType = (typeof NET_MSG)[keyof typeof NET_MSG];

/** Client -> Server per-input packet (`C -> S input`, GAME_SPEC §15.22). */
export interface ClientInputMsg {
  /** Monotonic input sequence number (integer >= 0). */
  s: number;
  /** World X movement intent in [-1, 1]. */
  mx: number;
  /** World Z movement intent in [-1, 1]. */
  mz: number;
  /** Jump pressed. */
  j: boolean;
  /** One-shot swing button ('high' | 'soft' | null). */
  sw: SwingButton;
  /** Depth aim (-1 | 0 | 1). */
  a: AimDirection;
  /** Lateral aim (-1 | 0 | 1). */
  as: AimDirection;
  /** Sprint held. */
  sp: boolean;
}

/** Client -> Server lobby selection packet (`C -> S lobby`, GAME_SPEC §15.22). */
export interface ClientLobbyMsg {
  character?: CharacterId;
  jersey?: number;
  equipment?: Partial<Equipment>;
  ruleset?: Ruleset;
  pointsToWin?: PointsToWin;
  gamesToWin?: GamesToWin;
  shuttleType?: ShuttleType;
}

/** Client -> Server ready toggle/ack (`C -> S ready`, GAME_SPEC §9.2). */
export interface ClientReadyMsg {
  ready?: boolean;
}

/** Client -> Server rematch request (`C -> S rematch`, GAME_SPEC §9.2). */
export type ClientRematchMsg = Record<string, never>;

/** Client -> Server RTT ping (`C -> S ping`, GAME_SPEC §9.2). */
export interface ClientPingMsg {
  c: number;
}

/**
 * Compact 9-element player snapshot tuple `[x, y, z, vx, vy, vz, stateBits, swingT, stamina]`,
 * per GAME_SPEC §15.22.
 * `stateBits`:
 * - bits 0..1: SwingPhase (`0=READY, 1=WINDUP, 2=ACTIVE, 3=RECOVERY`)
 * - bit 2: `grounded` (1 = true)
 * - bit 3: `sprintLocked` (1 = true)
 * - bits 4..6: SwingKind (`0=none, 1=overhead, 2=mid, 3=underhand, 4=serve`)
 */
export type WirePlayerTuple = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/**
 * Compact 7-element shuttle snapshot tuple `[x, y, z, vx, vy, vz, stateBits]`, per GAME_SPEC §15.22.
 * `stateBits`:
 * - bits 0..1: ShuttleState (`0=idle, 1=flying, 2=grounded`)
 * - bit 2: `shuttleHeld` (1 = true)
 * - bit 3: `shuttleFireball` (1 = true)
 */
export type WireShuttleTuple = [number, number, number, number, number, number, number];

/**
 * Compact 4-element active Fun-mode gift box tuple `[x, z, item, ttl]`, per GAME_SPEC §15.22.
 * `ttl < 0` encodes `-fallRemainingTicks` (falling); `ttl >= 0` encodes `ttlTicks` (grounded).
 */
export type WireItemTuple = [number, number, ItemId, number];

/** Server -> Client authoritative snapshot (`S -> C snap`, 30 Hz, GAME_SPEC §15.22). */
export interface ServerSnapMsg {
  /** Authoritative simulation tick. */
  t: number;
  /** Last processed input sequence `[P1, P2]`. */
  ack: [number, number];
  /** Authoritative player state tuples `[P1, P2]`. */
  p: [WirePlayerTuple, WirePlayerTuple];
  /** Authoritative shuttle state tuple. */
  sh: WireShuttleTuple;
  /** Optional active Fun-mode gift box on court. */
  it?: WireItemTuple;
}

/** Server -> Client discrete match events (`S -> C ev`, GAME_SPEC §9.2). */
export interface ServerEventMsg {
  t: number;
  events: SimEvent[];
}

/** Server -> Client ping reply (`S -> C pong`, GAME_SPEC §9.2). */
export interface ServerPongMsg {
  c: number;
  s: number;
}

/** Unpacked player state decoded from `WirePlayerTuple`. */
export interface DecodedPlayerTuple {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  swingPhase: SwingPhase;
  grounded: boolean;
  sprintLocked: boolean;
  swingKind: SwingKind | null;
  swingElapsedTicks: number;
  stamina: number;
}

/** Unpacked shuttle state decoded from `WireShuttleTuple`. */
export interface DecodedShuttleTuple {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  state: 'idle' | 'flying' | 'grounded';
  shuttleHeld: boolean;
  fireball: boolean;
}

/** Unpacked gift box state decoded from `WireItemTuple`. */
export interface DecodedItemTuple {
  x: number;
  z: number;
  item: ItemId;
  state: 'falling' | 'grounded';
  fallRemainingTicks: number;
  ttlTicks: number;
}

/** Generic serialized wire envelope used by `MockTransport` and protocol unit tests. */
export interface WireEnvelope<T = unknown> {
  type: string;
  data: T;
}

const SWING_PHASES: readonly SwingPhase[] = ['READY', 'WINDUP', 'ACTIVE', 'RECOVERY'];
const SWING_KINDS: readonly (SwingKind | null)[] = [
  null,
  'overhead',
  'mid',
  'underhand',
  'serve',
];
const SHUTTLE_STATES: readonly ('idle' | 'flying' | 'grounded')[] = [
  'idle',
  'flying',
  'grounded',
];

function encodeSwingPhaseCode(phase: SwingPhase): number {
  const idx = SWING_PHASES.indexOf(phase);
  return idx >= 0 ? idx : 0;
}

function encodeSwingKindCode(kind: SwingKind | null): number {
  const idx = kind === null ? 0 : SWING_KINDS.indexOf(kind);
  return idx >= 0 ? idx : 0;
}

function encodeShuttleStateCode(state: 'idle' | 'flying' | 'grounded'): number {
  const idx = SHUTTLE_STATES.indexOf(state);
  return idx >= 0 ? idx : 0;
}

/** Encode a player + swing runtime into a 9-element wire tuple. */
export function encodePlayerTuple(
  player: Readonly<{
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    grounded: boolean;
    sprintLocked: boolean;
    stamina: number;
  }>,
  swing: Readonly<{
    phase: SwingPhase;
    elapsedTicks: number;
    kind: SwingKind | null;
  }>,
): WirePlayerTuple {
  const stateBits =
    encodeSwingPhaseCode(swing.phase) |
    (player.grounded ? 4 : 0) |
    (player.sprintLocked ? 8 : 0) |
    (encodeSwingKindCode(swing.kind) << 4);
  return [
    player.x,
    player.y,
    player.z,
    player.vx,
    player.vy,
    player.vz,
    stateBits,
    swing.elapsedTicks,
    player.stamina,
  ];
}

/** Decode a 9-element wire tuple into unpacked player state fields. */
export function decodePlayerTuple(tuple: Readonly<WirePlayerTuple>): DecodedPlayerTuple {
  const stateBits = tuple[6] | 0;
  return {
    x: tuple[0],
    y: tuple[1],
    z: tuple[2],
    vx: tuple[3],
    vy: tuple[4],
    vz: tuple[5],
    swingPhase: SWING_PHASES[stateBits & 3] ?? 'READY',
    grounded: (stateBits & 4) !== 0,
    sprintLocked: (stateBits & 8) !== 0,
    swingKind: SWING_KINDS[(stateBits >> 4) & 7] ?? null,
    swingElapsedTicks: tuple[7],
    stamina: tuple[8],
  };
}

/** Encode shuttle state + held/fireball flags into a 7-element wire tuple. */
export function encodeShuttleTuple(
  shuttle: Readonly<{
    pos: Readonly<{ x: number; y: number; z: number }>;
    vel: Readonly<{ x: number; y: number; z: number }>;
    state: 'idle' | 'flying' | 'grounded';
  }>,
  shuttleHeld: boolean,
  fireball: boolean,
): WireShuttleTuple {
  const stateBits =
    encodeShuttleStateCode(shuttle.state) | (shuttleHeld ? 4 : 0) | (fireball ? 8 : 0);
  return [
    shuttle.pos.x,
    shuttle.pos.y,
    shuttle.pos.z,
    shuttle.vel.x,
    shuttle.vel.y,
    shuttle.vel.z,
    stateBits,
  ];
}

/** Decode a 7-element wire tuple into unpacked shuttle state fields. */
export function decodeShuttleTuple(tuple: Readonly<WireShuttleTuple>): DecodedShuttleTuple {
  const stateBits = tuple[6] | 0;
  return {
    x: tuple[0],
    y: tuple[1],
    z: tuple[2],
    vx: tuple[3],
    vy: tuple[4],
    vz: tuple[5],
    state: SHUTTLE_STATES[stateBits & 3] ?? 'idle',
    shuttleHeld: (stateBits & 4) !== 0,
    fireball: (stateBits & 8) !== 0,
  };
}

/** Encode an active gift box slot into a 4-element wire tuple `[x, z, item, ttl]`. */
export function encodeItemTuple(
  box: Readonly<{
    x: number;
    z: number;
    item: ItemId;
    state: 'falling' | 'grounded';
    fallRemainingTicks: number;
    ttlTicks: number;
  }>,
): WireItemTuple {
  const ttl =
    box.state === 'falling' ? -Math.max(1, box.fallRemainingTicks | 0) : Math.max(0, box.ttlTicks | 0);
  return [box.x, box.z, box.item, ttl];
}

/** Decode a 4-element gift box tuple into unpacked gift box state. */
export function decodeItemTuple(tuple: Readonly<WireItemTuple>): DecodedItemTuple {
  const rawTtl = tuple[3];
  if (rawTtl < 0) {
    return {
      x: tuple[0],
      z: tuple[1],
      item: tuple[2],
      state: 'falling',
      fallRemainingTicks: -rawTtl,
      ttlTicks: 0,
    };
  }
  return {
    x: tuple[0],
    z: tuple[1],
    item: tuple[2],
    state: 'grounded',
    fallRemainingTicks: 0,
    ttlTicks: rawTtl,
  };
}

/** Build a `ServerSnapMsg` from live `MatchState` and last acknowledged input sequences. */
export function buildServerSnap(
  m: Readonly<MatchState>,
  ack: readonly [number, number],
): ServerSnapMsg {
  const r = m.rally;
  const msg: ServerSnapMsg = {
    t: r.tick,
    ack: [ack[0], ack[1]],
    p: [
      encodePlayerTuple(r.players[0], r.swings[0]),
      encodePlayerTuple(r.players[1], r.swings[1]),
    ],
    sh: encodeShuttleTuple(r.shuttle, m.shuttleHeld, r.shuttleFireball),
  };
  if (m.cfg.ruleset === 'fun' && m.giftBox.box.active) {
    msg.it = encodeItemTuple(m.giftBox.box);
  }
  return msg;
}

/** Convert an `InputFrame` + sequence number into a `ClientInputMsg`. */
export function inputFrameToClientInput(seq: number, frame: Readonly<InputFrame>): ClientInputMsg {
  return {
    s: seq,
    mx: frame.moveX,
    mz: frame.moveZ,
    j: frame.jump,
    sw: frame.swing,
    a: frame.aim,
    as: frame.aimSide,
    sp: frame.sprint,
  };
}

/** Convert a validated `ClientInputMsg` into a shared simulation `InputFrame`. */
export function clientInputToInputFrame(msg: Readonly<ClientInputMsg>): InputFrame {
  return {
    moveX: msg.mx,
    moveZ: msg.mz,
    jump: msg.j,
    swing: msg.sw,
    aim: msg.a,
    aimSide: msg.as,
    sprint: msg.sp,
  };
}

/** Pure UTF-8 byte length computation (no Node `Buffer` or DOM `TextEncoder` dependency). */
export function utf8ByteLength(str: string): number {
  let bytes = 0;
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      i += 1;
      bytes += 4;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/** Encode a protocol message into JSON string wire representation. */
export function encodeWireMessage<T>(type: string, data: T): string {
  return JSON.stringify({ type, data });
}

/** Decode a JSON wire message string into `{ type, data }`, or `null` if malformed. */
export function decodeWireMessage<T = unknown>(raw: string): WireEnvelope<T> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object') {
      return null;
    }
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.type !== 'string' || !('data' in rec)) {
      return null;
    }
    return { type: rec.type, data: rec.data as T };
  } catch {
    return null;
  }
}
