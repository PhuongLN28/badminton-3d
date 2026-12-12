import {
  ITEM_MAGNET_HITBOX_MULT,
  NET_CLIENT_INPUT_SUBSTEPS,
  NET_RECONNECT_TIMEOUT_S,
} from '@shared/config';
import { cloneEquipment } from '@shared/items/equipment';
import {
  DEFAULT_PHYSICS_CONFIG,
  shuttleVtForType,
  type PhysicsConfig,
} from '@shared/physics/shuttle';
import { resolveCharacterPlayerParams } from '@shared/player/stats';
import {
  NET_MSG,
  type ClientLobbyMsg,
  type ClientReadyMsg,
  type ClientRematchMsg,
} from '@shared/net/protocol';
import type { NetTransport } from '@shared/net/transport';
import {
  IDLE_INPUT_FRAME,
  type CharacterId,
  type Equipment,
  type GamesToWin,
  type GiftBoxSnapshot,
  type HeadbandId,
  type InputFrame,
  type ItemId,
  type MatchPhase,
  type PlayerIndex,
  type PointsToWin,
  type RacketId,
  type Ruleset,
  type ShoeId,
  type ShuttleType,
  type SimEvent,
  type SwingButton,
  type TestSnapshot,
} from '@shared/types';
import type { Room } from '@colyseus/sdk';
import type { MatchRoomState, SeatSchema } from '../server/rooms/MatchRoomState';
import {
  createColyseusTransport,
  createPrivateRoom,
  joinQuickMatch,
  joinRoomByCode,
  mapColyseusError,
  reconnectToRoom,
  type OnlineConnectErrorCode,
} from './net/colyseusTransport';
import {
  createOnlineSession,
  type OnlinePlayerPose,
  type OnlineSession,
} from './net/onlineSession';
import type { OnlineShuttleRenderState } from './net/shuttleSync';
import {
  clearPendingReconnect,
  consumePendingReconnect,
  savePendingReconnect,
} from './net/reconnectStore';
import { resolveOnlineServerUrls } from './net/serverUrl';
import { shouldEnableTestHooks } from './testHooks';
import type { MatchUiView } from './ui/matchUi';
import type { OnlineLobbyViewState, OnlineSeatViewState } from './ui/onlineScreen';

export interface OnlineControllerCallbacks {
  onStateChanged(): void;
  onLobbyChanged(lobby: OnlineLobbyViewState | null): void;
  onConnectingChanged(connecting: boolean): void;
  onError(code: OnlineConnectErrorCode | null): void;
  onEnterOnlineScreen(): void;
  onTeleportPhase(): void;
}

export interface OnlineRenderState {
  readonly localSeat: PlayerIndex;
  readonly phase: MatchPhase;
  readonly pausedFrom: MatchPhase | null;
  readonly server: PlayerIndex;
  readonly serveServerSide: 1 | -1;
  readonly characters: readonly [CharacterId, CharacterId];
  readonly jerseys: readonly [number, number];
  readonly equipment: readonly [Equipment, Equipment];
  readonly ruleset: Ruleset;
  readonly shuttleType: ShuttleType;
  readonly physicsCfg: PhysicsConfig;
  readonly p1: OnlinePlayerPose;
  readonly p2: OnlinePlayerPose;
  readonly shuttle: OnlineShuttleRenderState;
  readonly giftBox: GiftBoxSnapshot | null;
  readonly hitboxMult: readonly [number, number];
  readonly netShield: readonly [boolean, boolean];
  readonly magnet: readonly [boolean, boolean];
  readonly slowMoActive: boolean;
}

function parseCharacter(raw: string, fallback: CharacterId): CharacterId {
  return raw === 'minh' || raw === 'lan' ? raw : fallback;
}

function parseEquipment(seat: SeatSchema): Equipment {
  const racket: RacketId =
    seat.racket === 'light_breeze' || seat.racket === 'thunder' || seat.racket === 'feather_light'
      ? seat.racket
      : 'light_breeze';
  const shoe: ShoeId | null =
    seat.shoe === 'speed_shoes' || seat.shoe === 'jump_shoes' ? seat.shoe : null;
  const headband: HeadbandId | null =
    seat.headband === 'endurance_band' ? seat.headband : null;
  return { racket, shoe, headband };
}

