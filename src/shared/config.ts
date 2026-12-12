import type {
  AiDifficultyParams,
  CameraMode,
  DifficultyPreset,
  HitboxSpec,
  MatchConfig,
  PointsToWin,
  RacketId,
  Ruleset,
  ScoringPreset,
  ShotParams,
  ShotType,
  ShuttleType,
  SwingKind,
  TimingGrade,
  TimingParams,
} from './types';

/** Fixed simulation frequency (Hz), per GAME_SPEC §3. */
export const PHYSICS_HZ = 120;

/** Fixed simulation step duration (s), per GAME_SPEC §3. */
export const DT = 1 / PHYSICS_HZ;

/** Maximum frame delta clamp (s) to prevent spiral of death when tab pauses, per GAME_SPEC §3. */
export const MAX_FRAME_DELTA = 0.1;

/** Default simulation speed multiplier (dimensionless), per GAME_SPEC §3. */
export const DEFAULT_GAME_SPEED = 1.0;

/** Floating-point tolerance (s) when consuming accumulated time steps. */
export const ACCUMULATOR_EPSILON = 1e-12;

/** Default deterministic RNG seed for offline matches and initialization. */
export const DEFAULT_RNG_SEED = 20261127;

/** Half-length of the badminton court along the X axis (m), per GAME_SPEC §2. */
export const COURT_HALF_LENGTH = 6.7;

/** Half-width of the doubles court along the Z axis (m), per GAME_SPEC §2. */
export const COURT_HALF_WIDTH_DOUBLES = 3.05;

/** Half-width of the singles court along the Z axis (m), per GAME_SPEC §2. */
export const COURT_HALF_WIDTH_SINGLES = 2.59;

/** Distance from net to the short service line (m), per GAME_SPEC §2. */
export const SHORT_SERVICE_LINE = 1.98;

/** Distance from net to the doubles long service line (m), per GAME_SPEC §2. */
export const DOUBLES_LONG_SERVICE_LINE = 5.94;

/** Court boundary line thickness (m), per GAME_SPEC §2. */
export const LINE_WIDTH = 0.04;

/** Net top height at court center (m), per GAME_SPEC §2. */
export const NET_HEIGHT_CENTER = 1.524;

/** Net post height at court sides (m), per GAME_SPEC §2. */
export const NET_HEIGHT_POST = 1.55;

/** Vertical height of the net mesh drop (m), per GAME_SPEC §2. */
export const NET_DEPTH = 0.76;

/** White top tape height of the net (m), per GAME_SPEC §2. */
export const NET_TAPE_HEIGHT = 0.075;

/** Total outer stadium floor width along the X axis (m), per GAME_SPEC §10.2. */
export const OUTER_FLOOR_WIDTH = 20.0;

/** Total outer stadium floor depth along the Z axis (m), per GAME_SPEC §10.2. */
export const OUTER_FLOOR_DEPTH = 12.0;

/** Maximum horizontal player running speed (m/s), per GAME_SPEC §6.1. */
export const PLAYER_MAX_SPEED = 5.0;

/** Horizontal ground acceleration of player (m/s^2), per GAME_SPEC §6.1. */
export const PLAYER_ACCEL = 30.0;

/** Horizontal ground deceleration of player (m/s^2), per GAME_SPEC §6.1. */
export const PLAYER_DECEL = 40.0;

/** Horizontal acceleration multiplier while airborne (dimensionless), per GAME_SPEC §6.1. */
export const PLAYER_AIR_CONTROL = 0.5;

/** Initial upward jump velocity (m/s), per GAME_SPEC §6.1. */
export const JUMP_V0 = 4.2;

/** Downward gravity applied to players (m/s^2), per GAME_SPEC §6.1. */
export const PLAYER_GRAVITY = 16.0;

/** Minimum distance from net plane x = 0 that players must keep (m), per GAME_SPEC §6.1. */
export const PLAYER_NET_MARGIN = 0.35;

/** Maximum distance behind x = 0 a player can retreat (m), per GAME_SPEC §6.1. */
export const PLAYER_BACK_LIMIT = 8.0;

/** Visual player height (m), per GAME_SPEC §6.1. */
export const PLAYER_HEIGHT = 1.75;

/** Half-width of player collision box along X (m), per GAME_SPEC §6.1. */
export const PLAYER_BODY_HALF_WIDTH = 0.25;

/** Depth of player collision box along Z (m), per GAME_SPEC §10.4. */
export const PLAYER_BODY_DEPTH = 0.4;

/** Camera vertical field of view (deg), per GAME_SPEC §10.5. */
export const CAMERA_FOV_DEG = 40;

/** Camera near clipping plane distance (m). */
export const CAMERA_NEAR = 0.1;

/** Camera far clipping plane distance (m). */
export const CAMERA_FAR = 100.0;

/** Default side-view camera world position (m), per GAME_SPEC §10.5. */
export const CAMERA_DEFAULT_POS = { x: 0, y: 3.2, z: 15.5 } as const;

/** Default camera look-at target point (m), per GAME_SPEC §10.5. */
export const CAMERA_DEFAULT_LOOK_AT = { x: 0, y: 2.2, z: 0 } as const;

/** Minimum visible half-width along court X axis on narrow viewports (m), per GAME_SPEC §10.5. */
export const CAMERA_MIN_VISIBLE_HALF_X = 7.6;

/** Maximum WebGL renderer pixel ratio cap (dimensionless), per GAME_SPEC §10.1. */
export const RENDERER_MAX_PIXEL_RATIO = 2;

/** Directional shadow map resolution (px), per GAME_SPEC §10.1. */
export const SHADOW_MAP_SIZE = 2048;

/** Arena background clear hex color. */
export const SCENE_BG_COLOR = 0x101824;

/** Outer floor hex color, per GAME_SPEC §10.2. */
export const OUTER_FLOOR_COLOR = 0x1e293b;

/** Court mat surface hex color, per GAME_SPEC §10.2. */
export const COURT_MAT_COLOR = 0x166534;

/** Player 1 primary hex color, per GAME_SPEC §10.4. */
export const PLAYER_1_COLOR = 0x257de0;

/** Player 2 primary hex color, per GAME_SPEC §10.4. */
export const PLAYER_2_COLOR = 0xf47230;

/** Initial distance of each player from the net along X (m), per GAME_SPEC §7.3. */
export const PLAYER_INITIAL_X = 2.6;

/** Ground clamp threshold for player vertical landing (m) to avoid float residue. */
export const PLAYER_GROUND_EPSILON = 1e-9;

/** Green apron border width extending outside doubles boundary lines (m). */
export const COURT_APRON_MARGIN = 0.6;

/** Vertical lift of court mat above outer stadium floor (m) to avoid z-fighting. */
export const COURT_SURFACE_Y = 0.002;

/** Court canvas texture width along X (px). */
export const COURT_TEXTURE_WIDTH_PX = 2048;

/** Court canvas texture height along Z (px). */
export const COURT_TEXTURE_HEIGHT_PX = 1024;

/** Court mat CSS hex color for CanvasTexture drawing. */
export const COURT_MAT_COLOR_HEX = '#166534';

/** Court boundary line CSS hex color for CanvasTexture drawing. */
export const COURT_LINE_COLOR_HEX = '#ffffff';

/** Radius of cylindrical net posts placed at z = ±3.05 m (m). */
export const NET_POST_RADIUS = 0.025;

/** Metallic hex color of the two net posts. */
export const NET_POST_COLOR = 0x94a3b8;

/** White top net tape hex color. */
export const NET_TAPE_COLOR = 0xf8fafc;

/** Thickness along X of the top white net tape box (m) so it stays visible from side view. */
export const NET_TAPE_THICKNESS = 0.028;

/** Height of the bottom net cord trim (m). */
export const NET_CORD_HEIGHT = 0.016;

/** Number of thin cross-ribs along Z so net body remains visible edge-on from x = 0. */
export const NET_MESH_RIB_COUNT = 9;

/** Net mesh alpha CanvasTexture width along Z (px). */
export const NET_TEXTURE_WIDTH_PX = 1024;

/** Net mesh alpha CanvasTexture height along Y (px). */
export const NET_TEXTURE_HEIGHT_PX = 256;

/** Dimensions of placeholder racket block attached to box players in Phases 1–5 (m). */
export const PLAYER_RACKET_MARKER_SIZE = { x: 0.22, y: 0.34, z: 0.04 } as const;

/** Local offset from player feet to placeholder racket center (m). */
export const PLAYER_RACKET_MARKER_OFFSET = { x: 0.34, y: 1.15, z: 0.16 } as const;

/** Hex color of the placeholder racket block. */
export const PLAYER_RACKET_COLOR = 0xfef08a;

/** Gravitational acceleration acting on the shuttle (m/s^2), per GAME_SPEC §4.1. */
export const GRAVITY = 9.81;

/** Shuttlecock terminal velocity in air (m/s), per GAME_SPEC §4.1. */
export const SHUTTLE_TERMINAL_VELOCITY = 6.8;

/** Characteristic aerodynamic decay length L = VT^2 / g (m), per GAME_SPEC §4.1. */
export const SHUTTLE_CHAR_LENGTH =
  (SHUTTLE_TERMINAL_VELOCITY * SHUTTLE_TERMINAL_VELOCITY) / GRAVITY;

/** Maximum allowed shuttle speed clamp (m/s) for safety and anti-NaN, per GAME_SPEC §4.1. */
export const SHUTTLE_MAX_SPEED = 120;

/** Maximum absolute coordinate clamp for shuttle position (m) to prevent float overflow. */
export const SHUTTLE_MAX_POS_COORD = 1_000_000_000;

/** Minimum shuttle speed required to update nose orientation (m/s), per GAME_SPEC §4.1. */
export const SHUTTLE_MIN_SPEED_FOR_ORIENT = 0.05;

