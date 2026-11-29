# API

Every public signature of `@scenoco-three/core`; how it works is in `AGENTS.md`, testing in
[`TESTING.md`](TESTING.md). Everything else is three.js's. Semantic versioning covers both files; the exports
for packages and the editor (`System`, `service`, `declareMessages`, `wake`, `writtenOf`, `Runtime`) are not here.

## Scenes and prefabs

```ts
function ref<T>(): { current: T | null };
function prefab<F extends Function>(build: F): F;          // one root; props typed by their defaults: ({ width = 1 }) => …
function prefab(model: Model): Prefab;
type Prefab<T extends Object3D = Object3D>;                 // a prefab as a field's type: projectile: Prefab | null = null
function instantiate<T extends Object3D>(prefab: Prefab<T> | Model, options?: {
  parent?: Object3D;                                        // default: the active scene
  position?: Vector3 | [number, number, number];
  rotation?: Euler | [number, number, number];
  quaternion?: Quaternion;
}): T;
function sourceOf(made: object): { fileName: string; lineNumber: number; columnNumber: number } | undefined;   // dev only
```

## Starting

```ts
function play(scene: () => unknown, options?: {
  container?: HTMLElement;                                  // default document.body
  fixedDelta?: number;
  renderer?: WebGLRenderer;                                 // for what only its constructor sets: { alpha: true }
  autoCamera?: boolean;                                     // false: no camera picked or fitted
}): Game;
interface Game {
  readonly scene: Scene;
  camera: PerspectiveCamera | OrthographicCamera | null;
  readonly renderer: WebGLRenderer;
  render: () => void;                                       // replace to draw another way: () => composer.render()
  dispose: () => void;
}
function gameOf(node: Object3D): Game | null;               // null under simulate
```

## Behaviours

```ts
abstract class Behaviour<N extends Object3D = Object3D> {
  readonly node: N;
  enabled: boolean;
  readonly isActiveAndEnabled: boolean;
  readonly isDestroyed: boolean;
  readonly camera: PerspectiveCamera | OrthographicCamera;  // Camera.main

  awake?(): void;  onEnable?(): void;  start?(): void;
  fixedUpdate?(dt: number): void;  update?(dt: number): void;  lateUpdate?(dt: number): void;
  onDisable?(): void;  onDestroy?(): void;
  onValidate?(): void;                                      // after the editor changed a field

  getComponent<T>(type: BehaviourType<T>): T | null;
  getComponents<T>(type: BehaviourType<T>): T[];
  getComponentInChildren<T>(type: BehaviourType<T>): T | null;
  getComponentsInChildren<T>(type: BehaviourType<T>): T[];
  getComponentInParent<T>(type: BehaviourType<T>): T | null;

  listen<A extends unknown[]>(event: Event<A>, fn: (...args: A) => void): void;   // unsubscribes on destroy
  startCoroutine(body: Generator<unknown, unknown, any>): Coroutine;
  stopCoroutine(c: Coroutine): void;
  stopAllCoroutines(): void;
}
```

## Coroutines and time

```ts
type Yieldable = null | WaitForSeconds | WaitForSecondsRealtime | WaitUntil | WaitWhile
  | CustomYieldInstruction | YieldInstruction | Coroutine | Promise<unknown>;   // null: one frame
class Coroutine { readonly isDone: boolean; stop(): void }

const Time: {
  readonly deltaTime: number;                               // fixedDeltaTime inside fixedUpdate
  readonly time: number;
  timeScale: number;
  readonly unscaledDeltaTime: number;  readonly unscaledTime: number;
  readonly fixedDeltaTime: number;  readonly frameCount: number;
};
```

## Input

```ts
const Input: {
  getKey(key: KeyCode | KeyName): boolean;  getKeyDown(key: KeyCode | KeyName): boolean;  getKeyUp(key: KeyCode | KeyName): boolean;
  getMouseButton(b?: MouseButton): boolean;  getMouseButtonDown(b?: MouseButton): boolean;  getMouseButtonUp(b?: MouseButton): boolean;
  getAxis(axis: AxisName): number;                          // smoothed
  getAxisRaw(axis: AxisName): number;                       // -1, 0, 1
  getButton(name: ButtonName): boolean;  getButtonDown(name: ButtonName): boolean;  getButtonUp(name: ButtonName): boolean;
  setAxis(axis: AxisName, value: number | null): void;      // a virtual stick; null hands it back
  setButton(name: ButtonName, down: boolean | null): void;
  readonly overriddenAxes: AxisName[];
  getJoystickNames(): string[];
  readonly mousePosition: Vector2;                          // CSS pixels on the canvas
  readonly pointer: Vector2;                                // normalized device coordinates
  readonly mouseDelta: Vector2;  readonly mouseScrollDelta: Vector2;
};
const KeyCode: { A … Z; Alpha0 … Alpha9; F1 … F12; LeftArrow; RightArrow; UpArrow; DownArrow;
  Space; Return; Escape; Tab; Backspace; LeftShift; LeftControl; …; JoystickButton0 … JoystickButton19 };
type KeyName;                                               // a key as written, any case: 'Space', 'a', 'Enter', 'ArrowUp'
type ButtonName;                                            // 'Fire1' 'Fire2' 'Fire3' 'Jump' 'Submit' 'Cancel', or a data-button's
const MouseButton: { Left: 0; Middle: 1; Right: 2 };
const AXES: Record<AxisName, …>;  const AXIS_NAMES: AxisName[];
```

