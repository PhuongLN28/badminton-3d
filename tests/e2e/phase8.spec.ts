import { expect, test, type Page } from '@playwright/test';
import { predictIntercepts, standXForCandidate } from '@shared/ai/predictor';
import {
  AI_JUMP_APEX_TIME_S,
  DT,
  SWING_PREDICT_LEAD_S,
} from '@shared/config';
import { phaseDurationTicks, serveWindupTicks } from '@shared/match/stateMachine';
import { drawFirstServer } from '@shared/rules/serve';
import type { BadmintonTestHooks, PlayerIndex, TestSnapshot } from '@shared/types';

declare global {
  interface Window {
    __BADMINTON__?: BadmintonTestHooks;
  }
}

const TICKS_TO_AWAIT_SERVE =
  phaseDurationTicks('MATCH_INTRO', DT) + phaseDurationTicks('SERVE_SETUP', DT);
const SERVE_WINDUP_TICKS = serveWindupTicks(DT);

interface ConsoleWatch {
  readonly consoleErrors: string[];
  readonly pageErrors: string[];
}

function watchConsole(page: Page): ConsoleWatch {
  const watch: ConsoleWatch = { consoleErrors: [], pageErrors: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      watch.consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    watch.pageErrors.push(err.message);
  });
  return watch;
}

function seedWithFirstServer(server: PlayerIndex): number {
  for (let seed = 1; seed < 1000; seed += 1) {
    if (drawFirstServer(seed) === server) {
      return seed;
    }
  }
  throw new Error(`no seed below 1000 draws server ${server}`);
}

function getState(page: Page): Promise<TestSnapshot> {
  return page.evaluate(() => window.__BADMINTON__!.getState());
}

async function measureCanvasDiversity(page: Page): Promise<{
  width: number;
  height: number;
  stdDev: number;
  colorBuckets: number;
}> {
  const pngBase64 = (await page.locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async (b64: string) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: 'image/png' });
    const bmp = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bmp, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

    let count = 0;
    let sum = 0;
    let sumSq = 0;
    const buckets = new Set<number>();
    for (let i = 0; i < data.length; i += 32) {
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sum += lum;
      sumSq += lum * lum;
      count += 1;
      buckets.add(((r >> 5) << 10) | ((g >> 5) << 5) | (b >> 5));
    }
    const mean = sum / count;
    const variance = Math.max(0, sumSq / count - mean * mean);
    return {
      width: bmp.width,
      height: bmp.height,
      stdDev: Math.sqrt(variance),
      colorBuckets: buckets.size,
    };
  }, pngBase64);
}

