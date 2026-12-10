import { expect, test, type Page } from '@playwright/test';
import { DT } from '@shared/config';
import { phaseDurationTicks, serveWindupTicks } from '@shared/match/stateMachine';
import { simulateFlight } from '@shared/physics/flight';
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

test.describe('Phase 7 — Mô phỏng 3D: di chuyển 2 chiều, cầu bay 3D, 2 nút đánh (e2e)', () => {
  test('P7-E01 Local 2P, camera ngang, bộ phím tạm: D tăng x, S tăng z, Space nhảy, ← giảm x, 0 console.error', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');
    await page.evaluate(() => window.__BADMINTON__!.pause());

    const init = await getState(page);
    const p1StartX = init.players[0].x;
    const p1StartZ = init.players[0].z;
    const p2StartX = init.players[1].x;

    // P1 holds KeyD 500 ms (60 ticks) -> x increases
    await page.keyboard.down('KeyD');
    await page.evaluate(() => window.__BADMINTON__!.step(60));
    await page.keyboard.up('KeyD');
    const afterD = await getState(page);
    expect(afterD.players[0].x).toBeGreaterThan(p1StartX);

    // P1 holds KeyS 500 ms (60 ticks) -> z increases (toward camera)
    await page.keyboard.down('KeyS');
    await page.evaluate(() => window.__BADMINTON__!.step(60));
    await page.keyboard.up('KeyS');
    const afterS = await getState(page);
    expect(afterS.players[0].z).toBeGreaterThan(p1StartZ);

    // P1 presses Space -> airborne y > 0
    await page.keyboard.down('Space');
    await page.evaluate(() => window.__BADMINTON__!.step(31));
    await page.keyboard.up('Space');
    const midAir = await getState(page);
    expect(midAir.players[0].y).toBeGreaterThan(0.5);
    expect(midAir.players[0].grounded).toBe(false);

    // P2 holds ArrowLeft 500 ms (60 ticks) -> x decreases
    await page.keyboard.down('ArrowLeft');
    await page.evaluate(() => window.__BADMINTON__!.step(60));
    await page.keyboard.up('ArrowLeft');
    const afterArrowLeft = await getState(page);
    expect(afterArrowLeft.players[1].x).toBeLessThan(p2StartX);

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P7-E02 Giao cầu bằng F và biên dọc: forceLanding(3.0, 2.8) -> POINT_END, popup CẦU RA NGOÀI, HUD đúng điểm', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1&debug=1');
    const seed = seedWithFirstServer(0);

    await page.evaluate((s) => {
      const hooks = window.__BADMINTON__!;
      hooks.pause();
      hooks.setSeed(s);
    }, seed);

    await page.getByTestId('menu-points-5').click();
    await page.getByTestId('menu-local').click();
    await page.getByTestId('character-select-next').click();
    await page.getByTestId('equipment-start').click();
    await page.evaluate((n) => window.__BADMINTON__!.step(n), TICKS_TO_AWAIT_SERVE);
    const awaitServe = await getState(page);
    expect(awaitServe.phase).toBe('AWAIT_SERVE');
    expect(awaitServe.server).toBe(0);

    // P1 presses KeyF to serve -> enters RALLY
    await page.keyboard.press('KeyF');
    await page.evaluate((w) => window.__BADMINTON__!.step(w + 1), SERVE_WINDUP_TICKS);
    const inRally = await getState(page);
    expect(inRally.phase).toBe('RALLY');

    const landedResult = await page.evaluate(() => {
      const hooks = window.__BADMINTON__!;
      hooks.forceLanding(3.0, 2.8);
      hooks.step(1);
      const popup = document.querySelector<HTMLElement>('[data-testid="rally-popup"]');
      const p1Score = document.querySelector('[data-testid="score-p1"]')?.textContent ?? null;
      const p2Score = document.querySelector('[data-testid="score-p2"]')?.textContent ?? null;
      return {
        state: hooks.getState(),
        popupText: popup?.textContent ?? null,
        popupReason: popup?.getAttribute('data-reason') ?? null,
        popupVisible: popup !== null && !popup.hidden,
        scores: [p1Score, p2Score],
      };
    });

    expect(landedResult.state.phase).toBe('POINT_END');
    expect(landedResult.popupVisible).toBe(true);
    expect(landedResult.popupText).toBe('CẦU RA NGOÀI');
    expect(landedResult.popupReason).toBe('OUT');
    expect(landedResult.scores).toEqual(['0', '1']);
    expect(landedResult.state.score.points).toEqual([0, 1]);

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P7-E03 Hook 3D: setPlayerPos(0, -3, 1.2) và spawnShuttle với vz != 0 khớp simulateFlight (±1 cm)', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');

    const p0 = { x: -4.0, y: 2.2, z: -1.0 };
    const v0 = { x: 18.0, y: 8.5, z: 3.2 };
    const simRef = simulateFlight(p0, v0, {
      collideNet: true,
      gravityEnabled: true,
      dragEnabled: true,
    });
    expect(simRef.landed).toBe(true);
    expect(simRef.land).not.toBeNull();
    if (simRef.land === null) {
      return;
    }

    const hookResult = await page.evaluate(
      ({ startP, startV }) => {
        const hooks = window.__BADMINTON__!;
        hooks.pause();
        hooks.setPlayerPos(0, -3, 1.2);
        const placed = hooks.getState().players[0];
        hooks.spawnShuttle(startP, startV);
        let guard = 0;
        while (hooks.getState().shuttle.state === 'flying' && guard < 1200) {
          hooks.step(1);
          guard += 1;
        }
        return {
          placed,
          finalShuttle: hooks.getState().shuttle,
        };
      },
      { startP: p0, startV: v0 },
    );

    expect(hookResult.placed.x).toBe(-3);
    expect(hookResult.placed.z).toBe(1.2);
    expect(hookResult.finalShuttle.state).toBe('grounded');
    expect(Math.abs(hookResult.finalShuttle.x - simRef.land.x)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(hookResult.finalShuttle.z - simRef.land.z)).toBeLessThanOrEqual(0.01);

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });
});
