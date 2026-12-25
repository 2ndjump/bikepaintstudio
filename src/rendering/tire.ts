import * as THREE from 'three';
import { TIRE_ARC } from '../geometry/tire';

/**
 * Procedural rubber relief for the tyres (geometry/tire.ts): u runs along the
 * tread in tiles of TILE metres, v across the tyre by arc length from bead to
 * bead, the tread centre at v = 0.5. The gravel tyre's knobs are real geometry;
 * this adds what is too fine to model.
 *
 * - road: slick crown, hatched shoulders of fine diagonal grooves
 * - gravel: fine file texture on the casing between the knobs
 * - both: woven casing threads on the sidewalls, a rim strip above the bead
 *
 * Returns a tangent-space normal map and a roughness map (G channel).
 */
const TILE = 0.024;
const W = 160; // px per tile along u (0.15 mm)
const H = 512; // px across the tyre

export type TireKind = 'road' | 'gravel';
export interface TireMaps { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }

/** Relief (0 … 1) and roughness at x mm along and y mm off the tread centre. */
function surface(kind: TireKind, x: number, y: number, half: number): [number, number] {
  const d = Math.abs(y);
  const tread = kind === 'road' ? 13.5 : 21;
  if (d < tread) {
    if (kind === 'gravel') return [0.12 * (Math.cos((x * Math.PI * 2) / 1.5) * Math.cos((d * Math.PI * 2) / 1.5)), 0.95];
    // Grooves every 3 mm, swept back from the slick crown to the shoulder.
    if (d < 5 || d > 12.5) return [1, d < 5 ? 0.7 : 0.8];
    const g = (((x + d) % 3) + 3) % 3;
    const depth = Math.min(1, (d - 5) * 2, (12.5 - d) * 2) * Math.max(0, 1 - Math.abs(g - 1.5) / 0.5);
    return [1 - depth, 0.78 + 0.17 * depth];
  }
  const toBead = half - d;
  if (toBead < 4.5 && toBead > 3) return [0.9, 0.7]; // rim strip
  // Casing threads, crossing at 45°.
  const t = Math.cos(((x + d) * Math.PI * 2) / 0.8) + Math.cos(((x - d) * Math.PI * 2) / 0.8);
  return [0.35 + 0.05 * t, 0.86];
}

function build(kind: TireKind): TireMaps {
  const half = TIRE_ARC[kind] * 500; // half the bead-to-bead arc, mm
  const mmX = (TILE * 1000) / W;
  const mmY = (2 * half) / H;
  const hgt = new Float32Array(W * H);
  const rgh = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) [hgt[y * W + x], rgh[y * W + x]] = surface(kind, x * mmX, (y + 0.5) * mmY - half, half);
  // Clamped across the tyre, wrapped along it.
  const h = (x: number, y: number) => hgt[Math.min(H - 1, Math.max(0, y)) * W + ((x + W) % W)];

  const nCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  nCanvas.width = rCanvas.width = W;
  nCanvas.height = rCanvas.height = H;
  const nImg = nCanvas.getContext('2d')!.createImageData(W, H);
  const rImg = rCanvas.getContext('2d')!.createImageData(W, H);
  const RELIEF = 0.35; // mm
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = ((h(x + 1, y) - h(x - 1, y)) * RELIEF) / (2 * mmX);
      const dy = ((h(x, y + 1) - h(x, y - 1)) * RELIEF) / (2 * mmY);
      const len = Math.hypot(dx, dy, 1);
      const i = ((H - 1 - y) * W + x) * 4; // canvas rows run top-down, v bottom-up
      nImg.data[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      nImg.data[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      nImg.data[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nImg.data[i + 3] = 255;
      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = Math.round(rgh[y * W + x] * 255);
      rImg.data[i + 3] = 255;
    }
  }
  nCanvas.getContext('2d')!.putImageData(nImg, 0, 0);
  rCanvas.getContext('2d')!.putImageData(rImg, 0, 0);
  const tex = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { normalMap: tex(nCanvas), roughnessMap: tex(rCanvas) };
}

/** Tyre material hook: vertex colours on the tread, the material's own colour on the sidewalls, with a crisp edge. */
export function tireShader(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float wall;\nvarying float vWall;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = wall;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vWall;')
    .replace(
      '#include <color_fragment>',
      'float wallEdge = fwidth(vWall);\ndiffuseColor.rgb = mix(vColor.rgb, diffuse, smoothstep(1.0 - wallEdge, 1.0 + wallEdge, vWall));',
    );
}

const cache: Partial<Record<TireKind, TireMaps>> = {};

/** Tyre maps of a kind, tiled for the given outer radius (one radius per kind). */
export function getTireMaps(kind: TireKind, wheelRadius: number): TireMaps {
  const maps = (cache[kind] ??= build(kind));
  const repeat = Math.round((2 * Math.PI * wheelRadius) / TILE);
  maps.normalMap.repeat.x = maps.roughnessMap.repeat.x = repeat;
  return maps;
}