function parseSeatView(seat: SeatSchema, fallbackChar: CharacterId): OnlineSeatViewState {
  return {
    connected: Boolean(seat.connected),
    ready: Boolean(seat.ready),
    character: parseCharacter(seat.character, fallbackChar),
    jersey: seat.jersey ?? 0,
    equipment: parseEquipment(seat),
  };
}

function parsePhase(raw: string): MatchPhase {
  switch (raw) {
    case 'MENU':
    case 'MATCH_INTRO':
    case 'SERVE_SETUP':
    case 'AWAIT_SERVE':
    case 'RALLY':
    case 'POINT_END':
    case 'GAME_END':
    case 'MATCH_END':
    case 'PAUSED':
      return raw;
    default:
      return 'MENU';
  }
}

export interface OnlineController {
  isActive(): boolean;
  isInMatch(): boolean;
  getLocalSeat(): PlayerIndex;
  createRoom(): Promise<void>;
  joinByCode(code: string): Promise<void>;
  quickMatch(): Promise<void>;
  tryAutoReconnect(): Promise<void>;
  sendLobby(patch: ClientLobbyMsg): void;
  sendReady(ready: boolean): void;
  sendRematch(): void;
  leaveRoom(): void;
  persistPendingReconnect(): void;
  onStep(localInput: Readonly<InputFrame>, renderDtS: number): SimEvent[];
  getRenderState(nowMs: number): OnlineRenderState | null;
  getUiPatch(): Partial<MatchUiView> | null;
  getTestSnapshot(): TestSnapshot | null;
  getEvents(sinceTick?: number): SimEvent[];
  forceLanding(x: number, z?: number): boolean;
  spawnGiftBox(x: number, z: number, item: ItemId): boolean;
  setInputOverride(input: Partial<InputFrame>, ticks?: number): void;
  dispose(): void;
}

