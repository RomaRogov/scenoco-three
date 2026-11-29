# Testing

Every signature for tests; how they work is in `AGENTS.md`.

## simulate: the game in a test, no browser

```ts
function simulate(scene: () => unknown, options?: {
  fixedDelta?: number;
  size?: [number, number];                                  // the screen in pixels; default 1920×1080
  page?: string;                                            // the page as text, for its UI: import page from '../index.html?raw'
}): Simulation;
interface Simulation {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera | OrthographicCamera | null;
  readonly currentScene: (() => unknown) | null;            // the scene function loaded last
  step(frames?: number, dt?: number): void;                 // a count that is not whole is seconds
  stepFrames(frames?: number, dt?: number): void;
  stepSeconds(seconds: number): void;                       // at 60 frames a second
  update(dt?: number): void;
  find<T>(type: BehaviourType<T> | string): T | null;
  findAll<T>(type: BehaviourType<T> | string): T[];
  until(condition: () => boolean, maxFrames?: number): boolean;   // whether it came true; 600 frames by default
  press(key: KeyCode | KeyName, frames?: number): void;     // held 6 frames
  keyDown(key: KeyCode | KeyName): void;
  keyUp(key: KeyCode | KeyName): void;
  click(target: [x: number, y: number] | string): void;     // a point in pixels, or a data-button's name
  pointerDown(x: number, y: number): void;  pointerMove(x: number, y: number): void;  pointerUp(): void;
  swipe(from: [number, number], to: [number, number], frames?: number): void;
  worldToScreen(position: Vector3): [number, number];
  dispose(): void;
}
```

## window.__scenoco: the running game, in the browser

```ts
type BridgeTarget = string | BehaviourType | Behaviour | Node;   // '#gate', 'Goblin' or Goblin, a behaviour, a node

interface ScenocoBridge {                                   // import type { ScenocoBridge } from '@scenoco-three/core'
  help(): string;
  ready(): Promise<BridgeClock>;
  clock(): BridgeClock;  pause(): BridgeClock;  play(): BridgeClock;
  step(frames?: number): Promise<BridgeClock>;  stepFrames(frames?: number): Promise<BridgeClock>;
  stepSeconds(seconds: number): Promise<BridgeClock>;
  until(code: string, maxFrames?: number): Promise<BridgeClock & { met: boolean; frames: number }>;
  watch(fields: string[], frames?: number, every?: number): Promise<Record<string, unknown>[]>;
  eval(code: string): unknown;                              // with await or return, a promise
  find(type: string | BehaviourType): Behaviour | null;  findAll(type: string | BehaviourType): Behaviour[];
  node(name: string): Node | null;
  telemetry(target: BridgeTarget): TelemetryRow[] | TelemetryNode;
  outline(depth?: number): string;
  set(path: string, value?: unknown): Record<string, unknown>;   // set('Ship.speed', 9); no value clears it
  scenes(): Promise<string[]>;  load(name: string): Promise<BridgeClock>;
  reload(seed?: number): Promise<BridgeClock>;
  view(options: { cameraPos: number[]; lookAt?: number[] | BridgeTarget; fov?: number } | null): Promise<BridgeClock>;
  highlight(target: BridgeTarget | null, color?: string): Promise<number>;
  press(key: string, frames?: number): Promise<void>;  keyDown(key: string): void;  keyUp(key: string): void;
  click(target: BridgeTarget | number, y?: number): Promise<void>;   // a data-button's name, an object, or a point
  pointerDown(target: BridgeTarget | number, y?: number): void;  pointerMove(x: number, y: number): void;  pointerUp(): void;
  swipe(from: [number, number], to: [number, number], frames?: number): Promise<void>;
  screenPoint(target: BridgeTarget): [number, number] | null;   // window pixels, for page.mouse
}
interface BridgeClock { held: boolean; time: number; frame: number; timeScale: number }
interface TelemetryRow { on: string; at: number[]; [field: string]: unknown }
interface TelemetryNode { type: string; name: string; position: number[]; worldPosition: number[]; rotation: number[];
  scale: number[]; visible: boolean; children: number; behaviours: Record<string, Record<string, unknown>> }
```