/** Exponential slerp rate for aligning shuttle cork nose with velocity (1/s), per GAME_SPEC §4.5. */
export const SHUTTLE_ORIENT_RATE = 40;

/** Horizontal separation offset applied after a net collision (m), per GAME_SPEC §4.4. */
export const NET_BOUNCE_OFFSET_X = 0.02;

/** Horizontal restitution factor on net collision (dimensionless), per GAME_SPEC §4.4. */
export const NET_BOUNCE_RESTITUTION_X = 0.15;

/** Downward vertical velocity damping factor on net collision (dimensionless), per GAME_SPEC §4.4. */
export const NET_BOUNCE_DAMPING_Y = 0.5;

/** Lateral velocity damping factor on net collision (dimensionless), per GAME_SPEC §4.4. */
export const NET_BOUNCE_DAMPING_Z = 0.3;

/** Whether net cord roll-over randomness is enabled (disabled for MVP), per GAME_SPEC §4.4. */
export const NET_CORD_ENABLED = false;

/** Default maximum simulated flight duration before stopping (s). */
export const FLIGHT_DEFAULT_MAX_TIME_S = 10.0;

/** Temporary Phase 2 flag enabling automatic player-box shuttle bounce-back; disabled in Phase 3, per ROADMAP Phase 3. */
export const DEBUG_AUTO_RETURN = false;

/** Launch speed for temporary Phase 2 player-box auto-return (m/s), per ROADMAP Phase 2. */
export const DEBUG_AUTO_RETURN_SPEED = 30.0;

/** Launch elevation angle for temporary Phase 2 player-box auto-return (deg), per ROADMAP Phase 2. */
export const DEBUG_AUTO_RETURN_ANGLE_DEG = 50.0;

/** Horizontal launch speed component for Phase 2 player-box auto-return (m/s). */
export const DEBUG_AUTO_RETURN_VX =
  DEBUG_AUTO_RETURN_SPEED * Math.cos((DEBUG_AUTO_RETURN_ANGLE_DEG * Math.PI) / 180);

/** Vertical launch speed component for Phase 2 player-box auto-return (m/s). */
export const DEBUG_AUTO_RETURN_VY =
  DEBUG_AUTO_RETURN_SPEED * Math.sin((DEBUG_AUTO_RETURN_ANGLE_DEG * Math.PI) / 180);

/** Visual magnification factor for rendered shuttlecock mesh (dimensionless), per GAME_SPEC §10.3. */
export const SHUTTLE_VISUAL_SCALE = 2.5;

/** Unscaled cork hemisphere radius of the shuttlecock (m), per GAME_SPEC §10.3. */
export const SHUTTLE_CORK_RADIUS = 0.013;

/** Unscaled inner skirt radius at cork base (m), per GAME_SPEC §10.3. */
export const SHUTTLE_SKIRT_RADIUS_INNER = 0.013;

/** Unscaled outer skirt radius at feather tips (m), per GAME_SPEC §10.3. */
export const SHUTTLE_SKIRT_RADIUS_OUTER = 0.032;

/** Unscaled feather skirt length along -Y local axis (m), per GAME_SPEC §10.3. */
export const SHUTTLE_SKIRT_LENGTH = 0.065;

/** Radial segment count for the shuttlecock skirt geometry, per GAME_SPEC §10.3. */
export const SHUTTLE_SKIRT_SEGMENTS = 16;

/** Warm ivory hex color for the shuttlecock cork base. */
export const SHUTTLE_CORK_COLOR = 0xfff8e7;

/** Accent band hex color around the cork-skirt collar. */
export const SHUTTLE_BAND_COLOR = 0x1d4ed8;

/** Base radius of the ground blob shadow directly beneath the shuttle (m). */
export const SHUTTLE_BLOB_SHADOW_RADIUS = 0.18;

/** Shuttle height at which the ground blob shadow fades to minimum opacity (m). */
export const SHUTTLE_BLOB_SHADOW_MAX_HEIGHT = 9.0;

/** Maximum blob shadow opacity when the shuttle is near floor level (dimensionless). */
export const SHUTTLE_BLOB_SHADOW_MAX_OPACITY = 0.55;

/** Minimum blob shadow opacity at high altitude (dimensionless). */
export const SHUTTLE_BLOB_SHADOW_MIN_OPACITY = 0.12;

/** Duration of the trailing flight ribbon behind the shuttle (s), per GAME_SPEC §10.3. */
export const SHUTTLE_TRAIL_DURATION_S = 0.3;

/** Time interval between debug trajectory sample dots (s), per GAME_SPEC §10.3. */
export const SHUTTLE_DEBUG_DOT_INTERVAL_S = 0.1;

/** Inner radius of the floor landing marker ring (m). */
export const LANDING_MARKER_INNER_RADIUS = 0.14;

/** Outer radius of the floor landing marker ring (m). */
export const LANDING_MARKER_OUTER_RADIUS = 0.22;

/** Floor landing marker hex color when the landing point is IN bounds. */
export const LANDING_MARKER_IN_COLOR = 0x22c55e;

/** Floor landing marker hex color when the landing point is OUT of bounds. */
export const LANDING_MARKER_OUT_COLOR = 0xef4444;

/** Shuttle height weight used for dynamic side-camera look-at Y (dimensionless), per GAME_SPEC §10.5. */
export const CAMERA_LOOK_Y_SHUTTLE_FACTOR = 0.6;

/** Maximum vertical look-at target height for the dynamic side camera (m), per GAME_SPEC §10.5. */
export const CAMERA_LOOK_Y_MAX = 4.5;

/** Shuttle height threshold above which the camera pulls back along Z (m), per GAME_SPEC §10.5. */
export const CAMERA_HIGH_SHUTTLE_Y = 6.0;

/** Pulled-back camera Z distance when shuttle exceeds high-altitude threshold (m), per GAME_SPEC §10.5. */
export const CAMERA_HIGH_SHUTTLE_Z = 18.0;

/** Exponential damping rate for smooth dynamic camera motion (1/s), per GAME_SPEC §10.5. */
export const CAMERA_DAMPING_RATE = 8.0;

/** Local offset from shuttle position for the debug close-up inspection camera (m). */
export const CAMERA_CLOSEUP_OFFSET = { x: 0, y: 0.25, z: 2.2 } as const;

/** Maximum number of recent SimEvents retained in ring/rolling buffer for test hooks. */
export const MAX_STORED_EVENTS = 512;

// ---------------------------------------------------------------------------
// Phase 3: swing, hitbox, shot table, solver and timing (GAME_SPEC §5)
// ---------------------------------------------------------------------------

/** Swing wind-up duration before the ACTIVE span starts (s), per GAME_SPEC §5.1. */
export const SWING_WINDUP = 0.05;

/** Swing ACTIVE span duration while the hitbox is enabled (s), per GAME_SPEC §5.1. */
export const SWING_ACTIVE = 0.2;

/** Swing recovery duration after the ACTIVE span (s), per GAME_SPEC §5.1. */
export const SWING_RECOVERY = 0.25;

/** Horizontal move factor applied while the swing phase is not READY (dimensionless), per GAME_SPEC §5.1. */
export const SWING_MOVE_FACTOR = 0.5;

/** Look-ahead used to predict the shuttle height at swing start: wind-up plus half the ACTIVE span (s), per GAME_SPEC §5.2. */
export const SWING_PREDICT_LEAD_S = SWING_WINDUP + SWING_ACTIVE / 2;

/** Predicted height above the feet from which a swing is overhead (m), per GAME_SPEC §5.2. */
export const SWING_OVERHEAD_MIN_HEIGHT = 1.8;

/** Predicted height above the feet from which a swing is mid rather than underhand (m), per GAME_SPEC §5.2. */
export const SWING_MID_MIN_HEIGHT = 1.0;

/** Swing kind used when the shuttle is not flying at swing start (proposal, see DECISIONS D-017). */
export const SWING_FALLBACK_KIND: Exclude<SwingKind, 'serve'> = 'mid';

/** Overhead hitbox relative to the feet: forward offset, center height, radius (m), per GAME_SPEC §5.2. */
export const HITBOX_OVERHEAD: HitboxSpec = { offsetX: 0.2, offsetY: 2.3, radius: 0.5 };

/** Mid hitbox relative to the feet: forward offset, center height, radius (m), per GAME_SPEC §5.2. */
export const HITBOX_MID: HitboxSpec = { offsetX: 0.45, offsetY: 1.4, radius: 0.5 };

/** Underhand hitbox relative to the feet: forward offset, center height, radius (m), per GAME_SPEC §5.2. */
export const HITBOX_UNDERHAND: HitboxSpec = { offsetX: 0.5, offsetY: 0.6, radius: 0.55 };

/**
 * Distance a racket contact on the net plane is pushed into the hitter's own court (m).
 * A contact at exactly x = 0 would make the shot solver see no net crossing (its probes need the start strictly
 * on the own side), so the contact is moved this far inside; the deviation is at most this value.
 */
export const HIT_NET_CONTACT_INSET_M = 0.001;

/** Forward offset of the held shuttle from the server feet along facing (m), per GAME_SPEC §5.2 and §7.3. */
export const SERVE_CONTACT_OFFSET_X = 0.35;

/** Height of the held shuttle above the server feet (m), per GAME_SPEC §5.2 and §7.3. */
export const SERVE_CONTACT_Y = 1.0;

/** Upward launch speed of the temporary practice toss on key T (m/s), per ROADMAP Phase 3 item 8 and DECISIONS D-020. */
export const PRACTICE_TOSS_VY = 10.0;

/** Tolerance when comparing tick-derived times with spec thresholds (s), per DECISIONS D-017. */
export const TIME_EPSILON_S = 1e-9;

/** Extra simulation steps allowed past the swing lead so the height prediction always fires (ticks), per DECISIONS D-017. */
export const SWING_PREDICT_SLACK_TICKS = 2;