test.describe('Phase 8 — Camera sau lưng và điều khiển mới (e2e)', () => {
  test('P8-E01 PvE điều khiển chính: ↑ tăng x, → tăng z, Space nhảy, đánh nhảy + A tạo SMASH; 0 console.error', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');
    const seedP2Serve = seedWithFirstServer(1);

    await page.evaluate(
      ({ s, toAwait, windup }) => {
        const hooks = window.__BADMINTON__!;
        hooks.pause();
        hooks.setSeed(s);
        hooks.startMatch({ mode: 'pve', difficulty: 'easy', pointsToWin: 5, gamesToWin: 1, seed: s });
        hooks.step(toAwait);
        hooks.setInput(1, { swing: 'high' }, 1);
        hooks.step(windup + 1);
      },
      { s: seedP2Serve, toAwait: TICKS_TO_AWAIT_SERVE, windup: SERVE_WINDUP_TICKS },
    );

    const camMode = await page.evaluate(() => window.__BADMINTON__!.getCameraMode?.());
    expect(camMode).toBe('chase');

    const init = await getState(page);
    expect(init.phase).toBe('RALLY');
    const startX = init.players[0].x;
    const startZ = init.players[0].z;

    // ↑ 500 ms (60 ticks) -> x increases (toward net)
    await page.keyboard.down('ArrowUp');
    await page.evaluate(() => window.__BADMINTON__!.step(60));
    await page.keyboard.up('ArrowUp');
    const afterUp = await getState(page);
    expect(afterUp.players[0].x).toBeGreaterThan(startX);

    // → 500 ms (60 ticks) -> z increases (player right in P1 chase view)
    await page.keyboard.down('ArrowRight');
    await page.evaluate(() => window.__BADMINTON__!.step(60));
    await page.keyboard.up('ArrowRight');
    const afterRight = await getState(page);
    expect(afterRight.players[0].z).toBeGreaterThan(startZ);

    // Space -> airborne y > 0.5
    await page.keyboard.down('Space');
    await page.evaluate(() => window.__BADMINTON__!.step(31));
    await page.keyboard.up('Space');
    const midAir = await getState(page);
    expect(midAir.players[0].y).toBeGreaterThan(0.5);
    expect(midAir.players[0].grounded).toBe(false);

    // Start a clean rally on the same deterministic P2 high serve and execute a real-key jump SMASH
    await page.evaluate(
      ({ s, toAwait, windup }) => {
        const hooks = window.__BADMINTON__!;
        hooks.startMatch({ mode: 'pve', difficulty: 'easy', pointsToWin: 5, gamesToWin: 1, seed: s });
        hooks.step(toAwait);
        hooks.setInput(1, { swing: 'high' }, 1);
        hooks.step(windup + 1);
      },
      { s: seedP2Serve, toAwait: TICKS_TO_AWAIT_SERVE, windup: SERVE_WINDUP_TICKS },
    );

    const rallyStart = await getState(page);
    const pred = predictIntercepts(rallyStart.shuttle, 1);
    const jumpCand = pred.candidates.find((c) => c.kind === 'overhead' && c.jump);
    expect(jumpCand).toBeDefined();
    if (!jumpCand) return;

    const standX = standXForCandidate(jumpCand.x, 'overhead', 1);
    const standZ = jumpCand.z;
    const contactTick = rallyStart.tick + Math.round(jumpCand.tContact / DT);
    const jumpTick = rallyStart.tick + Math.round((jumpCand.tContact - AI_JUMP_APEX_TIME_S) / DT);
    const pressTick = rallyStart.tick + Math.round((jumpCand.tContact - SWING_PREDICT_LEAD_S) / DT);

    let heldUp = false;
    let heldDown = false;
    let heldLeft = false;
    let heldRight = false;

    const setHeld = async (key: string, next: boolean, curr: boolean): Promise<boolean> => {
      if (next && !curr) await page.keyboard.down(key);
      else if (!next && curr) await page.keyboard.up(key);
      return next;
    };

    // Steer P1 in coarse chunks up to jumpTick, then skip straight to jumpTick once in position.
    let st = rallyStart;
    while (st.tick < jumpTick) {
      const dx = standX - st.players[0].x;
      const dz = standZ - st.players[0].z;
      const arrived = Math.abs(dx) <= 0.2 && Math.abs(dz) <= 0.2;
      heldUp = await setHeld('ArrowUp', !arrived && dx > 0.15, heldUp);
      heldDown = await setHeld('ArrowDown', !arrived && dx < -0.15, heldDown);
      heldRight = await setHeld('ArrowRight', !arrived && dz > 0.15, heldRight);
      heldLeft = await setHeld('ArrowLeft', !arrived && dz < -0.15, heldLeft);

      const chunk = arrived ? jumpTick - st.tick : Math.min(20, jumpTick - st.tick);
      await page.evaluate((n) => window.__BADMINTON__!.step(n), chunk);
      st = await getState(page);
    }

    await setHeld('ArrowUp', false, heldUp);
    await setHeld('ArrowDown', false, heldDown);
    await setHeld('ArrowRight', false, heldRight);
    await setHeld('ArrowLeft', false, heldLeft);

    await page.keyboard.down('Space');
    await page.evaluate((n) => window.__BADMINTON__!.step(n), Math.max(1, pressTick - st.tick));
    await page.keyboard.up('Space');

    await page.keyboard.press('KeyA');
    await page.evaluate((n) => window.__BADMINTON__!.step(n), Math.max(1, contactTick + 25 - pressTick));

    const events = await page.evaluate((since) => window.__BADMINTON__!.getEvents(since), rallyStart.tick);
    const smashHit = events.find(
      (ev) => ev.type === 'hit' && ev.hitter === 0 && ev.shot === 'SMASH',
    );
    expect(smashHit).toBeDefined();

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P8-E02 Đổi camera: phím C đổi chase <-> side, Local 2P khóa side, canvas không trống ở cả hai chế độ', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');
    const seed = seedWithFirstServer(0);

    await page.evaluate(
      ({ s, toAwait }) => {
        const hooks = window.__BADMINTON__!;
        hooks.pause();
        hooks.startMatch({ mode: 'pve', difficulty: 'normal', pointsToWin: 5, gamesToWin: 1, seed: s });
        hooks.step(toAwait);
      },
      { s: seed, toAwait: TICKS_TO_AWAIT_SERVE },
    );

    expect(await page.evaluate(() => window.__BADMINTON__!.getCameraMode?.())).toBe('chase');
    await expect(page.getByTestId('hud-camera-mode')).toHaveAttribute('data-camera-mode', 'chase');
    const chaseCanvas = await measureCanvasDiversity(page);
    expect(chaseCanvas.stdDev).toBeGreaterThan(8);
    expect(chaseCanvas.colorBuckets).toBeGreaterThan(10);

    // Press C -> switches to side camera
    await page.keyboard.press('KeyC');
    await page.evaluate(() => window.__BADMINTON__!.step(1));
    expect(await page.evaluate(() => window.__BADMINTON__!.getCameraMode?.())).toBe('side');
    await expect(page.getByTestId('hud-camera-mode')).toHaveAttribute('data-camera-mode', 'side');
    const sideCanvas = await measureCanvasDiversity(page);
    expect(sideCanvas.stdDev).toBeGreaterThan(8);
    expect(sideCanvas.colorBuckets).toBeGreaterThan(10);

    // Press C again -> returns to chase camera
    await page.keyboard.press('KeyC');
    await page.evaluate(() => window.__BADMINTON__!.step(1));
    expect(await page.evaluate(() => window.__BADMINTON__!.getCameraMode?.())).toBe('chase');
    await expect(page.getByTestId('hud-camera-mode')).toHaveAttribute('data-camera-mode', 'chase');

    // Local 2P is locked to side camera and ignores C
    await page.evaluate(
      ({ s, toAwait }) => {
        const hooks = window.__BADMINTON__!;
        hooks.startMatch({ mode: 'local', pointsToWin: 5, gamesToWin: 1, seed: s });
        hooks.step(toAwait);
      },
      { s: seed, toAwait: TICKS_TO_AWAIT_SERVE },
    );
    expect(await page.evaluate(() => window.__BADMINTON__!.getCameraMode?.())).toBe('side');
    await page.keyboard.press('KeyC');
    await page.evaluate(() => window.__BADMINTON__!.step(1));
    expect(await page.evaluate(() => window.__BADMINTON__!.getCameraMode?.())).toBe('side');

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P8-E03 Chạy nhanh trên HUD: giữ Shift + ↑ 1 s -> tốc độ > 5.5 m/s, thanh stamina-p1 giảm và hồi lại', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');
    const seedP2Serve = seedWithFirstServer(1);

    await page.evaluate(
      ({ s, toAwait, windup }) => {
        const hooks = window.__BADMINTON__!;
        hooks.pause();
        hooks.startMatch({ mode: 'pve', difficulty: 'easy', pointsToWin: 5, gamesToWin: 1, seed: s });
        hooks.step(toAwait);
        hooks.setInput(1, { swing: 'high' }, 1);
        hooks.step(windup + 1);
      },
      { s: seedP2Serve, toAwait: TICKS_TO_AWAIT_SERVE, windup: SERVE_WINDUP_TICKS },
    );

    // Back P1 toward baseline so a 1 s sprint forward does not hit the net margin
    await page.keyboard.down('ArrowDown');
    await page.evaluate(() => window.__BADMINTON__!.step(120));
    await page.keyboard.up('ArrowDown');

    const beforeSprint = await getState(page);
    const initialStamina = beforeSprint.players[0].stamina;
    const domBefore = Number(await page.getByTestId('stamina-p1').getAttribute('data-value'));
    expect(domBefore).toBeCloseTo(initialStamina, 2);

    // Hold Shift + ArrowUp for 1 s (120 ticks)
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('ArrowUp');
    await page.evaluate(() => window.__BADMINTON__!.step(120));
    await page.keyboard.up('ArrowUp');
    await page.keyboard.up('ShiftLeft');

    const afterSprint = await getState(page);
    const speedAfter = Math.hypot(afterSprint.players[0].vx, afterSprint.players[0].vz);
    expect(speedAfter).toBeGreaterThan(5.5);
    expect(afterSprint.players[0].stamina).toBeLessThan(initialStamina - 0.15);

    const domAfter = Number(await page.getByTestId('stamina-p1').getAttribute('data-value'));
    expect(domAfter).toBeLessThan(domBefore - 0.15);
    const ariaAfter = Number(await page.getByTestId('stamina-p1').getAttribute('aria-valuenow'));
    expect(ariaAfter).toBeLessThan(85);

    // Release and step 60 ticks (0.5 s) -> stamina regenerates
    await page.evaluate(() => window.__BADMINTON__!.step(60));
    const domRegen = Number(await page.getByTestId('stamina-p1').getAttribute('data-value'));
    expect(domRegen).toBeGreaterThan(domAfter);

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });
});
