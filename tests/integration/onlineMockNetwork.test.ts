import { describe, expect, it } from 'vitest';
import { createBotController } from '@shared/ai/bot';
import type { BotObservation } from '@shared/ai/types';
import {
  DT,
  NET_SERVER_STEP_MS,
  NET_SERVER_SUBSTEPS,
  NET_SNAPSHOT_INTERVAL_TICKS,
} from '@shared/config';
import { createMatchSim } from '@shared/match/matchSim';
import { createMockTransportPair } from '@shared/net/mockTransport';
import {
  NET_MSG as WIRE_MSG,
  buildServerSnap,
  clientInputToInputFrame,
  type ServerEventMsg,
  type ServerPongMsg,
} from '@shared/net/protocol';
import { createInputGate, validateClientInput, validatePing } from '@shared/net/validate';
import { IDLE_INPUT_FRAME, type InputFrame, type PlayerIndex } from '@shared/types';
import { createOnlineSession } from '../../src/client/net/onlineSession';

function percentile95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return sorted[idx]!;
}

describe('In-memory mock network simulation 80ms ± 20ms, 2% loss (P12-I01)', () => {
  it('P12-I01: 30s chơi kịch bản qua mạng giả lập: p95 người chơi < 5 cm, p95 cầu < 10 cm, điểm 2 client giống nhau', () => {
    const seed = 20261212;
    const serverSim = createMatchSim({
      mode: 'online',
      pointsToWin: 11,
      gamesToWin: 1,
      ruleset: 'competitive',
      characters: ['minh', 'lan'],
      seed,
    });
    serverSim.startMatch();

    // Two bidirectional mock network links: 40 ms ± 10 ms each way (= 80 ms ± 20 ms RTT), 2% loss
    const link0 = createMockTransportPair({
      oneWayLatencyMs: 40,
      oneWayJitterMs: 10,
      packetLossRate: 0.02,
      seed: 101,
    });
    const link1 = createMockTransportPair({
      oneWayLatencyMs: 40,
      oneWayJitterMs: 10,
      packetLossRate: 0.02,
      seed: 202,
    });

    const gate0 = createInputGate();
    const gate1 = createInputGate();
    const lastAck: [number, number] = [0, 0];
    const latestServerInputs: [InputFrame, InputFrame] = [
      { ...IDLE_INPUT_FRAME },
      { ...IDLE_INPUT_FRAME },
    ];
    const pendingServerSwing: [InputFrame['swing'], InputFrame['swing']] = [null, null];

    const wireServer = (
      seat: PlayerIndex,
      srvTransport: typeof link0.server,
      gate: ReturnType<typeof createInputGate>,
      nowFn: () => number,
    ) => {
      srvTransport.onMessage((type, data) => {
        if (type === WIRE_MSG.INPUT) {
          const valid = validateClientInput(data);
          if (!valid || !gate.accept(valid.s, nowFn())) return;
          lastAck[seat] = valid.s;
          const frame = clientInputToInputFrame(valid);
          latestServerInputs[seat] = frame;
          if (frame.swing !== null) {
            pendingServerSwing[seat] = frame.swing;
          }
        } else if (type === WIRE_MSG.PING) {
          const ping = validatePing(data);
          if (ping) {
            srvTransport.send(WIRE_MSG.PONG, {
              c: ping.c,
              s: serverSim.state.rally.tick,
            } satisfies ServerPongMsg);
          }
        }
      });
    };

    wireServer(0, link0.server, gate0, link0.nowMs);
    wireServer(1, link1.server, gate1, link1.nowMs);

    const session0 = createOnlineSession({
      transport: link0.client,
      localSeat: 0,
      nowMs: link0.nowMs,
      characters: ['minh', 'lan'],
      jerseys: [0, 0],
      ruleset: 'competitive',
      pointsToWin: 11,
      gamesToWin: 1,
      shuttleType: 'feather',
    });
    const session1 = createOnlineSession({
      transport: link1.client,
      localSeat: 1,
      nowMs: link1.nowMs,
      characters: ['minh', 'lan'],
      jerseys: [0, 0],
      ruleset: 'competitive',
      pointsToWin: 11,
      gamesToWin: 1,
      shuttleType: 'feather',
    });

    // Two independent bots generating realistic 3D inputs on each client side
    const bot0 = createBotController(0, 'hard', 555);
    const bot1 = createBotController(1, 'hard', 777);

    const playerErrorsM: number[] = [];
    const shuttleErrorsM: number[] = [];

    const totalOuterSteps = 60 * 30; // 30 seconds at 60 Hz outer loop (3600 physics ticks)

    // Send initial snapshot so clients have initial phase & server positions
    const initialSnap = buildServerSnap(serverSim.state, lastAck);
    link0.server.send(WIRE_MSG.SNAP, initialSnap);
    link1.server.send(WIRE_MSG.SNAP, initialSnap);

    for (let stepIdx = 0; stepIdx < totalOuterSteps; stepIdx += 1) {
      link0.advanceMs(NET_SERVER_STEP_MS);
      link1.advanceMs(NET_SERVER_STEP_MS);

      // Update client sessions (process delivered snaps/events + visual smoothing)
      session0.update(NET_SERVER_STEP_MS / 1000);
      session1.update(NET_SERVER_STEP_MS / 1000);

      // Clients read their own current visible state & newly arrived events like real players
      const snap0 = session0.getSnapshot();
      const newEv0 = session0.drainNewEvents();
      const obs0: BotObservation = {
        tick: snap0.tick,
        stepDtS: DT,
        phase: snap0.phase,
        server: snap0.server,
        self: snap0.players[0],
        opponent: snap0.players[1],
        shuttle: snap0.shuttle,
        score: snap0.score,
        events: newEv0,
      };
      const in0 = bot0.update(obs0);

      const snap1 = session1.getSnapshot();
      const newEv1 = session1.drainNewEvents();
      const obs1: BotObservation = {
        tick: snap1.tick,
        stepDtS: DT,
        phase: snap1.phase,
        server: snap1.server,
        self: snap1.players[1],
        opponent: snap1.players[0],
        shuttle: snap1.shuttle,
        score: snap1.score,
        events: newEv1,
      };
      const in1 = bot1.update(obs1);

      session0.sendInputAndPredict(in0);
      session1.sendInputAndPredict(in1);

      // Server runs 2 sub-steps (120 Hz)
      const batchEvents: ServerEventMsg['events'] = [];
      for (let sub = 0; sub < NET_SERVER_SUBSTEPS; sub += 1) {
        const s0: InputFrame = {
          ...latestServerInputs[0],
          swing: sub === 0 ? pendingServerSwing[0] : null,
        };
        const s1: InputFrame = {
          ...latestServerInputs[1],
          swing: sub === 0 ? pendingServerSwing[1] : null,
        };
        if (sub === 0) {
          pendingServerSwing[0] = null;
          pendingServerSwing[1] = null;
        }
        const evs = serverSim.step([s0, s1]);
        for (const ev of evs) {
          batchEvents.push({ ...ev });
        }
      }

      if (batchEvents.length > 0) {
        const evPayload: ServerEventMsg = { t: serverSim.state.rally.tick, events: batchEvents };
        link0.server.send(WIRE_MSG.EV, evPayload);
        link1.server.send(WIRE_MSG.EV, evPayload);
        for (const ev of batchEvents) {
          if (ev.type === 'score') {
            session0.applyMetaUpdate({
              phase: serverSim.state.phase,
              score: [...serverSim.state.score],
              games: [...serverSim.state.games],
              server: serverSim.state.server,
              gameNumber: serverSim.state.gameNumber,
            });
            session1.applyMetaUpdate({
              phase: serverSim.state.phase,
              score: [...serverSim.state.score],
              games: [...serverSim.state.games],
              server: serverSim.state.server,
              gameNumber: serverSim.state.gameNumber,
            });
          }
        }
      }

      // Sync phase meta changes (e.g. MATCH_INTRO -> SERVE_SETUP -> AWAIT_SERVE -> RALLY)
      session0.applyMetaUpdate({
        phase: serverSim.state.phase,
        server: serverSim.state.server,
        serveServerSide: serverSim.state.serveServerSide,
        matchWinner: serverSim.state.matchWinner,
      });
      session1.applyMetaUpdate({
        phase: serverSim.state.phase,
        server: serverSim.state.server,
        serveServerSide: serverSim.state.serveServerSide,
        matchWinner: serverSim.state.matchWinner,
      });

      if (serverSim.state.rally.tick % NET_SNAPSHOT_INTERVAL_TICKS === 0) {
        const snap = buildServerSnap(serverSim.state, lastAck);
        link0.server.send(WIRE_MSG.SNAP, snap);
        link1.server.send(WIRE_MSG.SNAP, snap);
      }

      // Measure shuttle error while shuttle is flying & post-intro
      if (
        serverSim.state.phase === 'RALLY' &&
        serverSim.state.rally.shuttle.state === 'flying'
      ) {
        const srvSh = serverSim.state.rally.shuttle.pos;
        const c0Sh = session0.getSnapshot().shuttle;
        const c1Sh = session1.getSnapshot().shuttle;
        if (c0Sh.state === 'flying') {
          shuttleErrorsM.push(Math.hypot(c0Sh.x - srvSh.x, c0Sh.y - srvSh.y, c0Sh.z - srvSh.z));
        }
        if (c1Sh.state === 'flying') {
          shuttleErrorsM.push(Math.hypot(c1Sh.x - srvSh.x, c1Sh.y - srvSh.y, c1Sh.z - srvSh.z));
        }
      }
    }

    // Flush final snapshots and events so both clients converge on final score
    const finalSnap = buildServerSnap(serverSim.state, lastAck);
    link0.server.send(WIRE_MSG.SNAP, finalSnap);
    link1.server.send(WIRE_MSG.SNAP, finalSnap);
    link0.flush();
    link1.flush();
    session0.update(0);
    session1.update(0);

    // Collect every local reconciliation discrepancy observed across the 30 s match
    playerErrorsM.push(...session0.getReconcileErrorsM(), ...session1.getReconcileErrorsM());

    const playerP95 = percentile95(playerErrorsM);
    const shuttleP95 = percentile95(shuttleErrorsM);

    console.log(
      `P12-I01 (30s, 80ms±20ms, 2% loss): playerSamples=${playerErrorsM.length} p95=${(playerP95 * 100).toFixed(2)} cm, shuttleSamples=${shuttleErrorsM.length} p95=${(shuttleP95 * 100).toFixed(2)} cm, score=${serverSim.state.score[0]}-${serverSim.state.score[1]}`,
    );

    expect(playerErrorsM.length).toBeGreaterThan(100);
    expect(shuttleErrorsM.length).toBeGreaterThan(50);
    expect(playerP95).toBeLessThan(0.05); // < 5 cm
    expect(shuttleP95).toBeLessThan(0.1); // < 10 cm
    expect(session0.getSnapshot().score).toEqual(session1.getSnapshot().score);
    expect(session0.getSnapshot().score.points).toEqual(serverSim.state.score);
  });
});