/** Minimum contact height for a power overhead swing to become SMASH (m), per GAME_SPEC §5.3 and D-004. */
export const SMASH_MIN_CONTACT_Y = 2.2;

/** Maximum hitter distance from the net for an underhand soft swing to become NET_SHOT (m), per GAME_SPEC §5.3. */
export const NET_SHOT_MAX_HITTER_DIST = 2.5;

/** Smash speed multiplier when the hitter is airborne (dimensionless), 60 m/s becomes 64.8 m/s, per GAME_SPEC §5.3 and D-011. */
export const JUMP_SMASH_SPEED_MULT = 1.08;

/** Minimum net clearance required by the assist check for ordinary shots (m), per GAME_SPEC §5.5. */
export const MIN_NET_CLEARANCE = 0.05;

/** Minimum net clearance required by the assist check for SMASH and DRIVE (m), per GAME_SPEC §5.5. */
export const MIN_NET_CLEARANCE_POWER = 0.1;

/** Smallest legal landing depth measured from the net (m), per DECISIONS D-014. */
export const TARGET_MIN_DEPTH = 0.2;

/** Distance kept between the landing target and the back boundary line (m), per GAME_SPEC §5.7. */
export const TARGET_EDGE_MARGIN = 0.2;

/** Largest legal landing depth measured from the net (m), per GAME_SPEC §5.7. */
export const TARGET_MAX_DEPTH = COURT_HALF_LENGTH - TARGET_EDGE_MARGIN;

/** Base SMASH launch speed before stat, jump, or timing multipliers (m/s), per GAME_SPEC §5.4 and §15.15. */
export const SMASH_BASE_SPEED = 60;

/**
 * Shot parameter table keyed by shot type, per GAME_SPEC §5.4, §5.5 and §5.7.
 * Elevation in deg, speed in m/s, clearance and depths in m measured from the net.
 * `depthRange` is a reference span from the spec; shots without one use the full legal depth span.
 * It is informational only and never clamps the landing depth.
 */
export const SHOT_PARAMS: Readonly<Record<ShotType, ShotParams>> = {
  CLEAR: {
    solveMode: 'FIXED_ELEV',
    elevationDeg: 45,
    defaultDepth: 6.0,
    depthRange: [5.6, 6.4],
    minNetClearance: MIN_NET_CLEARANCE,
    aimDeltaM: 0.6,
  },
  LIFT: {
    solveMode: 'FIXED_ELEV',
    elevationDeg: 55,
    defaultDepth: 6.0,
    depthRange: [TARGET_MIN_DEPTH, TARGET_MAX_DEPTH],
    minNetClearance: MIN_NET_CLEARANCE,
    aimDeltaM: 0.6,
  },
  SMASH: {
    solveMode: 'FIXED_SPEED',
    speed: SMASH_BASE_SPEED,
    defaultDepth: 4.5,
    depthRange: [3.0, 5.5],
    minNetClearance: MIN_NET_CLEARANCE_POWER,
    aimDeltaM: 0.8,
  },
  DRIVE: {
    solveMode: 'FIXED_ELEV',
    elevationDeg: 3,
    defaultDepth: 5.0,
    depthRange: [TARGET_MIN_DEPTH, TARGET_MAX_DEPTH],
    minNetClearance: MIN_NET_CLEARANCE_POWER,
    aimDeltaM: 0.8,
  },
  DROP: {
    solveMode: 'FIXED_ELEV',
    elevationDeg: 10,
    defaultDepth: 1.4,
    depthRange: [0.8, 1.9],
    minNetClearance: MIN_NET_CLEARANCE,
    aimDeltaM: 0.3,
  },
  BLOCK: {
    solveMode: 'TWO_POINT',
    clearance: 0.2,
    defaultDepth: 1.5,
    depthRange: [TARGET_MIN_DEPTH, TARGET_MAX_DEPTH],
    minNetClearance: MIN_NET_CLEARANCE,
    aimDeltaM: 0.3,
  },
  NET_SHOT: {
    solveMode: 'TWO_POINT',
    clearance: 0.08,
    defaultDepth: 0.5,
    depthRange: [TARGET_MIN_DEPTH, TARGET_MAX_DEPTH],
    minNetClearance: MIN_NET_CLEARANCE,
    aimDeltaM: 0.3,
  },
  HIGH_SERVE: {
    solveMode: 'FIXED_ELEV',
    elevationDeg: 55,
    defaultDepth: 6.3,
    depthRange: [TARGET_MIN_DEPTH, TARGET_MAX_DEPTH],
    minNetClearance: MIN_NET_CLEARANCE,
    aimDeltaM: 0.6,
  },
  LOW_SERVE: {
    solveMode: 'TWO_POINT',
    clearance: 0.1,
    defaultDepth: 2.3,
    depthRange: [TARGET_MIN_DEPTH, TARGET_MAX_DEPTH],
    minNetClearance: MIN_NET_CLEARANCE,
    aimDeltaM: 0.3,
  },
};

/** Lower bound of the speed search for FIXED_ELEV solving (m/s), per GAME_SPEC §5.5. */
export const SOLVER_SPEED_MIN = 1;

/** Upper bound of the speed search for FIXED_ELEV solving (m/s), per GAME_SPEC §5.5; clamped to SHUTTLE_MAX_SPEED at run time, see D-019. */
export const SOLVER_SPEED_MAX = 150;

/** Lower bound of the angle search for FIXED_SPEED solving (deg), per GAME_SPEC §5.5. */
export const SOLVER_ANGLE_MIN_DEG = -60;

/** Upper bound of the angle search for FIXED_SPEED solving (deg), per GAME_SPEC §5.5. */
export const SOLVER_ANGLE_MAX_DEG = 10;

/** Lower bound of the outer angle search for TWO_POINT solving (deg), per GAME_SPEC §5.5. */
export const SOLVER_TP_ANGLE_MIN_DEG = -30;

/** Upper bound of the outer angle search for TWO_POINT solving (deg), per GAME_SPEC §5.5. */
export const SOLVER_TP_ANGLE_MAX_DEG = 85;

/** Lower bound of the inner speed search for TWO_POINT solving (m/s), per GAME_SPEC §5.5. */
export const SOLVER_TP_SPEED_MIN = 0.5;

/** Upper bound of the inner speed search for TWO_POINT solving (m/s), per GAME_SPEC §5.5. */
export const SOLVER_TP_SPEED_MAX = 40;

/** Landing position tolerance that stops the bisection early (m), per GAME_SPEC §5.5. */
export const SOLVER_LAND_TOL = 0.002;

/** Net crossing height tolerance that stops the TWO_POINT outer bisection early (m), per GAME_SPEC §5.5. */
export const SOLVER_NET_TOL = 0.002;

/** Maximum bisection iterations per search loop (count), safety bound. */
export const SOLVER_MAX_ITER = 60;

/** TWO_POINT angle at or above which an unreachable landing counts as "too high" (deg), per DECISIONS D-016. */
export const SOLVER_TP_UNREACHABLE_SPLIT_DEG = 45;

/** First bracket half-width around a warm-start speed guess, as a fraction of the guess (dimensionless), per GAME_SPEC §5.5. */
export const SOLVER_WARM_START_HALF_WIDTH_RATIO = 0.05;

/** Elevation increase per retry when the assist lifts a FIXED_ELEV shot over the net (deg), per GAME_SPEC §5.5. */
export const ASSIST_ELEV_STEP_DEG = 2;

/** Maximum total elevation increase applied by the assist (deg), per GAME_SPEC §5.5. */
export const ASSIST_ELEV_MAX_DEG = 20;

/** Depth increase per retry when the assist pushes a FIXED_SPEED shot deeper (m), per GAME_SPEC §5.5. */
export const ASSIST_DEPTH_STEP = 0.1;

/** Deepest landing depth the assist may reach, 0.3 m short of the back boundary line (m), per GAME_SPEC §5.5. */
export const ASSIST_DEPTH_MAX = COURT_HALF_LENGTH - 0.3;

/** Largest contact time offset from the ACTIVE span center that still grades PERFECT (s), per GAME_SPEC §5.6. */
export const TIMING_PERFECT_MAX_S = 0.035;

/** Largest contact time offset from the ACTIVE span center that still grades GOOD (s), per GAME_SPEC §5.6. */
export const TIMING_GOOD_MAX_S = 0.07;

/** Error model per timing grade: depth sigma (m), angle sigma (deg), clearance sigma (m), speed factor (-), per GAME_SPEC §5.6. */
export const TIMING_PARAMS: Readonly<Record<TimingGrade, TimingParams>> = {
  PERFECT: { targetSigmaM: 0, angleSigmaDeg: 0, clearanceSigmaM: 0, speedFactor: 1.05 },
  GOOD: { targetSigmaM: 0.25, angleSigmaDeg: 1.0, clearanceSigmaM: 0.03, speedFactor: 1.0 },
  OK: { targetSigmaM: 0.6, angleSigmaDeg: 3.0, clearanceSigmaM: 0.08, speedFactor: 0.9 },
};

/** Shots that receive the timing speed factor; softer shots ignore it, per DECISIONS D-012. */
export const TIMING_SPEED_FACTOR_SHOTS: readonly ShotType[] = ['SMASH', 'DRIVE'];

/** Constant subtracted from the sum of four uniforms to center the Irwin-Hall approximation (dimensionless), per GAME_SPEC §5.6. */
export const IRWIN_HALL_OFFSET = 2;

/** Scale of the centered Irwin-Hall sum of four uniforms to unit variance (dimensionless), per GAME_SPEC §5.6. */
export const IRWIN_HALL_SCALE = Math.sqrt(3);

/** Conversion factor from m/s to km/h (dimensionless), per GAME_SPEC §5.8. */
export const KMH_PER_MS = 3.6;

/** Display duration of the shot and timing popup (s), per GAME_SPEC §10.6. */
export const SHOT_POPUP_DURATION_S = 1.2;

