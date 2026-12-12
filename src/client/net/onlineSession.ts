import {
  DEFAULT_MATCH_CONFIG,
  DT,
  ITEM_MAGNET_DURATION_S,
  ITEM_SLOWMO_DURATION_S,
  ITEM_SLOWMO_TIME_SCALE,
  MAX_STORED_EVENTS,
  NET_CLIENT_INPUT_SUBSTEPS,
  NET_HIGH_PING_WARN_MS,
  NET_PING_INTERVAL_MS,
} from '@shared/config';
import { DEFAULT_EQUIPMENT, cloneEquipment } from '@shared/items/equipment';
import { createMatchStats, recordMatchHit, recordRallyEnd } from '@shared/match/matchStats';
import {
  NET_MSG,
  decodeItemTuple,
  decodePlayerTuple,
  decodeShuttleTuple,
  inputFrameToClientInput,
  type ServerEventMsg,
  type ServerPongMsg,
  type ServerSnapMsg,
} from '@shared/net/protocol';
import type { NetTransport } from '@shared/net/transport';
import { resolveCharacterPlayerParams } from '@shared/player/stats';
import type {
  ActiveEffectSnapshot,
  CharacterId,
  Equipment,
  GamesToWin,
  GiftBoxSnapshot,
  InputFrame,
  MatchPhase,
  MatchStats,
  PlayerIndex,
  PlayerSnapshot,
  PointsToWin,
  Ruleset,
  ShuttleType,
  SimEvent,
  SwingKind,
  SwingPhase,
  TestSnapshot,
} from '@shared/types';
import {
  createRemotePlayerInterpolator,
  type InterpolatedPlayerPose,
} from './interpolation';
import {
  createLocalPlayerReconciler,
  type ReconciledRenderPose,
} from './reconciliation';
import {
  createOnlineShuttleSync,
  type OnlineShuttleRenderState,
} from './shuttleSync';

/** Room metadata replicated via Colyseus Schema (or mock harness) to the client session. */
export interface OnlineMetaPatch {
  phase?: MatchPhase;
  pausedFrom?: MatchPhase | null;
  score?: readonly [number, number];
  games?: readonly [number, number];
  server?: PlayerIndex;
  serveServerSide?: 1 | -1;
  gameNumber?: number;
  matchWinner?: PlayerIndex | null;
  characters?: readonly [CharacterId, CharacterId];
  jerseys?: readonly [number, number];
  equipment?: readonly [Equipment, Equipment];
  ruleset?: Ruleset;
  pointsToWin?: PointsToWin;
  gamesToWin?: GamesToWin;
  shuttleType?: ShuttleType;
  pauseReason?: '' | 'disconnect';
  reconnectRemainingS?: number;
}

/** Configuration for constructing an `OnlineSession`. */
export interface OnlineSessionOptions {
  transport: NetTransport;
  localSeat: PlayerIndex;
  nowMs: () => number;
  characters?: readonly [CharacterId, CharacterId];
  jerseys?: readonly [number, number];
  equipment?: readonly [Equipment, Equipment];
  ruleset?: Ruleset;
  pointsToWin?: PointsToWin;
  gamesToWin?: GamesToWin;
  shuttleType?: ShuttleType;
}

/** Read-only player pose exposed to main render loop and animation controller. */
export interface OnlinePlayerPose {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;
  grounded: boolean;
  swingPhase: SwingPhase;
  swingKind: SwingKind | null;
  swingElapsedTicks: number;
  stamina: number;
  character: CharacterId;
  jersey: number;
  equipment: Equipment;
  swingWindupS: number;
  maxSpeedMps: number;
  effects: readonly ActiveEffectSnapshot[];
}

