import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type {
  DifficultyPreset,
  RallyEndReason,
  ShotType,
  SwingKind,
  SwingPhase,
} from '@shared/types';
import { VI } from '../../../src/client/ui/i18n/vi';

function collectUiFiles(dirPath: string): string[] {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectUiFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && entry.name !== 'vi.ts') {
      results.push(fullPath);
    }
  }
  return results;
}

function resolvePath(root: unknown, parts: readonly string[]): unknown {
  let curr: unknown = root;
  for (const part of parts) {
    if (curr === null || typeof curr !== 'object' || !(part in curr)) {
      return undefined;
    }
    curr = (curr as Record<string, unknown>)[part];
  }
  return curr;
}

function collectLeafStrings(node: unknown, prefix: string, out: Array<{ key: string; value: unknown }>): void {
  if (typeof node === 'string') {
    out.push({ key: prefix, value: node });
    return;
  }
  if (node !== null && typeof node === 'object') {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      collectLeafStrings(v, `${prefix}.${k}`, out);
    }
    return;
  }
  out.push({ key: prefix, value: node });
}

describe('Từ điển tiếng Việt (vi.ts)', () => {
  it('P6-U07 i18n: mọi key dùng trong UI đều có trong vi.ts và không rỗng', () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const uiDir = path.resolve(currentDir, '../../../src/client/ui');
    const files = collectUiFiles(uiDir);
    expect(files.length).toBeGreaterThanOrEqual(8);

    const keyPattern = /\bVI((?:\.[A-Za-z_][A-Za-z0-9_]*)+)/g;
    const usedPaths = new Set<string>();

    for (const filePath of files) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const match of content.matchAll(keyPattern)) {
        const pathStr = match[1]?.slice(1);
        if (pathStr) {
          usedPaths.add(pathStr);
        }
      }
    }

    expect(usedPaths.size).toBeGreaterThan(20);
    const missing: string[] = [];
    for (const keyPath of usedPaths) {
      const resolved = resolvePath(VI, keyPath.split('.'));
      if (resolved === undefined) {
        missing.push(keyPath);
      } else if (typeof resolved === 'string' && resolved.trim().length === 0) {
        missing.push(`${keyPath} (empty string)`);
      }
    }
    expect(missing).toEqual([]);

    // Kiểm tra mọi chuỗi lá trong VI đều không rỗng
    const leaves: Array<{ key: string; value: unknown }> = [];
    collectLeafStrings(VI, 'VI', leaves);
    for (const leaf of leaves) {
      expect(typeof leaf.value, leaf.key).toBe('string');
      expect((leaf.value as string).trim().length, leaf.key).toBeGreaterThan(0);
    }

    // Kiểm tra đủ key theo enum
    const shots: ShotType[] = [
      'CLEAR',
      'LIFT',
      'SMASH',
      'DRIVE',
      'DROP',
      'BLOCK',
      'NET_SHOT',
      'HIGH_SERVE',
      'LOW_SERVE',
    ];
    for (const shot of shots) {
      expect(VI.shotPopup.names[shot]).toBeTruthy();
      expect(VI.guide.shots[shot]).toBeTruthy();
    }

    const reasons: RallyEndReason[] = [
      'IN',
      'OUT',
      'NET',
      'SERVE_SHORT',
      'SERVE_FAULT',
      'SERVE_WRONG_COURT',
      'SERVE_TOO_HIGH',
      'DOUBLE_HIT',
      'REACH_OVER',
      'FORFEIT',
    ];
    for (const reason of reasons) {
      expect(VI.rallyReasons[reason]).toBeTruthy();
    }

    const swingPhases: SwingPhase[] = ['READY', 'WINDUP', 'ACTIVE', 'RECOVERY'];
    for (const sp of swingPhases) {
      expect(VI.debug.swingPhases[sp]).toBeTruthy();
    }

    const swingKinds: SwingKind[] = ['overhead', 'mid', 'underhand', 'serve'];
    for (const sk of swingKinds) {
      expect(VI.debug.swingKinds[sk]).toBeTruthy();
    }

    const diffs: DifficultyPreset[] = ['easy', 'normal', 'hard'];
    for (const diff of diffs) {
      expect(VI.debug.aiDifficulties[diff]).toBeTruthy();
    }
  });
});
