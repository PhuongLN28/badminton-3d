import './ui/styles.css';
import {
  CAMERA_SHAKE_SMASH_AMPLITUDE_M,
  CAMERA_SHAKE_SMASH_DURATION_S,
  CHASE_CAM_SHAKE_S,
  DEFAULT_GAME_SPEED,
  DT,
  MAX_FRAME_DELTA,
  PLAYER_MAX_SPEED,
  SWING_WINDUP,
} from '@shared/config';
import { cloneEquipment, equipmentEquals } from '@shared/items/equipment';
import { activeMagnetMult } from '@shared/items/powerups';
import { copyQuatOut, quatIdentity, slerpQuatOut } from '@shared/math/quat';
import { copyOut, length, lerpOut, vec3 } from '@shared/math/vec3';
import type { PhysicsConfig } from '@shared/physics/shuttle';
import { isInBounds } from '@shared/rules/rallyJudge';
import type {
  CameraMode,
  CharacterId,
  Equipment,
  ItemId,
  MatchPhase,
  PlayerIndex,
  Quat,
  ReadonlyVec3,
  Ruleset,
  SwingKind,
  SwingPhase,
  Vec3,
} from '@shared/types';
import { attachGlobalInput, createMatchBridge, wireTestHooks, type MatchBridge } from './appWiring';
import { attachAudioUnlock, createAudioManager } from './audio/audioManager';
import { KeyboardInputController, attachKeyboardListeners } from './input/keyboard';
import { GameLoop } from './loop';
import { createOnlineController, type OnlineController } from './onlineController';
import { createAiDebug } from './render/aiDebug';
import { createSideCamera } from './render/camera';
import {
  canToggleCameraMode,
  resolveEffectiveCameraMode,
  togglePreferredCameraMode,
} from './render/chaseCamera';
import { createDebugDraw } from './render/debugDraw';
import { createHitboxDebug } from './render/hitboxDebug';
import { createItemVisuals } from './render/itemVisuals';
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
  equipmentSelectionToMatchConfig,
  loadEquipmentSelection,
  saveEquipmentSelection,
  type EquipmentSelection,
} from './ui/equipmentStore';
import {
  createDebugOverlay,
  type DebugOverlayData,
  type DebugOverlayShuttleData,
} from './ui/debugOverlay';
import { VI } from './ui/i18n/vi';
import { createOffscreenIndicator } from './ui/offscreenIndicator';
import { loadRuleset, saveRuleset } from './ui/rulesetStore';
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
  swingWindupS: number;
  maxSpeedMps: number;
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
    swingWindupS: SWING_WINDUP,
    maxSpeedMps: PLAYER_MAX_SPEED,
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
  let currentRuleset: Ruleset = loadRuleset();
  let currentCharacters: CharacterSelection = loadCharacterSelection();
  let currentEquipment: EquipmentSelection = loadEquipmentSelection();
  let practiceActive = false;

  const host = createSimHost();
  host.setGameSpeed(currentSettings.gameSpeed);
  host.setRuleset(currentRuleset);
  const match = host.match.state;
  const rally = host.rally;
  const shuttle = rally.shuttle;
  let flightElapsedS = 0;

  const initialAppearance = selectionToMatchConfig(currentCharacters, match.cfg.mode);
  const initialEquipTuple = equipmentSelectionToMatchConfig(
    currentEquipment,
    initialAppearance.characters,
    match.cfg.mode,
  );
  const appliedChars: [CharacterId, CharacterId] = [
    initialAppearance.characters[0],
    initialAppearance.characters[1],
  ];
  const appliedJerseys: [number, number] = [
    initialAppearance.jerseys[0],
    initialAppearance.jerseys[1],
  ];
  const appliedEquipments: [Equipment, Equipment] = [
    cloneEquipment(initialEquipTuple[0]),
    cloneEquipment(initialEquipTuple[1]),
  ];

  const arena = createArenaScene(container);
  arena.setShadowsEnabled(currentSettings.shadowsEnabled);
  const p1Mesh = createPlayerMesh(0, 1, appliedChars[0], appliedJerseys[0], appliedEquipments[0]);
  const p2Mesh = createPlayerMesh(1, -1, appliedChars[1], appliedJerseys[1], appliedEquipments[1]);

  const bridgeRef: { current?: MatchBridge } = {};
  let refreshMatch: () => void = () => {};
  let resetFlightVisualsRef: () => void = () => {};
  const onlineController: OnlineController = createOnlineController({
    onStateChanged: () => refreshMatch(),
    onLobbyChanged: (lobby) => bridgeRef.current?.ui.setOnlineLobby(lobby),
    onConnectingChanged: (connecting) => bridgeRef.current?.ui.setOnlineConnecting(connecting),
    onError: (code) => bridgeRef.current?.ui.setOnlineError(code),
    onEnterOnlineScreen: () => bridgeRef.current?.ui.openOnlineScreen(),
    onTeleportPhase: () => resetFlightVisualsRef(),
  });

  const syncPlayerAppearances = (): void => {
    const onlineState = onlineController.isInMatch() ? onlineController.getRenderState(performance.now()) : null;
    const desired =
      onlineState !== null
        ? { characters: onlineState.characters, jerseys: onlineState.jerseys }
        : match.phase === 'MENU'
          ? selectionToMatchConfig(currentCharacters, practiceActive ? 'pve' : 'local')
          : { characters: match.cfg.characters, jerseys: match.cfg.jerseys };
    const storeEq =
      onlineState !== null
        ? onlineState.equipment
        : match.phase === 'MENU'
          ? equipmentSelectionToMatchConfig(
              currentEquipment,
              desired.characters,
              practiceActive ? 'pve' : 'local',
            )
          : match.cfg.equipment;
    const eq0 =
      onlineState === null && match.phase === 'MENU' && rally.players[0].equipment !== null
        ? rally.players[0].equipment
        : storeEq[0];
    const eq1 =
      onlineState === null && match.phase === 'MENU' && rally.players[1].equipment !== null
        ? rally.players[1].equipment
        : storeEq[1];

    if (
      appliedChars[0] !== desired.characters[0] ||
      appliedJerseys[0] !== desired.jerseys[0] ||
      !equipmentEquals(appliedEquipments[0], eq0)
    ) {
      p1Mesh.setAppearance(desired.characters[0], desired.jerseys[0], eq0);
      appliedChars[0] = desired.characters[0];
      appliedJerseys[0] = desired.jerseys[0];
      appliedEquipments[0] = cloneEquipment(eq0);
    }
    if (
      appliedChars[1] !== desired.characters[1] ||
      appliedJerseys[1] !== desired.jerseys[1] ||
      !equipmentEquals(appliedEquipments[1], eq1)
    ) {
      p2Mesh.setAppearance(desired.characters[1], desired.jerseys[1], eq1);
      appliedChars[1] = desired.characters[1];
      appliedJerseys[1] = desired.jerseys[1];
      appliedEquipments[1] = cloneEquipment(eq1);
    }
  };
  p1Mesh.setPosition(rally.players[0].x, rally.players[0].y, rally.players[0].z);
  p2Mesh.setPosition(rally.players[1].x, rally.players[1].y, rally.players[1].z);

  const shuttleMesh = createShuttleMesh();
  const shuttleTrail = createShuttleTrail();
  const vfx = createVfxSystem();
  const itemVisuals = createItemVisuals();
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
    itemVisuals.group,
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

  const getActiveCameraMode = (): CameraMode => {
    const onlineState = onlineController.isInMatch() ? onlineController.getRenderState(performance.now()) : null;
    if (onlineState !== null) {
      return resolveEffectiveCameraMode(currentSettings.cameraMode, onlineState.phase, 'online', false);
    }
    return resolveEffectiveCameraMode(
      currentSettings.cameraMode,
      match.phase,
      match.cfg.mode,
      practiceActive,
    );
  };

  const updateCameraImmediately = (snap: boolean): void => {
    const mode = getActiveCameraMode();
    sideCamera.setGameplayMode(mode, snap);
    keyboard.setCameraMode(mode);
    const onlineState = onlineController.isInMatch() ? onlineController.getRenderState(performance.now()) : null;
    if (onlineState !== null) {
      const targetPlayer = onlineState.localSeat === 0 ? onlineState.p1 : onlineState.p2;
      chaseTargetScratch.playerPos.x = targetPlayer.x;
      chaseTargetScratch.playerPos.y = targetPlayer.y;
      chaseTargetScratch.playerPos.z = targetPlayer.z;
      chaseTargetScratch.facing = targetPlayer.facing;
      chaseTargetScratch.yawIntent = keyboard.getCameraYawIntent();
      chaseTargetScratch.snap = snap;
      sideCamera.update(
        onlineState.shuttle.pos,
        onlineState.shuttle.state === 'flying',
        1.0,
        chaseTargetScratch,
      );
      chaseTargetScratch.snap = false;
      return;
    }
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
  const beginTrackedFlight = (
    startPos: ReadonlyVec3,
    targetShuttle: Parameters<typeof predictShuttleLanding>[0] = shuttle,
    targetPhysicsCfg: PhysicsConfig = rally.physicsCfg,
  ): void => {
    flightElapsedS = 0;
    flightLaunchX = startPos.x;
    const predicted = predictShuttleLanding(targetShuttle, targetPhysicsCfg);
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
    emberAccumS = 0;
    hasPredictedLand = false;
    landingIndicator.hide();
    shuttleTrail.clear();
    shuttleTrail.setFireballHighlight(false);
    debugDraw.clearTrajectory();
    vfx.clear();
    itemVisuals.reset();
    p1Mesh.resetAnimation();
    p2Mesh.resetAnimation();
    chaseSnapPending = true;
  };
  resetFlightVisualsRef = resetFlightVisuals;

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
    initialRuleset: currentRuleset,
    initialCharacters: currentCharacters,
    initialEquipment: currentEquipment,
    getCameraMode: getActiveCameraMode,
    getExternalUiPatch: () => onlineController.getUiPatch(),
    onOnlineCreateRoom: () => void onlineController.createRoom(),
    onOnlineJoinCode: (code) => void onlineController.joinByCode(code),
    onOnlineQuickMatch: () => void onlineController.quickMatch(),
    onOnlineLobbyChange: (patch) => onlineController.sendLobby(patch),
    onOnlineToggleReady: (ready) => onlineController.sendReady(ready),
    onOnlineLeaveRoom: () => {
      onlineController.leaveRoom();
      resetFlightVisuals();
      refreshMatch();
    },
    onOnlineRematch: () => onlineController.sendRematch(),
    onRulesetChange: (next) => {
      currentRuleset = next;
      saveRuleset(next);
    },
    onUiClick: () => {
      audio.unlock();
      audio.play('ui_click');
    },
    onCharacterSelectionChange: (next) => {
      currentCharacters = { ...next };
      saveCharacterSelection(currentCharacters);
      syncPlayerAppearances();
    },
    onEquipmentSelectionChange: (next) => {
      currentEquipment = next;
      saveEquipmentSelection(currentEquipment);
      syncPlayerAppearances();
    },
    onCharactersApplied: () => {
      syncPlayerAppearances();
    },
    onPracticeModeChange: (active) => {
      practiceActive = active;
      if (active) {
        const ch0 = currentCharacters.p1Character;
        host.setCharacter(0, ch0);
        host.setEquipment(0, currentEquipment.p1[ch0]);
      } else {
        host.setShuttleType('feather');
        shuttleMesh.setShuttleType('feather');
      }
      syncPlayerAppearances();
      syncCameraAndControls();
      updateCameraImmediately(true);
    },
    onPracticeShuttleChange: (shuttleType) => {
      host.setShuttleType(shuttleType);
      shuttleMesh.setShuttleType(shuttleType);
      refreshMatch();
    },
    onPracticeToss: () => {
      launchToss(0);
      refreshMatch();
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
  bridgeRef.current = bridge;
  let lastSyncedCamMode: CameraMode = getActiveCameraMode();
  const syncCameraAndControls = (): void => {
    const onlineState = onlineController.isInMatch() ? onlineController.getRenderState(performance.now()) : null;
    if (onlineState !== null) {
      keyboard.setProfile('pve');
      keyboard.setPrimaryPlayer(onlineState.localSeat);
    } else {
      keyboard.setPrimaryPlayer(0);
      const profile =
        practiceActive || (match.phase !== 'MENU' && match.cfg.mode === 'pve') ? 'pve' : 'local';
      keyboard.setProfile(profile);
    }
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
  refreshMatch = (): void => {
    syncCameraAndControls();
    syncPlayerAppearances();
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
      if (onlineController.isInMatch()) {
        return;
      }
      host.togglePause();
      refreshMatch();
    },
    onTabHidden: () => {
      if (onlineController.isInMatch()) {
        return;
      }
      host.pause();
      refreshMatch();
    },
    onToggleCamera: () => {
      const onlineState = onlineController.isInMatch()
        ? onlineController.getRenderState(performance.now())
        : null;
      const camPhase = onlineState ? onlineState.phase : match.phase;
      const camMode = onlineState ? 'online' : match.cfg.mode;
      if (!canToggleCameraMode(camPhase, camMode, practiceActive)) {
        return;
      }
      const nextPreferred = togglePreferredCameraMode(
        currentSettings.cameraMode,
        camPhase,
        camMode,
        practiceActive,
      );
      if (nextPreferred !== currentSettings.cameraMode) {
        currentSettings = { ...currentSettings, cameraMode: nextPreferred };
        saveSettings(currentSettings);
        bridge.ui.syncSettings(currentSettings);
        updateCameraImmediately(true);
        refreshMatch();
      }
    },
    onPracticeToss: () => {
      if (practiceActive && match.phase === 'MENU') {
        launchToss(0);
        refreshMatch();
      }
    },
  });

  const interpShuttlePos: Vec3 = vec3(0, 0, 0);
  const interpShuttleQuat: Quat = quatIdentity();
  const playerXPair: [number, number] = [rally.players[0].x, rally.players[1].x];
  const windupPairScratch: [number, number] = [SWING_WINDUP, SWING_WINDUP];
  const hitboxPlayersScratch: [
    { x: number; y: number; z: number; facing: 1 | -1; hitboxScale: number },
    { x: number; y: number; z: number; facing: 1 | -1; hitboxScale: number },
  ] = [
    { x: 0, y: 0, z: 0, facing: 1, hitboxScale: 1 },
    { x: 0, y: 0, z: 0, facing: -1, hitboxScale: 1 },
  ];
  const hitboxInputScratch = { players: hitboxPlayersScratch, swings: rally.swings };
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
  let hasRenderedArenaOnce = false;
  let emberAccumS = 0;
  const itemVisualsBoxScratch: {
    x: number;
    y: number;
    z: number;
    item: ItemId;
    state: 'falling' | 'grounded';
    ttlTicks: number;
  } = {
    x: 0,
    y: 0,
    z: 0,
    item: 'fireball',
    state: 'falling',
    ttlTicks: 0,
  };
  const itemVisualsNetShieldScratch: [boolean, boolean] = [false, false];
  const itemVisualsMagnetScratch: [boolean, boolean] = [false, false];
  const itemVisualsInput: {
    box: typeof itemVisualsBoxScratch | null;
    netShield: [boolean, boolean];
    magnet: [boolean, boolean];
    stepDtS: number;
    renderDtS: number;
    getP1RacketPose: typeof p1Mesh.getRacketHeadWorldPose;
    getP2RacketPose: typeof p2Mesh.getRacketHeadWorldPose;
  } = {
    box: null,
    netShield: itemVisualsNetShieldScratch,
    magnet: itemVisualsMagnetScratch,
    stepDtS: DT,
    renderDtS: 0,
    getP1RacketPose: p1Mesh.getRacketHeadWorldPose,
    getP2RacketPose: p2Mesh.getRacketHeadWorldPose,
  };

  const onlineShuttleScratch: {
    pos: Vec3;
    vel: Vec3;
    quat: Quat;
    state: 'idle' | 'flying' | 'grounded';
    type: 'feather' | 'plastic';
  } = {
    pos: vec3(0, 0, 0),
    vel: vec3(0, 0, 0),
    quat: quatIdentity(),
    state: 'idle',
    type: 'feather',
  };
  const onlineSwingsScratch: [
    { phase: SwingPhase; elapsedTicks: number; kind: SwingKind | null; aim: 0; aimSide: 0; button: null; hasHit: false },
    { phase: SwingPhase; elapsedTicks: number; kind: SwingKind | null; aim: 0; aimSide: 0; button: null; hasHit: false },
  ] = [
    { phase: 'READY', elapsedTicks: 0, kind: null, aim: 0, aimSide: 0, button: null, hasHit: false },
    { phase: 'READY', elapsedTicks: 0, kind: null, aim: 0, aimSide: 0, button: null, hasHit: false },
  ];
  const onlineHitboxScratch = { players: hitboxPlayersScratch, swings: onlineSwingsScratch };
  let onlinePrevShuttleState: 'idle' | 'flying' | 'grounded' = 'idle';

  const handleStepEvents = (
    events: readonly import('@shared/types').SimEvent[],
    activeShuttle: Parameters<typeof predictShuttleLanding>[0],
    activePhysicsCfg: PhysicsConfig,
    wasFlying: boolean,
    stepDtS: number,
  ): void => {
    audio.handleEvents(events, playerXPair, windupPairScratch);
    shuttleMesh.setShuttleType(activeShuttle.type);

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
        beginTrackedFlight(ev.contact, activeShuttle, activePhysicsCfg);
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
        setTrackedPredictedLand(predictShuttleLanding(activeShuttle, activePhysicsCfg));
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
      shuttleTrail.recordSample(activeShuttle.pos, flightElapsedS);
      debugDraw.recordFlightStep(activeShuttle.pos, flightElapsedS);
    }
    bridge.ui.onEvents(events);
    bridge.ui.update(stepDtS);
    refreshMatch();
  };

  const loop = new GameLoop({
    // The match pauses itself when the tab is hidden (D-039); the loop must not pause on its own.
    autoPauseOnHide: false,
    onStep: () => {
      syncCameraAndControls();
      keyboard.setCameraYawDeg(sideCamera.getCurrentYawDeg());
      const frames = keyboard.consumeFrames();

      if (onlineController.isInMatch()) {
        const seat = onlineController.getLocalSeat();
        const wasFlying = onlinePrevShuttleState === 'flying';
        const events = onlineController.onStep(frames[seat], DT);
        const after = onlineController.getRenderState(performance.now());
        if (after !== null) {
          playerXPair[0] = after.p1.x;
          playerXPair[1] = after.p2.x;
          windupPairScratch[0] = after.p1.swingWindupS;
          windupPairScratch[1] = after.p2.swingWindupS;
          copyOut(after.shuttle.pos, onlineShuttleScratch.pos);
          copyOut(after.shuttle.vel, onlineShuttleScratch.vel);
          copyQuatOut(after.shuttle.quat, onlineShuttleScratch.quat);
          onlineShuttleScratch.state = after.shuttle.state;
          onlineShuttleScratch.type = after.shuttleType;
          onlinePrevShuttleState = after.shuttle.state;
          handleStepEvents(events, onlineShuttleScratch, after.physicsCfg, wasFlying, DT);
        } else {
          refreshMatch();
        }
        return;
      }
      onlinePrevShuttleState = 'idle';

      if (match.phase === 'PAUSED') {
        return;
      }
      const stepDtS = match.stepDtS;
      const wasFlying = shuttle.state === 'flying';
      const events = host.step(frames);

      playerXPair[0] = rally.players[0].x;
      playerXPair[1] = rally.players[1].x;
      windupPairScratch[0] = rally.playerParams[0].swingWindupS;
      windupPairScratch[1] = rally.playerParams[1].swingWindupS;
      handleStepEvents(events, shuttle, rally.physicsCfg, wasFlying, stepDtS);
    },
    onRender: (alpha, stats) => {
      const nowMs = performance.now();
      const rawRenderDtS = lastRenderNowMs > 0 ? (nowMs - lastRenderNowMs) / 1000 : DT;
      lastRenderNowMs = nowMs;
      const clampedRenderDtS = Math.min(MAX_FRAME_DELTA, Math.max(0, rawRenderDtS));
      const onlineState = onlineController.isInMatch() ? onlineController.getRenderState(nowMs) : null;

      if (onlineState !== null) {
        const { p1, p2, shuttle: sh } = onlineState;
        p1InterpPos.x = p1.x;
        p1InterpPos.y = p1.y;
        p1InterpPos.z = p1.z;
        p1Mesh.setPosition(p1.x, p1.y, p1.z);
        p2Mesh.setPosition(p2.x, p2.y, p2.z);

        copyOut(sh.pos, interpShuttlePos);
        copyQuatOut(sh.quat, interpShuttleQuat);
        const shuttleVisible = sh.state !== 'idle' || sh.shuttleHeld;
        shuttleMesh.setShuttleType(onlineState.shuttleType);
        shuttleMesh.updateTransform(interpShuttlePos, interpShuttleQuat, shuttleVisible);

        const matchPaused = onlineState.phase === 'PAUSED';
        const fireballActive =
          onlineState.ruleset === 'fun' && sh.fireball && sh.state === 'flying';
        shuttleTrail.setFireballHighlight(fireballActive);
        if (fireballActive && !matchPaused) {
          emberAccumS += clampedRenderDtS;
          while (emberAccumS >= 0.025) {
            vfx.spawnFireEmber(interpShuttlePos);
            emberAccumS -= 0.025;
          }
        } else {
          emberAccumS = 0;
        }

        p1Vis.grounded = p1.grounded;
        p1Vis.vx = p1.vx;
        p1Vis.vz = p1.vz;
        p1Vis.swingPhase = p1.swingPhase;
        p1Vis.swingKind = p1.swingKind;
        p1Vis.swingElapsedTicks = p1.swingElapsedTicks;
        p1Vis.matchPhase = onlineState.phase;
        p1Vis.outcome = outcomeForPlayer(0, null, onlineState.phase);
        p1Vis.shuttleY = interpShuttlePos.y;
        p1Vis.shuttleHorizDistM = Math.hypot(interpShuttlePos.x - p1.x, interpShuttlePos.z - p1.z);
        p1Vis.shuttleRelRightM = (interpShuttlePos.z - p1.z) * p1.facing;
        p1Vis.character = appliedChars[0];
        p1Vis.swingWindupS = p1.swingWindupS;
        p1Vis.maxSpeedMps = p1.maxSpeedMps;
        p1Mesh.updateAnimation(p1Vis as PlayerVisualInput, clampedRenderDtS, DT, alpha, matchPaused);

        p2Vis.grounded = p2.grounded;
        p2Vis.vx = p2.vx;
        p2Vis.vz = p2.vz;
        p2Vis.swingPhase = p2.swingPhase;
        p2Vis.swingKind = p2.swingKind;
        p2Vis.swingElapsedTicks = p2.swingElapsedTicks;
        p2Vis.matchPhase = onlineState.phase;
        p2Vis.outcome = outcomeForPlayer(1, null, onlineState.phase);
        p2Vis.shuttleY = interpShuttlePos.y;
        p2Vis.shuttleHorizDistM = Math.hypot(interpShuttlePos.x - p2.x, interpShuttlePos.z - p2.z);
        p2Vis.shuttleRelRightM = (interpShuttlePos.z - p2.z) * p2.facing;
        p2Vis.character = appliedChars[1];
        p2Vis.swingWindupS = p2.swingWindupS;
        p2Vis.maxSpeedMps = p2.maxSpeedMps;
        p2Mesh.updateAnimation(p2Vis as PlayerVisualInput, clampedRenderDtS, DT, alpha, matchPaused);

        if (onlineState.ruleset === 'fun' && onlineState.giftBox !== null) {
          const box = onlineState.giftBox;
          itemVisualsBoxScratch.x = box.x;
          itemVisualsBoxScratch.y = box.y;
          itemVisualsBoxScratch.z = box.z;
          itemVisualsBoxScratch.item = box.item;
          itemVisualsBoxScratch.state = box.state;
          itemVisualsBoxScratch.ttlTicks = box.ttlTicks;
          itemVisualsInput.box = itemVisualsBoxScratch;
        } else {
          itemVisualsInput.box = null;
        }
        itemVisualsNetShieldScratch[0] = onlineState.netShield[0];
        itemVisualsNetShieldScratch[1] = onlineState.netShield[1];
        itemVisualsMagnetScratch[0] = onlineState.magnet[0];
        itemVisualsMagnetScratch[1] = onlineState.magnet[1];
        itemVisualsInput.stepDtS = DT;
        itemVisualsInput.renderDtS = matchPaused ? 0 : clampedRenderDtS;
        itemVisuals.update(itemVisualsInput);

        const cameraDtS = stats.paused ? 1.0 : Math.min(MAX_FRAME_DELTA, Math.max(DT, rawRenderDtS));
        const tracked = onlineState.localSeat === 0 ? p1 : p2;
        chaseTargetScratch.playerPos.x = tracked.x;
        chaseTargetScratch.playerPos.y = tracked.y;
        chaseTargetScratch.playerPos.z = tracked.z;
        chaseTargetScratch.facing = tracked.facing;
        chaseTargetScratch.yawIntent = keyboard.getCameraYawIntent();
        chaseTargetScratch.snap = chaseSnapPending;
        chaseSnapPending = false;
        sideCamera.update(interpShuttlePos, sh.state === 'flying', cameraDtS, chaseTargetScratch);

        vfx.update(matchPaused ? 0 : clampedRenderDtS);
        offscreenIndicator.update(interpShuttlePos, sh.state === 'flying', sideCamera.camera, viewportWidthPx);
        const gameplayRingShown = landingIndicator.update(
          sh.state,
          interpShuttlePos.x,
          flightLaunchX,
          hasPredictedLand ? predictedLandScratch : null,
        );
        debugDraw.setPredictedRingSuppressed(gameplayRingShown);
        aiDebug.update(null, p2.x, p2.z);
        debugDraw.updateServeTargetBox(
          onlineState.phase === 'SERVE_SETUP' || onlineState.phase === 'AWAIT_SERVE',
          onlineState.server,
          onlineState.serveServerSide,
        );
        hitboxPlayersScratch[0].x = p1.x;
        hitboxPlayersScratch[0].y = p1.y;
        hitboxPlayersScratch[0].z = p1.z;
        hitboxPlayersScratch[0].facing = p1.facing;
        hitboxPlayersScratch[0].hitboxScale = onlineState.hitboxMult[0];
        hitboxPlayersScratch[1].x = p2.x;
        hitboxPlayersScratch[1].y = p2.y;
        hitboxPlayersScratch[1].z = p2.z;
        hitboxPlayersScratch[1].facing = p2.facing;
        hitboxPlayersScratch[1].hitboxScale = onlineState.hitboxMult[1];
        onlineSwingsScratch[0].phase = p1.swingPhase;
        onlineSwingsScratch[0].kind = p1.swingKind;
        onlineSwingsScratch[0].elapsedTicks = p1.swingElapsedTicks;
        onlineSwingsScratch[1].phase = p2.swingPhase;
        onlineSwingsScratch[1].kind = p2.swingKind;
        onlineSwingsScratch[1].elapsedTicks = p2.swingElapsedTicks;
        hitboxDebug.update(onlineHitboxScratch);
        if (!matchPaused) {
          shotPopup.update(clampedRenderDtS);
        }
        shuttleLabGui.setAutoReturn(false);

        if (!hasRenderedArenaOnce || !bridge.ui.hasModalOverlay()) {
          arena.renderer.render(arena.scene, sideCamera.camera);
          hasRenderedArenaOnce = true;
        }

        renderInfoScratch.calls = arena.renderer.info.render.calls;
        renderInfoScratch.triangles = arena.renderer.info.render.triangles;
        overlayData.tick = onlineController.getTestSnapshot()?.tick ?? 0;
        overlayData.phase = onlineState.phase;
        overlayData.stats = stats;
        overlayData.p1.x = p1.x;
        overlayData.p1.y = p1.y;
        overlayData.p1.z = p1.z;
        overlayData.p2.x = p2.x;
        overlayData.p2.y = p2.y;
        overlayData.p2.z = p2.z;
        hudShuttleData.x = sh.pos.x;
        hudShuttleData.y = sh.pos.y;
        hudShuttleData.z = sh.pos.z;
        hudShuttleData.speedMs = length(sh.vel);
        hudShuttleData.state = sh.state;
        overlayData.aiPlan = null;
        overlayData.cameraMode = getActiveCameraMode();
        debugOverlay.update(overlayData);
        return;
      }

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
      shuttleMesh.setShuttleType(shuttle.type);
      shuttleMesh.updateTransform(interpShuttlePos, interpShuttleQuat, shuttleVisible);

      const matchPaused = match.phase === 'PAUSED';
      const fireballActive =
        match.cfg.ruleset === 'fun' && rally.shuttleFireball && shuttle.state === 'flying';
      shuttleTrail.setFireballHighlight(fireballActive);
      if (fireballActive && !matchPaused) {
        emberAccumS += clampedRenderDtS;
        while (emberAccumS >= 0.025) {
          vfx.spawnFireEmber(interpShuttlePos);
          emberAccumS -= 0.025;
        }
      } else {
        emberAccumS = 0;
      }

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
      p1Vis.swingWindupS = rally.playerParams[0].swingWindupS;
      p1Vis.maxSpeedMps = rally.playerParams[0].maxSpeed;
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
      p2Vis.swingWindupS = rally.playerParams[1].swingWindupS;
      p2Vis.maxSpeedMps = rally.playerParams[1].maxSpeed;
      p2Mesh.updateAnimation(
        p2Vis as PlayerVisualInput,
        clampedRenderDtS,
        match.stepDtS,
        alpha,
        matchPaused,
      );

      const isFunMode = match.cfg.ruleset === 'fun';
      if (isFunMode && match.giftBox.box.active) {
        const srcBox = match.giftBox.box;
        itemVisualsBoxScratch.x = srcBox.x;
        itemVisualsBoxScratch.y = srcBox.y;
        itemVisualsBoxScratch.z = srcBox.z;
        itemVisualsBoxScratch.item = srcBox.item;
        itemVisualsBoxScratch.state = srcBox.state;
        itemVisualsBoxScratch.ttlTicks = srcBox.ttlTicks;
        itemVisualsInput.box = itemVisualsBoxScratch;
      } else {
        itemVisualsInput.box = null;
      }
      itemVisualsNetShieldScratch[0] =
        isFunMode && match.powerups.players[0].netShieldCharges > 0;
      itemVisualsNetShieldScratch[1] =
        isFunMode && match.powerups.players[1].netShieldCharges > 0;
      itemVisualsMagnetScratch[0] = isFunMode && match.powerups.players[0].magnetTicks > 0;
      itemVisualsMagnetScratch[1] = isFunMode && match.powerups.players[1].magnetTicks > 0;
      itemVisualsInput.stepDtS = match.stepDtS;
      itemVisualsInput.renderDtS = matchPaused ? 0 : clampedRenderDtS;
      itemVisuals.update(itemVisualsInput);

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
      hitboxPlayersScratch[0].x = p1Curr.x;
      hitboxPlayersScratch[0].y = p1Curr.y;
      hitboxPlayersScratch[0].z = p1Curr.z;
      hitboxPlayersScratch[0].facing = p1Curr.facing;
      hitboxPlayersScratch[0].hitboxScale =
        rally.playerParams[0].hitboxScale *
        (isFunMode ? activeMagnetMult(match.powerups, 0) : 1);
      hitboxPlayersScratch[1].x = p2Curr.x;
      hitboxPlayersScratch[1].y = p2Curr.y;
      hitboxPlayersScratch[1].z = p2Curr.z;
      hitboxPlayersScratch[1].facing = p2Curr.facing;
      hitboxPlayersScratch[1].hitboxScale =
        rally.playerParams[1].hitboxScale *
        (isFunMode ? activeMagnetMult(match.powerups, 1) : 1);
      hitboxDebug.update(hitboxInputScratch);
      if (!matchPaused) {
        shotPopup.update(clampedRenderDtS);
      }
      shuttleLabGui.setAutoReturn(rally.autoReturnEnabled);

      if (!hasRenderedArenaOnce || !bridge.ui.hasModalOverlay()) {
        arena.renderer.render(arena.scene, sideCamera.camera);
        hasRenderedArenaOnce = true;
      }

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
    onlineHooks: {
      isActive: () => onlineController.isActive(),
      getSnapshot: () => onlineController.getTestSnapshot(),
      getEvents: (sinceTick) => onlineController.getEvents(sinceTick),
      forceLanding: (x, z) => onlineController.forceLanding(x, z),
      spawnGiftBox: (x, z, item) => onlineController.spawnGiftBox(x, z, item),
      setInput: (input, ticks) => onlineController.setInputOverride(input, ticks),
    },
  });

  const onPageUnload = (): void => {
    onlineController.persistPendingReconnect();
  };
  window.addEventListener('pagehide', onPageUnload);

  window.addEventListener(
    'beforeunload',
    () => {
      const keepSocketDrop = onlineController.isInMatch();
      onlineController.persistPendingReconnect();
      loop.stop();
      detachKeyboard();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pagehide', onPageUnload);
      detachGlobalInput();
      detachAudioUnlock();
      if (!keepSocketDrop) {
        onlineController.dispose();
      }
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
      itemVisuals.dispose();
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
  void onlineController.tryAutoReconnect();
}

bootstrap();
