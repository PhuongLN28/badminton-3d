import './ui/styles.css';
import { COURT_HALF_LENGTH, DEFAULT_GAME_SPEED, DT, MAX_FRAME_DELTA } from '@shared/config';
import { copyQuatOut, quatIdentity, slerpQuatOut } from '@shared/math/quat';
import { copyOut, length, lerpOut, vec3 } from '@shared/math/vec3';
import { simulateFlight } from '@shared/physics/flight';
import type { PhysicsConfig, ShuttleState } from '@shared/physics/shuttle';
import type { Quat, ReadonlyVec3, Vec3 } from '@shared/types';
import { attachGlobalInput, createMatchBridge, wireTestHooks } from './appWiring';
import { KeyboardInputController, attachKeyboardListeners } from './input/keyboard';
import { GameLoop } from './loop';
import { createSideCamera } from './render/camera';
import { createAiDebug } from './render/aiDebug';
import { createDebugDraw } from './render/debugDraw';
import { createHitboxDebug } from './render/hitboxDebug';
import { createPlayerMesh } from './render/playerMesh';
import { createArenaScene } from './render/scene';
import { createShuttleMesh } from './render/shuttleMesh';
import { createShuttleTrail } from './render/trail';
import { createSimHost } from './simHost';
import {
  createDebugOverlay,
  type DebugOverlayData,
  type DebugOverlayShuttleData,
} from './ui/debugOverlay';
import { createShotPopup } from './ui/shotPopup';
import { createShuttleLabGui } from './ui/shuttleLabGui';

function computePredictedLanding(
  shuttle: Readonly<ShuttleState>,
  cfg: Readonly<PhysicsConfig>,
): { x: number; z: number } | null {
  if (shuttle.state !== 'flying' || !cfg.gravityEnabled) {
    return null;
  }
  const res = simulateFlight(shuttle.pos, shuttle.vel, {
    collideNet: cfg.collideNet,
    gravityEnabled: cfg.gravityEnabled,
    dragEnabled: cfg.dragEnabled,
  });
  return res.landed ? res.land : null;
}

