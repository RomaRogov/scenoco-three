import { afterEach, describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera, Scene } from 'three';
import { Screen, UIDocument, simulate } from '@scenoco-three/core';

afterEach(() => vi.unstubAllGlobals());

describe('UIDocument', () => {
  it("lays the page's UI out at its reference resolution and scales it to the screen, as Unity's Scale With Screen Size does", () => {
    const root = { style: {} as Record<string, string> };
    vi.stubGlobal('document', { getElementById: (id: string) => (id === 'hud' ? root : null) });
    const game = simulate(() => (
      <Scene>
        <PerspectiveCamera />
        <UIDocument element="hud" referenceResolution={[1280, 720]} match={0.5} />
      </Scene>
    ));
    game.step();
    // With no window, Screen is 1920×1080: half again the reference, both ways.
    expect([Screen.width, Screen.height]).toEqual([1920, 1080]);
    expect(root.style).toMatchObject({ width: '1280px', height: '720px', scale: '1.5', transformOrigin: '0 0', pointerEvents: 'none' });
    game.dispose();
  });

  it('under simulate with no page, says to give the test the page', () => {
    vi.stubGlobal('document', { getElementById: () => null });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    let thrown = '';
    try {
      simulate(() => (<Scene><PerspectiveCamera /><UIDocument element="no-such-ui" /></Scene>)).step();
    } catch (e) {
      thrown = (e as Error).message;
    }
    const said = [thrown, ...error.mock.calls.flat().map(String)].join('\n');
    error.mockRestore();
    expect(said).toMatch(/no element id="no-such-ui"\. Under simulate\(\), give the test the game's page: import page from '\.\.\/index\.html\?raw'; simulate\(Main, \{ page \}\)/);
  });
});