## Lookups, messages and events

```ts
type BehaviourType<T extends Behaviour = Behaviour> = abstract new () => T;
type ConstructableBehaviour<T extends Behaviour = Behaviour> = new () => T;
type BehaviourInit<T>;                                      // its public fields, each optional
function destroy(target: Object3D | Behaviour): void;
function findObjectOfType<T>(type: BehaviourType<T>): T | null;
function findObjectsOfType<T>(type: BehaviourType<T>): T[];
function sendMessage(node: Object3D, method: string, ...args: unknown[]): void;
function broadcastMessage(node: Object3D, method: string, ...args: unknown[]): void;
function addComponent<T>(node: Object3D, type: ConstructableBehaviour<T>, init?: BehaviourInit<T>): T;
function getComponent<T>(node: Object3D, type: BehaviourType<T>): T | null;   // and getComponents, getComponentInChildren,
                                                                              // getComponentsInChildren, getComponentInParent
interface Object3D {                                        // three's, with Unity's GameObject members
  getComponent, getComponents, getComponentInChildren, getComponentsInChildren, getComponentInParent, addComponent;
  readonly isDestroyed: boolean;
  readonly scene: Scene | null;                             // gameObject.scene
}

class Event<A extends unknown[] = []> {
  emit(...args: A): void;
  on(fn: (...args: A) => void): void;  off(fn): void;  once(fn): void;  clear(): void;
}
```

## Loading scenes

```ts
const SceneManager: {
  load(scene: () => unknown): void;
  loadAdditive(scene: () => unknown): void;
  loadAsync(scene: () => Promise<() => unknown>): Promise<void>;   // () => import('./Level3').then((m) => m.Level3)
  sceneLoaded: Event<[scene: Scene]>;
  readonly activeScene: Scene | null;                       // .name is the scene function's
};
function dontDestroyOnLoad(target: Object3D | Behaviour): void;
```

## Tweens

```ts
interface Object3D {
  doMove(to, s): Tween;  doMoveX/Y/Z(to, s): Tween;         // world position
  doLocalMove(to, s): Tween;  doLocalMoveX/Y/Z(to, s): Tween;
  doRotate(angles, s, mode?: RotateMode): Tween;  doLocalRotate(angles, s, mode?: RotateMode): Tween;   // Vector3: degrees, Euler: radians
  doRotateQuaternion(q, s): Tween;  doLocalRotateQuaternion(q, s): Tween;  doLookAt(worldPoint, s): Tween;
  doScale(to: number | Vector3, s): Tween;  doScaleX/Y/Z(to, s): Tween;
  doJump(to, power, jumps, s): Tween;  doLocalJump(to, power, jumps, s): Tween;
  doPunchPosition/Rotation/Scale(amount: Vector3, s, vibrato = 10, elasticity = 1): Tween;
  doShakePosition/Rotation/Scale(s, strength = 1, vibrato = 10): Tween;
  doKill(complete?): void;  doComplete(): void;
}
interface Material { doColor(color, s): Tween; doFade(opacity, s): Tween; doFloat(to, property: string, s): Tween }
interface Light { doColor(color, s): Tween; doIntensity(to, s): Tween }
interface PerspectiveCamera { doFieldOfView(to, s): Tween }
interface OrthographicCamera { doOrthoSize(to, s): Tween }

class Tween {
  static to<T extends Tweenable>(get: () => T, set: (value: T) => void, to: T, duration: number): Tween;
  static float(from: number, to: number, duration: number, fn: (value: number) => void): Tween;
  static delayedCall(seconds: number, fn: () => void): Tween;
  static sequence(): Sequence;
  static kill(target: object, complete?: boolean): void;  static killAll(complete?: boolean): void;
  timeScale: number;
  setEase(ease: EaseFunction): this;                        // Ease.OutQuad by default
  setDelay(seconds: number): this;
  setLoops(loops: number, type?: LoopType): this;           // -1: for ever
  setRelative(relative?: boolean): this;
  from(value?: Tweenable): this;
  setUpdate(unscaled: boolean): this;                       // true: real time
  setLink(link: Object3D | Behaviour): this;                // ends with it
  setAutoKill(autoKill: boolean): this;
  setTarget(target: object): this;                          // what Tween.kill finds it by
  onStart(fn): this;  onUpdate(fn): this;  onStepComplete(fn): this;  onComplete(fn): this;  onKill(fn): this;
  pause(): this;  play(): this;  restart(): this;  complete(): this;  kill(complete?: boolean): void;
  isActive(): boolean;  isPlaying(): boolean;
  waitForCompletion(): WaitUntil;
}
class Sequence extends Tween {
  append(tween: Tween): this;  prepend(tween: Tween): this;  join(tween: Tween): this;  insert(at: number, tween: Tween): this;
  appendInterval(seconds: number): this;  appendCallback(fn: () => void): this;  insertCallback(at: number, fn: () => void): this;
}
const Ease;                                                 // Linear; In, Out, InOut of Sine Quad Cubic Quart Quint Expo Circ Elastic Back Bounce
const LoopType: { Restart; Yoyo; Incremental };
const RotateMode: { Fast; FastBeyond360 };
```