/** Length of the CSS fade-out at the end of the popup life (s); keep equal to the stylesheet transition. */
export const SHOT_POPUP_FADE_OUT_S = 0.25;

/** Hitbox debug wireframe color while the hitbox is disabled, hex, per GAME_SPEC §13.1. */
export const HITBOX_COLOR_IDLE = 0x9ca3af;

/** Hitbox debug wireframe color while the swing is ACTIVE, hex, per GAME_SPEC §13.1. */
export const HITBOX_COLOR_ACTIVE = 0x22c55e;

/** Segment count of the hitbox debug wireframe sphere (count), per GAME_SPEC §13.1. */
export const HITBOX_WIRE_SEGMENTS = 16;

// ---------------------------------------------------------------------------
// Phase 4: rules, match flow, HUD
// ---------------------------------------------------------------------------

/** Duration of the MATCH_INTRO phase (s), per GAME_SPEC §7.4; 180 ticks at 120 Hz and speed 1, see D-036. */
export const MATCH_INTRO_S = 1.5;

/** Duration of the SERVE_SETUP phase while players stand at the serve spots (s), per GAME_SPEC §7.4; 96 ticks at 120 Hz, see D-029. */
export const SERVE_SETUP_S = 0.8;

/** Duration of the POINT_END phase after a rally ends (s), per GAME_SPEC §7.4; 180 ticks at 120 Hz. */
export const POINT_END_S = 1.5;

/** Duration of the GAME_END phase after a game is won (s), per GAME_SPEC §7.4; 360 ticks at 120 Hz. */
export const GAME_END_S = 3.0;

/** Delay between pressing a serve button and the automatic racket contact (s), per GAME_SPEC §7.3; 18 ticks at 120 Hz, see D-027. */
export const SERVE_WINDUP = 0.15;

/** Highest legal shuttle contact height of a serve (m), per GAME_SPEC §7.2 and DECISIONS D-004. */
export const SERVE_MAX_CONTACT_Y = 1.15;

/** Distance of the server from the net at SERVE_SETUP (m), per GAME_SPEC §7.3; 0.6 m behind the short service line, see D-029. */
export const SERVER_X = 2.6;

/** Distance of the receiver from the net at SERVE_SETUP (m), per GAME_SPEC §7.3. */
export const RECEIVER_X = 3.0;

/** Closest distance from the net the server may stand during AWAIT_SERVE (m), per GAME_SPEC §7.3. */
export const SERVER_MIN_ABS_X = SHORT_SERVICE_LINE;

/** Farthest distance from the net the server may stand during AWAIT_SERVE (m), per GAME_SPEC §7.3. */
export const SERVER_MAX_ABS_X = COURT_HALF_LENGTH;

/** Timing grade given to every serve contact (dimensionless), serve contact is automatic so the grade is fixed, see D-027. */
export const SERVE_TIMING_GRADE: TimingGrade = 'PERFECT';

/** Minimum point lead needed to win a game (points), per GAME_SPEC §7.1. */
export const SCORE_WIN_BY = 2;

/** Scoring presets keyed by points to win: target (points), minimum lead (points), cap where the first to reach wins (points), per GAME_SPEC §7.1. */
export const SCORING_PRESETS: Readonly<Record<PointsToWin, ScoringPreset>> = {
  5: { pointsToWin: 5, winBy: SCORE_WIN_BY, cap: 7 },
  11: { pointsToWin: 11, winBy: SCORE_WIN_BY, cap: 15 },
  21: { pointsToWin: 21, winBy: SCORE_WIN_BY, cap: 30 },
};

/** Probability that P1 serves first in a match draw (dimensionless, 0..1), per GAME_SPEC §7.1 and DECISIONS D-037. */
export const FIRST_SERVER_P1_PROBABILITY = 0.5;

/** Default match ruleset (`'competitive'` keeps standard rules without items), per GAME_SPEC §15.17. */
export const DEFAULT_RULESET: Ruleset = 'competitive';

/** Default match configuration (mode, preset, points, games, speed multiplier, RNG seed, characters, equipment, shuttle, ruleset), per GAME_SPEC §1 and §7.1. */
export const DEFAULT_MATCH_CONFIG: Readonly<MatchConfig> = {
  mode: 'local',
  difficulty: 'normal',
  pointsToWin: 11,
  gamesToWin: 1,
  gameSpeed: DEFAULT_GAME_SPEED,
  seed: DEFAULT_RNG_SEED,
  characters: ['minh', 'lan'],
  jerseys: [0, 0],
  equipment: [
    { racket: 'light_breeze', shoe: null, headband: null },
    { racket: 'light_breeze', shoe: null, headband: null },
  ],
  shuttleType: 'feather',
  ruleset: DEFAULT_RULESET,
};

/** Display duration of the rally end reason popup on the HUD (s), per GAME_SPEC §11. */
export const RALLY_POPUP_DURATION_S = 1.4;

/** Display duration of the phase banner such as game number or serve hint on the HUD (s), per GAME_SPEC §11. */
export const PHASE_BANNER_DURATION_S = 1.5;

// ---------------------------------------------------------------------------
// Phase 5: AI (GAME_SPEC §8, §7.3, §13.1)
// ---------------------------------------------------------------------------

/** Default base distance from the net that the bot returns to after hitting (m), per GAME_SPEC §8.2. */
export const AI_BASE_X = 3.4;

/** Horizontal distance over which the bot ramps movement intent linearly to full speed (m), per GAME_SPEC §8.2. */
export const AI_MOVE_RAMP_M = 0.25;

/** Deadzone around target standX inside which the bot stops driving movement (m), per GAME_SPEC §8.2. */
export const AI_MOVE_DEADZONE_M = 0.05;

/** Speed threshold below which a bot inside the deadzone is considered stationary (m/s). */
export const AI_MOVE_STOP_SPEED_MS = 0.25;

/** Extra braking margin added when checking whether the bot reaches standX in time (m). */
export const AI_BRAKE_SLACK_M = 0.01;

/** Noise scale factor for Plan #2 re-prediction when the shuttle crosses the net (dimensionless), per GAME_SPEC §8.2. */
export const AI_REPLAN_NOISE_MULT = 0.4;

/** Maximum forward flight prediction horizon for AI intercept search (s). */
export const AI_PREDICT_MAX_TIME_S = 5.0;

/** Minimum shuttle height considered for emergency fallback intercepts (m). */
export const AI_EMERGENCY_MIN_Y = 0.05;

/** Vertical height gained at the apex of a player jump (m), derived from JUMP_V0 and PLAYER_GRAVITY. */
export const AI_JUMP_APEX_HEIGHT_M = (JUMP_V0 * JUMP_V0) / (2 * PLAYER_GRAVITY);

/** Time from jump take-off to vertical apex (s), per GAME_SPEC §8.2. */
export const AI_JUMP_APEX_TIME_S = JUMP_V0 / PLAYER_GRAVITY;

/** Overhead hitbox center height at the apex of a jump (m), per GAME_SPEC §8.2. */
export const AI_JUMP_OVERHEAD_Y = HITBOX_OVERHEAD.offsetY + AI_JUMP_APEX_HEIGHT_M;

/** Horizontal tolerance |x - standX| within which the bot commits to a jump smash, i.e. is close enough to its stand point to jump (m). */
export const AI_JUMP_COMMIT_TOL_M = 0.35;

/** Conservative fraction of hitbox radius used when checking reachability of an intercept point (dimensionless). */
export const AI_REACH_RADIUS_FACTOR = 0.85;

/** Height safety margin inside a swing kind's height band when targeting contact (m), per DECISIONS D-047. */
export const AI_KIND_HEIGHT_MARGIN_M = 0.02;

/** Minimum random delay before the bot initiates a serve in AWAIT_SERVE (s), per GAME_SPEC §7.3. */
export const AI_SERVE_DELAY_MIN_S = 0.8;

/** Maximum random delay before the bot initiates a serve in AWAIT_SERVE (s), per GAME_SPEC §7.3. */
export const AI_SERVE_DELAY_MAX_S = 1.5;

/** Probability of the bot choosing LOW_SERVE instead of HIGH_SERVE per difficulty (0..1). */
export const AI_SERVE_LOW_PROB: Readonly<Record<DifficultyPreset, number>> = {
  easy: 0.3,
  normal: 0.5,
  hard: 0.55,
};

/** Deterministic RNG seed XOR mask for a bot controlling P1 (dimensionless). */
export const AI_RNG_SEED_XOR_P1 = 0x51a7c0de;

/** Deterministic RNG seed XOR mask for a bot controlling P2 (dimensionless). */
export const AI_RNG_SEED_XOR_P2 = 0xa2b4d6e8;

/** Distance from net beyond which an overhead shot is classified as far (m), per GAME_SPEC §8.3. */
export const AI_OVERHEAD_FAR_M = 4.5;

/** Distance from net below which an overhead shot is classified as near (m), per GAME_SPEC §8.3. */
export const AI_OVERHEAD_NEAR_M = 2.5;

/** Base shot selection weights by contact situation (dimensionless), per GAME_SPEC §15.10 (2 buttons). */
export const AI_SHOT_WEIGHTS = {
  overheadJump: { SMASH: 0.8, DROP: 0.2 },
  overheadStandFar: { CLEAR: 0.6, DROP: 0.4 },
  overheadStandNear: { CLEAR: 0.4, DROP: 0.6 },
  mid: { DRIVE: 0.6, BLOCK: 0.4 },
  underhandNear: { NET_SHOT: 0.5, LIFT: 0.5 },
  underhandFar: { LIFT: 0.75, BLOCK: 0.25 },
} as const;

