import { Room, ServerError, type AuthContext, type Client } from '@colyseus/core';
import {
  DEFAULT_MATCH_CONFIG,
  DT,
  NET_RECONNECT_TIMEOUT_S,
  NET_SERVER_STEP_MS,
  NET_SERVER_SUBSTEPS,
  NET_SNAPSHOT_INTERVAL_TICKS,
} from '../../shared/config';
import { cloneEquipment } from '../../shared/items/equipment';
import { createMatchSim, type MatchSim } from '../../shared/match/matchSim';
import {
  NET_MSG,
  buildServerSnap,
  clientInputToInputFrame,
  type ServerEventMsg,
  type ServerPongMsg,
} from '../../shared/net/protocol';
import {
  createDefaultLobbyState,
  createInputGate,
  validateClientInput,
  validateDebugForceLanding,
  validateDebugSpawnGiftBox,
  validateLobbyUpdate,
  validatePing,
  type InputGate,
  type OnlineLobbyState,
} from '../../shared/net/validate';
import {
  IDLE_INPUT_FRAME,
  type InputFrame,
  type MatchPhase,
  type PlayerIndex,
  type SwingButton,
} from '../../shared/types';
import { createRoomRegistry, type RoomRegistry } from '../roomRegistry';
import { MatchRoomState, SeatSchema } from './MatchRoomState';

export interface MatchRoomOptions {
  mode?: 'private' | 'quick';
  registry?: RoomRegistry;
  reconnectTimeoutS?: number;
  seed?: number;
}

interface SeatRuntime {
  seat: PlayerIndex;
  sessionId: string;
  client: Client;
  connected: boolean;
  ready: boolean;
  rematch: boolean;
  gate: InputGate;
  latestInput: InputFrame;
  pendingSwing: SwingButton;
  pendingJump: boolean;
  lastAck: number;
  disconnectedAtMs: number | null;
}

const FIXED_OUTER_STEP_MS = DT * 1000 * NET_SERVER_SUBSTEPS;
const MAX_ACCUM_MS = FIXED_OUTER_STEP_MS * 4;
const defaultFallbackRegistry = createRoomRegistry();

/** Authoritative 2-player Colyseus room executing `MatchSim` at 120 Hz. */
export class MatchRoom extends Room<{ state: MatchRoomState }> {
  // Keep Colyseus maxClients > 2 so a 3rd client reaches `onAuth` and receives `ROOM_FULL` (P12-I03).
  override maxClients = 4;

  private registry: RoomRegistry = defaultFallbackRegistry;
  private reconnectTimeoutS = NET_RECONNECT_TIMEOUT_S;
  private isPrivateRoom = false;
  private matchSeed = 1;
  private sim!: MatchSim;
  private lobby: OnlineLobbyState = createDefaultLobbyState();
  private seats: [SeatRuntime | null, SeatRuntime | null] = [null, null];
  private accumMs = 0;
  private lastSnapTick = -1;
  private lastSnapPhase: MatchPhase = 'MENU';
  private disconnectDeadlineMs: number | null = null;
  private pauseReason: '' | 'disconnect' = '';

  protected getRoomRegistry(options?: MatchRoomOptions): RoomRegistry {
    return options?.registry ?? defaultFallbackRegistry;
  }

  override async onCreate(options: MatchRoomOptions = {}): Promise<void> {
    this.registry = this.getRoomRegistry(options);
    this.reconnectTimeoutS =
      typeof options.reconnectTimeoutS === 'number' && options.reconnectTimeoutS > 0
        ? options.reconnectTimeoutS
        : NET_RECONNECT_TIMEOUT_S;
    this.isPrivateRoom = options.mode === 'private';
    this.matchSeed =
      process.env.NODE_ENV === 'test' &&
      typeof options.seed === 'number' &&
      Number.isInteger(options.seed)
        ? options.seed
        : ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) || 1;

    const state = new MatchRoomState();
    state.roomCode = this.registry.allocate(this.roomId);
    state.seat0 = new SeatSchema();
    state.seat1 = new SeatSchema();
    this.state = state;
    this.patchRate = 100;

    this.sim = this.createSimFromLobby();
    this.syncSchemaState();

    if (this.isPrivateRoom) {
      await this.setPrivate(true);
    }