function bootstrap(): void {
  const container = document.getElementById('app');
  if (!container) {
    throw new Error('Missing #app mount container');
  }

  const params = new URLSearchParams(window.location.search);
  const debugEnabled = params.get('debug') === '1';

  const host = createSimHost();
  const match = host.match.state;
  const rally = host.rally;
  const shuttle = rally.shuttle;
  let flightElapsedS = 0;

  const arena = createArenaScene(container);
  const p1Mesh = createPlayerMesh(0, 1);
  const p2Mesh = createPlayerMesh(1, -1);
  p1Mesh.setPosition(rally.players[0].x, rally.players[0].y, 0);
  p2Mesh.setPosition(rally.players[1].x, rally.players[1].y, 0);

  const shuttleMesh = createShuttleMesh();
  const shuttleTrail = createShuttleTrail();
  const debugDraw = createDebugDraw();
  debugDraw.setDebugVisible(debugEnabled);
  const aiDebug = createAiDebug();
  aiDebug.setVisible(debugEnabled);
  const hitboxDebug = createHitboxDebug();
  hitboxDebug.setVisible(debugEnabled);
  shuttleMesh.updateTransform(shuttle.pos, shuttle.quat, false);

  arena.scene.add(
    p1Mesh.group,
    p2Mesh.group,
    shuttleMesh.group,
    shuttleMesh.shadowMesh,
    shuttleTrail.line,
    debugDraw.group,
    aiDebug.group,
    hitboxDebug.group,
  );

  const sideCamera = createSideCamera(
    container.clientWidth || window.innerWidth,
    container.clientHeight || window.innerHeight,
  );
  const debugOverlay = createDebugOverlay(container, debugEnabled);
  const shotPopup = createShotPopup(container);

  /** Restart the trail, the debug path and the predicted landing ring from the current shuttle. */
  const beginTrackedFlight = (startPos: ReadonlyVec3): void => {
    flightElapsedS = 0;
    shuttleTrail.clear();
    shuttleTrail.recordSample(startPos, 0);
    debugDraw.beginFlight(startPos, computePredictedLanding(shuttle, rally.physicsCfg));
  };

  /** Snap the shuttle mesh and camera to a freshly launched shuttle. */
  const snapShuttleVisuals = (): void => {
    beginTrackedFlight(shuttle.pos);
    shuttleMesh.updateTransform(shuttle.pos, shuttle.quat, true);
    sideCamera.update(shuttle.pos, true, 1.0);
  };

  /** Launch a shuttle in the MENU sandbox (D-025); other phases ignore the request. */
  const launchShuttle = (
    p0: ReadonlyVec3,
    v0: ReadonlyVec3,
    cfg?: Readonly<Partial<PhysicsConfig>>,
  ): void => {
    if (host.spawnShuttle(p0, v0, cfg)) {
      snapShuttleVisuals();
    }
  };

  /** Practice toss in the MENU sandbox: the shuttle rises from the hand of `player`. */
  const launchToss = (player: 0 | 1): void => {
    if (host.toss(player)) {
      snapShuttleVisuals();
    }
  };

  /** Drop the old flight visuals; used when players and shuttle jump to a new place. */
  const resetFlightVisuals = (): void => {
    flightElapsedS = 0;
    shuttleTrail.clear();
    debugDraw.clearTrajectory();
  };

  const bridge = createMatchBridge(host, container, resetFlightVisuals);
  const refreshMatch = bridge.refresh;

  const shuttleLabGui = createShuttleLabGui(debugEnabled, {
    onLaunch: (req) => {
      launchShuttle(req.p0, req.v0, {
        gravityEnabled: req.gravityEnabled,
        dragEnabled: req.dragEnabled,
        collideNet: req.collideNet,
      });
    },
    onReverseVelocity: () => {
      if (host.reverseShuttle()) {
        debugDraw.updatePredictedLanding(computePredictedLanding(shuttle, rally.physicsCfg));
      }
    },
    onClearTrail: () => {
      shuttleTrail.clear();
      debugDraw.clearTrajectory();
    },
    onToggleAutoReturn: (enabled) => {
      host.setAutoReturn(enabled);
    },
    onChangeGameSpeed: (speed) => {
      host.setGameSpeed(Number.isFinite(speed) && speed > 0 ? speed : DEFAULT_GAME_SPEED);
    },
    onChangeCameraMode: (mode) => {
      sideCamera.setMode(mode);
      sideCamera.update(shuttle.pos, shuttle.state === 'flying', 1.0);
    },
  });

  const keyboard = new KeyboardInputController();
  const detachKeyboard = attachKeyboardListeners(window, keyboard, document);

  const onResize = (): void => {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    arena.resize(width, height);
    sideCamera.resize(width, height);
  };
  window.addEventListener('resize', onResize);

  const detachGlobalInput = attachGlobalInput({
    onToggleDebug: () => {
      const visible = debugOverlay.isVisible();
      shuttleLabGui.setVisible(visible);
      debugDraw.setDebugVisible(visible);
      aiDebug.setVisible(visible);
      hitboxDebug.setVisible(visible);
    },
    onTogglePause: () => {
      host.togglePause();
      refreshMatch();
    },
    onTabHidden: () => {
      host.pause();
      refreshMatch();
    },
  });

  const interpShuttlePos: Vec3 = vec3(0, 0, 0);
  const interpShuttleQuat: Quat = quatIdentity();
  const hudShuttleData: DebugOverlayShuttleData = {
    x: 0,
    y: 0,
    speedMs: 0,
    state: 'idle',
  };
  const overlayData: DebugOverlayData = {
    tick: 0,
    phase: match.phase,
    stats: {
      fps: 0,
      lastStepMs: 0,
      alpha: 0,
      paused: false,
    },
    p1: { x: rally.players[0].x, y: rally.players[0].y },
    p2: { x: rally.players[1].x, y: rally.players[1].y },
    shuttle: hudShuttleData,
    swings: rally.swings,
    aiPlan: null,
  };
  let lastRenderNowMs = 0;

  const loop = new GameLoop({
    // The match pauses itself when the tab is hidden (D-039); the loop must not pause on its own.
    autoPauseOnHide: false,
    onStep: () => {
      const frames = keyboard.consumeFrames();
      if (match.phase === 'PAUSED') {
        return; // nothing moves while paused; the keys read above are dropped, not queued
      }
      const stepDtS = match.stepDtS;
      const wasFlying = shuttle.state === 'flying';
      const events = host.step(frames);

      let flightRestarted = false;
      let landed = false;
      for (const ev of events) {
        if (ev.type === 'hit') {
          shotPopup.show(ev);
          beginTrackedFlight(ev.contact);
          flightRestarted = true;
        } else if (ev.type === 'land') {
          flightElapsedS += ev.subTickFraction * stepDtS;
          debugDraw.markLanding(ev.x, ev.z, Math.abs(ev.x) <= COURT_HALF_LENGTH);
          landed = true;
        }
      }
      if (wasFlying && !flightRestarted) {
        if (!landed) {
          flightElapsedS += stepDtS;
        }
        shuttleTrail.recordSample(shuttle.pos, flightElapsedS);
        debugDraw.recordFlightStep(shuttle.pos, flightElapsedS);
      }
      bridge.ui.onEvents(events);
      bridge.ui.update(stepDtS); // the rally popup runs on game time, so it waits while paused
      refreshMatch();
    },
    onRender: (alpha, stats) => {
      const prevPlayers = host.prevPlayers;
      const p1Prev = prevPlayers[0];
      const p1Curr = rally.players[0];
      const p2Prev = prevPlayers[1];
      const p2Curr = rally.players[1];

      p1Mesh.setPosition(
        p1Prev.x + (p1Curr.x - p1Prev.x) * alpha,
        p1Prev.y + (p1Curr.y - p1Prev.y) * alpha,
        0,
      );
      p2Mesh.setPosition(
        p2Prev.x + (p2Curr.x - p2Prev.x) * alpha,
        p2Prev.y + (p2Curr.y - p2Prev.y) * alpha,
        0,
      );

      const held = match.shuttleHeld;
      if (shuttle.state === 'flying' || held) {
        lerpOut(host.prevShuttle.pos, shuttle.pos, alpha, interpShuttlePos);
        slerpQuatOut(host.prevShuttle.quat, shuttle.quat, alpha, interpShuttleQuat);
      } else {
        copyOut(shuttle.pos, interpShuttlePos);
        copyQuatOut(shuttle.quat, interpShuttleQuat);
      }
      const shuttleVisible = shuttle.state !== 'idle' || held;
      shuttleMesh.updateTransform(interpShuttlePos, interpShuttleQuat, shuttleVisible);

      const nowMs = performance.now();
      const rawRenderDtS = lastRenderNowMs > 0 ? (nowMs - lastRenderNowMs) / 1000 : DT;
      lastRenderNowMs = nowMs;
      const cameraDtS = stats.paused ? 1.0 : Math.min(MAX_FRAME_DELTA, Math.max(DT, rawRenderDtS));
      sideCamera.update(interpShuttlePos, shuttle.state === 'flying', cameraDtS);
      const aiPlan = host.getAiDebugPlan();
      aiDebug.update(aiPlan, p2Curr.x);
      hitboxDebug.update(rally);
      shotPopup.update(Math.min(MAX_FRAME_DELTA, rawRenderDtS));
      // The panel mirrors the real flag: a toggle refused outside MENU, or a new match, resets the checkbox.
      shuttleLabGui.setAutoReturn(rally.autoReturnEnabled);

      arena.renderer.render(arena.scene, sideCamera.camera);

      overlayData.tick = rally.tick;
      overlayData.phase = match.phase;
      overlayData.stats = stats;
      overlayData.p1.x = p1Curr.x;
      overlayData.p1.y = p1Curr.y;
      overlayData.p2.x = p2Curr.x;
      overlayData.p2.y = p2Curr.y;
      hudShuttleData.x = shuttle.pos.x;
      hudShuttleData.y = shuttle.pos.y;
      hudShuttleData.speedMs = length(shuttle.vel);
      hudShuttleData.state = shuttle.state;
      overlayData.aiPlan = aiPlan;
      debugOverlay.update(overlayData);
    },
  });

  wireTestHooks({
    host,
    loop,
    launchShuttle: (p, v) => launchShuttle(p, v),
    launchToss,
    afterControl: refreshMatch,
  });

  window.addEventListener(
    'beforeunload',
    () => {
      loop.stop();
      detachKeyboard();
      window.removeEventListener('resize', onResize);
      detachGlobalInput();
      shuttleLabGui.dispose();
      shotPopup.dispose();
      bridge.ui.dispose();
      debugOverlay.dispose();
      hitboxDebug.dispose();
      aiDebug.dispose();
      debugDraw.dispose();
      shuttleTrail.dispose();
      shuttleMesh.dispose();
      p1Mesh.dispose();
      p2Mesh.dispose();
      arena.dispose();
    },
    { once: true },
  );

  loop.start();
}

bootstrap();