/** AI behavioral parameter table keyed by difficulty preset, per GAME_SPEC §8.4 and §15.10. */
export const AI_DIFFICULTY_PARAMS: Readonly<Record<DifficultyPreset, AiDifficultyParams>> = {
  easy: {
    reactionMs: 380,
    predictNoiseM: 0.7,
    speedFactor: 0.8,
    timingSigmaS: 0.055,
    leaveMarginM: Infinity,
    smashWeightMult: 0.5,
    aimSmart: 0.3,
    jumpSmashChance: 0.1,
    preferLatestCandidate: true,
    canSprint: false,
    chasesItems: false,
  },
  normal: {
    reactionMs: 240,
    predictNoiseM: 0.35,
    speedFactor: 0.92,
    timingSigmaS: 0.035,
    leaveMarginM: 0.5,
    smashWeightMult: 1.0,
    aimSmart: 0.6,
    jumpSmashChance: 0.4,
    preferLatestCandidate: false,
    canSprint: true,
    chasesItems: true,
  },
  hard: {
    reactionMs: 140,
    predictNoiseM: 0.12,
    speedFactor: 1.0,
    timingSigmaS: 0.018,
    leaveMarginM: 0.15,
    smashWeightMult: 1.4,
    aimSmart: 0.85,
    jumpSmashChance: 0.7,
    preferLatestCandidate: false,
    canSprint: true,
    chasesItems: true,
  },
};

/** Debug marker hex color for the bot's target stand X position, per GAME_SPEC §13.1. */
export const AI_DEBUG_STAND_COLOR = 0xe879f9;

/** Debug marker hex color for the bot's predicted intercept point, per GAME_SPEC §13.1. */
export const AI_DEBUG_INTERCEPT_COLOR = 0x22d3ee;

/** Debug marker hex color when the bot decides to leave the shuttle out, per GAME_SPEC §13.1. */
export const AI_DEBUG_LEAVE_COLOR = 0xf87171;

// ---------------------------------------------------------------------------
// Phase 6: character rig, animation, audio, VFX, settings (GAME_SPEC §6, §10–§12)
// ---------------------------------------------------------------------------

/** Minimum horizontal player speed before a sudden reversal triggers a shoe squeak (m/s), per GAME_SPEC §6.1. */
export const PLAYER_SQUEAK_MIN_SPEED_MS = 3.0;

/** Minimum interval between consecutive shoe squeak events for the same player (s), per GAME_SPEC §6.1. */
export const PLAYER_SQUEAK_COOLDOWN_S = 0.35;

/** Crossfade blend duration when switching player animation states (s), per GAME_SPEC §6.3. */
export const ANIM_CROSSFADE_S = 0.1;

/** Minimum horizontal speed to transition from idle to a run clip (m/s). */
export const ANIM_RUN_SPEED_THRESHOLD_MS = 0.15;

/** Total duration of every swing animation clip (s): wind-up + active + recovery, per GAME_SPEC §5.1. */
export const ANIM_SWING_TOTAL_S = SWING_WINDUP + SWING_ACTIVE + SWING_RECOVERY;

/** Exact time within a swing clip where the racket meets the shuttle (s), centered in ACTIVE, per GAME_SPEC §6.3. */
export const ANIM_SWING_CONTACT_TIME_S = SWING_WINDUP + SWING_ACTIVE / 2;

/** Breathing cycle period of the idle animation (s). */
export const ANIM_IDLE_CYCLE_S = 1.6;

/** Stride cycle period of the running animations at full speed (s). */
export const ANIM_RUN_CYCLE_S = 0.42;

/** Cycle period of the post-rally celebrate animation (s). */
export const ANIM_CELEBRATE_CYCLE_S = 0.65;

/** Standing hip joint height above player feet (m), per GAME_SPEC §10.4. */
export const RIG_HIP_HEIGHT_M = 0.88;

/** Length of the torso segment from hip pivot to shoulder height (m). */
export const RIG_TORSO_LENGTH_M = 0.52;

/** Vertical offset from hip pivot to the shoulder joints (m). */
export const RIG_SHOULDER_OFFSET_Y_M = 0.48;

/** Lateral Z offset from torso centerline to each shoulder joint (m). */
export const RIG_SHOULDER_OFFSET_Z_M = 0.18;

/** Lateral Z offset from pelvis centerline to each hip joint (m). */
export const RIG_HIP_OFFSET_Z_M = 0.11;

/** Radius of the stick-figure head sphere (m). */
export const RIG_HEAD_RADIUS_M = 0.135;

/** Length of each thigh segment from hip to knee (m). */
export const RIG_THIGH_LENGTH_M = 0.43;

/** Length of each shin segment from knee to ankle/sole (m). */
export const RIG_SHIN_LENGTH_M = 0.41;

/** Length of each upper arm segment from shoulder to elbow (m). */
export const RIG_UPPER_ARM_LENGTH_M = 0.29;

/** Length of each forearm segment from elbow to wrist/hand (m). */
export const RIG_FOREARM_LENGTH_M = 0.27;

/** Racket grip plus shaft length from wrist to frame throat (m), per GAME_SPEC §10.4. */
export const RACKET_HANDLE_LENGTH_M = 0.3;

/** Racket oval head minor diameter (m), per GAME_SPEC §10.4. */
export const RACKET_HEAD_WIDTH_M = 0.23;

/** Racket oval head major diameter (m), per GAME_SPEC §10.4. */
export const RACKET_HEAD_HEIGHT_M = 0.29;

/** Hex color of the racket oval frame and shaft. */
export const RACKET_FRAME_COLOR = 0xe2e8f0;

/** Hex color of the racket handle grip tape. */
export const RACKET_GRIP_COLOR = 0x1e293b;

/** Hex color of the racket string bed mesh. */
export const RACKET_STRING_COLOR = 0xf8fafc;

/** Lifetime of hit impact sparks (s), per GAME_SPEC §10.6. */
export const VFX_HIT_SPARK_DURATION_S = 0.15;

/** Number of spark particles emitted per racket contact (count). */
export const VFX_HIT_SPARK_COUNT = 12;

/** Lifetime of the white smash streak flash (s), per GAME_SPEC §10.6. */
export const VFX_SMASH_STREAK_DURATION_S = 0.14;

/** Lifetime of floor dust particles when the shuttle lands (s), per GAME_SPEC §10.6. */
export const VFX_LAND_DUST_DURATION_S = 0.28;

/** Number of dust particles emitted per floor landing (count). */
export const VFX_LAND_DUST_COUNT = 10;

/** Duration of the camera shake triggered by a SMASH hit (s), per GAME_SPEC §10.6. */
export const CAMERA_SHAKE_SMASH_DURATION_S = 0.08;

/** Peak world-space amplitude of the SMASH camera shake (m), per GAME_SPEC §10.6. */
export const CAMERA_SHAKE_SMASH_AMPLITUDE_M = 0.05;

/** Normalized device coordinate Y threshold above which the off-screen shuttle arrow appears (dimensionless). */
export const SHUTTLE_OFFSCREEN_TOP_NDC = 0.98;

/** Maximum stereo pan magnitude at court baselines x = ±COURT_HALF_LENGTH (dimensionless), per GAME_SPEC §12. */
export const AUDIO_MAX_PAN = 0.6;

/** Default master audio volume (dimensionless, 0..1), per GAME_SPEC §11. */
export const AUDIO_DEFAULT_MASTER_VOLUME = 0.8;

/** Default sound effects audio volume (dimensionless, 0..1), per GAME_SPEC §11. */
export const AUDIO_DEFAULT_SFX_VOLUME = 1.0;

/** Swing whoosh gain multiplier per swing button (dimensionless), per GAME_SPEC §12 and D-055. */
export const AUDIO_SWING_GAIN_BY_BUTTON = {
  high: 0.78,
  soft: 0.55,
} as const;

/** LocalStorage key used to persist user settings, per GAME_SPEC §11. */
export const SETTINGS_STORAGE_KEY = 'badminton3d.settings.v1';

/** Supported game speed presets in Settings (dimensionless), per GAME_SPEC §3 and §11. */
export const GAME_SPEED_PRESETS = [1.0, 1.15, 1.3] as const;

// ---------------------------------------------------------------------------
// Phase 7: 3D simulation, 2D movement, diagonal serve, 2-button shots (GAME_SPEC §15)
// ---------------------------------------------------------------------------

/** Maximum lateral distance from court centerline a player may move (m), per GAME_SPEC §15.4. */
export const PLAYER_SIDE_LIMIT = 3.6;

/** Half-span of the net between side posts along Z (m), per GAME_SPEC §15.5. */
export const NET_HALF_SPAN = COURT_HALF_WIDTH_DOUBLES;

/** Lateral target offset applied per `aimSide` step in rallies (m), per GAME_SPEC §15.7. */
export const AIM_SIDE_OFFSET_M = 1.8;

/** Largest legal lateral landing target magnitude before noise is added (m), per GAME_SPEC §15.7. */
export const TARGET_SIDE_MAX_M = COURT_HALF_WIDTH_SINGLES - TARGET_EDGE_MARGIN;

/** Default lateral target distance from centerline into the diagonal service court (m), per GAME_SPEC §15.7. */
export const SERVE_TARGET_Z = 1.3;

/** Lateral aim shift applied per `aimSide` step on serves (m), per GAME_SPEC §15.7. */
export const SERVE_AIM_SIDE_OFFSET_M = 0.6;

/** Half-length of each horizontal shoulder-axis hitbox capsule along Z (m), per GAME_SPEC §15.8. */
export const HITBOX_LATERAL_HALF_LEN = 0.45;

/** Lateral distance from centerline where server and receiver stand at SERVE_SETUP (m), per GAME_SPEC §15.9. */
export const SERVER_Z = 0.8;

/** Outer lateral limit of the server's legal service court during AWAIT_SERVE (m), per GAME_SPEC §15.9. */
export const SERVER_MAX_ABS_Z = COURT_HALF_WIDTH_SINGLES;

