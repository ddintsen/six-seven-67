// The closing field as a wall of glass blocks: emerald on one side, cobalt on
// the other, meeting in a stepped seam. Blocks rise under the pointer. Drawn
// only when something changes; without a GPU the page keeps its flat grain.
import {
  Color, InstancedBufferAttribute, InstancedMesh, Matrix4, PerspectiveCamera, Quaternion,
  Scene, Vector3, WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { blockMaterial } from './blocksScene';

export interface WallHandle {
  point(clientX: number | null, clientY?: number): void;
  dispose(): void;
}

// Deep, saturated glass: bright edges, dark faces, so white words read on it.
const TONES = { yes: ['#011A10', '#056B40', '#35D393'], no: ['#050A38', '#1B30A8', '#6F8CFF'] } as const;
// A steady pseudo-random number per block, so the wall is the same every visit.
const noise = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

export function mountWall(container: HTMLElement, onReady: () => void): WallHandle {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return { point() {}, dispose() {} };
  }
  renderer.debug.checkShaderErrors = false;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  const canvas = renderer.domElement;
  canvas.className = 'wall-canvas';
  container.appendChild(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 10, 20000);
  const material = blockMaterial();
  const quaternion = new Quaternion();
  const matrix = new Matrix4();
  const at = new Vector3();
  const scale = new Vector3();

  let mesh: InstancedMesh | null = null;
  let blocks: { x: number; y: number; z: number; lift: number }[] = [];
  let size = 64;
  let pointer: { x: number; y: number } | null = null;
  let raf = 0;
  let shown = false;

  function build() {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = height / 2 / Math.tan((camera.fov * Math.PI) / 360);
    camera.updateProjectionMatrix();
    size = Math.min(84, Math.max(42, width / 20));
    const cols = Math.ceil(width / size) + 2;
    const rows = Math.ceil(height / size) + 2;
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh.dispose(); }
    const geometry = new RoundedBoxGeometry(0.94, 0.94, 1.6, 3, 0.13);
    const colors = [0, 1, 2].map(() => new InstancedBufferAttribute(new Float32Array(cols * rows * 3), 3));
    geometry.setAttribute('aDeep', colors[0]);
    geometry.setAttribute('aBase', colors[1]);
    geometry.setAttribute('aLight', colors[2]);
    mesh = new InstancedMesh(geometry, material, cols * rows);
    mesh.frustumCulled = false;
    blocks = [];
    const color = new Color();
    for (let row = 0; row < rows; row++) {
      // The seam steps one block left or right from row to row.
      const seam = cols / 2 + Math.round(noise(row, 7) * 2 - 1);
      for (let col = 0; col < cols; col++) {
        const i = blocks.length;
        const x = (col - (cols - 1) / 2) * size;
        const y = ((rows - 1) / 2 - row) * size;
        // The middle lies back, where the words are; the edges stand out.
        const out = Math.min(1, width < 700 ? Math.abs(y) / (height * 0.5) : Math.hypot(x / (width * 0.5), y / (height * 0.62)));
        blocks.push({ x, y, z: (noise(col, row) * 2.1 * out * out + out * 0.35 - 1.1) * size, lift: 0 });
        const shade = 0.34 + out * out * 0.74 + (noise(row, col) - 0.4) * 0.45 * out;
        TONES[col < seam ? 'yes' : 'no'].forEach((hex, c) => { color.set(hex).multiplyScalar(shade); colors[c].setXYZ(i, color.r, color.g, color.b); });
      }
    }
    scene.add(mesh);
    wake();
  }

  function draw() {
    raf = 0;
    if (!mesh) return;
    let moving = false;
    scale.setScalar(size);
    blocks.forEach((block, i) => {
      const near = pointer ? Math.max(0, 1 - Math.hypot(block.x - pointer.x, block.y - pointer.y) / (size * 3.2)) : 0;
      const wanted = near * near * size * 1.5;
      block.lift += (wanted - block.lift) * (reduce ? 1 : 0.16);
      moving ||= Math.abs(wanted - block.lift) > 0.4;
      at.set(block.x, block.y, block.z + block.lift);
      matrix.compose(at, quaternion, scale);
      mesh!.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
    if (!shown) { shown = true; onReady(); }
    if (moving) wake();
  }
  function wake() { if (!raf) raf = requestAnimationFrame(draw); }

  const observer = new ResizeObserver(build);
  observer.observe(container);
  build();

  return {
    point(clientX, clientY = 0) {
      if (clientX === null || reduce) pointer = null;
      else {
        const box = canvas.getBoundingClientRect();
        pointer = { x: clientX - box.left - box.width / 2, y: box.height / 2 - (clientY - box.top) };
      }
      wake();
    },
    dispose() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      mesh?.geometry.dispose();
      material.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
