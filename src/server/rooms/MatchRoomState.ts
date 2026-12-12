import { schema, t, type SchemaType } from '@colyseus/schema';
import {
  DEFAULT_MATCH_CONFIG,
  DEFAULT_RULESET,
  DEFAULT_SHUTTLE_TYPE,
} from '../../shared/config';

/** Replicated lobby/match state for a single player seat (`seat0` = P1, `seat1` = P2). */
export const SeatSchema = schema(
  {
    sessionId: t.string().default(''),
    connected: t.boolean().default(false),
    ready: t.boolean().default(false),
    rematch: t.boolean().default(false),
    character: t.string().default('minh'),
    jersey: t.uint8().default(0),
    racket: t.string().default('light_breeze'),
    shoe: t.string().default('none'),
    headband: t.string().default('none'),
  },
  'SeatSchema',
);
export type SeatSchema = SchemaType<typeof SeatSchema>;

/** Authoritative low-frequency Colyseus room metadata replicated via Schema delta patches. */
export const MatchRoomState = schema(
  {
    roomCode: t.string().default(''),
    phase: t.string().default('MENU'),
    pausedFrom: t.string().default(''),
    pauseReason: t.string().default(''),
    reconnectRemainingS: t.uint8().default(0),
    scoreP1: t.uint8().default(0),
    scoreP2: t.uint8().default(0),
    gamesP1: t.uint8().default(0),
    gamesP2: t.uint8().default(0),
    serverSeat: t.uint8().default(0),
    serveServerSide: t.int8().default(1),
    gameNumber: t.uint8().default(1),
    matchWinner: t.int8().default(-1),
    ruleset: t.string().default(DEFAULT_RULESET),
    pointsToWin: t.uint8().default(DEFAULT_MATCH_CONFIG.pointsToWin),
    gamesToWin: t.uint8().default(DEFAULT_MATCH_CONFIG.gamesToWin),
    shuttleType: t.string().default(DEFAULT_SHUTTLE_TYPE),
    seat0: t.ref(SeatSchema),
    seat1: t.ref(SeatSchema),
  },
  'MatchRoomState',
);
export type MatchRoomState = SchemaType<typeof MatchRoomState>;