/** Default lateral base coordinate the AI bot returns to while waiting (m), per GAME_SPEC §15.10. */
export const AI_BASE_Z = 0;

/** Debug floor overlay hex color highlighting the legal diagonal target service box in `?debug=1`. */
export const AI_DEBUG_SERVE_BOX_COLOR = 0x38bdf8;

/** Distance past the net (`x = 0`) onto the landing half before the gameplay predicted landing ring appears (m). */
export const LANDING_INDICATOR_NET_PAST_M = 0.25;

/** Inner radius of the gameplay predicted landing ring (m). */
export const LANDING_INDICATOR_INNER_RADIUS = 0.16;

/** Outer radius of the gameplay predicted landing ring (m). */
export const LANDING_INDICATOR_OUTER_RADIUS = 0.25;

/** Neutral sky-cyan hex color for the gameplay predicted landing indicator. */
export const LANDING_INDICATOR_COLOR = 0x38bdf8;

/** Opacity of the outer ring of the gameplay predicted landing indicator (dimensionless). */
export const LANDING_INDICATOR_RING_OPACITY = 0.9;

/** Opacity of the inner fill disc of the gameplay predicted landing indicator (dimensionless). */
export const LANDING_INDICATOR_FILL_OPACITY = 0.18;

// ---------------------------------------------------------------------------
// Phase 8: Rear-facing chase camera, stamina & sprint (GAME_SPEC §15.11–§15.13)
// ---------------------------------------------------------------------------

/** Default gameplay camera mode for PvE and Online matches, per GAME_SPEC §15.12. */
export const DEFAULT_CAMERA_MODE: CameraMode = 'chase';

/** Chase camera distance behind the tracked player along `-facing` (m), per GAME_SPEC §15.12. */
export const CHASE_CAM_BACK_M = 4.2;

/** Chase camera height above the court floor `y = 0` (m), per GAME_SPEC §15.12. */
export const CHASE_CAM_HEIGHT_M = 2.6;

/** Chase camera lateral offset toward the player's right shoulder (m), per GAME_SPEC §15.12. */
export const CHASE_CAM_SHOULDER_M = 0.4;

/** Default downward pitch angle of the chase camera (deg), per GAME_SPEC §15.12. */
export const CHASE_CAM_PITCH_DEG = 12;

/** Vertical field of view for the chase camera (deg), per GAME_SPEC §15.12. */
export const CHASE_CAM_FOV_DEG = 60;

/** Shuttle height threshold above which the chase camera pulls back and tilts up (m), per GAME_SPEC §15.12. */
export const CHASE_CAM_HIGH_SHUTTLE_Y = 6.0;

/** Additional backward distance when the shuttle exceeds `CHASE_CAM_HIGH_SHUTTLE_Y` (m), per GAME_SPEC §15.12. */
export const CHASE_CAM_HIGH_EXTRA_BACK_M = 1.5;

/** Maximum yaw turn offset induced by `Q` / `E` keys in chase view (deg), per GAME_SPEC §15.12. */
export const CHASE_CAM_YAW_OFFSET_DEG = 30;

/** Duration of smash camera shake in chase mode (s), per GAME_SPEC §15.12. */
export const CHASE_CAM_SHAKE_S = 0.08;

/** Reference horizontal distance used to place chase camera `lookAt` from pitch and yaw (m). */
export const CHASE_CAM_LOOK_DIST_M = 10.0;

/** Base upward pitch shift applied when `shuttleY > CHASE_CAM_HIGH_SHUTTLE_Y` (deg). */
export const CHASE_CAM_HIGH_PITCH_BASE_LIFT_DEG = 10.0;

/** Additional upward pitch per meter above `CHASE_CAM_HIGH_SHUTTLE_Y` (deg/m). */
export const CHASE_CAM_HIGH_PITCH_PER_M_DEG = 2.5;

/** Maximum upward pitch angle of the chase camera on high clears (deg). */
export const CHASE_CAM_HIGH_MAX_PITCH_DEG = 18.0;

/** Exponential damping rate for chase camera position and look-at smoothing (1/s). */
export const CHASE_CAM_DAMPING_RATE = 6.5;

/** Exponential damping rate for chase camera `Q`/`E` yaw smoothing (1/s). */
export const CHASE_CAM_YAW_DAMPING_RATE = 10.0;

/** Maximum horizontal speed multiplier when holding `Shift` sprint (dimensionless), per GAME_SPEC §15.13. */
export const SPRINT_SPEED_MULT = 1.2;

/** Maximum normalized player stamina (dimensionless), per GAME_SPEC §15.13. */
export const STAMINA_MAX = 1.0;

/** Stamina drain rate while actively sprinting on the ground (1/s), per GAME_SPEC §15.13. */
export const SPRINT_DRAIN_PER_S = 0.25;

/** Stamina recovery rate while not actively sprinting (1/s), per GAME_SPEC §15.13. */
export const STAMINA_REGEN_PER_S = 0.15;

/** Minimum stamina required to unlock sprinting again after hitting zero (dimensionless), per GAME_SPEC §15.13. */
export const STAMINA_SPRINT_RESUME = 0.2;

/** Dimensionless epsilon for normalized stamina zero and threshold comparisons (dimensionless). */
export const STAMINA_EPSILON = 1e-9;

/** Minimum 2D horizontal distance threshold before normalizing AI steering/sprint vectors (m). */
export const AI_DISTANCE_EPSILON_M = 1e-9;

/** Margin subtracted from remaining intercept time before the bot drops sprint (s) to avoid flicker. */
export const AI_SPRINT_STOP_MARGIN_S = 0.05;

/** Maximum shuttle height (m) for triggering the underhand `lunge` animation. */
export const ANIM_LUNGE_MAX_SHUTTLE_Y_M = SWING_MID_MIN_HEIGHT;

/** Minimum horizontal player-to-shuttle distance (m) for choosing `lunge` over `swing_underhand`. */
export const ANIM_LUNGE_MIN_DIST_M = 0.75;

/** Maximum stride playback speed ratio applied to running animations during sprint (dimensionless). */
export const ANIM_RUN_SPEED_RATIO_MAX = 1.25;

/** Lower bound of the run-clip playback speed ratio (dimensionless): slow jogging never plays slower than this. */
export const ANIM_RUN_SPEED_RATIO_MIN = 0.35;

/**
 * Max distance (m) between the racket head (FK) and the serve contact point for the `serve` clip.
 * GAME_SPEC §5.2 gives no hitbox radius for `serve` (auto-contact), so this is a test/animation tolerance (D-070).
 */
export const ANIM_SERVE_REACH_M = 0.35;

// ---------------------------------------------------------------------------
// Phase 9: Plush characters Minh and Lan, toon materials, ear & celebrate animations
// ---------------------------------------------------------------------------

/** Reference character height (m) matching the baseline overhead hitbox `HITBOX_OVERHEAD.offsetY`, per D-059. */
export const CHARACTER_REF_HEIGHT_M = 1.75;

/** LocalStorage key used to persist selected character and jersey color choices. */
export const CHARACTER_STORAGE_KEY = 'badminton3d.characters.v1';

/** Maximum triangle count allowed per plush character model (including racket), per GAME_SPEC §15.23. */
export const CHARACTER_MAX_TRIANGLES = 12000;

/** Maximum visible mesh count allowed per plush character model (including racket), per GAME_SPEC §15.23. */
export const CHARACTER_MAX_MESHES = 20;

/** Maximum draw calls allowed for the entire match scene, per GAME_SPEC §14 and §15.23. */
export const SCENE_MAX_DRAW_CALLS = 80;

/** Maximum triangle count allowed for the entire match scene, per GAME_SPEC §14 and §15.23. */
export const SCENE_MAX_TRIANGLES = 150000;

/** Cycle period of the idle ear wiggle animation (s). */
export const ANIM_EAR_WIGGLE_CYCLE_S = 1.4;

/** Cycle period of Lan's `celebrate_ears` animation (s). */
export const ANIM_EAR_CELEBRATE_CYCLE_S = 0.5;

/** Exponential damping rate for ear animation state transitions (1/s). */
export const ANIM_EAR_TRANSITION_RATE = 12.0;

/** Cycle period of Minh's `celebrate_belly` patting animation (s). */
export const ANIM_BELLY_PAT_CYCLE_S = 0.55;

/** Chibi rig hip height above floor for Minh (m). */
export const RIG_MINH_HIP_HEIGHT_M = 0.52;

/** Chibi rig torso length from hip to neck base for Minh (m). */
export const RIG_MINH_TORSO_LENGTH_M = 0.48;

/** Vertical offset from pelvis pivot to shoulder joints for Minh (m). */
export const RIG_MINH_SHOULDER_OFFSET_Y_M = 0.44;

/** Lateral Z offset from torso centerline to shoulder joints for Minh (m). */
export const RIG_MINH_SHOULDER_OFFSET_Z_M = 0.24;

/** Lateral Z offset from pelvis centerline to hip joints for Minh (m). */
export const RIG_MINH_HIP_OFFSET_Z_M = 0.11;

/** Upper arm length from shoulder to elbow for Minh (m). */
export const RIG_MINH_UPPER_ARM_M = 0.22;

/** Forearm length from elbow to wrist for Minh (m). */
export const RIG_MINH_FOREARM_M = 0.2;

/** Thigh length from hip to knee for Minh (m). */
export const RIG_MINH_THIGH_M = 0.21;

/** Shin length from knee to ankle for Minh (m). */
export const RIG_MINH_SHIN_M = 0.21;

/** Chibi rig hip height above floor for Lan (m). */
export const RIG_LAN_HIP_HEIGHT_M = 0.48;

/** Chibi rig torso length from hip to neck base for Lan (m). */
export const RIG_LAN_TORSO_LENGTH_M = 0.44;

/** Vertical offset from pelvis pivot to shoulder joints for Lan (m). */
export const RIG_LAN_SHOULDER_OFFSET_Y_M = 0.4;

