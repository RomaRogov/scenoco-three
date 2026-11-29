# Project

- `src/scenes/` holds scenes and prefabs (`.tsx`), `src/` the scripts; `src/main.ts` starts it.
- `npm run check` checks the types and the scenes, and says each problem with its fix; `npm run dev` serves the game.

# How SceNoCo works

Unity's model on three.js, written as TSX scenes — there is no React — and TypeScript scripts. Three's
classes import from `three`, SceNoCo's from `@scenoco-three/core`; everything else is plain three.js,
TypeScript and the DOM. Every signature is in `node_modules/@scenoco-three/core/API.md`, on one page; tests
have their own, `TESTING.md` beside it.

| Unity | Here |
| --- | --- |
| Scene | `.tsx` function returning `<Scene>` |
| Prefab | `prefab(() => <Mesh>…</Mesh>)`, one root |
| Prefab instance | the prefab's tag, its Transform and overrides on it: `<Coin position={[2, 0, 0]} value={5} />` |
| GameObject, built-in component | three.js tag: `<Mesh>`, `<BoxGeometry args={[1, 1, 1]} />` |
| MonoBehaviour | `class X extends Behaviour<Mesh>` in a `.ts` file |
| Add Component | the class's tag inside a node |
| Inspector | attributes: a property, a script's public field, a prefab's prop |

