import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera } from 'three';
import { Behaviour, instantiate, prefab, ref } from '@scenoco-three/core';
import { Bob, Spawner } from '../fixtures';

/** Typecheck-only: every line marked @ts-expect-error must stay an error. */
export const Probe = () => {
  const cam = ref<PerspectiveCamera>();
  const group = ref<Group>();
  return (
    <Group>
      {/* @ts-expect-error lowercase: no intrinsic elements */}
      <mesh />
      {/* @ts-expect-error misspelled property */}
      <Mesh castShadoww />
      {/* @ts-expect-error wrong value type */}
      <Mesh castShadow="yes" />
      {/* @ts-expect-error vector with two numbers */}
      <Mesh position={[0, 1]} />
      {/* @ts-expect-error a ref of the wrong class */}
      <Mesh ref={cam} />
      {/* @ts-expect-error constructor args of the wrong type */}
      <BoxGeometry args={['wide']} />
      {/* @ts-expect-error a handler: a scene only declares, and the message says what reacts instead */}
      <Mesh onClick={() => {}} />
      {/* @ts-expect-error a behaviour's unknown field */}
      <Bob heigth={1} />
      {/* @ts-expect-error a behaviour field of the wrong type */}
      <Spawner interval="fast" />
      <Mesh position={[0, 1, 2]} scale={2} rotation={[0, Math.PI, 0]} castShadow>
        <BoxGeometry args={[1, 2, 3]} />
        <MeshStandardMaterial color="#f80" />
      </Mesh>
      <Color attach="background" args={[1, 0.5, 0]} />
      <Spawner cloud={group} interval={0.5} />
      <Mesh ref={ref<Mesh>()} />
    </Group>
  );
};

class Swarm extends Behaviour<Group> {
  marching = true;
}

/** Typecheck-only: a behaviour that drives a Group goes on a node typed as one. */
export function addsToTypedNodes() {
  const swarm: Swarm = new Group().addComponent(Swarm, { marching: false });
  // @ts-expect-error a node typed Object3D cannot carry a Behaviour<Group>
  new Object3D().addComponent(Swarm);
  return swarm;
}

const Tower = prefab(({ level }: { level: number }) => <Group name="tower" userData={{ level }} />);
const Placed = prefab(({ position }: { position: [number, number, number] }) => <Group position={position} />);
const Crate = prefab(() => <Group />);
const Wall = prefab(({ width = 1, label = 'wall' }) => <Group name={label} scale={[width, 1, 1]} />);
const Wrapper = prefab(({ children }: { children?: unknown }) => <Group>{children as never}</Group>);
const Plain = ({ name }: { name: string }) => <Group userData={{ name }} />;

/**
 * Typecheck-only: a prefab's tag places and names its root, and a prefab declaring those is told
 * where they belong; a plain function's tag is its props, and only a prefab is instantiated.
 */
const wall = ref<Group>();
export const Prefabs = () => (
  <Group>
    <Tower level={2} position={[1, 0, 2]} rotation={[0, Math.PI, 0]} scale={2} name="north tower" />
    {/* Anything else on a prefab's tag overrides what is inside this copy: checked when the copy is built. */}
    <Tower level={2} colour="red" />
    {/* @ts-expect-error a prop the prefab takes keeps its type */}
    <Wall width="wide" label="west" />
    {/* @ts-expect-error position belongs to the tag, not the prefab's props */}
    <Placed position={[0, 0, 0]} />
    <Wall position={[-9, 0, 0]} width={0.5} ref={wall} />
    <Wall label="east" name="east wall" />
    {/* @ts-expect-error props without a type take theirs from the defaults */}
    <Wall width="wide" />
    <Crate position={[0, 1, 0]}>
      <Group name="added" />
    </Crate>
    {/* @ts-expect-error a prefab's tag's children go under its root: it can't take them as a prop */}
    <Wrapper>
      <Group />
    </Wrapper>
    <Plain name="HUD" />
    {/* @ts-expect-error a plain function's tag cannot place it */}
    <Plain name="HUD" position={[0, 1, 0]} />
  </Group>
);

export function instantiatesPrefabsOnly() {
  instantiate(Crate);
  // Built with no props: one whose props all have defaults is a prefab to instantiate too.
  instantiate(Wall);
  // @ts-expect-error one that needs a prop cannot be built without it
  instantiate(Tower);
  // @ts-expect-error a plain function is not a prefab
  instantiate(() => <Group />);
}

/** A scene in a field, as API.md shows it: a setting a tag gives, where a method is not. */
class Gate extends Behaviour {
  next: (() => unknown) | null = null;
  open() {
    return this.next;
  }
}
const Level2 = () => <Group />;

export const sceneInAField = () => (
  <Group>
    <Gate next={Level2} />
    {/* @ts-expect-error a method is not a setting */}
    <Gate open={() => null} />
  </Group>
);
