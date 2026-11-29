import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright-core';
import { createServer, type ViteDevServer } from 'vite';

// What a test harness does on its own: its Vite, its browser, its page — then the bridge, through page.evaluate.
const breakout = fileURLToPath(new URL('../../examples/breakout', import.meta.url));

let server: ViteDevServer;
let browser: Browser;
let page: Page;
const pageErrors: string[] = [];
beforeAll(async () => {
  server = await createServer({ root: breakout, configFile: `${breakout}/vite.config.ts`, logLevel: 'silent', server: { port: 0, hmr: false } });
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome' });
  page = await browser.newPage({ viewport: { width: 960, height: 640 } });
  page.on('console', (message) => {
    if (message.type() === 'error' && /Shader|WebGL/.test(message.text())) pageErrors.push(message.text());
  });
  await page.goto(server.resolvedUrls!.local[0]!);
}, 60_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

type Bridge = Record<string, (...args: unknown[]) => Promise<unknown>>;
declare const __scenoco: Bridge;

describe('the game from Playwright', () => {
  it('draws through its Volume from the first scene on: shaders compiled, and a picture', async () => {
    await page.waitForFunction(() => 'ready' in ((window as { __scenoco?: object }).__scenoco ?? {}));
    await page.evaluate(() => __scenoco.ready!());
    // Read in the frame it was drawn: the drawing buffer is cleared once the page has shown it.
    const brightest = await page.evaluate(
      () =>
        new Promise<number>((resolve) =>
          requestAnimationFrame(() => {
            const gl = document.querySelector('canvas')!.getContext('webgl2')!;
            const pixels = new Uint8Array(gl.drawingBufferWidth * 4);
            gl.readPixels(0, gl.drawingBufferHeight >> 1, gl.drawingBufferWidth, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            resolve(Math.max(...pixels.filter((_, i) => i % 4 !== 3)));
          }),
        ),
    );
    expect(pageErrors).toEqual([]);
    expect(brightest).toBeGreaterThan(40);
  }, 60_000);

  it('needs nothing but page.evaluate: exact frames, input, conditions and readings, from the bridge', async () => {
    // What an agent with only a browser tool does: evaluate in the page, with the bridge's own help to go on.
    await page.waitForFunction(() => 'ready' in (window as { __scenoco?: object }).__scenoco!);
    await page.evaluate(() => __scenoco.ready!());
    expect(await page.evaluate(() => __scenoco.help!())).toMatch(/until\(code, maxFrames = 600\)/);
    const started = await page.evaluate(async () => {
      await __scenoco.pause!();
      const rows = (await __scenoco.watch!(['GameState.phase'], 20, 10)) as { frame: number }[];
      await __scenoco.press!('Space'); // past the splash
      await __scenoco.press!('Space'); // the launch
      const until = await __scenoco.until!("GameState.phase === 'playing'", 60);
      return { frames: rows.map((r) => r.frame - rows[0]!.frame), until };
    });
    expect(started.frames).toEqual([0, 10, 20]);
    expect(started.until).toMatchObject({ met: true, held: true });
    // A name the live object lacks is the class's: a static reads the same way a field does.
    expect(await page.evaluate(() => __scenoco.eval!('return GameState.prototype === find(GameState).constructor.prototype'))).toBe(true);
    // A lone expression is its own value, as a console takes it; statements still return with `return`.
    expect(await page.evaluate(() => __scenoco.eval!('Time.frameCount >= 0;'))).toBe(true);
    expect(await page.evaluate(() => __scenoco.eval!('await Promise.resolve(findAll(Brick).length)'))).toBeGreaterThan(0);
    expect(await page.evaluate(() => __scenoco.eval!('const n = findAll(Brick).length; return n * 2'))).toBeGreaterThan(0);

    const before = await page.evaluate(() => __scenoco.clock!());
    await new Promise((done) => setTimeout(done, 300));
    expect(await page.evaluate(() => __scenoco.clock!())).toEqual(before); // held: real time does not move it
  }, 60_000);

  it("takes what a test tends to write: seconds, Unity's key names, get()", async () => {
    const seen = await page.evaluate(async () => {
      await __scenoco.reload!(3);
      const at = ((await __scenoco.clock!()) as { frame: number }).frame;
      await __scenoco.stepSeconds!(0.5);
      await __scenoco.step!(0.25); // not a whole count: seconds
      const frames = ((await __scenoco.clock!()) as { frame: number }).frame - at;
      const x = () => __scenoco.eval!('find(Paddle).node.position.x') as Promise<number>;
      const before = await x();
      await __scenoco.keyDown!('left'); // Unity's name for the left arrow
      await __scenoco.stepFrames!(20);
      await __scenoco.keyUp!('left');
      const now = (__scenoco.eval as unknown as (code: string) => unknown)('Time.frameCount'); // an expression: its value, not a promise
      return { frames, moved: (await x()) < before, sync: typeof now === 'number', same: (__scenoco.get as unknown as (t: string) => unknown)('Paddle') === (__scenoco.find as unknown as (t: string) => unknown)('Paddle') };
    });
    expect(seen).toEqual({ frames: 45, moved: true, sync: true, same: true });
  }, 60_000);

  it('under Playwright: no bar over the canvas; objects clicked where they are drawn; an outline over them', async () => {
    const seen = await page.evaluate(async () => {
      const b = __scenoco as unknown as Record<string, (...a: unknown[]) => unknown>;
      await b.reload!(1);
      const canvas = document.querySelector('canvas')!.getBoundingClientRect();
      const paddle = b.screenPoint!('Paddle') as [number, number];
      const hit = document.elementFromPoint(...paddle)?.tagName;
      let refused = '';
      try {
        await b.click!('Nothing');
      } catch (e) {
        refused = (e as Error).message;
      }
      await b.click!('Paddle');
      // Pure green, which breakout never draws: counted in the frame as drawn, before and with the outline.
      const green = () =>
        new Promise<number>((resolve) =>
          requestAnimationFrame(() => {
            const gl = document.querySelector('canvas')!.getContext('webgl2')!;
            const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
            gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
            let n = 0;
            for (let i = 0; i < px.length; i += 4) if (px[i + 1]! > 200 && px[i]! < 60 && px[i + 2]! < 60) n++;
            resolve(n);
          }),
        );
      const before = await green();
      const outlined = await b.highlight!('Brick', '#00ff00');
      const lit = await green();
      await b.highlight!(null);
      const after = await green();
      return { bar: !!document.getElementById('scenoco-bar'), top: canvas.top, paddleOnCanvas: hit === 'CANVAS', refused, outlined, before, lit, after };
    });
    expect(seen).toMatchObject({ bar: false, top: 0, paddleOnCanvas: true });
    expect(seen.refused).toMatch(/neither a data-button .* nor an object of the game/);
    expect(seen.outlined).toBeGreaterThan(0);
    expect(seen.lit).toBeGreaterThan(seen.before + 500);
    expect(seen.after).toBeLessThan(seen.before + 50);
  }, 60_000);

  it('names an object the same way in every call: "#name", a class or its name, a behaviour, a node', async () => {
    const same = await page.evaluate(async () => {
      const b = __scenoco as unknown as Record<string, (...a: unknown[]) => unknown>;
      const paddle = b.find!('Paddle') as { node: object; constructor: new () => unknown };
      const Paddle = paddle.constructor;
      const backdrop = b.node!('backdrop');
      const point = (t: unknown) => JSON.stringify(b.screenPoint!(t));
      const rows = (t: unknown) => (b.telemetry!(t) as unknown[]).length;
      const highlighted = async (t: unknown) => {
        const n = await b.highlight!(t);
        await b.highlight!(null);
        return n;
      };
      const looked = async (t: unknown) => {
        await b.view!({ cameraPos: [0, 2, 30], lookAt: t });
        const shot = document.querySelector('canvas')!.toDataURL().length;
        await b.view!(null);
        return shot > 0;
      };
      await b.click!(paddle);
      await b.click!(Paddle);
      await b.click!(paddle.node);
      return {
        find: b.find!(Paddle) === paddle && b.get!(Paddle) === paddle && (b.findAll!(Paddle) as unknown[])[0] === paddle,
        node: b.node!('#backdrop') === backdrop,
        point: new Set([point('Paddle'), point(Paddle), point(paddle), point(paddle.node)]).size,
        telemetry: [rows('Paddle'), rows(Paddle), rows(paddle)],
        telemetryNode: (b.telemetry!(backdrop) as { name: string }).name === (b.telemetry!('#backdrop') as { name: string }).name,
        highlight: [await highlighted('Paddle'), await highlighted(Paddle), await highlighted(paddle), await highlighted(paddle.node), await highlighted('#backdrop')],
        view: [await looked('Paddle'), await looked(paddle), await looked('#backdrop'), await looked('backdrop')],
      };
    });
    expect(same).toEqual({ find: true, node: true, point: 1, telemetry: [1, 1, 1], telemetryNode: true, highlight: [1, 1, 1, 1, 1], view: [true, true, true, true] });
  }, 60_000);

  it('reads a class as rows, each where it is, as its type says', async () => {
    const read = await page.evaluate(() => {
      const t = __scenoco.telemetry as unknown as (target: string) => { on: string; at: number[]; [k: string]: unknown }[];
      return { whole: t('Paddle')[0]!, field: t('Paddle.speed')[0]!, x: __scenoco.eval!('find(Paddle).node.position.x') as unknown as number };
    });
    expect(read.whole.at).toHaveLength(3);
    expect(read.whole.at[0]).toBeCloseTo(read.x, 2);
    expect(read.field).toMatchObject({ at: read.whole.at, speed: read.whole.speed });
  }, 60_000);

  it('replays the active scene the same way after reload, with a field set from the page', async () => {
    const replays = await page.evaluate(async () => {
      const play = async () => {
        await __scenoco.reload!(3);
        await __scenoco.keyDown!('ArrowLeft');
        await __scenoco.step!(40);
        await __scenoco.keyUp!('ArrowLeft');
        await __scenoco.step!(80);
        return __scenoco.eval!('return [find(Paddle).node.position.x, ...findAll(Ball).map((b) => b.node.position.toArray())].flat().map((v) => +v.toFixed(5))');
      };
      const first = await play();
      const again = await play();
      await __scenoco.set!('Paddle.speed', 4);
      const slow = await play();
      await __scenoco.set!('Paddle.speed');
      return { first, again, slow, cleared: await play() };
    });
    expect(replays.again).toEqual(replays.first);
    expect(replays.cleared).toEqual(replays.first);
    expect((replays.slow as number[])[0]).not.toBe((replays.first as number[])[0]); // the field held through the reload
  }, 60_000);

  it('steps and reads without waiting for a paint, as a bot does', async () => {
    // Counted in the page's paints, not in seconds: a machine without a GPU draws each step slowly.
    const { steps, paints } = await page.evaluate(async () => {
      const steps = 30;
      let paints = 0;
      let counting = true;
      const count = () => {
        paints++;
        if (counting) requestAnimationFrame(count);
      };
      requestAnimationFrame(count);
      for (let i = 0; i < steps; i++) {
        await __scenoco.eval!('return Time.frameCount');
        await __scenoco.step!(1);
      }
      counting = false;
      return { steps, paints };
    });
    expect(paints).toBeLessThan(steps * 4); // waiting for a paint in both calls takes at least 4 per step
  }, 60_000);

  it('a press lets the game\'s frames pass, however slowly the machine draws them', async () => {
    const passed = await page.evaluate(async () => {
      // Frames that come late while timers do not, as with no GPU: a press timed at 60 a second ends too early.
      const draw = window.requestAnimationFrame;
      window.requestAnimationFrame = (callback) => setTimeout(() => draw.call(window, callback), 100) as unknown as number;
      await __scenoco.play!();
      const frame = async () => ((await __scenoco.clock!()) as { frame: number }).frame;
      const before = await frame();
      await __scenoco.press!('p', 6);
      const after = await frame();
      window.requestAnimationFrame = draw;
      await __scenoco.pause!();
      return after - before;
    });
    expect(passed).toBeGreaterThanOrEqual(7); // held for 6, and one to see it let go
  }, 60_000);

  it('on a hidden page, which runs no frames, holds the clock and steps it, and says so once', async () => {
    const warnings: string[] = [];
    const listen = (m: { type(): string; text(): string }) => void (m.type() === 'warning' && warnings.push(m.text()));
    page.on('console', listen);
    const result = await page.evaluate(async () => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      try {
        await __scenoco.play!();
        const before = ((await __scenoco.clock!()) as { frame: number }).frame;
        await __scenoco.press!('p', 3);
        await __scenoco.press!('p', 3);
        const after = (await __scenoco.clock!()) as { frame: number; held: boolean };
        return { passed: after.frame - before, held: after.held };
      } finally {
        delete (document as { hidden?: boolean }).hidden;
      }
    });
    page.off('console', listen);
    expect(result).toEqual({ passed: 8, held: true });
    expect(warnings.filter((w) => w.includes('the page runs no frames of its own'))).toHaveLength(1);
  }, 60_000);

  it("answers a mistake with the game's own message", async () => {
    expect(await page.evaluate(() => __scenoco.eval!('return findAll(Brick).length'))).toBeGreaterThan(0);
    await expect(page.evaluate(() => __scenoco.eval!('return Game.state'))).rejects.toThrow(/Game is not defined\. This game's behaviour classes so far: .*GameState/);
    // The game's component lookups are here as in a behaviour; a helper that is not says what is.
    expect(await page.evaluate(() => __scenoco.eval!('return getComponent(find(GameState).node, GameState) === find(GameState)'))).toBe(true);
    await expect(page.evaluate(() => __scenoco.eval!('return getComponnet(scene, GameState)'))).rejects.toThrow(/getComponnet is not in this scope\. What is: .*getComponent/);
    // A swipe as adb and Appium write it, four numbers: refused with the same swipe as two points.
    await expect(page.evaluate(() => __scenoco.swipe!(500, 400, 300, 400))).rejects.toThrow('swipe takes two points, not four numbers: swipe([500, 400], [300, 400]).');
  }, 60_000);

  it("drives the game from ?drive= with data only, one console line per call; the editor's endpoints answer only this page", async () => {
    const lines: string[] = [];
    page.on('console', (m) => void (m.text().startsWith('[scenoco]') && lines.push(m.text())));
    const url = server.resolvedUrls!.local[0]!;
    const go = async (drive: string) => {
      lines.length = 0;
      await page.goto(`${url}?drive=${encodeURIComponent(drive)}`);
      await expect.poll(() => lines.at(-1), { timeout: 15_000 }).toMatch(/done, held at frame|did not run|could not be read/);
      return lines.slice();
    };
    const played = await go(`press('Space');press('Space');until(GameState.phase == 'playing');read(count(Brick) > 0)`);
    expect(played).toEqual([
      '[scenoco] press("Space") → done',
      '[scenoco] press("Space") → done',
      expect.stringMatching(/^\[scenoco\] until\(GameState\.phase == "playing"\) → \{"met":true/),
      '[scenoco] read(count(Brick) > 0) → true',
      expect.stringMatching(/^\[scenoco\] done, held at frame \d+/),
    ]);

    // Data, never code: no way from a field to Function, and no calls but the lookups.
    expect((await go(`read(GameState.constructor)`))[0]).toMatch(/does not read constructor/);
    expect((await go(`read(fetch('/'))`))[0]).toMatch(/fetch\(\) is not something drive calls/);

    // What a page on another site would send: the editor's endpoints say no.
    const from = { 'sec-fetch-site': 'cross-site' };
    expect((await fetch(`${url}__scenoco/set`, { method: 'POST', headers: from, body: '{}' })).status).toBe(403);
  }, 60_000);

  it("loads a scene by its name from the page, and names the ones there are", async () => {
    const seen = await page.evaluate(async () => {
      const names = await __scenoco.scenes!();
      await __scenoco.load!('Level2');
      const active = await __scenoco.eval!('SceneManager.activeScene.name');
      const refused = await __scenoco.load!('Level9').then(() => '', (e: Error) => e.message);
      return { names, active, refused };
    });
    expect(seen.names).toEqual(expect.arrayContaining(['Level1', 'Level2', 'Level3', 'Run']));
    expect(seen.active).toBe('Level2');
    expect(seen.refused).toMatch(/no scene is exported as Level9\. The project's scenes: .*Level2/);
  }, 60_000);
});