A tag is `new` of its class (`args` are the constructor's), an attribute sets that property, R3F's way:
`position={[0, 1, 0]}`, `color="#ff8800"`; a dashed name reaches inside, `shadow-mapSize={[2048, 2048]}`.
Geometry and material attach to their parent by themselves; any other value that is not a node says where,
`attach="fog"`. A behaviour's tag makes it a component of its parent, its attributes its public fields. A prefab's tag places a
copy: its `position`, `rotation`, `scale` and `name` are the root's, its children are added to that copy, and
any other attribute is a prop of the prefab or overrides the copy's field of that name. `.tsx` files only
declare — no loops, branches or calls; `npm run check` says what to write instead.

Scripts are Unity's, in camelCase: `this.startCoroutine(this.blink())` runs a `*blink()`
that yields `new WaitForSeconds(0.5)`; `instantiate(Spark, { position: this.node.position.clone() })` places a
prefab; `SceneManager.load(Level2)` changes level. Their hooks — `awake`, `onEnable`, `start`, `fixedUpdate`,
`update(dt)`, `lateUpdate`, `onDisable`, `onDestroy` — and lookups, `destroy` and `Input` are Unity's too;
`this.node` is the object a script is on.

Their order is Unity's. A scene is built whole first — every object made, every attribute set — then each
behaviour's `awake` and `onEnable` run; another's `awake` may not have run yet, so read what it sets up in
`start`. `instantiate` wakes a copy at once and starts it next frame: set its fields in between. `destroy`
takes effect at the end of the frame. Every `update` runs before any `lateUpdate`, between scripts in no
promised order: what shows what the updates changed — a HUD, a following camera — reads it in `lateUpdate`.

## When the game needs it

**Links.** A ref made in the scene function links two objects: `const player = ref<Mesh>()`,
`<Mesh ref={player}>`, `<Follow target={player} />`; the field holds the object, `target: Mesh | null = null`.
A prefab or a scene is a setting too: `projectile: Prefab | null = null`, `next: (() => unknown) | null = null`.

**Levels are the user's to edit.** What a designer arranges is one element per object in a scene —
`<Brick position={[2.5, -1, 0]} hits={2} />` — never an array or a loop, so the editor can move it.

**Starting.** `play(Main)` in `main.ts`; the scene's first visible camera draws it, so a scene holds its
camera. On every resize that camera is fitted to the canvas: a perspective one's aspect is set; an
orthographic one keeps its top and bottom and spreads left and right to the canvas's shape. `game.renderer`
is three's, configured as three.js documents it.

**Loading.** `SceneManager.load(Level2)` lets the frame finish, builds the new scene, then destroys the old
one — all but what `dontDestroyOnLoad` kept, and what `instantiate` placed in it — and the new scene's
background, environment and fog are what draws. Its `start` runs the next frame.

**Where three.js differs from Unity.** Right-handed: x right, y up, z towards the viewer. Rotations are
radians. `transform.position` is `this.node.getWorldPosition(v)`; a destroyed object is `node.isDestroyed`.
The number of lights is compiled into materials: keep a scene's lights for its life, dim one with
`intensity = 0`.

**Input.** Keys by Unity's `KeyCode` or as written — `Input.getKey(KeyCode.Space)`, `Input.getKey('Space')`;
axes and buttons as Unity's Input Manager has them — `getAxis('Horizontal')`, `getButtonDown('Jump')`. A
gamepad feeds them: the left stick the axes, A Fire1 and Submit, B Fire2 and Cancel. A page's `<button data-button="Pause">` reads as
`getButtonDown('Pause')`: give every control one, since a phone has no keys.

**Time and motion.** `Time.timeScale = 0` pauses the game's clock: `dt`, coroutines and physics. A value going
from A to B is a tween, shaped as DOTween's: `this.node.doMove(to, 0.5)`. Tweens start by themselves on the
game's clock, chain — `.setEase(Ease.OutBack).onComplete(…)`, `Tween.sequence()` — and end with their node;
a coroutine waits for one with `yield tween.waitForCompletion()`. `Random` is one seeded generator:
`Random.initState(level)` repeats a layout.

**UI** is Unity's UI Toolkit written in HTML: `index.html` is the UXML, its `<style>` the USS. One root,
`<div id="ui">`, is scaled by `<UIDocument referenceResolution={[1280, 720]} />` in the scene, as Scale With
Screen Size does: a CSS `px` is a reference pixel. Elements are `div` and `button`; an image is a
`background-image`; a repeated item is a `<template>`, cloned — no `innerHTML`. A script finds an element by
`id` once, in `awake`, writes `textContent`, and shows state with classes; hidden is
`#ui .hidden { display: none }`. The root lets the pointer through; a control says `pointer-events: auto`.
The UI outlives a scene: what a scene's script shows, it hides again in `onDestroy`. CSS is USS's: flexbox,
every `div` a column; `position` with `left` and `top`; `px` and `%`; `:hover`, `:active`. Not there: `em`,
`vw`, `calc`, `gap`, grid, `z-index`, `@media`, `@keyframes`, gradients, `box-shadow`. Motion is a class whose
CSS has a `transition`.

**Assets.** `const hero = sharedModel('/hero.glb')` above the scene; `export const Hero = prefab(hero)`.
`sharedTexture(url)` for a texture. What a node's own elements built is freed when it is destroyed; what a
scene only names in a prop is not. A model's clips play through an `Animator` on its root, with no
controller: the states are the clips' names, and each loops.

**Packages** in Unity's shape: `rapier` (3D physics), `box2d` (2D physics), `particles`, `audio`,
`splines`, `terrain`, `postprocessing`. `npm install @scenoco-three/<name>`, then read its `API.md`.

**Checking it.** In development, `window.__scenoco` drives the running game from the page — `help()`
lists it — on a clock it holds, so a browser test steps frames rather than waiting on real time:
`page.evaluate(() => __scenoco.ready())`, then `press('Space')`, `stepSeconds(1)`,
`until('GameState.lives < 3')`, `eval('GameState.score')`, `click('Goblin')` where one is drawn, and
`highlight('Goblin')` to outline them in a screenshot. Every call names objects alike — `'#gate'`, `'Goblin'`
or the class, or the object itself — and its `until` answers `{ met, frames }`. Under Playwright the
development bar is hidden, so the canvas fills the window. `simulate(Main)` runs the game with no canvas,
started, for a Vitest test: `until` answers true or false; one runs at a time; its UI is there only with
`simulate(Main, { page })`, `import page from '../index.html?raw'`. Both are in
`node_modules/@scenoco-three/core/TESTING.md`: read it when writing tests.