/** Lateral Z offset from torso centerline to shoulder joints for Lan (m). */
export const RIG_LAN_SHOULDER_OFFSET_Z_M = 0.2;

/** Lateral Z offset from pelvis centerline to hip joints for Lan (m). */
export const RIG_LAN_HIP_OFFSET_Z_M = 0.095;

/** Upper arm length from shoulder to elbow for Lan (m). */
export const RIG_LAN_UPPER_ARM_M = 0.2;

/** Forearm length from elbow to wrist for Lan (m). */
export const RIG_LAN_FOREARM_M = 0.19;

/** Thigh length from hip to knee for Lan (m). */
export const RIG_LAN_THIGH_M = 0.19;

/** Shin length from knee to ankle for Lan (m). */
export const RIG_LAN_SHIN_M = 0.19;

// ---------------------------------------------------------------------------
// Phase 10: Stats, equipment, stamina regen & shuttle types (GAME_SPEC §15.15–§15.18)
// ---------------------------------------------------------------------------

/** Minimum clamped integer character/player stat score (points), per GAME_SPEC §15.15. */
export const STAT_MIN = 1;

/** Maximum clamped integer character/player stat score (points), per GAME_SPEC §15.15. */
export const STAT_MAX = 10;

/** Neutral reference stat score matching Phase 0–8 baseline constants (points), per D-060. */
export const STAT_REF = 6;

/** Relative SMASH/DRIVE speed delta per power stat point above/below `STAT_REF` (1/point), per GAME_SPEC §15.15. */
export const STAT_POWER_PER_POINT = 0.04;

/** Relative movement speed/accel/decel delta per speed stat point above/below `STAT_REF` (1/point), per GAME_SPEC §15.15. */
export const STAT_SPEED_PER_POINT = 0.05;

/** Relative jump velocity delta per jump stat point above/below `STAT_REF` (1/point), per GAME_SPEC §15.15. */
export const STAT_JUMP_PER_POINT = 0.04;

/** Relative timing sigma reduction per control stat point above/below `STAT_REF` (1/point), per GAME_SPEC §15.15. */
export const STAT_CONTROL_PER_POINT = 0.08;

/** Minimum allowed timing sigma multiplier at high control (dimensionless), per GAME_SPEC §15.15. */
export const STAT_CONTROL_MIN_SIGMA_MULT = 0.4;

/** Extra swing wind-up duration added per negative swing-speed point (s/point), per GAME_SPEC §15.15. */
export const STAT_SWING_WINDUP_PENALTY_S = 0.01;

/** Default required racket id for both characters, per GAME_SPEC §15.16. */
export const DEFAULT_RACKET_ID: RacketId = 'light_breeze';

/** Control stat bonus granted by Vợt Gió Nhẹ (points), per GAME_SPEC §15.16. */
export const EQUIP_WIND_RACKET_CONTROL = 1;

/** Power stat bonus granted by Vợt Sấm Sét (points), per GAME_SPEC §15.16. */
export const EQUIP_THUNDER_RACKET_POWER = 2;

/** Swing speed delta applied by Vợt Sấm Sét (points), per GAME_SPEC §15.16. */
export const EQUIP_THUNDER_RACKET_SWING_SPEED = -1;

/** Hitbox reach bonus granted by Vợt Lông Vũ (dimensionless, +15%), per GAME_SPEC §15.16. */
export const EQUIP_FEATHER_RACKET_REACH_BONUS = 0.15;

/** Power stat delta applied by Vợt Lông Vũ (points), per GAME_SPEC §15.16. */
export const EQUIP_FEATHER_RACKET_POWER = -1;

/** Speed stat bonus granted by Giày Tốc Độ (points), per GAME_SPEC §15.16. */
export const EQUIP_SPEED_SHOES_SPEED = 1;

/** Jump stat bonus granted by Giày Bật Cao (points), per GAME_SPEC §15.16. */
export const EQUIP_JUMP_SHOES_JUMP = 1;

/** Stamina regeneration bonus granted by Băng Đầu Bền Bỉ (dimensionless, +20%), per GAME_SPEC §15.16. */
export const EQUIP_ENDURANCE_BAND_REGEN_BONUS = 0.2;

/** Default racket head width/height visual scale factor (dimensionless), per GAME_SPEC §15.16. */
export const EQUIP_RACKET_DEFAULT_HEAD_SCALE = 1.0;

/** Visual head width/height scale factor for Vợt Lông Vũ (+12% head silhouette matching +15% hitbox, dimensionless). */
export const EQUIP_FEATHER_RACKET_HEAD_SCALE = 1.12;

/** Visual sole height scale factor for Giày Tốc Độ (sleek low-profile sole, dimensionless). */
export const EQUIP_SPEED_SHOES_SOLE_HEIGHT_SCALE = 0.75;

/** Visual sole height scale factor for Giày Bật Cao (elevated spring sole, dimensionless). */
export const EQUIP_JUMP_SHOES_SOLE_HEIGHT_SCALE = 1.45;

/** Terminal velocity of standard Cầu Lông Vũ (m/s), per GAME_SPEC §15.18. */
export const SHUTTLE_VT_FEATHER = SHUTTLE_TERMINAL_VELOCITY;

/** Terminal velocity multiplier for Cầu Nhựa Vàng (-10%, dimensionless), per GAME_SPEC §15.18. */
export const SHUTTLE_PLASTIC_VT_MULT = 0.9;

/** Terminal velocity of Cầu Nhựa Vàng (6.12 m/s), per GAME_SPEC §15.18. */
export const SHUTTLE_VT_PLASTIC = SHUTTLE_TERMINAL_VELOCITY * SHUTTLE_PLASTIC_VT_MULT;

/** Default shuttle type across all modes, per GAME_SPEC §15.18. */
export const DEFAULT_SHUTTLE_TYPE: ShuttleType = 'feather';

/** Skirt tint hex color of standard Cầu Lông Vũ when textured (hex). */
export const SHUTTLE_FEATHER_SKIRT_COLOR = 0xffffff;

/** Skirt emissive tint hex color of standard Cầu Lông Vũ (hex). */
export const SHUTTLE_FEATHER_SKIRT_EMISSIVE_COLOR = 0xf8fafc;

/** Skirt emissive intensity of standard Cầu Lông Vũ (dimensionless). */
export const SHUTTLE_FEATHER_SKIRT_EMISSIVE_INTENSITY = 0.22;

/** Skirt fallback opacity of standard Cầu Lông Vũ when canvas texture is unavailable (dimensionless). */
export const SHUTTLE_FEATHER_SKIRT_FALLBACK_OPACITY = 0.85;

/** Skirt color of Cầu Nhựa Vàng (hex), per GAME_SPEC §15.18 & PDF p.4. */
export const SHUTTLE_PLASTIC_SKIRT_COLOR = 0xfacc15;

/** Collar band color of Cầu Nhựa Vàng (hex). */
export const SHUTTLE_PLASTIC_BAND_COLOR = 0xca8a04;

/** Skirt emissive intensity of Cầu Nhựa Vàng (dimensionless). */
export const SHUTTLE_PLASTIC_SKIRT_EMISSIVE_INTENSITY = 0.14;

/** Skirt opacity of Cầu Nhựa Vàng (dimensionless). */
export const SHUTTLE_PLASTIC_SKIRT_OPACITY = 0.94;

/** LocalStorage key used to persist pre-match equipment selections. */
export const EQUIPMENT_STORAGE_KEY = 'badminton3d.equipment.v1';

// ---------------------------------------------------------------------------
// Phase 11: Fun mode, gift boxes, in-match items & visuals (GAME_SPEC §15.17, §15.20)
// ---------------------------------------------------------------------------

/** LocalStorage key used to persist selected ruleset (`competitive` | `fun`). */
export const RULESET_STORAGE_KEY = 'badminton3d.ruleset.v1';

/** Deterministic RNG seed XOR mask dedicated to gift box spawning (isolated from rally/bot RNGs). */
export const GIFT_RNG_SEED_XOR = 0x6f74b925;

/** Probability that a rally in Fun mode spawns a gift box (0..1), per GAME_SPEC §15.17. */
export const GIFT_SPAWN_CHANCE = 0.4;

/** Minimum delay after serve before spawning a Fun-mode gift box (s), per GAME_SPEC §15.17. */
export const GIFT_SPAWN_DELAY_MIN_S = 1.0;

/** Maximum delay after serve before spawning a Fun-mode gift box (s), per GAME_SPEC §15.17. */
export const GIFT_SPAWN_DELAY_MAX_S = 3.0;

/** Duration a spawned gift box spends falling to the floor (s), per GAME_SPEC §15.17. */
export const GIFT_FALL_S = 1.0;

/** Initial drop height above floor when a gift box spawns (m). */
export const GIFT_DROP_HEIGHT_M = 4.5;

/** Minimum X distance from the net (`x = 0`) where a gift box may land (m), per GAME_SPEC §15.17. */
export const GIFT_NET_MARGIN_M = 1.0;

/** Minimum distance inside singles boundary lines where a gift box may land (m), per GAME_SPEC §15.17. */
export const GIFT_LINE_MARGIN_M = 0.3;

/** Maximum 2D horizontal distance between player center and grounded gift box to pick up (m), per GAME_SPEC §15.17. */
export const GIFT_PICKUP_RADIUS_M = 0.6;

/** Grounded lifetime of an uncollected gift box before expiring (s), per GAME_SPEC §15.17. */
export const GIFT_LIFETIME_S = 8.0;

/** Extra SMASH launch speed multiplier granted by Cầu Lửa (dimensionless, +20%), per GAME_SPEC §15.17. */
export const ITEM_FIREBALL_SPEED_MULT = 1.2;

/** Shuttle physics time scale during Đồng Hồ Chậm (dimensionless), per GAME_SPEC §15.17 and D-062. */
export const ITEM_SLOWMO_TIME_SCALE = 0.6;

