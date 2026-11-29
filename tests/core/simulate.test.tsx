import { describe, expect, it, vi } from 'vitest';
import { Mesh, OrthographicCamera, PerspectiveCamera, Scene } from 'three';
import { threePort } from '../../packages/core/src/port';
import { Vector3 } from 'three';
import { Behaviour, Input, KeyCode, SceneManager, Screen, Time, findObjectOfType, findObjectsOfType, simulate } from '@scenoco-three/core';

class GameState extends Behaviour {
  phase: 'ready' | 'playing' = 'ready';
  ended = false;
  override update() {
    if (this.phase === 'ready' && Input.getKeyDown(KeyCode.Space)) this.phase = 'playing';
  }
  override onDestroy() {
    this.ended = true;
  }
}

class Walker extends Behaviour<Mesh> {
  override update(dt: number) {
    this.node.position.x += Input.getAxisRaw('Horizontal') * 2 * dt;
  }
}

const Main = () => (
  <Scene>
    <PerspectiveCamera />
    <GameState />
    <Mesh name="hero">
      <Walker />
    </Mesh>
  </Scene>
);

describe('simulate', () => {
  it("runs a scene with no canvas: a test steps it, presses keys and reads the game's rules", () => {
    const game = simulate(Main);
    const state = findObjectOfType(GameState)!;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(game.until(() => state.phase === 'playing', 30)).toBe(false); // nothing pressed, nothing starts
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^simulate: until\(\(\) => state\.phase === .playing.\) was still false after 30 frames\. Pass more: until\(condition, 120\)\.$/));
    warn.mockRestore();
    game.press(KeyCode.Space);
    expect(state.phase).toBe('playing');

    game.keyDown(KeyCode.RightArrow);
    game.step(60);
    game.keyUp(KeyCode.RightArrow);
    expect(game.scene.getObjectByName('hero')!.position.x).toBeCloseTo(2, 5); // 2 units a second, one second
    expect(game.camera).toBeInstanceOf(PerspectiveCamera);

    game.dispose();
    expect(state.ended).toBe(true);
  });

  it('names a second copy of three.js, where instanceof fails silently', () => {
    // What another copy's Scene looks like from here: an Object3D by its flag, not by its class.
    const Other = () => ({ isObject3D: true, type: 'Scene' }) as never;
    expect(() => simulate(Other)).toThrow(/another copy of three\.js.*npm ls three.*dedupe: \['three'\]/);
  });

  it('takes a pointer as the page does: pixels of its size, a press, a drag, a release, and a button by name', () => {
    const seen: string[] = [];
    class Drag extends Behaviour {
      override update() {
        if (Input.getMouseButtonDown()) seen.push(`down ${Input.mousePosition.x},${Input.mousePosition.y}`);
        if (Input.getMouseButtonUp()) seen.push(`up ${Input.mousePosition.x}`);
        if (Input.getButtonDown('NextLevel')) seen.push('next');
      }
    }
    const game = simulate(
      () => (
        <Scene>
          <PerspectiveCamera position={[0, 0, 10]} />
          <Drag />
        </Scene>
      ),
      { size: [400, 800] },
    );
    game.step();
    expect(Screen.width).toBe(400);
    expect((game.camera as PerspectiveCamera).aspect).toBe(0.5);
    const [x, y] = game.worldToScreen(new Vector3(0, 0, 0));
    expect([x, y]).toEqual([200, 400]);
    game.pointerDown(x, y);
    game.step();
    expect(Input.pointer.toArray()).toEqual([0, 0]);
    game.pointerUp();
    game.step();
    game.swipe([200, 400], [300, 400], 4);
    game.click('NextLevel');
    expect(seen).toEqual(['down 200,400', 'up 200', 'down 225,400', 'up 300', 'next']);
    game.dispose();
    expect(Screen.width).toBe(1920);
  });

  it('says how to write a camera when the scene has none to see from', () => {
    const game = simulate(() => <Scene />);
    expect(() => game.worldToScreen(new Vector3())).toThrow('Put one in it: <PerspectiveCamera position={[0, 2, 6]} />');
    game.dispose();
  });

  it('disposes the game before it when a test did not: the next one finds only its own', () => {
    simulate(Main);
    const first = findObjectOfType(GameState)!;
    const game = simulate(Main);
    expect(first.ended).toBe(true);
    expect(findObjectsOfType(GameState)).toHaveLength(1);
    game.dispose();
  });

  it('takes what a test tends to write: started on return, seconds or frames, update, find by class or name, destroy, the scene loaded', () => {
    class Spawn extends Behaviour<Mesh> {
      override start() {
        this.node.position.set(5, 0, 0);
      }
    }
    simulate(() => (<Scene><Mesh name="spawned"><Spawn /></Mesh></Scene>));
    expect(findObjectOfType(Spawn)!.node.position.x).toBe(5); // a test that moves it now is not undone by its start

    const game = simulate(Main);
    const start = Time.frameCount;
    game.stepSeconds(1.5);
    expect(Time.frameCount - start).toBe(90);
    game.stepFrames(3);
    game.step(0.1); // not a whole count: seconds
    game.update();
    expect(Time.frameCount - start).toBe(100);

    expect(game.find(GameState)).toBe(findObjectOfType(GameState));
    expect(game.find('Walker')).toBeInstanceOf(Walker);
    expect(game.findAll('Walker')).toHaveLength(1);
    expect(game.find('Nothing')).toBeNull();
    expect(game.findObjectOfType('Walker')).toBe(game.find(Walker)); // Unity's names too
    expect(game.findObjectsOfType(Walker)).toEqual(game.findAll(Walker));

    expect(game.currentScene).toBe(Main);
    expect(SceneManager.activeScene!.name).toBe('Main');
    game.destroy();
    expect(game.find(GameState)).toBeNull();
  });

  it('fits an orthographic camera only to a size there is: a canvas not laid out yet leaves it as written', () => {
    const camera = new OrthographicCamera(-6, 6, 6, -6, 0.1, 100);
    threePort.fitCamera(camera, 0, 0);
    expect([camera.left, camera.right]).toEqual([-6, 6]);
    threePort.fitCamera(camera, 800, 400);
    expect([camera.left, camera.right]).toEqual([-12, 12]);
  });
});
