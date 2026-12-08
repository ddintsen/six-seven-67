// The home page's interface: one hundred glass blocks, one per percent. They
// stand as the live price (emerald Yes, cobalt No), answer the pointer, and on
// scroll rebuild themselves into the four calls that settle a market. One
// instanced mesh, one small shader, drawn only while something moves.
import {
  Color, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, PerspectiveCamera, Quaternion, Raycaster,
  Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SEVEN, SIX } from '../brand/mark';

export type Side = 'Yes' | 'No';
export interface Box { x: number; y: number; w: number; h: number }
export interface BlocksState {
  /** Yes price in percent, or null while the chain is being read. */
  yes: number | null;
  /** The visitor's own call, 1..99, or null. */
  call: number | null;
  winner: Side;
}
export interface BlocksHandle {
  set(state: Partial<BlocksState>): void;
  /** 0: the price in `hero`; 1..5: the story, drawn in `story`. */
  frame(progress: number, hero: Box, story: Box): void;
  /** The block under the pointer as a percentage, or null. */
  pick(clientX: number, clientY: number): number | null;
  point(clientX: number | null, clientY?: number): void;
  dispose(): void;
}
interface Options {
  state: BlocksState;
  onReady(): void;
  onFallback(): void;
  /** Where the block of the current call is drawn, in canvas pixels. */
  onAnchor(point: { x: number; y: number } | null): void;
}

const N = 100;
type Tone = 'yes' | 'no' | 'mine' | 'frost' | 'clear';
const TONES: Record<Tone, [string, string, string]> = {
  yes: ['#046C43', '#1FD68E', '#B6FFDF'],
  no: ['#1C2E9E', '#5F80FF', '#CBD8FF'],
  mine: ['#8FA8A0', '#F6FBF9', '#FFFFFF'],
  frost: ['#3E524C', '#A9C2B9', '#EFFAF5'],
  clear: ['#121A18', '#2B3A35', '#8FB3A5'],
};

interface Block { x: number; y: number; z: number; s: number; tone: Tone }
interface Shape { w: number; h: number; rx: number; ry: number; at(i: number): Block }

// "A winning share pays 1": the digit, two blocks deep.
const ONE = ['..###..', '.####..', '#####..', '..###..', '..###..', '..###..', '..###..', '#######', '#######'];
const ONE_CELLS = ONE.flatMap((row, r) => [...row].flatMap((c, col) => (c === '#' ? [[col, r] as const] : [])));

function shapes(state: BlocksState, wide: boolean): Shape[] {
  const yes = state.yes === null ? null : Math.round(state.yes);
  const call = state.call;
  const price: Tone[] = Array.from({ length: N }, (_, i) => (yes === null ? 'frost' : i < yes ? 'yes' : 'no'));
  // The price as a field, filled column by column, so the seam stands where the price is.
  const field = (rows: number): Shape => {
    const cols = N / rows;
    return {
      w: cols * 1.14, h: rows * 1.14 + 0.6, rx: rows === 5 ? 0.62 : 0.34, ry: 0,
      at: i => {
        const between = yes !== null && call !== null && i >= Math.min(yes, call) && i < Math.max(yes, call);
        return { x: (Math.floor(i / rows) - (cols - 1) / 2) * 1.14, y: ((rows - 1) / 2 - (i % rows)) * 1.14, z: between ? 0.85 : 0, s: 1, tone: between ? 'mine' : price[i] };
      },
    };
  };
  const paid = yes ?? 50;
  return [
    field(wide ? 5 : 10),
    field(10),
    // The question is fixed: one closed cube of frosted glass.
    { w: 8.4, h: 8, rx: 0.52, ry: -0.72, at: i => ({ x: (i % 5 - 2) * 1.02, y: (Math.floor(i / 25) - 1.5) * 1.02, z: (Math.floor(i / 5) % 5 - 2) * 1.02, s: 1, tone: 'frost' }) },
    // You pay the price: your blocks on the left, the collateral that completes 1 GNOT on the right.
    {
      w: 13.4, h: 11, rx: 0.12, ry: -0.22,
      at: i => {
        const mine = i < paid;
        const j = mine ? i : i - paid;
        const rows = Math.ceil((mine ? paid : N - paid) / 6);
        return { x: (mine ? -6.1 : 0.8) + (j % 6) * 1.06, y: Math.floor(j / 6) * 1.06 - 5, z: mine ? 0 : -0.4, s: rows ? 1 : 0, tone: mine ? 'yes' : 'clear' };
      },
    },
    // The oracle records the result: one colour takes the whole wall.
    { w: 11.6, h: 11.6, rx: 0.14, ry: -0.26, at: i => ({ x: (Math.floor(i / 10) - 4.5) * 1.08, y: (4.5 - (i % 10)) * 1.08, z: 0, s: 1, tone: state.winner === 'Yes' ? 'yes' : 'no' }) },
    {
      w: 8.8, h: 10.4, rx: 0.16, ry: -0.5,
      at: i => {
        const cell = ONE_CELLS[i % ONE_CELLS.length];
        const layer = Math.floor(i / ONE_CELLS.length);
        return { x: (cell[0] - 3) * 1.06, y: (4 - cell[1]) * 1.06, z: (0.5 - Math.min(layer, 1)) * 1.06, s: layer > 1 ? 0 : 1, tone: state.winner === 'Yes' ? 'yes' : 'no' };
      },
    },
  ];
}