/** Active duration of Đồng Hồ Chậm in game time (s; 240 ticks at 120 Hz), per GAME_SPEC §15.17. */
export const ITEM_SLOWMO_DURATION_S = 2.0;

/** X distance onto opponent half where Khiên Lưới places a net-hitting shuttle (m), per GAME_SPEC §15.17. */
export const ITEM_NET_SHIELD_OUT_X_M = 0.02;

/** Fraction of incoming |vx| preserved when Khiên Lưới sends the shuttle over the net (dimensionless), per GAME_SPEC §15.17. */
export const ITEM_NET_SHIELD_VX_RATIO = 0.15;

/** Minimum horizontal |vx| guaranteed after Khiên Lưới deflection (m/s), per GAME_SPEC §15.17. */
export const ITEM_NET_SHIELD_MIN_VX_MS = 0.5;

/** Vertical downward velocity multiplier after Khiên Lưới deflection (dimensionless), per GAME_SPEC §15.17. */
export const ITEM_NET_SHIELD_VY_DAMP = 0.5;

/** Lateral Z velocity multiplier after Khiên Lưới deflection (dimensionless), per GAME_SPEC §15.17. */
export const ITEM_NET_SHIELD_VZ_DAMP = 0.3;

/** Hitbox radius and lateral half-length multiplier granted by Nam Châm Vợt (dimensionless, +25%), per GAME_SPEC §15.17. */
export const ITEM_MAGNET_HITBOX_MULT = 1.25;

/** Active duration of Nam Châm Vợt in game time (s; 960 ticks at 120 Hz), per GAME_SPEC §15.17. */
export const ITEM_MAGNET_DURATION_S = 8.0;

/** Safety time buffer required by AI before deciding to chase a gift box (s). */
export const AI_GIFT_PICKUP_BUFFER_S = 0.25;

/** Relative audio gain for gift-box spawn SFX (dimensionless), per GAME_SPEC §15.20. */
export const AUDIO_ITEM_SPAWN_GAIN = 0.6;

/** Relative audio gain for item pickup SFX (dimensionless), per GAME_SPEC §15.20. */
export const AUDIO_ITEM_PICKUP_GAIN = 0.7;

/** Relative audio gain for item activation/use SFX (dimensionless), per GAME_SPEC §15.20. */
export const AUDIO_ITEM_USE_GAIN = 0.75;

/** Edge size of the 3D gift box cube (m). */
export const GIFT_BOX_SIZE_M = 0.42;

/** Vertical bobbing amplitude of a grounded gift box (m). */
export const GIFT_BOX_BOB_AMP_M = 0.05;

/** Angular spin speed of the 3D gift box around Y (rad/s). */
export const GIFT_BOX_SPIN_RAD_S = 1.8;

/** Remaining TTL threshold below which the grounded gift box blinks (s). */
export const GIFT_BOX_EXPIRE_BLINK_S = 2.0;

/** Base body color of the 3D gift box (hex). */
export const GIFT_BOX_BASE_COLOR = 0xfef3c7;

/** Ribbon accent color of the 3D gift box (hex). */
export const GIFT_BOX_RIBBON_COLOR = 0xf59e0b;

/** Accent hex color for Cầu Lửa item & visuals. */
export const ITEM_COLOR_FIREBALL = 0xf97316;

/** Accent hex color for Đồng Hồ Chậm item & visuals. */
export const ITEM_COLOR_SLOWMO = 0x06b6d4;

/** Accent hex color for Khiên Lưới item & visuals. */
export const ITEM_COLOR_NET_SHIELD = 0x10b981;

/** Accent hex color for Nam Châm Vợt item & visuals. */
export const ITEM_COLOR_MAGNET = 0xa855f7;

/** Trail head color while a Fireball smash is in flight (hex). */
export const TRAIL_FIREBALL_HEAD_COLOR_HEX = 0xfffbeb;

/** Trail mid color while a Fireball smash is in flight (hex). */
export const TRAIL_FIREBALL_MID_COLOR_HEX = 0xf97316;

/** Torus radius of the Nam Châm Vợt aura ring around the racket head (m). */
export const ITEM_MAGNET_RING_RADIUS_M = 0.24;

/** Tube radius of the Nam Châm Vợt aura ring (m). */
export const ITEM_MAGNET_RING_TUBE_M = 0.018;

/** Opacity of the Nam Châm Vợt aura ring (dimensionless). */
export const ITEM_MAGNET_RING_OPACITY = 0.78;

/** Opacity of the translucent Khiên Lưới veil across the net (dimensionless). */
export const ITEM_NET_SHIELD_VEIL_OPACITY = 0.28;

/** X offset from the net plane `x = 0` for single-sided Khiên Lưới veil placement (m). */
export const ITEM_NET_SHIELD_VEIL_OFFSET_X_M = 0.03;

// ---------------------------------------------------------------------------
// Phase 12: PvP online networking, validation, rooms & sync (GAME_SPEC §9, §15.22)
// ---------------------------------------------------------------------------

/** Server simulation loop frequency (Hz), per GAME_SPEC §9.1. */
export const NET_SERVER_TICK_HZ = 60;

/** Number of 120 Hz physics sub-steps executed per server loop tick (count). */
export const NET_SERVER_SUBSTEPS = PHYSICS_HZ / NET_SERVER_TICK_HZ;

/** Server simulation loop interval (ms). */
export const NET_SERVER_STEP_MS = 1000 / NET_SERVER_TICK_HZ;

/** Authoritative snapshot broadcast rate from server to clients (Hz), per GAME_SPEC §9.2. */
export const NET_SNAPSHOT_HZ = 30;

/** Simulation ticks between consecutive authoritative `snap` broadcasts (ticks). */
export const NET_SNAPSHOT_INTERVAL_TICKS = PHYSICS_HZ / NET_SNAPSHOT_HZ;

/** Client input transmission frequency (Hz), per GAME_SPEC §9.2. */
export const NET_CLIENT_INPUT_SEND_HZ = 60;

/** Number of 120 Hz simulation ticks represented by one client input packet (ticks). */
export const NET_CLIENT_INPUT_SUBSTEPS = PHYSICS_HZ / NET_CLIENT_INPUT_SEND_HZ;

/** Interval between client `ping` messages (ms), per GAME_SPEC §9.2. */
export const NET_PING_INTERVAL_MS = 2000;

/** Ping threshold above which the HUD displays a yellow warning (ms), per GAME_SPEC §9.4. */
export const NET_HIGH_PING_WARN_MS = 200;

/** Maximum allowed incoming client message payload size (bytes), per GAME_SPEC §9.2. */
export const NET_MAX_MESSAGE_BYTES = 256;

/** Maximum accepted `input` packets per client within a 1-second window (count/s), per GAME_SPEC §9.2. */
export const NET_MAX_INPUTS_PER_SEC = 120;

/** Sliding window duration for per-client input rate limiting (ms). */
export const NET_RATE_WINDOW_MS = 1000;

/** Maximum buffered unacknowledged inputs retained for client-side reconciliation (count). */
export const NET_MAX_PENDING_INPUTS = 256;

/** Allowed 32-character room code alphabet excluding ambiguous 0/O/1/I, per GAME_SPEC §9.4. */
export const NET_ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Length of generated private room codes (chars), per GAME_SPEC §9.4. */
export const NET_ROOM_CODE_LENGTH = 5;

/** Maximum concurrent players per online MatchRoom (count), per GAME_SPEC §9.1. */
export const NET_ROOM_MAX_CLIENTS = 2;

/** Reconnection grace period before forfeit when a player drops mid-match (s), per GAME_SPEC §9.4. */
export const NET_RECONNECT_TIMEOUT_S = 20;

/** Default WebSocket/HTTP port for the Colyseus game server (port). */
export const NET_DEFAULT_SERVER_PORT = 2567;

/** LocalStorage key storing per-tab reconnection tokens for 20 s tab-reopen recovery. */
export const NET_RECONNECT_STORAGE_KEY = 'badminton3d.online.reconnect.v1';

/** Maximum allowed per-client online network bandwidth budget (bytes/s), per GAME_SPEC §15.22. */
export const NET_BANDWIDTH_BUDGET_BYTES_PER_S = 15000;

/** Opponent interpolation render delay behind latest received snapshot clock (ms), per GAME_SPEC §9.3. */
export const NET_INTERP_DELAY_MS = 100;

/** Maximum opponent extrapolation window when snapshots stop arriving (ms), per GAME_SPEC §9.3. */
export const NET_MAX_EXTRAP_MS = 250;

/** Maximum retained opponent snapshots in the interpolation buffer (count). */
export const NET_INTERP_BUFFER_SIZE = 32;

/** Local player prediction discrepancy below which error is smoothed instead of snapped (m), per GAME_SPEC §9.3. */
export const NET_RECONCILE_SMOOTH_MAX_M = 0.3;

/** Visual smoothing window for small local reconciliation discrepancies (s), per GAME_SPEC §9.3. */
export const NET_RECONCILE_SMOOTH_DURATION_S = 0.1;

/** Minimum shuttle discrepancy threshold before applying smooth correction (m), per GAME_SPEC §9.3. */
export const NET_SHUTTLE_CORRECTION_MIN_M = 0.05;

/** Shuttle discrepancy above which client snaps directly to server position (m), per GAME_SPEC §9.3. */
export const NET_SHUTTLE_SNAP_M = 1.0;

/** Visual smoothing window for shuttle discrepancies in [0.05, 1.0] m (s), per GAME_SPEC §9.3. */
export const NET_SHUTTLE_SMOOTH_DURATION_S = 0.1;

/** Maximum forward ticks when fast-forwarding shuttle flight on `ev.hit` (ticks). */
export const NET_SHUTTLE_MAX_FASTFORWARD_TICKS = 60;
