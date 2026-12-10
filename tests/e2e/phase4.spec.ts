import { expect, test, type Page } from '@playwright/test';
import { DT } from '@shared/config';
import { phaseDurationTicks, serveWindupTicks } from '@shared/match/stateMachine';
import { drawFirstServer } from '@shared/rules/serve';
import type {
  BadmintonTestHooks,
  MatchPhase,
  PlayerIndex,
  SimEvent,
  TestSnapshot,
} from '@shared/types';

declare global {
  interface Window {
    __BADMINTON__?: BadmintonTestHooks;
  }
}

/** Ticks from `startMatch` (or from the `rallyEnd` tick) to AWAIT_SERVE: MATCH_INTRO / POINT_END plus SERVE_SETUP. */
const TICKS_TO_AWAIT_SERVE =
  phaseDurationTicks('MATCH_INTRO', DT) + phaseDurationTicks('SERVE_SETUP', DT);
/** Ticks from the serve button press to the racket contact (the press tick is the first of `windup + 1`). */
const SERVE_WINDUP_TICKS = serveWindupTicks(DT);
/** Ticks from the last `rallyEnd` of a game to MATCH_END in a one game match: POINT_END plus GAME_END. */
const TICKS_TO_MATCH_END = phaseDurationTicks('POINT_END', DT) + phaseDurationTicks('GAME_END', DT);
/** Phases in the order a match passes through them, to compare "the same phase or later". */
const FLOW_ORDER: readonly MatchPhase[] = ['MATCH_INTRO', 'SERVE_SETUP', 'AWAIT_SERVE', 'RALLY'];

type ServeEvent = Extract<SimEvent, { type: 'serve' }>;
type HitEvent = Extract<SimEvent, { type: 'hit' }>;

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

/** Smallest seed whose first-server draw gives `server`, so a test knows who serves first. */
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