/** The 67 mark, used as the shape the blocks fly in from. */
function markPoint(i: number) {
  const cells = [...SIX, ...SEVEN];
  const [col, row] = cells[i % cells.length];
  const k = Math.floor(i / cells.length);
  return new Vector3((col - 3) * 2 + (k % 2), (2.5 - row) * 2 - Math.floor(k / 2) % 2, -Math.floor(k / 4) * 1.4);
}

/** One small glass shader; each instance carries its three tones. */
export function blockMaterial() {
  return new ShaderMaterial({
    vertexShader: `
      attribute vec3 aDeep, aBase, aLight;
      varying vec3 vDeep, vBase, vLight, vNormalView, vAt;
      void main() {
        vDeep = aDeep; vBase = aBase; vLight = aLight; vAt = position;
        vNormalView = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDeep, vBase, vLight, vNormalView, vAt;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 key = normalize(vec3(-0.42, 0.74, 0.52));
        float facing = clamp(dot(n, key) * 0.64 + 0.44, 0.0, 1.0);
        vec3 color = mix(vDeep, vBase, smoothstep(0.1, 0.92, facing));
        color = mix(color, vLight, 0.42 * smoothstep(0.4, -0.5, vAt.y + vAt.x * 0.35));
        vec3 a = abs(vAt);
        float second = max(min(a.x, a.y), min(max(a.x, a.y), a.z));
        float edge = smoothstep(0.34, 0.47, second);
        color = mix(color, vLight, edge * (0.3 + 0.6 * facing));
        float streak = smoothstep(0.09, 0.0, abs(vAt.x + vAt.y * 0.8 - vAt.z * 0.6 - 0.2));
        color = mix(color, vLight, streak * 0.2 * facing);
        color += pow(max(dot(reflect(-key, n), vec3(0.0, 0.0, 1.0)), 0.0), 20.0) * 0.4;
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export function mountBlocks(container: HTMLElement, options: Options): BlocksHandle {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    options.onFallback();
    return { set() {}, frame() {}, pick: () => null, point() {}, dispose() {} };
  }
  renderer.debug.checkShaderErrors = false;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const canvas = renderer.domElement;
  canvas.className = 'blocks-canvas';
  container.appendChild(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 10, 20000);

  const geometry = new RoundedBoxGeometry(1, 1, 1, 3, 0.14);
  const colors = [0, 1, 2].map(() => new InstancedBufferAttribute(new Float32Array(N * 3), 3));
  geometry.setAttribute('aDeep', colors[0]);
  geometry.setAttribute('aBase', colors[1]);
  geometry.setAttribute('aLight', colors[2]);
  const material = blockMaterial();
  const mesh = new InstancedMesh(geometry, material, N);
  mesh.frustumCulled = false;
  scene.add(mesh);

  // What is on screen now; every frame it moves part of the way to the target.
  const now = Array.from({ length: N }, (_, i) => {
    const from = markPoint(i);
    return { p: reduce ? new Vector3() : from, s: reduce ? 1 : 0.4, c: TONES.frost.map(hex => new Color(hex)), lift: 0 };
  });
  const view = { rx: 0.62, ry: 0, k: 0, x: 0, y: 0 };
  const target = new Map<Tone, Color[]>((Object.keys(TONES) as Tone[]).map(tone => [tone, TONES[tone].map(hex => new Color(hex))]));

  let state = { ...options.state };
  let progress = 0;
  let boxes: { hero: Box; story: Box } = { hero: { x: 0, y: 0, w: 1, h: 1 }, story: { x: 0, y: 0, w: 1, h: 1 } };
  let pointer: Vector2 | null = null;
  let hovered = -1;
  let width = 1;
  let height = 1;
  let framed = false;
  let first = true;
  let raf = 0;
  let last = 0;
  let started = 0;
  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const scale = new Vector3();
  const at = new Vector3();
  const ray = new Raycaster();
  const ndc = new Vector2();

  const smooth = (t: number) => t * t * (3 - 2 * t);
  const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

  function draw(time: number) {
    raf = 0;
    if (!framed) return;
    const dt = Math.min(0.05, last ? (time - last) / 1000 : 0.016);
    last = time;
    if (!started) started = time;
    const list = shapes(state, boxes.hero.w > boxes.hero.h * 1.7);
    const p = Math.min(list.length - 1, Math.max(0, progress));
    const a = Math.min(list.length - 2, Math.floor(p));
    const from = list[a];
    const to = list[a + 1];
    const t = p - a;
    const whole = smooth(clamp01(t));
    // The object travels from the hero's slot to the story's during the first step.
    const travel = smooth(clamp01(progress));
    const slot = {
      x: boxes.hero.x + (boxes.story.x - boxes.hero.x) * travel, y: boxes.hero.y + (boxes.story.y - boxes.hero.y) * travel,
      w: boxes.hero.w + (boxes.story.w - boxes.hero.w) * travel, h: boxes.hero.h + (boxes.story.h - boxes.hero.h) * travel,
    };
    const k = Math.min(slot.w / (from.w + (to.w - from.w) * whole), slot.h / (from.h + (to.h - from.h) * whole));
    const tiltX = pointer ? -pointer.y * 0.07 : 0;
    const tiltY = pointer ? pointer.x * 0.12 : 0;
    const rx = from.rx + (to.rx - from.rx) * whole + tiltX;
    const ry = from.ry + (to.ry - from.ry) * whole + tiltY;
    const ease = reduce || first ? 1 : 1 - Math.exp(-dt * 10);
    view.rx += (rx - view.rx) * ease;
    view.ry += (ry - view.ry) * ease;
    // Position and size follow the page exactly: easing them would trail the scroll.
    view.k = k;
    view.x = slot.x + slot.w / 2 - width / 2;
    view.y = height / 2 - (slot.y + slot.h / 2);
    mesh.position.set(view.x, view.y, 0);
    mesh.rotation.copy(new Euler(view.rx, view.ry, 0));
    mesh.scale.setScalar(view.k);

    let moving = Math.abs(rx - view.rx) + Math.abs(ry - view.ry) > 0.002;
    const intro = reduce ? 10 : (time - started) / 1000;
    for (let i = 0; i < N; i++) {
      const block = now[i];
      const one = from.at(i);
      const two = to.at(i);
      // Blocks leave one after another, so a step reads as a flow, not a fade.
      const own = smooth(clamp01(t * 1.5 - (i / N) * 0.5));
      const arc = Math.sin(Math.PI * own) * (((i * 37) % 11) / 11) * 3.2;
      at.set(one.x + (two.x - one.x) * own, one.y + (two.y - one.y) * own, one.z + (two.z - one.z) * own + arc);
      const wanted = i === hovered ? 1.3 : hovered >= 0 && Math.abs(i - hovered) <= 1 ? 0.45 : 0;
      block.lift += (wanted - block.lift) * (reduce ? 1 : 1 - Math.exp(-dt * 14));
      at.z += block.lift;
      const s = (one.s + (two.s - one.s) * own) * (progress < 0.5 && i === hovered ? 1.06 : 1);
      // The first time, each block flies in from the 67 mark, left to right.
      const follow = reduce ? 1 : intro < 0.35 + i * 0.006 ? 0 : 1 - Math.exp(-dt * (intro < 2.4 ? 7 : 16));
      block.p.lerp(at, follow);
      block.s += (s - block.s) * follow;
      const tone = target.get(own < 0.5 ? one.tone : two.tone)!;
      const tint = reduce ? 1 : follow === 0 ? 0 : 1 - Math.exp(-dt * 9);
      for (let c = 0; c < 3; c++) {
        block.c[c].lerp(tone[c], tint);
        colors[c].setXYZ(i, block.c[c].r, block.c[c].g, block.c[c].b);
      }
      moving ||= block.p.distanceToSquared(at) > 0.0004 || Math.abs(block.s - s) > 0.004 || Math.abs(wanted - block.lift) > 0.01
        || Math.abs(block.c[1].r - tone[1].r) + Math.abs(block.c[1].g - tone[1].g) + Math.abs(block.c[1].b - tone[1].b) > 0.01;
      scale.setScalar(Math.max(0.0001, block.s));
      matrix.compose(block.p, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    for (const attribute of colors) attribute.needsUpdate = true;
    mesh.boundingSphere = null;
    renderer.render(scene, camera);

    // The tag of the visitor's call follows its block.
    if (state.call !== null && progress < 0.25 && state.yes !== null) {
      const i = Math.min(N - 1, Math.max(0, state.call - 1));
      at.copy(now[i].p).add(new Vector3(0, 0, 0.5)).applyMatrix4(mesh.matrixWorld).project(camera);
      options.onAnchor({ x: (at.x + 1) / 2 * width, y: (1 - at.y) / 2 * height });
    } else options.onAnchor(null);

    if (first) { first = false; options.onReady(); }
    if (moving || intro < 2.6) wake();
    else last = 0;
  }
  function wake() { if (!raf && !document.hidden) raf = requestAnimationFrame(draw); }

  function resize() {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    // One world unit at the origin's depth is one CSS pixel.
    camera.aspect = width / height;
    camera.position.z = height / 2 / Math.tan((camera.fov * Math.PI) / 360);
    camera.updateProjectionMatrix();
    wake();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  function hit(clientX: number, clientY: number) {
    const box = canvas.getBoundingClientRect();
    ndc.set(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObject(mesh)[0]?.instanceId ?? -1;
  }

  const onLost = () => options.onFallback();
  canvas.addEventListener('webglcontextlost', onLost);
  document.addEventListener('visibilitychange', wake);

  return {
    set(next) { state = { ...state, ...next }; wake(); },
    frame(next, hero, story) { progress = next; boxes = { hero, story }; framed = true; wake(); },
    pick(clientX, clientY) {
      const i = hit(clientX, clientY);
      return i < 0 || progress > 0.25 || state.yes === null ? null : Math.min(99, i + 1);
    },
    point(clientX, clientY = 0) {
      if (clientX === null) { pointer = null; hovered = -1; }
      else {
        const box = canvas.getBoundingClientRect();
        pointer = reduce ? null : new Vector2(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1);
        hovered = progress > 0.25 || state.yes === null ? -1 : hit(clientX, clientY);
      }
      wake();
    },
    dispose() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      document.removeEventListener('visibilitychange', wake);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