export function createOnlineController(callbacks: OnlineControllerCallbacks): OnlineController {
  const urls = resolveOnlineServerUrls();
  let room: Room<unknown, MatchRoomState> | null = null;
  let transport: NetTransport | null = null;
  let session: OnlineSession | null = null;
  let localSeat: PlayerIndex = 0;
  let roomCode = '';
  let ruleset: Ruleset = 'competitive';
  let pointsToWin: PointsToWin = 11;
  let gamesToWin: GamesToWin = 1;
  let shuttleType: ShuttleType = 'feather';
  let physicsCfg: PhysicsConfig = { ...DEFAULT_PHYSICS_CONFIG };
  let latestPhase: MatchPhase = 'MENU';
  let latestPausedFrom: MatchPhase | null = null;
  let latestServer: PlayerIndex = 0;
  let latestServeSide: 1 | -1 = 1;
  let latestChars: [CharacterId, CharacterId] = ['minh', 'lan'];
  let latestJerseys: [number, number] = [0, 0];
  let latestEquipment: [Equipment, Equipment] = [
    cloneEquipment(parseEquipment({ racket: 'light_breeze', shoe: 'none', headband: 'none' } as SeatSchema)),
    cloneEquipment(parseEquipment({ racket: 'light_breeze', shoe: 'none', headband: 'none' } as SeatSchema)),
  ];
  let rematchRequested = false;
  let localDisconnected = false;
  let localReconnectTimer: ReturnType<typeof setInterval> | null = null;
  let localDropDeadlineMs = 0;
  let consentedLeave = false;

  // 2-tick (120 Hz -> 60 Hz) input pacing state
  let substepAccum = 0;
  let latchedSwing: SwingButton = null;
  let latchedJump = false;

  // Test hook input override
  let overrideTicks = 0;
  let overrideFrame: InputFrame = { ...IDLE_INPUT_FRAME };
  const mergedInputScratch: InputFrame = { ...IDLE_INPUT_FRAME };

  const hitboxMultScratch: [number, number] = [1, 1];
  const netShieldScratch: [boolean, boolean] = [false, false];
  const magnetScratch: [boolean, boolean] = [false, false];

  const resetLocalState = (): void => {
    if (localReconnectTimer !== null) {
      clearInterval(localReconnectTimer);
      localReconnectTimer = null;
    }
    transport?.close();
    session?.dispose();
    room = null;
    transport = null;
    session = null;
    localSeat = 0;
    roomCode = '';
    latestPhase = 'MENU';
    latestPausedFrom = null;
    rematchRequested = false;
    localDisconnected = false;
    substepAccum = 0;
    latchedSwing = null;
    latchedJump = false;
    overrideTicks = 0;
    callbacks.onLobbyChanged(null);
    callbacks.onStateChanged();
  };

  const resolveSeatFromState = (
    r: Room<unknown, MatchRoomState>,
    st: MatchRoomState | undefined,
  ): PlayerIndex | null => {
    if (!st?.seat0 || !st?.seat1) return null;
    if (st.seat0.sessionId === r.sessionId) return 0;
    if (st.seat1.sessionId === r.sessionId) return 1;
    return null;
  };

  const waitForSeat = (r: Room<unknown, MatchRoomState>): Promise<PlayerIndex> => {
    const immediate = resolveSeatFromState(r, r.state);
    if (immediate !== null) {
      return Promise.resolve(immediate);
    }
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        r.onStateChange.remove(onState);
        reject(new Error('CONNECT_FAILED'));
      }, 5000);
      const onState = (st: MatchRoomState) => {
        const seat = resolveSeatFromState(r, st);
        if (seat !== null) {
          clearTimeout(timeout);
          r.onStateChange.remove(onState);
          resolve(seat);
        }
      };
      r.onStateChange(onState);
    });
  };

  const syncFromRoomState = (st: MatchRoomState): void => {
    if (!st.seat0 || !st.seat1) return;
    roomCode = st.roomCode || roomCode;
    const prevPhase = latestPhase;
    latestPhase = parsePhase(st.phase);
    latestPausedFrom = st.pausedFrom ? parsePhase(st.pausedFrom) : null;
    latestServer = st.serverSeat === 1 ? 1 : 0;
    latestServeSide = st.serveServerSide === -1 ? -1 : 1;
    ruleset = st.ruleset === 'fun' ? 'fun' : 'competitive';
    pointsToWin = st.pointsToWin === 5 || st.pointsToWin === 21 ? st.pointsToWin : 11;
    gamesToWin = st.gamesToWin === 2 ? 2 : 1;
    const nextShuttle: ShuttleType = st.shuttleType === 'plastic' && ruleset === 'fun' ? 'plastic' : 'feather';
    if (nextShuttle !== shuttleType) {
      shuttleType = nextShuttle;
      physicsCfg = { ...DEFAULT_PHYSICS_CONFIG, vt: shuttleVtForType(shuttleType) };
    }

    const s0 = parseSeatView(st.seat0, 'minh');
    const s1 = parseSeatView(st.seat1, 'lan');
    latestChars = [s0.character, s1.character];
    latestJerseys = [s0.jersey, s1.jersey];
    latestEquipment = [cloneEquipment(s0.equipment), cloneEquipment(s1.equipment)];

    if (latestPhase !== 'MATCH_END') {
      rematchRequested = false;
    }

    if (
      latestPhase !== prevPhase &&
      (latestPhase === 'MENU' || latestPhase === 'MATCH_INTRO' || latestPhase === 'SERVE_SETUP')
    ) {
      callbacks.onTeleportPhase();
    }

    session?.applyMetaUpdate({
      phase: latestPhase,
      pausedFrom: latestPausedFrom,
      score: [st.scoreP1 ?? 0, st.scoreP2 ?? 0],
      games: [st.gamesP1 ?? 0, st.gamesP2 ?? 0],
      server: latestServer,
      serveServerSide: latestServeSide,
      gameNumber: st.gameNumber || 1,
      matchWinner: st.matchWinner === 0 || st.matchWinner === 1 ? st.matchWinner : null,
      characters: latestChars,
      jerseys: latestJerseys,
      equipment: latestEquipment,
      ruleset,
      pointsToWin,
      gamesToWin,
      shuttleType,
      pauseReason: st.pauseReason === 'disconnect' ? 'disconnect' : '',
      reconnectRemainingS: st.reconnectRemainingS ?? 0,
    });

    if (latestPhase === 'MENU') {
      callbacks.onLobbyChanged({
        roomCode,
        localSeat,
        seats: [s0, s1],
        ruleset,
        pointsToWin,
        gamesToWin,
        shuttleType,
      });
    } else {
      callbacks.onLobbyChanged(null);
    }
    callbacks.onStateChanged();
  };

  const attachRoom = async (joinedRoom: Room<unknown, MatchRoomState>): Promise<void> => {
    resetLocalState();
    consentedLeave = false;
    room = joinedRoom;
    const tr = createColyseusTransport(joinedRoom);
    transport = tr;

    const earlyMessages: Array<{ type: string; data: unknown }> = [];
    const earlyUnsub = tr.onMessage((type, data) => {
      earlyMessages.push({ type, data });
    });

    const assignedSeat = await waitForSeat(joinedRoom);
    localSeat = assignedSeat;

    const bufferedHandlers: Array<(type: string, data: unknown) => void> = [];
    const wrappedTransport: NetTransport = {
      get connected(): boolean {
        return tr.connected;
      },
      send(type, data): void {
        tr.send(type, data);
      },
      onMessage(handler): () => void {
        bufferedHandlers.push(handler);
        return tr.onMessage(handler);
      },
      onClose(handler): () => void {
        return tr.onClose(handler);
      },
      ...(tr.onDrop ? { onDrop: tr.onDrop.bind(tr) } : {}),
      ...(tr.onReconnect ? { onReconnect: tr.onReconnect.bind(tr) } : {}),
      close(): void {
        tr.close();
      },
    };
    earlyUnsub();

    session = createOnlineSession({
      transport: wrappedTransport,
      localSeat,
      nowMs: () => performance.now(),
    });
    for (const msg of earlyMessages) {
      for (const h of bufferedHandlers) {
        h(msg.type, msg.data);
      }
    }

    tr.onDrop?.(() => {
      if (consentedLeave || latestPhase === 'MENU' || latestPhase === 'MATCH_END') {
        return;
      }
      localDisconnected = true;
      localDropDeadlineMs = Date.now() + NET_RECONNECT_TIMEOUT_S * 1000;
      const token = room?.reconnectionToken;
      if (localReconnectTimer !== null) clearInterval(localReconnectTimer);
      localReconnectTimer = setInterval(async () => {
        if (!localDisconnected || !token || consentedLeave) return;
        if (Date.now() >= localDropDeadlineMs) {
          clearInterval(localReconnectTimer!);
          localReconnectTimer = null;
          return;
        }
        try {
          const recovered = await reconnectToRoom(urls.wsUrl, token);
          localDisconnected = false;
          clearInterval(localReconnectTimer!);
          localReconnectTimer = null;
          await attachRoom(recovered);
        } catch {
          // Retry on next 1 s interval until deadline.
        }
      }, 1000);
      callbacks.onStateChanged();
    });

    tr.onReconnect?.(() => {
      localDisconnected = false;
      if (localReconnectTimer !== null) {
        clearInterval(localReconnectTimer);
        localReconnectTimer = null;
      }
      callbacks.onStateChanged();
    });

    tr.onClose(() => {
      if (localDisconnected && !consentedLeave) {
        return;
      }
      if (room === joinedRoom) {
        resetLocalState();
      }
    });

    joinedRoom.onStateChange((st) => syncFromRoomState(st));
    if (joinedRoom.state) {
      syncFromRoomState(joinedRoom.state);
    }
  };

  const runConnect = async (connectFn: () => Promise<Room<unknown, MatchRoomState>>): Promise<void> => {
    callbacks.onError(null);
    callbacks.onConnectingChanged(true);
    try {
      const joined = await connectFn();
      await attachRoom(joined);
      clearPendingReconnect();
    } catch (err) {
      resetLocalState();
      callbacks.onError(mapColyseusError(err).code);
    } finally {
      callbacks.onConnectingChanged(false);
    }
  };

  return {
    isActive: () => room !== null && session !== null,
    isInMatch: () => room !== null && session !== null && latestPhase !== 'MENU',
    getLocalSeat: () => localSeat,

    async createRoom(): Promise<void> {
      let seedOpt: number | undefined;
      if (shouldEnableTestHooks(import.meta.env.DEV, window.location.search)) {
        const rawSeed = new URLSearchParams(window.location.search).get('seed');
        const parsed = rawSeed !== null ? Number(rawSeed) : NaN;
        if (Number.isInteger(parsed) && parsed > 0) {
          seedOpt = parsed;
        }
      }
      await runConnect(() =>
        createPrivateRoom(urls.wsUrl, seedOpt !== undefined ? { seed: seedOpt } : undefined),
      );
    },

    async joinByCode(code: string): Promise<void> {
      await runConnect(() => joinRoomByCode(urls.wsUrl, urls.httpUrl, code));
    },

    async quickMatch(): Promise<void> {
      await runConnect(() => joinQuickMatch(urls.wsUrl));
    },

    async tryAutoReconnect(): Promise<void> {
      const pending = consumePendingReconnect(Date.now());
      if (!pending) return;
      try {
        const recovered = await reconnectToRoom(pending.wsUrl, pending.reconnectionToken);
        callbacks.onEnterOnlineScreen();
        await attachRoom(recovered);
      } catch {
        // Grace window elapsed or server restarted; stay cleanly in main menu without console.error.
      }
    },

    sendLobby(patch: ClientLobbyMsg): void {
      transport?.send(NET_MSG.LOBBY, patch);
    },

    sendReady(ready: boolean): void {
      const msg: ClientReadyMsg = { ready };
      transport?.send(NET_MSG.READY, msg);
    },

    sendRematch(): void {
      if (latestPhase !== 'MATCH_END' || rematchRequested) return;
      rematchRequested = true;
      const msg: ClientRematchMsg = {};
      transport?.send(NET_MSG.REMATCH, msg);
      callbacks.onStateChanged();
    },

    leaveRoom(): void {
      consentedLeave = true;
      clearPendingReconnect();
      resetLocalState();
    },

    persistPendingReconnect(): void {
      if (
        !room ||
        !session ||
        consentedLeave ||
        latestPhase === 'MENU' ||
        latestPhase === 'MATCH_END' ||
        !room.reconnectionToken
      ) {
        return;
      }
      savePendingReconnect({
        wsUrl: urls.wsUrl,
        roomId: room.roomId,
        roomCode,
        reconnectionToken: room.reconnectionToken,
        localSeat,
        droppedAtMs: Date.now(),
      });
    },

    onStep(localInput: Readonly<InputFrame>, renderDtS: number): SimEvent[] {
      if (!session || !room || latestPhase === 'MENU') {
        return [];
      }

      let activeInput = localInput;
      if (overrideTicks > 0) {
        activeInput = overrideFrame;
        overrideTicks -= 1;
      }

      if (latestPhase !== 'PAUSED') {
        if (activeInput.swing !== null) latchedSwing = activeInput.swing;
        if (activeInput.jump) latchedJump = true;
        substepAccum += 1;
        if (substepAccum >= NET_CLIENT_INPUT_SUBSTEPS) {
          substepAccum = 0;
          mergedInputScratch.moveX = activeInput.moveX;
          mergedInputScratch.moveZ = activeInput.moveZ;
          mergedInputScratch.jump = latchedJump;
          mergedInputScratch.swing = latchedSwing;
          mergedInputScratch.aim = activeInput.aim;
          mergedInputScratch.aimSide = activeInput.aimSide;
          mergedInputScratch.sprint = activeInput.sprint;
          latchedSwing = null;
          latchedJump = false;
          session.sendInputAndPredict(mergedInputScratch);
        }
      }

      session.update(renderDtS);
      return session.drainNewEvents();
    },

    getRenderState(): OnlineRenderState | null {
      if (!session || latestPhase === 'MENU') {
        return null;
      }
      const p1 = session.getPlayerPose(0);
      const p2 = session.getPlayerPose(1);
      const shuttle = session.getShuttleRenderState();
      const isFun = ruleset === 'fun';
      const p1Net = isFun && p1.effects.some((e) => e.item === 'net_shield');
      const p2Net = isFun && p2.effects.some((e) => e.item === 'net_shield');
      const p1Mag = isFun && p1.effects.some((e) => e.item === 'magnet');
      const p2Mag = isFun && p2.effects.some((e) => e.item === 'magnet');
      netShieldScratch[0] = p1Net;
      netShieldScratch[1] = p2Net;
      magnetScratch[0] = p1Mag;
      magnetScratch[1] = p2Mag;
      hitboxMultScratch[0] =
        resolveCharacterPlayerParams(p1.character, p1.equipment).hitboxScale *
        (p1Mag ? ITEM_MAGNET_HITBOX_MULT : 1);
      hitboxMultScratch[1] =
        resolveCharacterPlayerParams(p2.character, p2.equipment).hitboxScale *
        (p2Mag ? ITEM_MAGNET_HITBOX_MULT : 1);

      return {
        localSeat,
        phase: latestPhase,
        pausedFrom: latestPausedFrom,
        server: latestServer,
        serveServerSide: latestServeSide,
        characters: latestChars,
        jerseys: latestJerseys,
        equipment: latestEquipment,
        ruleset,
        shuttleType,
        physicsCfg,
        p1,
        p2,
        shuttle,
        giftBox: isFun ? session.getGiftBox() : null,
        hitboxMult: hitboxMultScratch,
        netShield: netShieldScratch,
        magnet: magnetScratch,
        slowMoActive: isFun && session.isSlowMoActive(),
      };
    },

    getUiPatch(): Partial<MatchUiView> | null {
      if (!session || latestPhase === 'MENU') {
        return null;
      }
      const snap = session.getSnapshot();
      const p1 = session.getPlayerPose(0);
      const p2 = session.getPlayerPose(1);
      const reconnectRem = localDisconnected
        ? Math.max(0, Math.ceil((localDropDeadlineMs - Date.now()) / 1000))
        : session.getReconnectRemainingS();

      return {
        mode: 'online',
        phase: snap.phase,
        pausedFrom: latestPausedFrom,
        score: snap.score.points,
        games: snap.score.games,
        server: snap.server,
        gameNumber: room?.state?.gameNumber || 1,
        matchWinner: snap.matchWinner,
        gameScores: session.getGameScores(),
        stats: session.getStats(),
        stamina: [p1.stamina, p2.stamina],
        characters: latestChars,
        jerseys: latestJerseys,
        ruleset,
        p1Effects: ruleset === 'fun' ? p1.effects : [],
        p2Effects: ruleset === 'fun' ? p2.effects : [],
        slowMoActive: ruleset === 'fun' && session.isSlowMoActive(),
        localSeat,
        pingMs: session.getPingMs(),
        highPing: session.isHighPing(),
        pauseReason: session.getPauseReason(),
        reconnectRemainingS: reconnectRem,
        onlineDisconnected: localDisconnected,
        rematchRequested,
      };
    },

    getTestSnapshot(): TestSnapshot | null {
      return session ? session.getSnapshot() : null;
    },

    getEvents(sinceTick?: number): SimEvent[] {
      return session ? session.getEvents(sinceTick) : [];
    },

    forceLanding(x: number, z = 0): boolean {
      if (!transport || latestPhase !== 'RALLY') return false;
      transport.send(NET_MSG.DEBUG_FORCE_LANDING, { x, z });
      return true;
    },

    spawnGiftBox(x: number, z: number, item: ItemId): boolean {
      if (!transport || latestPhase !== 'RALLY') return false;
      transport.send(NET_MSG.DEBUG_SPAWN_GIFT_BOX, { x, z, item });
      return true;
    },

    setInputOverride(input: Partial<InputFrame>, ticks = 1): void {
      overrideFrame = {
        ...IDLE_INPUT_FRAME,
        ...input,
      };
      overrideTicks = Math.max(1, Math.floor(ticks));
    },

    dispose(): void {
      resetLocalState();
    },
  };
}