## Math, Random and Screen

```ts
const Mathf: {
  round(v): number;                                         // a half to the even number: 2.5 → 2
  clamp(v, min, max): number;  clamp01(v): number;  lerp(a, b, t): number;  lerpUnclamped(a, b, t): number;
  inverseLerp(a, b, v): number;  smoothStep(from, to, t): number;  moveTowards(current, target, maxDelta): number;
  repeat(t, length): number;  pingPong(t, length): number;  deltaAngle(a, b): number;  lerpAngle(a, b, t): number;
  approximately(a, b): boolean;
  perlinNoise(x, y): number;                                // about 0..1
};
const Random: {
  initState(seed): void;  state: RandomState;
  readonly value: number;                                   // 0 up to 1
  range(min, max): number;  rangeInt(min, max): number;     // max excluded
  readonly insideUnitCircle: Vector2;  readonly insideUnitSphere: Vector3;  readonly onUnitSphere: Vector3;   // a new one each read
  readonly rotation: Quaternion;
  colorHSV(hueMin?, hueMax?, satMin?, satMax?, valueMin?, valueMax?): Color;
};
const Screen: { readonly width: number; readonly height: number };   // CSS pixels of the canvas
```

## UI

```ts
class UIDocument extends Behaviour {
  element: string;                                          // the root element's id: 'ui'
  referenceResolution: Vector2;
  match: number;                                            // 0 the screen's width, 1 its height
  readonly rootVisualElement: HTMLElement;
  readonly scale: number;                                   // screen pixels per reference pixel
}
```

## Quality and saved data

```ts
const QualitySettings: {
  levels: QualityLevel[];                                   // lowest first: Low, Medium, High
  readonly names: string[];
  getQualityLevel(): number;
  setQualityLevel(index: number): void;
  activeQualityLevelChanged: Event<[previous: number, current: number]>;
  readonly shadows: ShadowQuality;  readonly renderScale: number;  readonly postProcessing: boolean;
};
interface QualityLevel {
  name: string;
  shadows: ShadowQuality;                                   // Disable, HardOnly, All
  renderScale: number;                                      // times the pixel ratio the game set up
  postProcessing: boolean;
}
const PlayerPrefs: {
  getInt(key, defaultValue = 0): number;  setInt(key, value): void;
  getFloat(key, defaultValue = 0): number;  setFloat(key, value): void;
  getString(key, defaultValue = ''): string;  setString(key, value): void;
  hasKey(key): boolean;  deleteKey(key): void;  deleteAll(): void;  save(): void;
};
```

## Assets and models

```ts
function sharedTexture(url: string, settings?: TextureSettings): Texture;
function sharedModel(url: string, settings?: ModelSettings): Model;   // a glTF; loaded before the first scene
type ModelSettings = { castShadow?: boolean; receiveShadow?: boolean };
class Model extends Asset<GLTF> { castShadow: boolean; receiveShadow: boolean; readonly clips: AnimationClip[]; instantiate(): Object3D }
class Animator extends Behaviour {
  speed: number;
  play(stateName: string, layer?: number, normalizedTime?: number): void;
  crossFade(stateName: string, normalizedTransitionDuration: number): void;
  crossFadeInFixedTime(stateName: string, fixedTransitionDuration: number): void;
  getCurrentAnimatorStateInfo(layer?: number): { length: number; normalizedTime: number; speed: number; isName(name: string): boolean };
  isInTransition(layer?: number): boolean;
}
abstract class Asset<T> { readonly url: string; readonly isLoaded: boolean; readonly value: T; load(): Promise<T> }
function loadAssets(...assets: Loadable[]): Promise<void>;
```
