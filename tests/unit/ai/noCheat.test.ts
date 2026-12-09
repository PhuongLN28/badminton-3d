import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createBotController } from '@shared/ai/bot';
import type { BotObservation } from '@shared/ai/types';
import { DEFAULT_RNG_SEED, DT } from '@shared/config';
import type { InputFrame, MatchPhase, PlayerIndex } from '@shared/types';

const FORBIDDEN_IMPORTS = ['../player', '../match', '@shared/player', '@shared/match'] as const;

/**
 * Fields of a `hit` event that a human opponent cannot see (launch velocity, aimed depth, solver adjustment): the
 * bot may only react to the shuttle position and velocity it observes.
 */
const HIDDEN_HIT_FIELDS = ['v0', 'targetDepth', 'adjusted'] as const;

const HIDDEN_FIELD_NAMES = HIDDEN_HIT_FIELDS.join('|');
const PROPERTY_READ = new RegExp(`\\??\\.(?:${HIDDEN_FIELD_NAMES})\\b`);
const DESTRUCTURED_READ = new RegExp(`\\{[^{}]*\\b(?:${HIDDEN_FIELD_NAMES})\\b[^{}]*\\}\\s*=`);
const INDEXED_READ = new RegExp(`\\[\\s*['"\`](?:${HIDDEN_FIELD_NAMES})['"\`]\\s*\\]`);