/** Client-side online match session coordinating prediction, interpolation, shuttle sync, events & ping. */
export interface OnlineSession {
  readonly localSeat: PlayerIndex;
  readonly remoteSeat: PlayerIndex;
  sendInputAndPredict(input: Readonly<InputFrame>): number;
  applyMetaUpdate(patch: Readonly<OnlineMetaPatch>): void;
  update(renderDtS: number): void;
  drainNewEvents(): SimEvent[];
  getEvents(sinceTick?: number): SimEvent[];
  getSnapshot(): TestSnapshot;
  getPlayerPose(seat: PlayerIndex): OnlinePlayerPose;
  getShuttleRenderState(): OnlineShuttleRenderState;
  getGiftBox(): GiftBoxSnapshot | null;
  getStats(): Readonly<MatchStats>;
  getGameScores(): readonly (readonly [number, number])[];
  getLastRallyWinner(): PlayerIndex | null;
  getPingMs(): number;
  isHighPing(): boolean;
  getPauseReason(): '' | 'disconnect';
  getReconnectRemainingS(): number;
  isSlowMoActive(): boolean;
  getLocalAuthoritativeState(): Readonly<{ x: number; y: number; z: number; stamina: number; sprintLocked: boolean }>;
  getReconcileErrorsM(): readonly number[];
  dispose(): void;
}

interface MutableEffectTrack {
  fireballCharges: number;
  netShieldCharges: number;
  slowmoTicks: number;
  magnetTicks: number;
}

function emptyTrack(): MutableEffectTrack {
  return { fireballCharges: 0, netShieldCharges: 0, slowmoTicks: 0, magnetTicks: 0 };
}

function clearTrack(t: MutableEffectTrack): void {
  t.fireballCharges = 0;
  t.netShieldCharges = 0;
  t.slowmoTicks = 0;
  t.magnetTicks = 0;
}

function toEffectsList(t: Readonly<MutableEffectTrack>): ActiveEffectSnapshot[] {
  const out: ActiveEffectSnapshot[] = [];
  if (t.fireballCharges > 0) {
    out.push({ item: 'fireball', remainingTicks: 0, charges: t.fireballCharges });
  }
  if (t.slowmoTicks > 0) {
    out.push({ item: 'slowmo', remainingTicks: t.slowmoTicks, charges: 0 });
  }
  if (t.netShieldCharges > 0) {
    out.push({ item: 'net_shield', remainingTicks: 0, charges: t.netShieldCharges });
  }
  if (t.magnetTicks > 0) {
    out.push({ item: 'magnet', remainingTicks: t.magnetTicks, charges: 0 });
  }
  return out;
}

