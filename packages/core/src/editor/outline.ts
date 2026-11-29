import {
  Color,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type Object3D,
  type WebGLRenderer,
} from 'three';

/** The layer the outlined meshes are drawn on into the mask, for that draw only: no game uses the last of three.js's 32. */
const LAYER = 31;

/**
 * Unity's selection outline for three.js: a line round what is outlined, with a soft glow beyond it, drawn
 * over the frame — seen through whatever stands in front, as Unity's is. The outlined meshes are drawn
 * flat into a mask of their own; a pass over the screen then lights the pixels just outside it. The game's
 * frame is left as it was drawn: no composer, no other pass.
 */
export class Outline {
  private readonly mask = new WebGLRenderTarget(1, 1);
  private readonly flat = new MeshBasicMaterial({ color: 0xffffff, fog: false });
  private readonly screen = new Scene();
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly pass: ShaderMaterial;
  private readonly size = new Vector2();
  private readonly clear = new Color();

  constructor() {
    this.pass = new ShaderMaterial({
      uniforms: {
        mask: { value: this.mask.texture },
        texel: { value: new Vector2() },
        color: { value: new Color() },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D mask;
        uniform vec2 texel;
        uniform vec3 color;
        varying vec2 vUv;
        void main() {
          float inside = texture2D(mask, vUv).a;
          if (inside > 0.5) discard;
          float line = 0.0;
          float glow = 0.0;
          for (int i = 0; i < 16; i++) {
            float a = float(i) * 0.3926991;
            vec2 d = vec2(cos(a), sin(a)) * texel;
            line = max(line, texture2D(mask, vUv + d * 2.5).a);
            glow += texture2D(mask, vUv + d * 4.5).a + texture2D(mask, vUv + d * 7.5).a + texture2D(mask, vUv + d * 11.0).a;
          }
          // The line solid; the glow strongest beside it, fading over a dozen pixels.
          float shown = max(line, min(glow / 48.0 * 2.2, 1.0) * 0.75);
          if (shown <= 0.0) discard;
          gl_FragColor = vec4(color, shown);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new Mesh(new PlaneGeometry(2, 2), this.pass);
    quad.frustumCulled = false;
    this.screen.add(quad);
  }

  /**
   * Outline the meshes under `nodes`, as `camera` sees them, over what `renderer` drew last. False when
   * none of them has a mesh to outline — a light, an empty group — and nothing was drawn.
   */
  draw(renderer: WebGLRenderer, scene: Scene, camera: Camera, nodes: readonly Object3D[], color: string): boolean {
    const marked: Object3D[] = [];
    for (const node of nodes) {
      node.traverseVisible((o) => {
        if ((o as Mesh).isMesh && !o.layers.isEnabled(LAYER)) {
          o.layers.enable(LAYER);
          marked.push(o);
        }
      });
    }
    if (!marked.length) return false;

    // The width is in the screen's pixels, whatever the device's ratio.
    const ratio = renderer.getPixelRatio();
    renderer.getDrawingBufferSize(this.size);
    if (this.mask.width !== this.size.x || this.mask.height !== this.size.y) this.mask.setSize(this.size.x, this.size.y);

    const target = renderer.getRenderTarget();
    const autoClear = renderer.autoClear;
    const shadows = renderer.shadowMap.autoUpdate;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clear);
    const { background, overrideMaterial } = scene;
    const layers = camera.layers.mask;

    // The mask: the outlined meshes alone, flat white, nothing in front of them.
    camera.layers.set(LAYER);
    scene.background = null;
    scene.overrideMaterial = this.flat;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.mask);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);

    camera.layers.mask = layers;
    scene.background = background;
    scene.overrideMaterial = overrideMaterial;
    renderer.shadowMap.autoUpdate = shadows;
    for (const o of marked) o.layers.disable(LAYER);
    renderer.setRenderTarget(target);
    renderer.setClearColor(this.clear, alpha);

    // The line and its glow, over the frame.
    (this.pass.uniforms.texel!.value as Vector2).set(ratio / this.size.x, ratio / this.size.y);
    (this.pass.uniforms.color!.value as Color).set(color);
    renderer.autoClear = false;
    renderer.render(this.screen, this.eye);
    renderer.autoClear = autoClear;
    return true;
  }
}

const outlines = new WeakMap<WebGLRenderer, Outline>();

/** The outline of a renderer: one mask for everything it outlines. */
export function outlineOf(renderer: WebGLRenderer): Outline {
  let made = outlines.get(renderer);
  if (!made) outlines.set(renderer, (made = new Outline()));
  return made;
}
