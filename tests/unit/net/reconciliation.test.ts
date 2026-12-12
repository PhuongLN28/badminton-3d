import { describe, expect, it } from 'vitest';
import { DT, NET_RECONCILE_SMOOTH_MAX_M } from '@shared/config';
import { createMatchSim } from '@shared/match/matchSim';
import { encodePlayerTuple, decodePlayerTuple } from '@shared/net/protocol';
import type { InputFrame } from '@shared/types';
import { createLocalPlayerReconciler } from '../../../src/client/net/reconciliation';

function makeInput(partial: Partial<InputFrame>): InputFrame {
  return {
    moveX: partial.moveX ?? 0,
    moveZ: partial.moveZ ?? 0,
    jump: partial.jump ?? false,
    swing: partial.swing ?? null,
    aim: partial.aim ?? 0,
    aimSide: partial.aimSide ?? 0,
    sprint: partial.sprint ?? false,
  };
}

describe('Client prediction & reconciliation (P12-U03)', () => {
  it('P12-U03: sau khi nhận state server và áp dụng lại input chưa xác nhận: (x, z) và thể lực client = server (±1 mm, ±1e-6)', () => {
    const serverSim = createMatchSim({
      mode: 'online',
      characters: ['minh', 'lan'],
      equipment: [
        { racket: 'thunder', shoe: 'speed_shoes', headband: 'endurance_band' },
        { racket: 'light_breeze', shoe: null, headband: null },
      ],
      seed: 12345,
    });
    serverSim.startMatch();

    // Advance past MATCH_INTRO (180 ticks) and SERVE_SETUP (96 ticks) -> AWAIT_SERVE
    for (let i = 0; i < 276; i += 1) {
      serverSim.step([makeInput({}), makeInput({})]);
    }
    expect(serverSim.state.phase).toBe('AWAIT_SERVE');

    const serverSeat = serverSim.state.server;
    const nonServerSeat = serverSeat === 0 ? 1 : 0;
    const reconciler = createLocalPlayerReconciler(nonServerSeat);
    reconciler.configure(nonServerSeat === 0 ? 'minh' : 'lan', {
      racket: 'thunder',
      shoe: 'speed_shoes',
      headband: 'endurance_band',
    });
    const initSnap = decodePlayerTuple(
      encodePlayerTuple(
        serverSim.state.rally.players[nonServerSeat],
        serverSim.state.rally.swings[nonServerSeat],
      ),
    );
    reconciler.reconcile(initSnap, 0, DT);

    // Run 300 frames @60Hz (2 substeps/frame = 600 ticks @120Hz = 5.0 s) while in AWAIT_SERVE:
    // receiver moves 2D, jumps, swings (0.5x slowdown), drains stamina to 0 -> sprintLocked -> recovers.
    // Server lags behind by 4 frames (ack = seq - 4) to test real unacknowledged input replay!
    const historyInputs: InputFrame[] = [];
    const serverSnapsAtAck: Array<{ ack: number; snap: ReturnType<typeof decodePlayerTuple> }> = [];
    let ackedSeq = 0;

    for (let seq = 1; seq <= 300; seq += 1) {
      const input = makeInput({
        moveX: seq <= 140 ? 0.8 : seq <= 220 ? -0.6 : 0.3,
        moveZ: seq <= 100 ? 0.6 : seq <= 200 ? -0.8 : 0.2,
        jump: seq === 15 || seq === 150,
        swing: seq === 40 ? 'high' : seq === 180 ? 'soft' : null,
        sprint: seq <= 260,
      });
      historyInputs.push(input);

      // Client predicts immediately
      reconciler.predictStep(seq, input, 2, DT, {
        phase: 'AWAIT_SERVE',
        isServer: false,
        serverSide: serverSim.state.serveServerSide,
      });

      // Server executes delayed input when it arrives (4 packets behind)
      if (seq > 4) {
        ackedSeq = seq - 4;
        const srvInput = historyInputs[ackedSeq - 1]!;
        const pair0: [InputFrame, InputFrame] = [makeInput({}), makeInput({})];
        pair0[nonServerSeat] = srvInput;
        serverSim.step(pair0);
        const pair1: [InputFrame, InputFrame] = [makeInput({}), makeInput({})];
        pair1[nonServerSeat] = { ...srvInput, swing: null };
        serverSim.step(pair1);
        serverSnapsAtAck.push({
          ack: ackedSeq,
          snap: decodePlayerTuple(
            encodePlayerTuple(
              serverSim.state.rally.players[nonServerSeat],
              serverSim.state.rally.swings[nonServerSeat],
            ),
          ),
        });
      }

      // Periodically (every 2 packets = 30 Hz) reconcile with server snapshot from ackedSeq
      if (seq % 2 === 0 && serverSnapsAtAck.length > 0) {
        const latest = serverSnapsAtAck[serverSnapsAtAck.length - 1]!;
        reconciler.reconcile(latest.snap, latest.ack, DT);
      }
    }

    // Flush remaining 4 unacknowledged inputs on server so server == client at seq 300
    for (let s = ackedSeq + 1; s <= 300; s += 1) {
      const srvInput = historyInputs[s - 1]!;
      const pair0: [InputFrame, InputFrame] = [makeInput({}), makeInput({})];
      pair0[nonServerSeat] = srvInput;
      serverSim.step(pair0);
      const pair1: [InputFrame, InputFrame] = [makeInput({}), makeInput({})];
      pair1[nonServerSeat] = { ...srvInput, swing: null };
      serverSim.step(pair1);
    }
    // Reconcile against snap at seq 296 while keeping 297..300 unacknowledged in client buffer
    const snap296 = serverSnapsAtAck[serverSnapsAtAck.length - 1]!;
    reconciler.reconcile(snap296.snap, snap296.ack, DT);

    const clientAuth = reconciler.getAuthoritativeState();
    const serverPlayer = serverSim.state.rally.players[nonServerSeat];

    expect(Math.abs(clientAuth.x - serverPlayer.x)).toBeLessThanOrEqual(0.001);
    expect(Math.abs(clientAuth.z - serverPlayer.z)).toBeLessThanOrEqual(0.001);
    expect(Math.abs(clientAuth.stamina - serverPlayer.stamina)).toBeLessThanOrEqual(1e-6);
    expect(clientAuth.sprintLocked).toBe(serverPlayer.sprintLocked);
    // Verify stamina actually drained significantly during sprint
    expect(serverPlayer.stamina).toBeLessThan(0.5);
  });

  it('P12-U03: sai lệch < 0.3 m làm mượt 100 ms; >= 0.3 m nhảy thẳng', () => {
    const reconciler = createLocalPlayerReconciler(0);
    const base = decodePlayerTuple(
      encodePlayerTuple(
        {
          x: -2.6,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          grounded: true,
          sprintLocked: false,
          stamina: 1,
        },
        { phase: 'READY', elapsedTicks: 0, kind: null },
      ),
    );
    reconciler.reconcile(base, 0, DT);

    // Small error (0.15 m < 0.3 m) -> smoothed over 0.1 s
    reconciler.reconcile({ ...base, x: -2.45 }, 1, DT);
    const pose0 = reconciler.getRenderPose();
    expect(Math.abs(pose0.x - -2.6)).toBeLessThan(1e-6);

    reconciler.stepVisualSmooth(0.05);
    const poseMid = reconciler.getRenderPose();
    expect(poseMid.x).toBeGreaterThan(-2.6);
    expect(poseMid.x).toBeLessThan(-2.45);

    reconciler.stepVisualSmooth(0.06);
    const poseEnd = reconciler.getRenderPose();
    expect(poseEnd.x).toBeCloseTo(-2.45, 6);

    // Large error (>= 0.3 m) -> snaps immediately
    reconciler.reconcile({ ...base, x: -2.45 + NET_RECONCILE_SMOOTH_MAX_M + 0.05 }, 2, DT);
    const snapped = reconciler.getRenderPose();
    expect(snapped.x).toBeCloseTo(-2.45 + NET_RECONCILE_SMOOTH_MAX_M + 0.05, 6);
  });
});