    this.registerMessageHandlers();
    this.setTimestep((deltaMs) => {
      this.onServerTimestep(deltaMs);
    }, NET_SERVER_STEP_MS);
  }

  override onAuth(_client: Client, _options: unknown, _context: AuthContext): boolean {
    if (this.occupiedSeatCount() >= 2) {
      throw new ServerError(4001, 'ROOM_FULL');
    }
    return true;
  }

  override onJoin(client: Client): void {
    const seatIdx = this.findSeatIndexBySessionId(client.sessionId) ?? this.findFreeSeatIndex();
    if (seatIdx === null) {
      throw new ServerError(4001, 'ROOM_FULL');
    }

    const runtime: SeatRuntime = {
      seat: seatIdx,
      sessionId: client.sessionId,
      client,
      connected: true,
      ready: false,
      rematch: false,
      gate: createInputGate(),
      latestInput: { ...IDLE_INPUT_FRAME },
      pendingSwing: null,
      pendingJump: false,
      lastAck: 0,
      disconnectedAtMs: null,
    };
    this.seats[seatIdx] = runtime;

    if (this.occupiedSeatCount() >= 2) {
      void this.setPrivate(true);
    }

    this.syncSchemaState();
    this.sendSnapToClient(client);
  }

  override onDrop(client: Client, _code: number): void {
    const seat = this.findSeatBySessionId(client.sessionId);
    if (!seat) {
      return;
    }

    seat.connected = false;
    seat.disconnectedAtMs = Date.now();

    const phase = this.sim.state.phase;
    if (phase !== 'MENU' && phase !== 'MATCH_END') {
      if (this.sim.pauseForDisconnect() || this.sim.state.phase === 'PAUSED') {
        this.pauseReason = 'disconnect';
        this.disconnectDeadlineMs = Date.now() + this.reconnectTimeoutS * 1000;
      }
      this.syncSchemaState();
      void this.allowReconnection(client, this.reconnectTimeoutS).catch(() => {});
      return;
    }

    this.syncSchemaState();
  }

  override onReconnect(client: Client): void {
    const seat = this.findSeatBySessionId(client.sessionId);
    if (!seat) {
      return;
    }

    seat.client = client;
    seat.connected = true;
    seat.disconnectedAtMs = null;

    const bothConnected = Boolean(this.seats[0]?.connected && this.seats[1]?.connected);
    if (bothConnected && this.pauseReason === 'disconnect') {
      this.pauseReason = '';
      this.disconnectDeadlineMs = null;
      this.sim.resume();
    }

    this.syncSchemaState();
    this.sendSnapToClient(client);
  }

  override onLeave(client: Client, _code: number): void {
    const seat = this.findSeatBySessionId(client.sessionId);
    if (!seat) {
      return;
    }

    seat.connected = false;
    const phase = this.sim.state.phase;
    if (phase !== 'MENU' && phase !== 'MATCH_END') {
      const events = this.sim.forfeit(seat.seat);
      this.pauseReason = '';
      this.disconnectDeadlineMs = null;
      this.syncSchemaState();
      if (events.length > 0) {
        const msg: ServerEventMsg = {
          t: this.sim.state.rally.tick,
          events: [...events],
        };
        this.broadcast(NET_MSG.EV, msg);
      }
      this.broadcastSnap();
      return;
    }

    this.seats[seat.seat] = null;
    const other = this.seats[seat.seat === 0 ? 1 : 0];
    if (other) {
      other.ready = false;
      other.rematch = false;
    }
    if (!this.isPrivateRoom && this.occupiedSeatCount() < 2) {
      void this.setPrivate(false);
    }
    this.syncSchemaState();
  }

  override onDispose(): void {
    this.registry.releaseByRoomId(this.roomId);
  }

  private registerMessageHandlers(): void {
    this.onMessage(NET_MSG.INPUT, (client, payload) => {
      const seat = this.findSeatBySessionId(client.sessionId);
      if (!seat || !seat.connected) {
        return;
      }
      const valid = validateClientInput(payload);
      if (!valid || !seat.gate.accept(valid.s, Date.now())) {
        return;
      }
      seat.lastAck = valid.s;
      const frame = clientInputToInputFrame(valid);
      seat.latestInput = frame;
      if (frame.swing !== null) {
        seat.pendingSwing = frame.swing;
      }
      if (frame.jump) {
        seat.pendingJump = true;
      }
    });

    this.onMessage(NET_MSG.LOBBY, (client, payload) => {
      if (this.sim.state.phase !== 'MENU') {
        return;
      }
      const seat = this.findSeatBySessionId(client.sessionId);
      if (!seat) {
        return;
      }
      const result = validateLobbyUpdate(this.lobby, seat.seat, payload, seat.seat === 0);
      if (!result.changed) {
        return;
      }
      this.lobby = result.state;
      // Keep match readiness explicit after any lobby/rule change.
      if (this.seats[0]) this.seats[0].ready = false;
      if (this.seats[1]) this.seats[1].ready = false;
      this.sim = this.createSimFromLobby();
      this.syncSchemaState();
    });

    this.onMessage(NET_MSG.READY, (client, payload) => {
      if (this.sim.state.phase !== 'MENU') {
        return;
      }
      const seat = this.findSeatBySessionId(client.sessionId);
      if (!seat) {
        return;
      }
      const rec =
        payload !== null && typeof payload === 'object'
          ? (payload as Record<string, unknown>)
          : null;
      const desiredReady =
        rec && typeof rec.ready === 'boolean' ? rec.ready : !seat.ready;
      seat.ready = desiredReady;

      const s0 = this.seats[0];
      const s1 = this.seats[1];
      if (s0 && s1 && s0.connected && s1.connected && s0.ready && s1.ready) {
        this.startOnlineMatch();
        return;
      }
      this.syncSchemaState();
    });

    this.onMessage(NET_MSG.REMATCH, (client) => {
      if (this.sim.state.phase !== 'MATCH_END') {
        return;
      }
      const seat = this.findSeatBySessionId(client.sessionId);
      if (!seat) {
        return;
      }
      seat.rematch = true;
      const s0 = this.seats[0];
      const s1 = this.seats[1];
      if (s0 && s1 && s0.connected && s1.connected && s0.rematch && s1.rematch) {
        s0.rematch = false;
        s1.rematch = false;
        s0.pendingSwing = null;
        s0.pendingJump = false;
        s1.pendingSwing = null;
        s1.pendingJump = false;
        this.sim.rematch();
        this.lastSnapTick = -1;
        this.syncSchemaState();
        this.broadcastSnap();
        return;
      }
      this.syncSchemaState();
    });

    this.onMessage(NET_MSG.PING, (client, payload) => {
      const ping = validatePing(payload);
      if (!ping) {
        return;
      }
      const reply: ServerPongMsg = {
        c: ping.c,
        s: this.sim.state.rally.tick,
      };
      client.send(NET_MSG.PONG, reply);
    });

    this.onMessage(NET_MSG.DEBUG_FORCE_LANDING, (_client, payload) => {
      if (process.env.NODE_ENV !== 'test') {
        return;
      }
      const valid = validateDebugForceLanding(payload);
      if (!valid) {
        return;
      }
      if (!this.sim.forceLanding(valid.x, valid.z)) {
        return;
      }
      const events = this.sim.step([IDLE_INPUT_FRAME, IDLE_INPUT_FRAME]);
      this.syncSchemaState();
      if (events.length > 0) {
        const msg: ServerEventMsg = {
          t: this.sim.state.rally.tick,
          events: [...events],
        };
        this.broadcast(NET_MSG.EV, msg);
      }
      this.broadcastSnap();
    });

    this.onMessage(NET_MSG.DEBUG_SPAWN_GIFT_BOX, (_client, payload) => {
      if (process.env.NODE_ENV !== 'test') {
        return;
      }
      const valid = validateDebugSpawnGiftBox(payload);
      if (!valid) {
        return;
      }
      if (!this.sim.spawnGiftBox(valid.x, valid.z, valid.item)) {
        return;
      }
      const events = this.sim.state.rally.events;
      if (events.length > 0) {
        const msg: ServerEventMsg = {
          t: this.sim.state.rally.tick,
          events: [...events],
        };
        this.broadcast(NET_MSG.EV, msg);
      }
      this.broadcastSnap();
    });

    // Silently ignore any unknown or unauthorized message types (P12-I05).
    this.onMessage('*', () => {});
  }

  private createSimFromLobby(): MatchSim {
    return createMatchSim({
      mode: 'online',
      pointsToWin: this.lobby.pointsToWin,
      gamesToWin: this.lobby.gamesToWin,
      ruleset: this.lobby.ruleset,
      shuttleType: this.lobby.shuttleType,
      characters: [this.lobby.players[0].character, this.lobby.players[1].character],
      jerseys: [this.lobby.players[0].jersey, this.lobby.players[1].jersey],
      equipment: [
        cloneEquipment(this.lobby.players[0].equipment),
        cloneEquipment(this.lobby.players[1].equipment),
      ],
      seed: this.matchSeed,
    });
  }

  private startOnlineMatch(): void {
    this.sim = this.createSimFromLobby();
    this.matchSeed = ((this.matchSeed * 1664525 + 1013904223) >>> 0) || 1;
    this.pauseReason = '';
    this.disconnectDeadlineMs = null;
    for (const s of this.seats) {
      if (s) {
        s.pendingSwing = null;
        s.pendingJump = false;
        s.rematch = false;
        s.latestInput = { ...IDLE_INPUT_FRAME };
      }
    }
    this.sim.startMatch();
    this.lastSnapTick = -1;
    this.lastSnapPhase = this.sim.state.phase;
    this.syncSchemaState();
    this.broadcastSnap();
  }

  private onServerTimestep(deltaMs: number): void {
    const phase = this.sim.state.phase;
    if (phase === 'PAUSED' && this.pauseReason === 'disconnect' && this.disconnectDeadlineMs !== null) {
      const remS = Math.max(0, Math.ceil((this.disconnectDeadlineMs - Date.now()) / 1000));
      if (remS !== this.state.reconnectRemainingS) {
        this.state.reconnectRemainingS = remS;
      }
      return;
    }

    if (phase === 'MENU' || phase === 'PAUSED') {
      this.accumMs = 0;
      return;
    }

    const clampedDeltaMs = Number.isFinite(deltaMs) && deltaMs > 0 ? Math.min(deltaMs, MAX_ACCUM_MS) : FIXED_OUTER_STEP_MS;
    this.accumMs = Math.min(this.accumMs + clampedDeltaMs, MAX_ACCUM_MS);

    while (this.accumMs >= FIXED_OUTER_STEP_MS) {
      this.accumMs -= FIXED_OUTER_STEP_MS;
      this.stepTwoSubsteps();
    }
  }

  private stepTwoSubsteps(): void {
    const s0 = this.seats[0];
    const s1 = this.seats[1];
    const base0 = s0 ? s0.latestInput : IDLE_INPUT_FRAME;
    const base1 = s1 ? s1.latestInput : IDLE_INPUT_FRAME;

    for (let sub = 0; sub < NET_SERVER_SUBSTEPS; sub += 1) {
      const in0: InputFrame =
        sub === 0 && s0
          ? {
              ...base0,
              jump: s0.pendingJump,
              swing: s0.pendingSwing,
            }
          : {
              ...base0,
              jump: false,
              swing: null,
            };
      const in1: InputFrame =
        sub === 0 && s1
          ? {
              ...base1,
              jump: s1.pendingJump,
              swing: s1.pendingSwing,
            }
          : {
              ...base1,
              jump: false,
              swing: null,
            };

      if (sub === 0) {
        if (s0) {
          s0.pendingSwing = null;
          s0.pendingJump = false;
        }
        if (s1) {
          s1.pendingSwing = null;
          s1.pendingJump = false;
        }
      }

      const events = this.sim.step([in0, in1]);
      if (events.length > 0) {
        const msg: ServerEventMsg = {
          t: this.sim.state.rally.tick,
          events: [...events],
        };
        this.broadcast(NET_MSG.EV, msg);
      }

      const curTick = this.sim.state.rally.tick;
      const curPhase = this.sim.state.phase;
      const tickElapsed = this.lastSnapTick < 0 || curTick - this.lastSnapTick >= NET_SNAPSHOT_INTERVAL_TICKS;
      const phaseChanged = curPhase !== this.lastSnapPhase;
      if (tickElapsed || phaseChanged) {
        this.syncSchemaState();
        this.broadcastSnap();
      }
    }
  }

  private broadcastSnap(): void {
    const ack: [number, number] = [
      this.seats[0]?.lastAck ?? 0,
      this.seats[1]?.lastAck ?? 0,
    ];
    const snap = buildServerSnap(this.sim.state, ack);
    this.lastSnapTick = this.sim.state.rally.tick;
    this.lastSnapPhase = this.sim.state.phase;
    this.broadcast(NET_MSG.SNAP, snap);
  }

  private sendSnapToClient(client: Client): void {
    const ack: [number, number] = [
      this.seats[0]?.lastAck ?? 0,
      this.seats[1]?.lastAck ?? 0,
    ];
    client.send(NET_MSG.SNAP, buildServerSnap(this.sim.state, ack));
  }

  private syncSchemaState(): void {
    const st = this.sim.state;
    const target = this.state;

    target.phase = st.phase;
    target.pausedFrom = st.pausedFrom ?? '';
    target.pauseReason = this.pauseReason;
    target.reconnectRemainingS =
      this.pauseReason === 'disconnect' && this.disconnectDeadlineMs !== null
        ? Math.max(0, Math.ceil((this.disconnectDeadlineMs - Date.now()) / 1000))
        : 0;
    target.scoreP1 = st.score[0];
    target.scoreP2 = st.score[1];
    target.gamesP1 = st.games[0];
    target.gamesP2 = st.games[1];
    target.serverSeat = st.server;
    target.serveServerSide = st.serveServerSide;
    target.gameNumber = st.gameNumber;
    target.matchWinner = st.matchWinner === null ? -1 : st.matchWinner;

    target.ruleset = this.lobby.ruleset;
    target.pointsToWin = this.lobby.pointsToWin;
    target.gamesToWin = this.lobby.gamesToWin;
    target.shuttleType = this.lobby.shuttleType;

    this.syncSeatSchema(target.seat0, this.seats[0], this.lobby.players[0]);
    this.syncSeatSchema(target.seat1, this.seats[1], this.lobby.players[1]);
  }

  private syncSeatSchema(
    schemaSeat: SeatSchema,
    runtime: SeatRuntime | null,
    lobbyCfg: OnlineLobbyState['players'][0],
  ): void {
    schemaSeat.sessionId = runtime?.sessionId ?? '';
    schemaSeat.connected = runtime?.connected ?? false;
    schemaSeat.ready = runtime?.ready ?? false;
    schemaSeat.rematch = runtime?.rematch ?? false;
    schemaSeat.character = lobbyCfg.character;
    schemaSeat.jersey = lobbyCfg.jersey;
    schemaSeat.racket = lobbyCfg.equipment.racket;
    schemaSeat.shoe = lobbyCfg.equipment.shoe ?? 'none';
    schemaSeat.headband = lobbyCfg.equipment.headband ?? 'none';
  }

  private occupiedSeatCount(): number {
    return (this.seats[0] !== null ? 1 : 0) + (this.seats[1] !== null ? 1 : 0);
  }

  private findFreeSeatIndex(): PlayerIndex | null {
    if (this.seats[0] === null) return 0;
    if (this.seats[1] === null) return 1;
    return null;
  }

  private findSeatIndexBySessionId(sessionId: string): PlayerIndex | null {
    if (this.seats[0]?.sessionId === sessionId) return 0;
    if (this.seats[1]?.sessionId === sessionId) return 1;
    return null;
  }

  private findSeatBySessionId(sessionId: string): SeatRuntime | null {
    if (this.seats[0]?.sessionId === sessionId) return this.seats[0];
    if (this.seats[1]?.sessionId === sessionId) return this.seats[1];
    return null;
  }
}

/** Create a MatchRoom subclass bound to a specific isolated `RoomRegistry`. */
export function createBoundMatchRoom(registry: RoomRegistry): typeof MatchRoom {
  return class BoundMatchRoom extends MatchRoom {
    protected override getRoomRegistry(): RoomRegistry {
      return registry;
    }
  };
}
export const DEFAULT_MATCH_CONFIG_REF = DEFAULT_MATCH_CONFIG;
