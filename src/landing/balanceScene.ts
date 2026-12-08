// The home page's balance: a glass scale that stands on the seam between the
// two colour fields. Market cubes weigh the live price (12 cubes split by the
// Yes price); the visitor's own preview shares drop in as bright flint cubes.
// The camera is orthographic with one world unit per CSS pixel, so the scale
// can be laid into any box the page gives it. Rendering is on demand: frames
// are drawn only while something moves. Reduced motion places everything and
// draws once.
import {
  CanvasTexture, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Scene,
  ShaderMaterial, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { isSoftware, renderFlags } from './voxels';

export type Side = 'Yes' | 'No';
export interface BalanceHandle {
  /** The live Yes price; until it is known the pans stay empty and level. */
  setPrice(yes: number): void;
  /** The visitor's preview shares; `shares` 0 clears them. */
  setStake(side: Side, shares: number): void;
  /** Vertical box (CSS px inside the container) the scale is laid into. */
  setStage(top: number, bottom: number): void;
  /** A side was hovered: its pile hops once. */
  nudge(side: Side): void;
  dispose(): void;
}

export const MARKET_CUBES = 12;
export const MAX_STAKE = 9;
const MAX_TILT = 0.15;
const TILT_X = 0.34; // how far the scale leans back so cube tops show
const GRAVITY = 2600; // px/s²
const SLOTS_PER_LAYER = 6;

interface Cube {
  mesh: Mesh;
  slot: number;
  yaw: number;
  y: number; // height above its slot, px
  vy: number;
  delay: number; // seconds before it starts falling
  leaving: number; // 0, or progress of its exit
  mine: boolean;
}

interface Pan {
  side: Side;
  group: Group;
  tray: Mesh;
  rods: Mesh[];
  cubes: Cube[];
}

export function mountBalance(container: HTMLElement, options: { yes: number | null; onReady?: () => void; onFallback?: () => void }): BalanceHandle {
  const nothing: BalanceHandle = { setPrice() {}, setStake() {}, setStage() {}, nudge() {}, dispose() {} };
  const { allowSoftware, poster, reduced } = renderFlags();
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    options.onFallback?.();
    return nothing;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  // Synchronous shader checks stall the page for seconds on first compile.
  renderer.debug.checkShaderErrors = false;
  const canvas = renderer.domElement;
  canvas.className = 'scale-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);

  const scene = new Scene();
  const camera = new OrthographicCamera(0, 1, 0, -1, -4000, 4000);
  camera.position.z = 1500;

  // One small glass shader for everything: a tone by how the face meets the
  // light, inner light pooling low in the block, bright rounded edges, a
  // reflection streak and a point of specular. No lights or environment maps,
  // so it compiles in milliseconds.
  const glass = (deep: string, base: string, light: string, glow = 1, edges = 1) => new ShaderMaterial({
    uniforms: { uDeep: { value: new Color(deep) }, uBase: { value: new Color(base) }, uLight: { value: new Color(light) }, uGlow: { value: glow }, uEdges: { value: edges } },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vAt;
      void main() {
        vNormalView = normalize(normalMatrix * (normal / max(vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)), vec3(0.0001))));
        vAt = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uDeep, uBase, uLight;
      uniform float uGlow, uEdges;
      varying vec3 vNormalView;
      varying vec3 vAt;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 key = normalize(vec3(-0.42, 0.78, 0.46));
        float facing = clamp(dot(n, key) * 0.62 + 0.46, 0.0, 1.0);
        vec3 color = mix(uDeep, uBase, smoothstep(0.12, 0.9, facing));
        color = mix(color, uLight, uGlow * 0.5 * smoothstep(0.45, -0.5, vAt.y + vAt.x * 0.35));
        vec3 a = abs(vAt);
        float second = max(min(a.x, a.y), min(max(a.x, a.y), a.z));
        float edge = smoothstep(0.36, 0.47, second) * uEdges;
        color = mix(color, uLight, edge * (0.35 + 0.65 * facing));
        float streak = smoothstep(0.10, 0.0, abs(vAt.x + vAt.y * 0.8 - vAt.z * 0.6 - 0.2));
        color = mix(color, uLight, streak * 0.22 * uEdges * facing);
        float spark = pow(max(dot(reflect(-key, n), vec3(0.0, 0.0, 1.0)), 0.0), 18.0);
        color += spark * 0.45;
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const materials = {
    Yes: glass('#046C43', '#1FD68E', '#B6FFDF'),
    No: glass('#1C2E9E', '#5F80FF', '#CBD8FF'),
    mineYes: glass('#7FE8BA', '#F4FFF9', '#FFFFFF', 0.6),
    mineNo: glass('#9FB2FF', '#F5F7FF', '#FFFFFF', 0.6),
    flint: glass('#7E968D', '#E9F2EE', '#FFFFFF', 0.25, 0.7),
    steel: glass('#8FA69D', '#E4EEE9', '#FFFFFF', 0, 0),
  };
  // A soft pool of shade under each pile, painted once.
  const shade = document.createElement('canvas');
  shade.width = shade.height = 128;
  const brush = shade.getContext('2d')!;
  const pool = brush.createRadialGradient(64, 64, 8, 64, 64, 62);
  pool.addColorStop(0, 'rgba(6, 20, 40, .42)');
  pool.addColorStop(1, 'rgba(6, 20, 40, 0)');
  brush.fillStyle = pool;
  brush.fillRect(0, 0, 128, 128);
  const shadeMap = new CanvasTexture(shade);
  const shadeMaterial = new MeshBasicMaterial({ map: shadeMap, transparent: true, depthWrite: false });
  const flat = new PlaneGeometry(1, 1);
  const unitCube = new RoundedBoxGeometry(1, 1, 1, 5, 0.13);
  const unitRod = new CylinderGeometry(0.5, 0.5, 1, 14);

  const rig = new Group(); // the whole scale, placed in the stage box
  scene.add(rig);
  const solid = (geometry: RoundedBoxGeometry | CylinderGeometry, material: ShaderMaterial) => new Mesh(geometry, material);
  const post = solid(unitCube, materials.flint);
  const beam = solid(unitCube, materials.flint);
  const pivot = solid(unitCube, materials.flint);
  rig.add(post, beam, pivot);

  const pans: Pan[] = (['Yes', 'No'] as Side[]).map(side => {
    const group = new Group();
    const tray = solid(unitCube, materials.flint);
    const rods = [solid(unitRod, materials.steel), solid(unitRod, materials.steel)];
    const pooled = new Mesh(flat, shadeMaterial);
    pooled.rotation.x = -Math.PI / 2;
    pooled.name = 'pool';
    group.add(tray, pooled);
    rig.add(group, ...rods);
    return { side, group, tray, rods, cubes: [] };
  });

  // Layout in CSS px, recomputed on resize.
  const size = { w: 1, h: 1, top: 0, bottom: 1, s: 40, half: 300, rod: 200, pivotY: 0 };
  const spring = { x: 0, v: 0, target: 0 };
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let price: number | null = poster ? 0.5 : options.yes;
  let disposed = false;
  let visible = true;
  let frame = 0;
  let last = 0;
  let ready = false;

  const slotPosition = (slot: number) => {
    const layer = Math.floor(slot / SLOTS_PER_LAYER);
    const inLayer = slot % SLOTS_PER_LAYER;
    const column = [1, 0, 2, 1, 0, 2][inLayer]; // fill the middle first
    const row = inLayer < 3 ? 0 : 1;
    const step = size.s * 1.3;
    return new Vector3((column - 1) * step + (layer % 2 ? size.s * 0.1 : 0), size.s * 0.65 + layer * size.s * 1.02, (0.5 - row) * step);
  };

  const marketCount = (side: Side) => {
    if (price === null) return 0;
    const yes = Math.min(MARKET_CUBES - 1, Math.max(1, Math.round(price * MARKET_CUBES)));
    return side === 'Yes' ? yes : MARKET_CUBES - yes;
  };

  function addCube(pan: Pan, mine: boolean, delay: number) {
    const material = mine ? (pan.side === 'Yes' ? materials.mineYes : materials.mineNo) : materials[pan.side];
    const mesh = solid(unitCube, material);
    const used = new Set(pan.cubes.filter(cube => !cube.leaving).map(cube => cube.slot));
    let slot = 0;
    while (used.has(slot)) slot += 1;
    const yaw = 0.42 + ((slot * 37 + (pan.side === 'Yes' ? 3 : 11)) % 9 - 4) * 0.035;
    const cube: Cube = { mesh, slot, yaw: pan.side === 'Yes' ? yaw : -yaw, y: reduced ? 0 : size.h * 0.9, vy: 0, delay: reduced ? 0 : delay, leaving: 0, mine };
    mesh.visible = reduced || delay <= 0;
    pan.group.add(mesh);
    pan.cubes.push(cube);
  }

  function removeCube(pan: Pan, cube: Cube) {
    if (reduced) { pan.group.remove(cube.mesh); pan.cubes.splice(pan.cubes.indexOf(cube), 1); } else cube.leaving = 0.001;
  }

  // Market cubes follow the price; the visitor's cubes stay on top of them.
  function fill(side: Side, mine: boolean, wanted: number, stagger: number) {
    const pan = pans[side === 'Yes' ? 0 : 1];
    const own = pan.cubes.filter(cube => cube.mine === mine && !cube.leaving).sort((a, b) => a.slot - b.slot);
    for (let i = own.length - 1; i >= wanted; i--) removeCube(pan, own[i]);
    for (let i = own.length; i < wanted; i++) addCube(pan, mine, (i - own.length) * stagger);
  }

  function weigh() {
    const weight = (pan: Pan) => pan.cubes.filter(cube => !cube.leaving).length;
    const [yes, no] = [weight(pans[0]), weight(pans[1])];
    const share = (yes - no) / Math.max(1, yes + no);
    spring.target = Math.max(-MAX_TILT, Math.min(MAX_TILT, share * 0.42));
  }

  const rodBetween = (rod: Mesh, from: Vector3, to: Vector3, thickness: number) => {
    const along = to.clone().sub(from);
    rod.position.copy(from).addScaledVector(along, 0.5);
    rod.scale.set(thickness, along.length(), thickness);
    rod.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), along.normalize());
  };

  function place() {
    const { s, half, rod, pivotY } = size;
    const angle = spring.x;
    beam.position.set(0, pivotY, 0);
    beam.rotation.z = angle;
    pivot.position.set(0, pivotY, s * 0.18);
    pivot.rotation.set(0, 0.6, angle);
    const panW = s * 4.15;
    const panD = s * 2.9;
    pans.forEach((pan, index) => {
      const direction = index === 0 ? -1 : 1;
      const end = new Vector3(direction * half * Math.cos(angle), pivotY + direction * half * Math.sin(angle), 0);
      pan.group.position.set(end.x, end.y - rod, 0);
      pan.tray.scale.set(panW, s * 0.34, panD);
      const pooled = pan.group.getObjectByName('pool')!;
      pooled.position.set(0, s * 0.19, 0);
      pooled.scale.set(panW * 0.96, panD * 1.05, 1);
      pan.rods.forEach((node, i) => {
        const corner = new Vector3(end.x + (i ? 1 : -1) * (panW / 2 - s * 0.18), end.y - rod, -panD * 0.36);
        rodBetween(node, end, corner, Math.max(2, s * 0.085));
      });
      for (const cube of pan.cubes) {
        const at = slotPosition(cube.slot);
        const out = cube.leaving;
        cube.mesh.position.set(at.x, at.y + cube.y + out * s * 2.4, at.z);
        cube.mesh.scale.setScalar(s * (1 - out));
        cube.mesh.rotation.set(0, cube.yaw, cube.y > 1 ? Math.min(0.5, cube.y / size.h) * (cube.slot % 2 ? 1 : -1) : 0);
      }
    });
  }

  function layout() {
    const { w, h, top, bottom } = size;
    const stage = Math.max(120, bottom - top);
    const wide = w >= 700;
    const s = Math.min(66, stage / 5.1, w * (w < 700 ? 0.078 : w < 1100 ? 0.06 : 0.042));
    size.s = Math.max(14, s);
    size.half = Math.min(wide ? Math.max(w * 0.28, size.s * 5.6) : w * 0.27, 540);
    // Tall stages keep the proportions of the wide one and centre the scale.
    size.rod = Math.min(stage * 0.66, size.s * 4.8);
    const spare = stage - (size.rod + size.s * 1.35);
    size.pivotY = stage * 0.5 - size.s * 0.55 - Math.max(0, spare - size.s * 0.6) * 0.42;
    camera.left = 0; camera.right = w; camera.top = 0; camera.bottom = -h;
    camera.updateProjectionMatrix();
    const middle = top + stage * 0.5;
    rig.position.set(w / 2, -middle, 0);
    // The post runs from the pivot past the bottom of the picture, so it
    // always stands on something.
    const foot = -(h - middle) - 40;
    post.scale.set(size.s * 0.46, size.pivotY - foot, size.s * 0.46);
    post.position.set(0, (size.pivotY + foot) / 2, -size.s * 0.2);
    beam.scale.set(size.half * 2 + size.s * 0.5, size.s * 0.42, size.s * 0.42);
    pivot.scale.setScalar(size.s * 1.06);

  }

  function resize() {
    const box = container.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return;
    size.w = box.width;
    size.h = box.height;
    renderer.setSize(box.width, box.height, false);
    layout();
    if (ready) draw();
  }

  function draw() {
    if (disposed) return;
    rig.rotation.set(TILT_X + pointer.y * 0.06, pointer.x * 0.16, 0);
    place();
    renderer.render(scene, camera);
  }

  // Returns true while anything is still moving.
  function step(dt: number) {
    let moving = false;
    for (const pan of pans) {
      const direction = pan.side === 'Yes' ? 1 : -1;
      for (let i = pan.cubes.length - 1; i >= 0; i--) {
        const cube = pan.cubes[i];
        if (cube.leaving) {
          cube.leaving = Math.min(1, cube.leaving + dt * 4);
          if (cube.leaving >= 1) { pan.group.remove(cube.mesh); pan.cubes.splice(i, 1); }
          moving = true;
          continue;
        }
        if (cube.delay > 0) { cube.delay -= dt; moving = true; if (cube.delay <= 0) cube.mesh.visible = true; continue; }
        if (cube.y > 0.4 || Math.abs(cube.vy) > 8) {
          cube.vy -= GRAVITY * dt;
          cube.y += cube.vy * dt;
          if (cube.y <= 0) {
            // A landing gives the beam a small shove and one short bounce.
            if (cube.vy < -300) spring.v += direction * Math.min(0.16, -cube.vy / 9000);
            cube.y = 0;
            cube.vy = cube.vy < -140 ? -cube.vy * 0.22 : 0;
          }
          moving = true;
        } else { cube.y = 0; cube.vy = 0; }
      }
    }
    weigh();
    spring.v += (55 * (spring.target - spring.x) - 6.5 * spring.v) * dt;
    spring.x += spring.v * dt;
    if (Math.abs(spring.v) > 0.002 || Math.abs(spring.target - spring.x) > 0.001) moving = true;
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 5);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 5);
    if (Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) > 0.002) moving = true;
    return moving;
  }

  function tick(now: number) {
    frame = 0;
    if (disposed || !visible) return;
    const dt = Math.min(1 / 30, (now - (last || now)) / 1000) || 1 / 60;
    last = now;
    const moving = step(dt);
    draw();
    if (moving) frame = requestAnimationFrame(tick); else last = 0;
  }
  function request() {
    if (disposed || !ready) return;
    if (reduced) { weigh(); spring.x = spring.target; spring.v = 0; draw(); return; }
    if (!frame && visible) frame = requestAnimationFrame(tick);
  }

  const resizer = new ResizeObserver(resize);
  resizer.observe(container);
  const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) request(); });
  seen.observe(container);
  const onVisibility = () => { visible = document.visibilityState === 'visible'; if (visible) request(); };
  document.addEventListener('visibilitychange', onVisibility);
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || reduced) return;
    const box = container.getBoundingClientRect();
    if (event.clientY > box.bottom || event.clientY < box.top) return;
    pointer.tx = (event.clientX - box.left) / box.width - 0.5;
    pointer.ty = (event.clientY - box.top) / box.height - 0.5;
    request();
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  const onLost = (event: Event) => event.preventDefault();
  const onRestored = () => draw();
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  const handle: BalanceHandle = {
    setPrice(next) {
      if (poster) return;
      const clamped = Math.min(0.99, Math.max(0.01, next));
      if (clamped === price) return;
      const first = price === null;
      price = clamped;
      fill('Yes', false, marketCount('Yes'), first ? 0.09 : 0.05);
      fill('No', false, marketCount('No'), first ? 0.09 : 0.05);
      request();
    },
    setStake(side, shares) {
      const other: Side = side === 'Yes' ? 'No' : 'Yes';
      fill(other, true, 0, 0);
      fill(side, true, Math.min(MAX_STAKE, shares), 0.07);
      request();
    },
    setStage(top, bottom) {
      size.top = top;
      size.bottom = bottom;
      layout();
      if (ready) { draw(); request(); }
    },
    nudge(side) {
      if (reduced) return;
      const pan = pans[side === 'Yes' ? 0 : 1];
      pan.cubes.forEach((cube, i) => { if (!cube.leaving && cube.delay <= 0 && cube.y === 0) { cube.vy = 120 + (i % 3) * 45; cube.y = 0.5; } });
      request();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      resizer.disconnect();
      seen.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointer);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      unitCube.dispose();
      unitRod.dispose();
      Object.values(materials).forEach(material => material.dispose());
      flat.dispose();
      shadeMaterial.dispose();
      shadeMap.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };

  // A software rasterizer cannot animate this smoothly: keep the still.
  if (!allowSoftware && isSoftware(renderer)) {
    handle.dispose();
    options.onFallback?.();
    return nothing;
  }
  // The first pour: market cubes rain in, once the price is known.
  fill('Yes', false, marketCount('Yes'), 0.09);
  fill('No', false, marketCount('No'), 0.09);
  resize();
  void renderer.compileAsync(scene, camera).catch(() => undefined).then(() => {
    if (disposed) return;
    ready = true;
    if (poster) {
      // The still: the scale at rest with the pour finished.
      for (const pan of pans) for (const cube of pan.cubes) { cube.y = 0; cube.delay = 0; cube.mesh.visible = true; }
      weigh(); spring.x = spring.target;
      draw();
      Object.assign(window, { __67poster: canvas.toDataURL('image/webp', 0.86) });
    }
    options.onReady?.();
    if (reduced) request(); else { draw(); request(); }
  });
  return handle;
}