test.describe('Phase 4 — Luật, tính điểm, luồng trận, HUD (e2e)', () => {
  test('P4-E01 menu 2 người 1 máy rồi P1 nhấn F giao cầu: trạng thái chuyển sang RALLY', async ({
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

    await expect(page.getByTestId('menu')).toBeVisible();
    await page.getByTestId('menu-points-5').click();
    await expect(page.getByTestId('menu-points-5')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('menu-local').click();
    await page.getByTestId('character-select-next').click();
    await page.getByTestId('equipment-start').click();

    const intro = await getState(page);
    expect(intro.phase).toBe('MATCH_INTRO');
    await expect(page.getByTestId('menu')).toBeHidden();
    await expect(page.getByTestId('hud')).toBeVisible();

    await page.evaluate((n) => window.__BADMINTON__!.step(n), TICKS_TO_AWAIT_SERVE);
    const waiting = await getState(page);
    expect(waiting.phase).toBe('AWAIT_SERVE');
    expect(waiting.server).toBe(0);
    await expect(page.getByTestId('phase-banner')).toBeVisible();

    // A real key press: the keyboard controller queues it and the first stepped tick consumes it.
    await page.keyboard.press('KeyF');
    await page.evaluate(() => window.__BADMINTON__!.step(1));
    const winding = await getState(page);
    expect(winding.phase).toBe('AWAIT_SERVE');

    await page.evaluate((n) => window.__BADMINTON__!.step(n), SERVE_WINDUP_TICKS);
    const rally = await getState(page);
    const events = await page.evaluate(() => window.__BADMINTON__!.getEvents());
    const serves = events.filter((e): e is ServeEvent => e.type === 'serve');
    const hits = events.filter((e): e is HitEvent => e.type === 'hit');

    console.log(
      `P4-E01 seed=${seed} intro=${intro.phase} waiting=${waiting.phase}/server${waiting.server}` +
        ` winding=${winding.phase} rally=${rally.phase} tick=${rally.tick}` +
        ` serve=${serves[0]?.shot} hit=${hits[0]?.shot}/${hits[0]?.swing}`,
    );

    // The debug lab panel only drives the MENU sandbox: in a match its reverse button and its
    // auto-return switch must leave the simulation alone (D-025).
    await page.getByTestId('shuttle-lab-reverse').click();
    await page.getByTestId('shuttle-lab-auto-return').click();
    await expect(page.getByTestId('shuttle-lab-auto-return')).not.toBeChecked();
    const afterLab = await getState(page);
    expect(afterLab.shuttle.vx).toBe(rally.shuttle.vx);
    expect(afterLab.shuttle.vy).toBe(rally.shuttle.vy);
    expect(afterLab.shuttle.vz).toBe(rally.shuttle.vz);

    expect(rally.phase).toBe('RALLY');
    expect(rally.shuttle.state).toBe('flying');
    expect(serves).toHaveLength(1);
    expect(serves[0]?.server).toBe(0);
    expect(serves[0]?.shot).toBe('HIGH_SERVE');
    expect(hits).toHaveLength(1);
    expect(hits[0]?.hitter).toBe(0);
    expect(hits[0]?.swing).toBe('serve');
    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P4-E02 forceLanding(3.0) trong RALLY: HUD điểm P1 tăng 1 và hiện popup lý do', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');
    const seed = seedWithFirstServer(0);

    // One evaluate keeps the DOM reads on the tick that produced them, so the timed popup cannot expire first.
    const result = await page.evaluate(
      ({ matchSeed, toAwaitServe, windup }) => {
        const hooks = window.__BADMINTON__!;
        const text = (testId: string): string | null =>
          document.querySelector(`[data-testid="${testId}"]`)?.textContent ?? null;
        hooks.pause();
        hooks.startMatch({ pointsToWin: 5, gamesToWin: 1, seed: matchSeed });
        hooks.step(toAwaitServe);
        hooks.setInput(0, { swing: 'high' }, 1);
        hooks.step(windup + 1);
        const inRally = hooks.getState();
        const scoreBefore = [text('score-p1'), text('score-p2')];
        hooks.forceLanding(3.0);
        hooks.step(1);
        const popup = document.querySelector<HTMLElement>('[data-testid="rally-popup"]');
        return {
          inRally,
          scoreBefore,
          after: hooks.getState(),
          scoreAfter: [text('score-p1'), text('score-p2')],
          popupText: popup?.textContent ?? null,
          popupReason: popup?.getAttribute('data-reason') ?? null,
          popupVisible: popup !== null && !popup.hidden,
        };
      },
      { matchSeed: seed, toAwaitServe: TICKS_TO_AWAIT_SERVE, windup: SERVE_WINDUP_TICKS },
    );

    console.log(
      `P4-E02 seed=${seed} before=${result.scoreBefore.join('-')} after=${result.scoreAfter.join('-')}` +
        ` phase=${result.after.phase} points=${result.after.score.points.join('-')}` +
        ` popup="${result.popupText}" reason=${result.popupReason}`,
    );

    expect(result.inRally.phase).toBe('RALLY');
    expect(result.scoreBefore).toEqual(['0', '0']);
    expect(result.after.phase).toBe('POINT_END');
    expect(result.after.score.points).toEqual([1, 0]);
    expect(result.after.server).toBe(0);
    expect(result.scoreAfter).toEqual(['1', '0']);
    expect(result.popupVisible).toBe(true);
    expect(result.popupText).toBe('ĐIỂM!');
    expect(result.popupReason).toBe('IN');
    await expect(page.getByTestId('score-p1')).toHaveText('1');
    await expect(page.getByTestId('score-p2')).toHaveText('0');
    // The loop is paused by the hook, so no game time passes and the popup must still be there.
    await expect(page.getByTestId('rally-popup')).toBeVisible();
    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P4-E03 Esc tạm dừng trận: tick đứng yên, nút Tiếp tục chạy lại', async ({ page }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');
    const seed = seedWithFirstServer(0);

    // The loop is not paused by the hook here: the match itself must stop moving.
    await page.evaluate(
      (s) => window.__BADMINTON__!.startMatch({ pointsToWin: 5, gamesToWin: 1, seed: s }),
      seed,
    );
    const runningTick = (await getState(page)).tick;
    await expect
      .poll(async () => (await getState(page)).tick, { timeout: 5000 })
      .toBeGreaterThan(runningTick);

    await page.keyboard.press('Escape');
    const paused = await getState(page);
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    expect(paused.phase).toBe('PAUSED');
    expect(paused.pausedFrom).not.toBeNull();
    const frozenTick = paused.tick;

    // Stepped ticks do nothing while the match is paused, and neither does real time.
    const afterStep = await page.evaluate(() => {
      window.__BADMINTON__!.step(120);
      return window.__BADMINTON__!.getState().tick;
    });
    expect(afterStep).toBe(frozenTick);
    await page.waitForTimeout(300);
    expect((await getState(page)).tick).toBe(frozenTick);

    await page.getByTestId('pause-resume').click();
    const resumed = await getState(page);
    await expect(page.getByTestId('pause-menu')).toBeHidden();
    await expect
      .poll(async () => (await getState(page)).tick, { timeout: 5000 })
      .toBeGreaterThan(frozenTick);

    console.log(
      `P4-E03 pausedFrom=${paused.pausedFrom} frozenTick=${frozenTick} afterStep=${afterStep}` +
        ` resumedPhase=${resumed.phase} finalTick=${(await getState(page)).tick}`,
    );

    // Esc pauses and Esc resumes; the pause menu follows.
    await page.keyboard.press('Escape');
    expect((await getState(page)).phase).toBe('PAUSED');
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await page.keyboard.press('Escape');
    expect((await getState(page)).phase).not.toBe('PAUSED');
    await expect(page.getByTestId('pause-menu')).toBeHidden();

    // "Chơi lại" replays the seed that startMatch was given: the same player serves first every time.
    const restartedServers: PlayerIndex[] = [];
    for (let i = 0; i < 3; i += 1) {
      await page.keyboard.press('Escape');
      await page.getByTestId('pause-restart').click();
      const restarted = await getState(page);
      expect(restarted.phase).toBe('MATCH_INTRO');
      restartedServers.push(restarted.server);
    }
    expect(restartedServers).toEqual([0, 0, 0]);

    const resumedAt = FLOW_ORDER.indexOf(resumed.phase);
    expect(resumed.phase).not.toBe('PAUSED');
    expect(resumed.pausedFrom).toBeNull();
    expect(resumedAt).toBeGreaterThanOrEqual(FLOW_ORDER.indexOf(paused.pausedFrom as MatchPhase));
    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('phím game, Esc và F3 vẫn hoạt động khi focus ở bảng debug lil-gui, trừ khi đang gõ vào ô nhập', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1&debug=1');
    const seed = seedWithFirstServer(0);
    await page.evaluate(
      ({ s, ticks }) => {
        const hooks = window.__BADMINTON__!;
        hooks.pause();
        hooks.startMatch({ pointsToWin: 5, gamesToWin: 1, seed: s });
        hooks.step(ticks);
      },
      { s: seed, ticks: TICKS_TO_AWAIT_SERVE },
    );
    expect((await getState(page)).phase).toBe('AWAIT_SERVE');

    const lab = page.getByTestId('shuttle-lab-gui');
    const labTitle = lab.locator('.lil-title').first();
    const gravityToggle = page.getByTestId('shuttle-lab-gravity');
    const numberInput = lab.locator('input[type="text"]').first();
    /** Hold `code` for 30 stepped ticks, let P1 come to rest (60 more ticks) and return how far it moved along x (m). */
    const holdAndMeasure = async (code: string): Promise<number> => {
      const startX = (await getState(page)).players[0].x;
      await page.keyboard.down(code);
      await page.evaluate(() => window.__BADMINTON__!.step(30));
      await page.keyboard.up(code);
      await page.evaluate(() => window.__BADMINTON__!.step(60));
      return (await getState(page)).players[0].x - startX;
    };

    // lil-gui stops key events from bubbling to the window: the panel's own handler on the title button and
    // lil-gui's handler on every control row. The game must still see its keys there.
    await labTitle.focus();
    await expect(labTitle).toBeFocused();
    const movedBack = await holdAndMeasure('KeyA');
    expect.soft(movedBack, 'P1 chạy lùi bằng A khi focus ở nút tiêu đề lil-gui').toBeLessThan(-0.1);
    await gravityToggle.focus();
    await expect(gravityToggle).toBeFocused();
    const movedBackFromToggle = await holdAndMeasure('KeyA');
    expect
      .soft(movedBackFromToggle, 'P1 chạy lùi bằng A khi focus ở một control lil-gui')
      .toBeLessThan(-0.1);

    await page.keyboard.press('F3');
    await expect.soft(page.getByTestId('debug-overlay'), 'F3 ẩn bảng debug').toBeHidden();
    await expect.soft(lab, 'F3 cũng ẩn bảng lil-gui').toBeHidden();
    await page.keyboard.press('F3');
    await expect.soft(page.getByTestId('debug-overlay')).toBeVisible();
    await expect.soft(lab).toBeVisible();

    // Typing into a number field of the panel is not a game input: no move and no pause, the field keeps Escape.
    await numberInput.focus();
    await expect(numberInput).toBeFocused();
    const movedWhileTyping = await holdAndMeasure('KeyA');
    await page.keyboard.press('Escape');
    const typing = await getState(page);
    expect(movedWhileTyping).toBe(0);
    expect(typing.phase).toBe('AWAIT_SERVE');
    await expect(page.getByTestId('pause-menu')).toBeHidden();

    // Back on the title button, Esc pauses the match; so it does from a control row after resuming.
    await numberInput.blur();
    await labTitle.focus();
    await expect(labTitle).toBeFocused();
    await page.keyboard.press('Escape');
    const paused = await getState(page);
    expect.soft(paused.phase, 'Esc tạm dừng khi focus ở nút tiêu đề lil-gui').toBe('PAUSED');
    expect.soft(paused.pausedFrom).toBe('AWAIT_SERVE');
    await expect.soft(page.getByTestId('pause-menu')).toBeVisible();

    await page.evaluate(() => window.__BADMINTON__!.resume());
    await page.getByTestId('pause-resume').click();
    await gravityToggle.focus();
    await expect(gravityToggle).toBeFocused();
    await page.keyboard.press('Escape');
    const pausedFromToggle = await getState(page);
    expect.soft(pausedFromToggle.phase, 'Esc tạm dừng khi focus ở một control lil-gui').toBe('PAUSED');

    console.log(
      `lil-gui focus: movedBack=${movedBack.toFixed(3)} movedFromToggle=${movedBackFromToggle.toFixed(3)}` +
        ` typingMove=${movedWhileTyping} typingPhase=${typing.phase} escPhase=${paused.phase}` +
        ` pausedFrom=${paused.pausedFrom} escFromToggle=${pausedFromToggle.phase}`,
    );
    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P4-E04 chơi nhanh bằng hook tới hết ván 5 điểm: màn kết quả có người thắng đúng', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');
    const seed = seedWithFirstServer(0);
    // Winner of each point; P2 ends the game 5 to 2.
    const winners: PlayerIndex[] = [0, 1, 1, 0, 1, 1, 1];

    const run = await page.evaluate(
      ({ matchSeed, pointWinners, toAwaitServe, windup, toMatchEnd }) => {
        const hooks = window.__BADMINTON__!;
        hooks.pause();
        hooks.startMatch({ pointsToWin: 5, gamesToWin: 1, seed: matchSeed });
        const log: string[] = [];
        for (const winner of pointWinners) {
          hooks.step(toAwaitServe);
          const waiting = hooks.getState();
          hooks.setInput(waiting.server, { swing: 'high' }, 1);
          hooks.step(windup + 1);
          const serving = hooks.getState();
          // Landing in the loser's half ends the rally for the loser, whether it serves or receives.
          hooks.forceLanding(winner === 0 ? 3 : -3);
          hooks.step(1);
          const ended = hooks.getState();
          log.push(
            `${waiting.phase}/${serving.phase}/${ended.phase}:${ended.score.points.join('-')}`,
          );
        }
        const lastRallyEnd = hooks.getState();
        hooks.step(toMatchEnd);
        return { log, lastRallyEnd, final: hooks.getState() };
      },
      {
        matchSeed: seed,
        pointWinners: winners,
        toAwaitServe: TICKS_TO_AWAIT_SERVE,
        windup: SERVE_WINDUP_TICKS,
        toMatchEnd: TICKS_TO_MATCH_END,
      },
    );

    console.log(
      `P4-E04 seed=${seed} points=${run.log.join(' ')} lastPoint=${run.lastRallyEnd.phase}/${run.lastRallyEnd.score.games.join('-')}` +
        ` final=${run.final.phase} winner=${run.final.matchWinner} games=${run.final.score.games.join('-')}`,
    );

    expect(run.log).toEqual([
      'AWAIT_SERVE/RALLY/POINT_END:1-0',
      'AWAIT_SERVE/RALLY/POINT_END:1-1',
      'AWAIT_SERVE/RALLY/POINT_END:1-2',
      'AWAIT_SERVE/RALLY/POINT_END:2-2',
      'AWAIT_SERVE/RALLY/POINT_END:2-3',
      'AWAIT_SERVE/RALLY/POINT_END:2-4',
      'AWAIT_SERVE/RALLY/POINT_END:2-5',
    ]);
    expect(run.final.phase).toBe('MATCH_END');
    expect(run.final.matchWinner).toBe(1);
    expect(run.final.score.games).toEqual([0, 1]);

    await expect(page.getByTestId('result-screen')).toBeVisible();
    await expect(page.getByTestId('result-winner')).toHaveAttribute('data-winner', '1');
    await expect(page.getByTestId('result-winner')).toContainText('P2');
    await expect(page.getByTestId('result-score')).toContainText('2–5');

    await page.getByTestId('result-to-menu').click();
    expect((await getState(page)).phase).toBe('MENU');
    await expect(page.getByTestId('menu')).toBeVisible();
    await expect(page.getByTestId('result-screen')).toBeHidden();
    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });
});
