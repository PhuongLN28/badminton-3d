import './ui/styles.css';
import {
  CAMERA_SHAKE_SMASH_AMPLITUDE_M,
  CAMERA_SHAKE_SMASH_DURATION_S,
  CHASE_CAM_SHAKE_S,
  DEFAULT_GAME_SPEED,
  DT,
  MAX_FRAME_DELTA,
} from '@shared/config';
import { copyQuatOut, quatIdentity, slerpQuatOut } from '@shared/math/quat';
import { copyOut, length, lerpOut, vec3 } from '@shared/math/vec3';
import type { PhysicsConfig } from '@shared/physics/shuttle';
import { isInBounds } from '@shared/rules/rallyJudge';
import type {
  CameraMode,
  CharacterId,
  MatchPhase,
  PlayerIndex,
  Quat,
  ReadonlyVec3,
  SwingKind,
  SwingPhase,
  Vec3,
} from '@shared/types';
import { attachGlobalInput, createMatchBridge, wireTestHooks } from './appWiring';
import { attachAudioUnlock, createAudioManager } from './audio/audioManager';
import { KeyboardInputController, attachKeyboardListeners } from './input/keyboard';
import { GameLoop } from './loop';
import { createAiDebug } from './render/aiDebug';
import { createSideCamera } from './render/camera';
import {
  canToggleCameraMode,
  resolveEffectiveCameraMode,
  togglePreferredCameraMode,
} from './render/chaseCamera';
import { createDebugDraw } from './render/debugDraw';
import { createHitboxDebug } from './render/hitboxDebug';
import { createLandingIndicator, predictShuttleLanding } from './render/landingIndicator';
import { createPlayerMesh, type PlayerVisualInput } from './render/playerMesh';
import { createArenaScene } from './render/scene';
import { createShuttleMesh } from './render/shuttleMesh';
import { createShuttleTrail } from './render/trail';
import { createVfxSystem } from './render/vfx';
import { createSimHost } from './simHost';
import {
  loadCharacterSelection,
  saveCharacterSelection,
  selectionToMatchConfig,
  type CharacterSelection,
} from './ui/characterStore';
import {
  createDebugOverlay,
  type DebugOverlayData,
  type DebugOverlayShuttleData,
} from './ui/debugOverlay';
import { VI } from './ui/i18n/vi';
import { createOffscreenIndicator } from './ui/offscreenIndicator';
import { loadSettings, saveSettings, type GameSettings } from './ui/settingsStore';
import { createShotPopup } from './ui/shotPopup';
import { createShuttleLabGui } from './ui/shuttleLabGui';

interface MutableVisualInput {
  grounded: boolean;
  vx: number;
  vz: number;
  facing: 1 | -1;
  swingPhase: SwingPhase;
  swingKind: SwingKind | null;
  swingElapsedTicks: number;
  matchPhase: MatchPhase;
  outcome: 'win' | 'lose' | null;
  shuttleY: number;
  shuttleHorizDistM: number;
  shuttleRelRightM: number;
  character: CharacterId | null;
}

function createVisualInput(facing: 1 | -1): MutableVisualInput {
  return {
    grounded: true,
    vx: 0,
    vz: 0,
    facing,
    swingPhase: 'READY',
    swingKind: null,
    swingElapsedTicks: 0,
    matchPhase: 'MENU',
    outcome: null,
    shuttleY: 0,
    shuttleHorizDistM: 0,
    shuttleRelRightM: 0,
    character: null,
  };
}

function outcomeForPlayer(
  idx: PlayerIndex,
  winner: PlayerIndex | null,
  phase: MatchPhase,
): 'win' | 'lose' | null {
  if (winner === null) {
    return null;
  }
  if (phase !== 'POINT_END' && phase !== 'GAME_END' && phase !== 'MATCH_END') {
    return null;
  }
  return winner === idx ? 'win' : 'lose';
}