/** Create an online match session over `NetTransport` (`GAME_SPEC §9.3`). */
export function createOnlineSession(options: OnlineSessionOptions): OnlineSession {
  const { transport, localSeat, nowMs } = options;
  const remoteSeat: PlayerIndex = localSeat === 0 ? 1 : 0;

  let phase: MatchPhase = 'MENU';
  let pausedFrom: MatchPhase | null = null;
  let score: [number, number] = [0, 0];
  let games: [number, number] = [0, 0];
  let server: PlayerIndex = 0;
  let serveServerSide: 1 | -1 = 1;
  let gameNumber = 1;
  let matchWinner: PlayerIndex | null = null;
  let lastRallyWinner: PlayerIndex | null = null;
  let ruleset: Ruleset = options.ruleset ?? 'competitive';
  let shuttleType: ShuttleType = options.shuttleType ?? 'feather';
  let pauseReason: '' | 'disconnect' = '';
  let reconnectRemainingS = 0;

  const characters: [CharacterId, CharacterId] = [
    options.characters?.[0] ?? 'minh',
    options.characters?.[1] ?? 'lan',
  ];
  const jerseys: [number, number] = [options.jerseys?.[0] ?? 0, options.jerseys?.[1] ?? 0];
  const equipments: [Equipment, Equipment] = [
    cloneEquipment(options.equipment?.[0] ?? DEFAULT_EQUIPMENT),
    cloneEquipment(options.equipment?.[1] ?? DEFAULT_EQUIPMENT),
  ];

  const reconciler = createLocalPlayerReconciler(localSeat);
  const interpolator = createRemotePlayerInterpolator();
  const shuttleSync = createOnlineShuttleSync();

  const applyPlayerConfigs = (): void => {
    reconciler.configure(characters[localSeat], equipments[localSeat]);
    shuttleSync.setShuttleType(shuttleType);
  };
  applyPlayerConfigs();

  const stats = createMatchStats();
  const gameScores: Array<[number, number]> = [];
  const eventHistory: SimEvent[] = [];
  const pendingOutEvents: SimEvent[] = [];
  const reconcileErrorsM: number[] = [];
  const tracks: [MutableEffectTrack, MutableEffectTrack] = [emptyTrack(), emptyTrack()];
  let activeGiftBox: GiftBoxSnapshot | null = null;

  let seqCounter = 0;
  let lastSnapTick = 0;
  let lastPingSentMs = -Infinity;
  let pingMs = 0;
  let hasInitialPing = false;

  const localRenderScratch: ReconciledRenderPose = {
    x: localSeat === 0 ? -2.6 : 2.6,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    facing: localSeat === 0 ? 1 : -1,
    swingState: 'READY',
    swingKind: null,
    swingElapsedTicks: 0,
    stamina: 1,
    sprintLocked: false,
  };
  const remoteRenderScratch: InterpolatedPlayerPose = {
    x: remoteSeat === 0 ? -2.6 : 2.6,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    swingPhase: 'READY',
    swingKind: null,
    swingElapsedTicks: 0,
    stamina: 1,
    sprintLocked: false,
    extrapolating: false,
    frozen: false,
  };
  const shuttleRenderScratch = shuttleSync.getRenderState();

  const isSlowMoActive = (): boolean => tracks[0].slowmoTicks > 0 || tracks[1].slowmoTicks > 0;
  const currentSlowMoScale = (): number => (isSlowMoActive() ? ITEM_SLOWMO_TIME_SCALE : 1);

  const pushEvent = (ev: SimEvent): void => {
    eventHistory.push(ev);
    if (eventHistory.length > MAX_STORED_EVENTS) {
      eventHistory.shift();
    }
    pendingOutEvents.push(ev);
  };

  const handleServerEvent = (ev: SimEvent, recvMs: number): void => {
    pushEvent(ev);
    switch (ev.type) {
      case 'hit':
        shuttleSync.onHit(
          ev,
          recvMs,
          currentSlowMoScale(),
          tracks[ev.hitter].fireballCharges > 0 && ev.shot === 'SMASH',
        );
        if (ev.swing !== 'serve') {
          recordMatchHit(stats, ev);
        }
        break;
      case 'land':
        shuttleSync.onLand(ev);
        break;
      case 'rallyEnd':
        lastRallyWinner = ev.winner;
        recordRallyEnd(stats);
        break;
      case 'score':
        score = [ev.scores[0], ev.scores[1]];
        games = [ev.games[0], ev.games[1]];
        server = ev.server;
        break;
      case 'gameEnd':
        gameScores.push([ev.scores[0], ev.scores[1]]);
        break;
      case 'matchEnd':
        matchWinner = ev.winner;
        games = [ev.games[0], ev.games[1]];
        break;
      case 'itemSpawn':
        activeGiftBox = {
          x: ev.x,
          y: 4.5,
          z: ev.z,
          item: ev.item,
          state: 'falling',
          fallRemainingTicks: 120,
          ttlTicks: 960,
        };
        break;
      case 'itemPickup': {
        activeGiftBox = null;
        const t = tracks[ev.player];
        if (ev.item === 'fireball') t.fireballCharges = 1;
        else if (ev.item === 'net_shield') t.netShieldCharges = 1;
        else if (ev.item === 'slowmo') t.slowmoTicks = Math.round(ITEM_SLOWMO_DURATION_S / DT);
        else if (ev.item === 'magnet') t.magnetTicks = Math.round(ITEM_MAGNET_DURATION_S / DT);
        break;
      }
      case 'itemUse': {
        const t = tracks[ev.player];
        if (ev.item === 'fireball') t.fireballCharges = 0;
        else if (ev.item === 'net_shield') t.netShieldCharges = 0;
        break;
      }
      case 'itemExpire':
        activeGiftBox = null;
        break;
      default:
        break;
    }
  };

  const handleSnap = (msg: ServerSnapMsg, recvMs: number): void => {
    lastSnapTick = msg.t;
    const localDecoded = decodePlayerTuple(msg.p[localSeat]);
    const remoteDecoded = decodePlayerTuple(msg.p[remoteSeat]);
    const shuttleDecoded = decodeShuttleTuple(msg.sh);

    const errM = reconciler.reconcile(localDecoded, msg.ack[localSeat], DT);
    reconcileErrorsM.push(errM);
    interpolator.push(recvMs, remoteDecoded);
    shuttleSync.onSnap(msg.t, shuttleDecoded, recvMs, currentSlowMoScale());

    if (msg.it !== undefined) {
      const decodedItem = decodeItemTuple(msg.it);
      activeGiftBox = {
        x: decodedItem.x,
        y: decodedItem.state === 'grounded' ? 0 : (decodedItem.fallRemainingTicks / 120) * 4.5,
        z: decodedItem.z,
        item: decodedItem.item,
        state: decodedItem.state,
        fallRemainingTicks: decodedItem.fallRemainingTicks,
        ttlTicks: decodedItem.ttlTicks,
      };
    } else if (activeGiftBox !== null && phase === 'RALLY') {
      activeGiftBox = null;
    }
  };

  const offMessage = transport.onMessage((type, data) => {
    const recvMs = nowMs();
    if (type === NET_MSG.SNAP) {
      handleSnap(data as ServerSnapMsg, recvMs);
    } else if (type === NET_MSG.EV) {
      const evMsg = data as ServerEventMsg;
      if (Array.isArray(evMsg?.events)) {
        for (const ev of evMsg.events) {
          handleServerEvent(ev, recvMs);
        }
      }
    } else if (type === NET_MSG.PONG) {
      const pong = data as ServerPongMsg;
      if (pong && Number.isFinite(pong.c)) {
        const sampleRtt = Math.max(0, recvMs - pong.c);
        pingMs = hasInitialPing ? pingMs * 0.7 + sampleRtt * 0.3 : sampleRtt;
        hasInitialPing = true;
        shuttleSync.setRttMs(pingMs);
      }
    }
  });

  const maybeSendPing = (currentMs: number): void => {
    if (!transport.connected) {
      return;
    }
    if (!hasInitialPing && lastPingSentMs < 0) {
      lastPingSentMs = currentMs;
      transport.send(NET_MSG.PING, { c: currentMs });
      return;
    }
    if (currentMs - lastPingSentMs >= NET_PING_INTERVAL_MS) {
      lastPingSentMs = currentMs;
      transport.send(NET_MSG.PING, { c: currentMs });
    }
  };

  return {
    localSeat,
    remoteSeat,

    sendInputAndPredict(input) {
      seqCounter += 1;
      const wire = inputFrameToClientInput(seqCounter, input);
      if (transport.connected) {
        transport.send(NET_MSG.INPUT, wire);
      }
      reconciler.predictStep(seqCounter, input, NET_CLIENT_INPUT_SUBSTEPS, DT, {
        phase,
        isServer: server === localSeat,
        serverSide: serveServerSide,
      });
      return seqCounter;
    },

    applyMetaUpdate(patch) {
      const prevPhase = phase;
      if (patch.phase !== undefined) phase = patch.phase;
      if (patch.pausedFrom !== undefined) pausedFrom = patch.pausedFrom;
      if (patch.score !== undefined) score = [patch.score[0], patch.score[1]];
      if (patch.games !== undefined) games = [patch.games[0], patch.games[1]];
      if (patch.server !== undefined) server = patch.server;
      if (patch.serveServerSide !== undefined) serveServerSide = patch.serveServerSide;
      if (patch.gameNumber !== undefined) {
        if (patch.gameNumber !== gameNumber) {
          clearTrack(tracks[0]);
          clearTrack(tracks[1]);
        }
        gameNumber = patch.gameNumber;
      }
      if (patch.matchWinner !== undefined) matchWinner = patch.matchWinner;
      if (patch.characters !== undefined) {
        characters[0] = patch.characters[0];
        characters[1] = patch.characters[1];
      }
      if (patch.jerseys !== undefined) {
        jerseys[0] = patch.jerseys[0];
        jerseys[1] = patch.jerseys[1];
      }
      if (patch.equipment !== undefined) {
        equipments[0] = cloneEquipment(patch.equipment[0]);
        equipments[1] = cloneEquipment(patch.equipment[1]);
      }
      if (patch.ruleset !== undefined) ruleset = patch.ruleset;
      if (patch.pointsToWin !== undefined) void patch.pointsToWin;
      if (patch.gamesToWin !== undefined) void patch.gamesToWin;
      if (patch.shuttleType !== undefined) shuttleType = patch.shuttleType;
      if (patch.pauseReason !== undefined) pauseReason = patch.pauseReason;
      if (patch.reconnectRemainingS !== undefined) reconnectRemainingS = patch.reconnectRemainingS;

      applyPlayerConfigs();

      if (phase !== prevPhase) {
        if (phase === 'MATCH_INTRO') {
          gameScores.length = 0;
          lastRallyWinner = null;
          clearTrack(tracks[0]);
          clearTrack(tracks[1]);
          activeGiftBox = null;
        } else if (phase === 'SERVE_SETUP') {
          lastRallyWinner = null;
          tracks[0].slowmoTicks = 0;
          tracks[1].slowmoTicks = 0;
          activeGiftBox = null;
        } else if (phase === 'POINT_END') {
          activeGiftBox = null;
        }
      }
    },

    update(renderDtS) {
      const currentMs = nowMs();
      maybeSendPing(currentMs);
      if (phase !== 'PAUSED') {
        reconciler.stepVisualSmooth(renderDtS);
        const slowScale = currentSlowMoScale();
        shuttleSync.step(currentMs, renderDtS, slowScale);
        const simSteps = Math.max(0, Math.round(renderDtS / DT));
        for (let i = 0; i < simSteps; i += 1) {
          if (phase === 'RALLY') {
            for (let p = 0; p < 2; p += 1) {
              if (tracks[p]!.slowmoTicks > 0) tracks[p]!.slowmoTicks -= 1;
              if (tracks[p]!.magnetTicks > 0) tracks[p]!.magnetTicks -= 1;
            }
          }
        }
      }
    },

    drainNewEvents() {
      if (pendingOutEvents.length === 0) {
        return [];
      }
      const copy = [...pendingOutEvents];
      pendingOutEvents.length = 0;
      return copy;
    },

    getEvents(sinceTick = 0) {
      return eventHistory.filter((ev) => ev.tick >= sinceTick);
    },

    getPlayerPose(seat) {
      const params = resolveCharacterPlayerParams(characters[seat], equipments[seat]);
      const effects = toEffectsList(tracks[seat]);
      if (seat === localSeat) {
        reconciler.getRenderPose(localRenderScratch);
        return {
          x: localRenderScratch.x,
          y: localRenderScratch.y,
          z: localRenderScratch.z,
          vx: localRenderScratch.vx,
          vy: localRenderScratch.vy,
          vz: localRenderScratch.vz,
          facing: seat === 0 ? 1 : -1,
          grounded: localRenderScratch.grounded,
          swingPhase: localRenderScratch.swingState,
          swingKind: localRenderScratch.swingKind,
          swingElapsedTicks: localRenderScratch.swingElapsedTicks,
          stamina: localRenderScratch.stamina,
          character: characters[seat],
          jersey: jerseys[seat],
          equipment: equipments[seat],
          swingWindupS: params.swingWindupS,
          maxSpeedMps: params.maxSpeed,
          effects,
        };
      }
      interpolator.sample(nowMs(), remoteRenderScratch);
      return {
        x: remoteRenderScratch.x,
        y: remoteRenderScratch.y,
        z: remoteRenderScratch.z,
        vx: remoteRenderScratch.vx,
        vy: remoteRenderScratch.vy,
        vz: remoteRenderScratch.vz,
        facing: seat === 0 ? 1 : -1,
        grounded: remoteRenderScratch.grounded,
        swingPhase: remoteRenderScratch.swingPhase,
        swingKind: remoteRenderScratch.swingKind,
        swingElapsedTicks: remoteRenderScratch.swingElapsedTicks,
        stamina: remoteRenderScratch.stamina,
        character: characters[seat],
        jersey: jerseys[seat],
        equipment: equipments[seat],
        swingWindupS: params.swingWindupS,
        maxSpeedMps: params.maxSpeed,
        effects,
      };
    },

    getShuttleRenderState: () => shuttleSync.getRenderState(shuttleRenderScratch),
    getGiftBox: () => activeGiftBox,
    getStats: () => stats,
    getGameScores: () => gameScores,
    getLastRallyWinner: () => lastRallyWinner,
    getPingMs: () => Math.round(pingMs),
    isHighPing: () => pingMs > NET_HIGH_PING_WARN_MS,
    getPauseReason: () => pauseReason,
    getReconnectRemainingS: () => reconnectRemainingS,
    isSlowMoActive,
    getLocalAuthoritativeState: () => {
      const a = reconciler.getAuthoritativeState();
      return { x: a.x, y: a.y, z: a.z, stamina: a.stamina, sprintLocked: a.sprintLocked };
    },
    getReconcileErrorsM: () => reconcileErrorsM,

    getSnapshot(): TestSnapshot {
      const p0 = this.getPlayerPose(0);
      const p1 = this.getPlayerPose(1);
      const sh = this.getShuttleRenderState();
      const params0 = resolveCharacterPlayerParams(characters[0], equipments[0]);
      const params1 = resolveCharacterPlayerParams(characters[1], equipments[1]);
      const toSnap = (pose: OnlinePlayerPose, statsVal: typeof params0.stats): PlayerSnapshot => ({
        x: pose.x,
        y: pose.y,
        z: pose.z,
        vx: pose.vx,
        vy: pose.vy,
        vz: pose.vz,
        facing: pose.facing,
        grounded: pose.grounded,
        swingState: pose.swingPhase,
        stamina: pose.stamina,
        character: pose.character,
        stats: statsVal,
        equipment: pose.equipment,
        ...(ruleset === 'fun' ? { effects: pose.effects } : {}),
      });
      return {
        phase,
        mode: 'online',
        difficulty: DEFAULT_MATCH_CONFIG.difficulty,
        tick: lastSnapTick,
        players: [toSnap(p0, params0.stats), toSnap(p1, params1.stats)],
        shuttle: {
          x: sh.pos.x,
          y: sh.pos.y,
          z: sh.pos.z,
          vx: sh.vel.x,
          vy: sh.vel.y,
          vz: sh.vel.z,
          state: sh.state,
          type: sh.type,
        },
        score: { points: [score[0], score[1]], games: [games[0], games[1]] },
        server,
        pausedFrom,
        matchWinner,
        gameNumber,
        ruleset,
        items: activeGiftBox ? [activeGiftBox] : [],
        lastEvents: [...eventHistory],
      };
    },

    dispose() {
      offMessage();
    },
  };
}
