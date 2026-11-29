import { afterEach, describe, expect, it } from 'vitest';
import { BoxGeometry, Color, DirectionalLight, Fog, Group, Mesh, MeshStandardMaterial, Object3D, Scene, Vector3 } from 'three';
import { Runtime, wake } from '@scenoco-three/core';
import { Behaviour, instantiate, prefab, ref, type Prefab, type Ref } from '@scenoco-three/core';
import { jsx } from '@scenoco-three/core/jsx-runtime';

const runtimes: Runtime[] = [];
afterEach(() => runtimes.splice(0).forEach((r) => r.dispose()));
function run(scene: Scene): Runtime {
  const runtime = new Runtime(scene);
  runtimes.push(runtime);
  wake(scene);
  return runtime;
}

class Aim extends Behaviour {
  target: Group | null = null;
  seen: Group | null = null;
  override awake() {
    this.seen = this.target;
  }
}

class Launcher extends Behaviour {
  shot: Prefab<Group> | null = null;
  fire(): Group {
    return instantiate(this.shot!, { parent: this.node });
  }
}

class Holder extends Behaviour {
  target: Ref<Group> = ref();
}

describe('TSX on three.js', () => {
  it('builds what it says: args, R3F-style values, dashed paths, attach — a node attached is in the scene too', () => {
    const light = ref<DirectionalLight>();
    const scene = (
      <Scene>
        <Color attach="background" args={['#0b1020']} />
        <Fog attach="fog" args={['#000000', 1, 9]} />
        <DirectionalLight ref={light} position={[1, 2, 3]} castShadow shadow-mapSize={[512, 256]}>
          <Object3D attach="target" position={[0, -1, 0]} />
        </DirectionalLight>
        <Mesh scale={2} rotation={[0, Math.PI, 0]}>
          <BoxGeometry args={[1, 2, 3]} />
          <MeshStandardMaterial color="#ff8800" />
        </Mesh>
      </Scene>
    ) as Scene;
    expect((scene.background as Color).getHexString()).toBe('0b1020');
    expect(scene.fog).toBeInstanceOf(Fog);
    expect(light.current!.position.toArray()).toEqual([1, 2, 3]);
    expect(light.current!.shadow.mapSize.toArray()).toEqual([512, 256]);
    // Its target is its child: it shines straight down from wherever it is moved.
    expect(light.current!.target.parent).toBe(light.current);
    scene.updateMatrixWorld();
    expect(light.current!.target.getWorldPosition(new Vector3()).toArray()).toEqual([1, 1, 3]);
    const mesh = scene.children[1] as Mesh<BoxGeometry, MeshStandardMaterial>;
    expect(mesh.scale.toArray()).toEqual([2, 2, 2]);
    expect(mesh.geometry.parameters).toMatchObject({ width: 1, height: 2, depth: 3 });
    expect(mesh.material.color.getHexString()).toBe('ff8800');
  });

  it('makes behaviours components of their parent, linked by typed refs read at awake', () => {
    const target = ref<Group>();
    const scene = (
      <Scene>
        <Group>
          <Aim target={target} />
        </Group>
        <Group ref={target} />
      </Scene>
    ) as Scene;
    run(scene);
    const aim = scene.children[0]!.getComponent(Aim)!;
    expect(aim.seen).toBe(target.current);
  });

  it('instantiates a prefab by calling it: a fresh tree each time, awake before it returns', () => {
    const Prefab = prefab(() => (
      <Group>
        <Aim />
      </Group>
    ));
    const scene = new Scene();
    run(scene);
    const a = instantiate(Prefab, { position: [1, 0, 0] });
    const b = instantiate(Prefab);
    expect(a).not.toBe(b);
    expect(a.parent).toBe(scene);
    expect(a.position.x).toBe(1);
    expect(a.getComponent(Aim)).not.toBe(b.getComponent(Aim));
  });

  it('places and names a prefab tag’s root as a Unity instance; a plain function is a component, all props', () => {
    const seen: object[] = [];
    const Tower = prefab((props: { level: number }) => (seen.push({ ...props }), <Group name="tower" />));
    const link = ref<Group>();
    const tower = (<Tower level={2} position={[1, 0, 2]} name="north tower" ref={link} />) as unknown as Group;
    expect(tower.position.toArray()).toEqual([1, 0, 2]);
    expect(tower.name).toBe('north tower');
    expect(link.current).toBe(tower); // a prefab tag's ref is its root
    expect(seen).toEqual([{ level: 2 }]);

    const Pair = prefab(() => (
      <>
        <Group />
        <Group />
      </>
    ));
    expect(() => <Pair />).toThrow('returns 2 elements: a prefab is one whole thing — wrap them in one <Group>.');

    const Label = (props: { name: string }) => (seen.push(props), <Group />);
    expect((<Label name="HUD" />) as unknown as Group).toMatchObject({ name: '' });
    expect(seen.at(-1)).toEqual({ name: 'HUD' });
    expect(() => instantiate(Label as never)).toThrow('instantiate(Label): Label is a plain function, not a prefab — make it one where it is declared: export const Label = prefab(() => …).');
  });

  it("adds a prefab tag's children under its root, as objects and components added to a Unity prefab instance", () => {
    class Chase extends Behaviour {
      speed = 1;
      target: Group | null = null;
    }
    const Enemy = prefab(() => (
      <Group name="enemy">
        <Group name="body" />
      </Group>
    ));
    const player = ref<Group>();
    const chase = ref<Chase>();
    const scene = (
      <Group>
        <Group ref={player} />
        <Enemy position={[3, 0, 0]}>
          <Chase speed={2} target={player} ref={chase} />
          <Group name="hat" />
        </Enemy>
      </Group>
    ) as unknown as Group;
    const enemy = scene.children[1] as Group;
    expect(enemy.children.map((c) => c.name)).toEqual(['body', 'hat']);
    expect(chase.current?.node).toBe(enemy);
    expect(chase.current?.speed).toBe(2);

    const Label = prefab(function Label() {
      return null as unknown as Group;
    });
    expect(() => (
      <Label>
        <Group />
      </Label>
    )).toThrow('<Label> has children, but Label returns no node to add them to — only a prefab whose root is an Object3D takes children.');
  });

  it('takes a prefab as a field, as Unity takes a prefab in the inspector', () => {
    const Shot = prefab(() => <Group name="shot" />);
    const scene = (
      <Scene>
        <Group>
          <Launcher shot={Shot} />
        </Group>
      </Scene>
    ) as Scene;
    run(scene);
    const fired = scene.children[0]!.getComponent(Launcher)!.fire();
    expect(fired.name).toBe('shot');
  });

  it('answers a lowercase tag, an unplaceable child and a ref-typed field with what to write', () => {
    expect(() => jsx('mesh', {})).toThrow(/<Mesh>, not <mesh>/);
    expect(() => jsx(Group, { children: new Color() })).toThrow(/needs attach=/);
    const target = ref<Group>();
    // @ts-expect-error a field holds the object a ref points at, never the ref
    const holder = <Holder target={target} />;
    expect(() => jsx(Group, { children: holder })).toThrow(/declare it with the object's own class — target: TheClass \| null = null/);
  });
});

describe('development builds', () => {
  it('remember the attributes each element was written with — a behaviour’s too — for the editor to put back', async () => {
    // From the sources: what the editor reads lives beside jsxDEV, in the same module.
    const { jsxDEV } = await import('../../packages/core/src/jsx.js');
    const { givenOf } = await import('@scenoco/kernel/internal');
    const { Behaviour: SourceBehaviour, behavioursOn } = await import('@scenoco/kernel/internal');
    class Spin extends SourceBehaviour {
      speed = 1;
    }
    const at = { fileName: 'scene.tsx', lineNumber: 1, columnNumber: 1 };
    const spin = jsxDEV(Spin, { speed: 3 }, undefined, false, at);
    const mesh = jsxDEV(Mesh, { position: [0, 1, 0], castShadow: true, children: spin }, undefined, false, at) as Mesh;
    expect(givenOf(mesh)).toEqual({ position: [0, 1, 0], castShadow: true });
    expect(givenOf(behavioursOn(mesh)[0]!)).toEqual({ speed: 3 });
  });

  it('keep a prefab root’s own element apart from the tag that placed it: the prefab’s own, and the copy’s overrides', async () => {
    const { jsxDEV, prefab: makePrefab } = await import('../../packages/core/src/jsx.js');
    const { givenOf, ownOf, sourceOf } = await import('@scenoco/kernel/internal');
    const inside = { fileName: 'prefabs.tsx', lineNumber: 2, columnNumber: 3 };
    const tagAt = { fileName: 'scene.tsx', lineNumber: 9, columnNumber: 5 };
    const Coin = makePrefab(() => jsxDEV(Group, { name: 'coin', visible: false }, undefined, false, inside));
    const copy = jsxDEV(Coin, { position: [2, 0, 0] }, undefined, false, tagAt) as Group;
    expect(sourceOf(copy)).toBe(tagAt);
    expect(givenOf(copy)).toEqual({ position: [2, 0, 0] });
    expect(ownOf(copy)).toEqual({ source: inside, given: { name: 'coin', visible: false } });
  });

  it('overrides what is inside one copy from its prefab tag, as a Unity instance does', async () => {
    class Coin extends Behaviour { value = 1; spinSpeed = 2; }
    class Patrol extends Behaviour { speed = 1; }
    const CoinPickup = prefab(() => (
      <Mesh>
        <BoxGeometry />
        <MeshStandardMaterial color="#facc15" />
        <Coin value={1} />
      </Mesh>
    ));
    const one = (<CoinPickup position={[1, 0, 0]} value={10} color="#ff0000" castShadow />) as unknown as Mesh;
    const other = (<CoinPickup />) as unknown as Mesh;
    // This copy's script field, material and root; the other copy keeps the prefab's.
    expect([one.getComponent(Coin)!.value, other.getComponent(Coin)!.value]).toEqual([10, 1]);
    expect([(one.material as MeshStandardMaterial).color.getHexString(), (other.material as MeshStandardMaterial).color.getHexString()]).toEqual(['ff0000', 'facc15']);
    expect([one.castShadow, other.castShadow]).toEqual([true, false]);
    // R3F's dashed path reaches in from the root.
    expect(((<CoinPickup material-opacity={0.5} />) as unknown as Mesh & { material: MeshStandardMaterial }).material.opacity).toBe(0.5);

    // A prop the prefab takes is its prop, not an override.
    const Enemy = prefab(({ speed = 2 }) => <Group><Patrol speed={speed} /></Group>);
    expect(((<Enemy speed={4} />) as unknown as Group).getComponent(Patrol)!.speed).toBe(4);

    // A name nothing has, or two things have, is refused with what to write.
    expect(() => <CoinPickup valeu={3} />).toThrow(/takes no prop "valeu", and nothing in it has one — did you mean value\? \(at .*jsx\.test\.tsx:\d+:\d+\)$/);
    // In development the anonymous prefab is named by where its tag was written.
    const { jsxDEV } = await import('../../packages/core/src/jsx.js');
    expect(() => jsxDEV(CoinPickup, { valeu: 3 }, undefined, false, { fileName: 'Level1.tsx', lineNumber: 20, columnNumber: 5 })).toThrow(/did you mean value\? \(at Level1\.tsx:20:5\)$/);
    class Tint extends Behaviour { color = '#ffffff'; }
    const Lamp = prefab(() => <Mesh><MeshStandardMaterial /><Tint /></Mesh>);
    expect(() => <Lamp color="#00ff00" />).toThrow(/MeshStandardMaterial and Tint in .* both have "color" — say which/);
  });
});