function bootstrap(): void {
  const container = document.getElementById('app');
  if (!container) {
    throw new Error('Missing #app mount container');
  }

  const params = new URLSearchParams(window.location.search);
  const urlDebug = params.get('debug') === '1';
  const savedSettings = loadSettings();
  const initialDebugVisible = urlDebug || savedSettings.debugEnabled;
  let currentSettings: GameSettings = { ...savedSettings };
  let currentCharacters: CharacterSelection = loadCharacterSelection();

  const host = createSimHost();
  host.setGameSpeed(currentSettings.gameSpeed);
  const match = host.match.state;
  const rally = host.rally;
  const shuttle = rally.shuttle;
  let flightElapsedS = 0;

  const initialAppearance = selectionToMatchConfig(currentCharacters, match.cfg.mode);
  const appliedChars: [CharacterId, CharacterId] = [
    initialAppearance.characters[0],
    initialAppearance.characters[1],
  ];
  const appliedJerseys: [number, number] = [
    initialAppearance.jerseys[0],
    initialAppearance.jerseys[1],
  ];

  const arena = createArenaScene(container);
  arena.setShadowsEnabled(currentSettings.shadowsEnabled);
  const p1Mesh = createPlayerMesh(0, 1, appliedChars[0], appliedJerseys[0]);
  const p2Mesh = createPlayerMesh(1, -1, appliedChars[1], appliedJerseys[1]);
  const syncPlayerAppearances = (): void => {
    const desired =
      match.phase === 'MENU'
        ? selectionToMatchConfig(currentCharacters, 'local')
        : { characters: match.cfg.characters, jerseys: match.cfg.jerseys };
    if (appliedChars[0] !== desired.characters[0] || appliedJerseys[0] !== desired.jerseys[0]) {
      p1Mesh.setAppearance(desired.characters[0], desired.jerseys[0]);
      appliedChars[0] = desired.characters[0];
      appliedJerseys[0] = desired.jerseys[0];
    }
    if (appliedChars[1] !== desired.characters[1] || appliedJerseys[1] !== desired.jerseys[1]) {
      p2Mesh.setAppearance(desired.characters[1], desired.jerseys[1]);
      appliedChars[1] = desired.characters[1];
      appliedJerseys[1] = desired.jerseys[1];
    }
  };
  p1Mesh.setPosition(rally.players[0].x, rally.players[0].y, rally.players[0].z);
  p2Mesh.setPosition(rally.players[1].x, rally.players[1].y, rally.players[1].z);

  const shuttleMesh = createShuttleMesh();
  const shuttleTrail = createShuttleTrail();
  const vfx = createVfxSystem();
  const landingIndicator = createLandingIndicator();
  const debugDraw = createDebugDraw();
  debugDraw.setDebugVisible(initialDebugVisible);
  const aiDebug = createAiDebug();
  aiDebug.setVisible(initialDebugVisible);
  const hitboxDebug = createHitboxDebug();
  hitboxDebug.setVisible(initialDebugVisible);
  shuttleMesh.updateTransform(shuttle.pos, shuttle.quat, false);

  arena.scene.add(
    p1Mesh.group,
    p2Mesh.group,
    shuttleMesh.group,
    shuttleMesh.shadowMesh,
    shuttleTrail.line,
    vfx.group,
    landingIndicator.group,
    debugDraw.group,
    aiDebug.group,
    hitboxDebug.group,
  );

  const sideCamera = createSideCamera(
    container.clientWidth || window.innerWidth,
    container.clientHeight || window.innerHeight,
  );
  const debugOverlay = createDebugOverlay(container, initialDebugVisible);
  const shotPopup = createShotPopup(container);
  const offscreenIndicator = createOffscreenIndicator(container, VI.hud.offscreenArrow);

  const audio = createAudioManager({
    masterVolume: currentSettings.masterVolume,
    sfxVolume: currentSettings.sfxVolume,
  });
  const detachAudioUnlock = attachAudioUnlock(window, audio);

  const p1InterpPos: Vec3 = vec3(rally.players[0].x, rally.players[0].y, rally.players[0].z);
  const chaseTargetScratch = {
    playerPos: p1InterpPos,
    facing: 1 as 1 | -1,
    yawIntent: 0 as -1 | 0 | 1,
    snap: false,
  };
  let chaseSnapPending = true;

  const getActiveCameraMode = (): CameraMode =>
    resolveEffectiveCameraMode(currentSettings.cameraMode, match.phase, match.cfg.mode);

  const updateCameraImmediately = (snap: boolean): void => {
    const mode = getActiveCameraMode();
    sideCamera.setGameplayMode(mode, snap);
    keyboard.setCameraMode(mode);
    chaseTargetScratch.playerPos.x = rally.players[0].x;
    chaseTargetScratch.playerPos.y = rally.players[0].y;
    chaseTargetScratch.playerPos.z = rally.players[0].z;
    chaseTargetScratch.facing = rally.players[0].facing;
    chaseTargetScratch.yawIntent = keyboard.getCameraYawIntent();
    chaseTargetScratch.snap = snap;
    sideCamera.update(shuttle.pos, shuttle.state === 'flying', 1.0, chaseTargetScratch);
    chaseTargetScratch.snap = false;
  };

  let flightLaunchX = 0;
  const predictedLandScratch = { x: 0, z: 0 };
  let hasPredictedLand = false;

  const setTrackedPredictedLand = (predicted: { x: number; z: number } | null): void => {
    if (predicted !== null) {
      predictedLandScratch.x = predicted.x;
      predictedLandScratch.z = predicted.z;
      hasPredictedLand = true;
    } else {
      hasPredictedLand = false;
    }
    debugDraw.updatePredictedLanding(predicted);
  };

  /** Restart the trail, the debug path and the predicted landing ring from the current shuttle. */
  const beginTrackedFlight = (startPos: ReadonlyVec3): void => {
    flightElapsedS = 0;
    flightLaunchX = startPos.x;
    const predicted = predictShuttleLanding(shuttle, rally.physicsCfg);
    if (predicted !== null) {
      predictedLandScratch.x = predicted.x;
      predictedLandScratch.z = predicted.z;
      hasPredictedLand = true;
    } else {
      hasPredictedLand = false;
    }
    shuttleTrail.clear();
    shuttleTrail.recordSample(startPos, 0);
    landingIndicator.hide();
    debugDraw.beginFlight(startPos, predicted);
  };

  /** Snap the shuttle mesh and camera to a freshly launched shuttle. */
  const snapShuttleVisuals = (): void => {
    beginTrackedFlight(shuttle.pos);
    shuttleMesh.updateTransform(shuttle.pos, shuttle.quat, true);
    updateCameraImmediately(true);
  };

  const launchShuttle = (
    p0: ReadonlyVec3,
    v0: ReadonlyVec3,
    cfg?: Readonly<Partial<PhysicsConfig>>,
  ): void => {
    if (host.spawnShuttle(p0, v0, cfg)) {
      snapShuttleVisuals();
    }
  };

  const launchToss = (player: 0 | 1): void => {
    if (host.toss(player)) {
      snapShuttleVisuals();
    }
  };

  const resetFlightVisuals = (): void => {
    flightElapsedS = 0;
    hasPredictedLand = false;
    landingIndicator.hide();
    shuttleTrail.clear();
    debugDraw.clearTrajectory();
    vfx.clear();
    p1Mesh.resetAnimation();
    p2Mesh.resetAnimation();
    chaseSnapPending = true;
  };

  const shuttleLabGui = createShuttleLabGui(initialDebugVisible, {
    onLaunch: (req) => {
      launchShuttle(req.p0, req.v0, {
        gravityEnabled: req.gravityEnabled,
        dragEnabled: req.dragEnabled,
        collideNet: req.collideNet,
      });
    },
    onReverseVelocity: () => {
      if (host.reverseShuttle()) {
        flightLaunchX = shuttle.pos.x;
        setTrackedPredictedLand(predictShuttleLanding(shuttle, rally.physicsCfg));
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
      updateCameraImmediately(true);
    },
  });

  const setAllDebugVisible = (visible: boolean): void => {
    debugOverlay.setVisible(visible);
    shuttleLabGui.setVisible(visible);
    debugDraw.setDebugVisible(visible);
    aiDebug.setVisible(visible);
    hitboxDebug.setVisible(visible);
  };

  const keyboard = new KeyboardInputController();
  const detachKeyboard = attachKeyboardListeners(window, keyboard, document);

  let prevDebugSetting = currentSettings.debugEnabled;
  const bridge = createMatchBridge(host, container, resetFlightVisuals, {
    initialSettings: currentSettings,
    initialCharacters: currentCharacters,
    getCameraMode: getActiveCameraMode,
    onUiClick: () => {
      audio.unlock();
      audio.play('ui_click');
    },
    onCharacterSelectionChange: (next) => {
      currentCharacters = { ...next };
      saveCharacterSelection(currentCharacters);
      syncPlayerAppearances();
    },
    onCharactersApplied: () => {
      syncPlayerAppearances();
    },
    onSettingsChange: (next) => {
      currentSettings = { ...next };
      saveSettings(currentSettings);
      host.setGameSpeed(currentSettings.gameSpeed);
      audio.setMasterVolume(currentSettings.masterVolume);
      audio.setSfxVolume(currentSettings.sfxVolume);
      arena.setShadowsEnabled(currentSettings.shadowsEnabled);
      if (currentSettings.debugEnabled !== prevDebugSetting) {
        prevDebugSetting = currentSettings.debugEnabled;
        setAllDebugVisible(currentSettings.debugEnabled);
      }
      updateCameraImmediately(true);
    },
  });
  let lastSyncedCamMode: CameraMode = getActiveCameraMode();
  const syncCameraAndControls = (): void => {
    const profile = match.phase !== 'MENU' && match.cfg.mode === 'pve' ? 'pve' : 'local';
    keyboard.setProfile(profile);
    const activeCam = getActiveCameraMode();
    keyboard.setCameraMode(activeCam);
    if (activeCam !== lastSyncedCamMode) {
      lastSyncedCamMode = activeCam;
      chaseSnapPending = true;
      sideCamera.setGameplayMode(activeCam, true);
    } else {
      sideCamera.setGameplayMode(activeCam, false);
    }
  };
  const refreshMatch = (): void => {
    syncCameraAndControls();
    bridge.refresh();
  };
  syncCameraAndControls();
  updateCameraImmediately(true);

  let viewportWidthPx = container.clientWidth || window.innerWidth;
  const onResize = (): void => {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    viewportWidthPx = width;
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
    onEscapeMenu: () => bridge.ui.closeSubScreenOnEscape(),
    onTogglePause: () => {
      host.togglePause();
      refreshMatch();
    },
    onTabHidden: () => {
      host.pause();
      refreshMatch();
    },
    onToggleCamera: () => {
      if (!canToggleCameraMode(match.phase, match.cfg.mode)) {
        return;
      }
      const nextPreferred = togglePreferredCameraMode(
        currentSettings.cameraMode,
        match.phase,
        match.cfg.mode,
      );
      if (nextPreferred !== currentSettings.cameraMode) {
        currentSettings = { ...currentSettings, cameraMode: nextPreferred };
        saveSettings(currentSettings);
        bridge.ui.syncSettings(currentSettings);
        updateCameraImmediately(true);
        refreshMatch();
      }
    },
  });

  const interpShuttlePos: Vec3 = vec3(0, 0, 0);
  const interpShuttleQuat: Quat = quatIdentity();
  const playerXPair: [number, number] = [rally.players[0].x, rally.players[1].x];
  const p1Vis = createVisualInput(1);
  const p2Vis = createVisualInput(-1);
  const hudShuttleData: DebugOverlayShuttleData = {
    x: 0,
    y: 0,
    z: 0,
    speedMs: 0,
    state: 'idle',
  };
  const renderInfoScratch = { calls: 0, triangles: 0 };
  const overlayData: DebugOverlayData = {
    tick: 0,
    phase: match.phase,
    stats: {
      fps: 0,
      lastStepMs: 0,
      alpha: 0,
      paused: false,
    },
    p1: { x: rally.players[0].x, y: rally.players[0].y, z: rally.players[0].z },
    p2: { x: rally.players[1].x, y: rally.players[1].y, z: rally.players[1].z },
    shuttle: hudShuttleData,
    swings: rally.swings,
    aiPlan: null,
    cameraMode: getActiveCameraMode(),
    renderInfo: renderInfoScratch,
  };
  let lastRenderNowMs = 0;

  const loop = new GameLoop({
    // The match pauses itself when the tab is hidden (D-039); the loop must not pause on its own.
    autoPauseOnHide: false,
    onStep: () => {
      syncCameraAndControls();
      keyboard.setCameraYawDeg(sideCamera.getCurrentYawDeg());
      const frames = keyboard.consumeFrames();
      if (match.phase === 'PAUSED') {
        return;
      }
      const stepDtS = match.stepDtS;
      const wasFlying = shuttle.state === 'flying';
      const events = host.step(frames);

      playerXPair[0] = rally.players[0].x;
      playerXPair[1] = rally.players[1].x;
      audio.handleEvents(events, playerXPair);

      let rallyEndIsIn: boolean | null = null;
      for (const ev of events) {
        if (ev.type === 'rallyEnd') {
          rallyEndIsIn = ev.reason === 'IN';
        }
      }

      let flightRestarted = false;
      let landed = false;
      for (const ev of events) {
        if (ev.type === 'hit') {
          const isSmash = ev.shot === 'SMASH';
          shotPopup.show(ev);
          beginTrackedFlight(ev.contact);
          shuttleTrail.setSmashHighlight(isSmash);
          vfx.spawnHitSparks(ev.contact, isSmash, ev.timing === 'PERFECT');
          if (isSmash) {
            vfx.spawnSmashStreak(ev.contact, ev.v0);
            const shakeS =
              getActiveCameraMode() === 'chase' ? CHASE_CAM_SHAKE_S : CAMERA_SHAKE_SMASH_DURATION_S;
            sideCamera.triggerShake(shakeS, CAMERA_SHAKE_SMASH_AMPLITUDE_M);
          }
          flightRestarted = true;
        } else if (ev.type === 'netHit') {
          setTrackedPredictedLand(predictShuttleLanding(shuttle, rally.physicsCfg));
        } else if (ev.type === 'land') {
          flightElapsedS += ev.subTickFraction * stepDtS;
          hasPredictedLand = false;
          landingIndicator.hide();
          // Use the authoritative rallyEnd reason during matches; fall back to pure isInBounds in MENU sandbox.
          const markIn = rallyEndIsIn !== null ? rallyEndIsIn : isInBounds(ev.x, ev.z);
          debugDraw.markLanding(ev.x, ev.z, markIn);
          shuttleTrail.setSmashHighlight(false);
          vfx.spawnLandingDust(ev.x, ev.z);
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
      bridge.ui.update(stepDtS);
      refreshMatch();
    },
    onRender: (alpha, stats) => {
      const prevPlayers = host.prevPlayers;
      const p1Prev = prevPlayers[0];
      const p1Curr = rally.players[0];
      const p2Prev = prevPlayers[1];
      const p2Curr = rally.players[1];

      p1InterpPos.x = p1Prev.x + (p1Curr.x - p1Prev.x) * alpha;
      p1InterpPos.y = p1Prev.y + (p1Curr.y - p1Prev.y) * alpha;
      p1InterpPos.z = p1Prev.z + (p1Curr.z - p1Prev.z) * alpha;
      const p2InterpX = p2Prev.x + (p2Curr.x - p2Prev.x) * alpha;
      const p2InterpY = p2Prev.y + (p2Curr.y - p2Prev.y) * alpha;
      const p2InterpZ = p2Prev.z + (p2Curr.z - p2Prev.z) * alpha;

      p1Mesh.setPosition(p1InterpPos.x, p1InterpPos.y, p1InterpPos.z);
      p2Mesh.setPosition(p2InterpX, p2InterpY, p2InterpZ);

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
      const clampedRenderDtS = Math.min(MAX_FRAME_DELTA, Math.max(0, rawRenderDtS));
      const matchPaused = match.phase === 'PAUSED';

      p1Vis.grounded = p1Curr.grounded;
      p1Vis.vx = p1Curr.vx;
      p1Vis.vz = p1Curr.vz;
      p1Vis.swingPhase = rally.swings[0].phase;
      p1Vis.swingKind = rally.swings[0].kind;
      p1Vis.swingElapsedTicks = rally.swings[0].elapsedTicks;
      p1Vis.matchPhase = match.phase;
      p1Vis.outcome = outcomeForPlayer(0, match.lastRallyWinner, match.phase);
      p1Vis.shuttleY = interpShuttlePos.y;
      p1Vis.shuttleHorizDistM = Math.hypot(
        interpShuttlePos.x - p1InterpPos.x,
        interpShuttlePos.z - p1InterpPos.z,
      );
      p1Vis.shuttleRelRightM = (interpShuttlePos.z - p1InterpPos.z) * p1Curr.facing;
      p1Vis.character = appliedChars[0];
      p1Mesh.updateAnimation(
        p1Vis as PlayerVisualInput,
        clampedRenderDtS,
        match.stepDtS,
        alpha,
        matchPaused,
      );

      p2Vis.grounded = p2Curr.grounded;
      p2Vis.vx = p2Curr.vx;
      p2Vis.vz = p2Curr.vz;
      p2Vis.swingPhase = rally.swings[1].phase;
      p2Vis.swingKind = rally.swings[1].kind;
      p2Vis.swingElapsedTicks = rally.swings[1].elapsedTicks;
      p2Vis.matchPhase = match.phase;
      p2Vis.outcome = outcomeForPlayer(1, match.lastRallyWinner, match.phase);
      p2Vis.shuttleY = interpShuttlePos.y;
      p2Vis.shuttleHorizDistM = Math.hypot(
        interpShuttlePos.x - p2InterpX,
        interpShuttlePos.z - p2InterpZ,
      );
      p2Vis.shuttleRelRightM = (interpShuttlePos.z - p2InterpZ) * p2Curr.facing;
      p2Vis.character = appliedChars[1];
      p2Mesh.updateAnimation(
        p2Vis as PlayerVisualInput,
        clampedRenderDtS,
        match.stepDtS,
        alpha,
        matchPaused,
      );

      const cameraDtS = stats.paused ? 1.0 : Math.min(MAX_FRAME_DELTA, Math.max(DT, rawRenderDtS));
      chaseTargetScratch.playerPos.x = p1InterpPos.x;
      chaseTargetScratch.playerPos.y = p1InterpPos.y;
      chaseTargetScratch.playerPos.z = p1InterpPos.z;
      chaseTargetScratch.facing = p1Curr.facing;
      chaseTargetScratch.yawIntent = keyboard.getCameraYawIntent();
      chaseTargetScratch.snap = chaseSnapPending;
      chaseSnapPending = false;
      sideCamera.update(
        interpShuttlePos,
        shuttle.state === 'flying',
        cameraDtS,
        chaseTargetScratch,
      );
      vfx.update(matchPaused ? 0 : clampedRenderDtS);
      offscreenIndicator.update(
        interpShuttlePos,
        shuttle.state === 'flying',
        sideCamera.camera,
        viewportWidthPx,
      );
      const gameplayRingShown = landingIndicator.update(
        shuttle.state,
        interpShuttlePos.x,
        flightLaunchX,
        hasPredictedLand ? predictedLandScratch : null,
      );
      debugDraw.setPredictedRingSuppressed(gameplayRingShown);
      const aiPlan = host.getAiDebugPlan();
      aiDebug.update(aiPlan, p2Curr.x, p2Curr.z);
      debugDraw.updateServeTargetBox(
        match.phase === 'SERVE_SETUP' || match.phase === 'AWAIT_SERVE',
        match.server,
        match.serveServerSide,
      );
      hitboxDebug.update(rally);
      if (!matchPaused) {
        shotPopup.update(clampedRenderDtS);
      }
      shuttleLabGui.setAutoReturn(rally.autoReturnEnabled);

      arena.renderer.render(arena.scene, sideCamera.camera);

      renderInfoScratch.calls = arena.renderer.info.render.calls;
      renderInfoScratch.triangles = arena.renderer.info.render.triangles;
      overlayData.tick = rally.tick;
      overlayData.phase = match.phase;
      overlayData.stats = stats;
      overlayData.p1.x = p1Curr.x;
      overlayData.p1.y = p1Curr.y;
      overlayData.p1.z = p1Curr.z;
      overlayData.p2.x = p2Curr.x;
      overlayData.p2.y = p2Curr.y;
      overlayData.p2.z = p2Curr.z;
      hudShuttleData.x = shuttle.pos.x;
      hudShuttleData.y = shuttle.pos.y;
      hudShuttleData.z = shuttle.pos.z;
      hudShuttleData.speedMs = length(shuttle.vel);
      hudShuttleData.state = shuttle.state;
      overlayData.aiPlan = aiPlan;
      overlayData.cameraMode = getActiveCameraMode();
      debugOverlay.update(overlayData);
    },
  });

  wireTestHooks({
    host,
    loop,
    launchShuttle: (p, v) => launchShuttle(p, v),
    launchToss,
    afterControl: refreshMatch,
    getAudioState: () => audio.getState(),
    getCameraMode: getActiveCameraMode,
  });

  window.addEventListener(
    'beforeunload',
    () => {
      loop.stop();
      detachKeyboard();
      window.removeEventListener('resize', onResize);
      detachGlobalInput();
      detachAudioUnlock();
      audio.dispose();
      shuttleLabGui.dispose();
      offscreenIndicator.dispose();
      shotPopup.dispose();
      bridge.ui.dispose();
      debugOverlay.dispose();
      hitboxDebug.dispose();
      aiDebug.dispose();
      debugDraw.dispose();
      landingIndicator.dispose();
      vfx.dispose();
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