/** Source without block and line comments, so prose that names a field does not count as a read. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

const FORBIDDEN_SYMBOLS = [
  'stepPlayer',
  'stepRally',
  'stepMatch',
  'applyHit',
  'endRally',
  'createMatchSim',
  'setRallyPlayerX',
  'MatchState',
  'RallyState',
] as const;

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    Object.freeze(value);
    for (const key of Object.keys(value) as Array<keyof T>) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

function makeFrozenObs(
  phase: MatchPhase,
  player: PlayerIndex,
  tick: number,
  events: BotObservation['events'] = [],
): BotObservation {
  const selfFacing = player === 0 ? 1 : -1;
  const oppFacing = player === 0 ? -1 : 1;
  return deepFreeze({
    tick,
    stepDtS: DT,
    phase,
    server: 0,
    self: {
      x: -selfFacing * 3.4,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: selfFacing,
      grounded: true,
      swingState: 'READY',
      stamina: 1,
    },
    opponent: {
      x: -oppFacing * 3.0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: oppFacing,
      grounded: true,
      swingState: 'READY',
      stamina: 1,
    },
    shuttle: {
      x: -4.0,
      y: 2.6,
      z: 0,
      vx: 25.0,
      vy: 20.0,
      vz: 0,
      state: 'flying',
    },
    score: {
      points: [2, 3],
      games: [0, 0],
    },
    events,
  });
}

function assertValidInputFrame(frame: Readonly<InputFrame>): void {
  expect(Number.isFinite(frame.moveX)).toBe(true);
  expect(frame.moveX).toBeGreaterThanOrEqual(-1);
  expect(frame.moveX).toBeLessThanOrEqual(1);
  expect(Number.isFinite(frame.moveZ)).toBe(true);
  expect(frame.moveZ).toBeGreaterThanOrEqual(-1);
  expect(frame.moveZ).toBeLessThanOrEqual(1);
  expect(Math.hypot(frame.moveX, frame.moveZ)).toBeLessThanOrEqual(1 + 1e-12);
  expect(typeof frame.jump).toBe('boolean');
  expect([null, 'high', 'soft']).toContain(frame.swing);
  expect([-1, 0, 1]).toContain(frame.aim);
  expect([-1, 0, 1]).toContain(frame.aimSide);
  expect(typeof frame.sprint).toBe('boolean');
}

describe('AI Anti-Cheat & Architectural Isolation (P5-U08)', () => {
  it('P5-U08 (runtime): bot.update(obs) chỉ trả về InputFrame hợp lệ và không làm đột biến BotObservation đã deep-freeze', () => {
    const bot = createBotController(1, 'hard', DEFAULT_RNG_SEED);

    const obsList: BotObservation[] = [
      makeFrozenObs('MENU', 1, 0),
      makeFrozenObs('AWAIT_SERVE', 1, 10),
      makeFrozenObs('RALLY', 1, 20, [
        {
          type: 'hit',
          tick: 19,
          hitter: 0,
          shot: 'CLEAR',
          swing: 'overhead',
          timing: 'PERFECT',
          contact: { x: -4.0, y: 2.6, z: 0 },
          v0: { x: 25.0, y: 20.0, z: 0 },
          speedKmh: 115.2,
          targetDepth: 6.0,
          adjusted: false,
          timingOffsetS: 0,
        },
      ]),
      ...Array.from({ length: 25 }, (_, i) => makeFrozenObs('RALLY', 1, 21 + i)),
      makeFrozenObs('POINT_END', 1, 60),
    ];

    for (const obs of obsList) {
      const before = JSON.stringify(obs);
      const input = bot.update(obs);
      assertValidInputFrame(input);
      expect(JSON.stringify(obs)).toBe(before);
    }

    const plan = bot.getDebugPlan();
    expect(plan.difficulty).toBe('hard');
  });

  it('P5-U08 (static): mọi file .ts trong src/shared/ai/ không import player/match và không chứa symbol ghi state', () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const aiDir = path.resolve(currentDir, '../../../src/shared/ai');
    expect(fs.existsSync(aiDir)).toBe(true);

    const files = fs
      .readdirSync(aiDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => path.join(aiDir, entry.name));

    expect(files.length).toBeGreaterThanOrEqual(4);

    const violations: string[] = [];
    for (const filePath of files) {
      const content = fs.readFileSync(filePath, 'utf8');
      const rel = path.relative(aiDir, filePath);
      for (const imp of FORBIDDEN_IMPORTS) {
        if (content.includes(imp)) {
          violations.push(`${rel} contains forbidden import path "${imp}"`);
        }
      }
      for (const sym of FORBIDDEN_SYMBOLS) {
        const regex = new RegExp(`\\b${sym}\\b`);
        if (regex.test(content)) {
          violations.push(`${rel} contains forbidden symbol "${sym}"`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('P5-U08 (static): src/shared/ai không đọc các trường hit mà người chơi không thấy (v0, targetDepth, adjusted)', () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const aiDir = path.resolve(currentDir, '../../../src/shared/ai');
    const files = fs
      .readdirSync(aiDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => path.join(aiDir, entry.name));
    expect(files.length).toBeGreaterThanOrEqual(4);

    const violations: string[] = [];
    for (const filePath of files) {
      const code = stripComments(fs.readFileSync(filePath, 'utf8'));
      const rel = path.relative(aiDir, filePath);
      for (const [label, regex] of [
        ['property read', PROPERTY_READ],
        ['destructuring', DESTRUCTURED_READ],
        ['indexed access', INDEXED_READ],
      ] as const) {
        const found = regex.exec(code);
        if (found !== null) {
          violations.push(`${rel}: hidden hit field via ${label}: "${found[0]}"`);
        }
      }
    }
    expect(violations).toEqual([]);

    // Self-check of the scanner: it flags a read of each hidden field and ignores comments.
    for (const field of HIDDEN_HIT_FIELDS) {
      expect(PROPERTY_READ.test(stripComments(`const x = ev.${field};`)), field).toBe(true);
      expect(PROPERTY_READ.test(stripComments(`const x = ev?.${field};`)), field).toBe(true);
      expect(PROPERTY_READ.test(stripComments(`// ev.${field}\n/* ev.${field} */`)), field).toBe(false);
    }
    expect(DESTRUCTURED_READ.test('const { v0, shot } = ev;')).toBe(true);
    expect(INDEXED_READ.test("ev['targetDepth']")).toBe(true);
  });
});
