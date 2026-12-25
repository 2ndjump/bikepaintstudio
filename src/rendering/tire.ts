import * as THREE from 'three';
import { ensureFontLoaded } from '../fonts/fontLoader';
import { TIRE_ARC, TREAD_HALF } from '../geometry/tire';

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

/** The lettering texture covers the sidewall this far, in units of TREAD_HALF. */
const LABEL_SPAN = 1.5;
const LABEL_W = 8192; // once around the wheel
const LABEL_H = 128;
const LABEL_FONT = 'Michroma';

function makeLabel(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = LABEL_W;
  canvas.height = LABEL_H;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}
const labels: Partial<Record<TireKind, THREE.CanvasTexture>> = {};
const getLabel = (kind: TireKind) => (labels[kind] ??= makeLabel());

/**
 * Letter the sidewalls (both wheels share the texture): the first text at the
 * top of the wheel, the second opposite, each between two fine lines.
 */
export async function drawTireLabel(kind: TireKind, wheelRadius: number, texts: [string, string] | null, isStale: () => boolean) {
  if (texts) await ensureFontLoaded(LABEL_FONT);
  if (isStale()) return;
  const tex = getLabel(kind);
  const ctx = (tex.image as HTMLCanvasElement).getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, LABEL_W, LABEL_H);
  tex.needsUpdate = true;
  if (!texts) return;
  const size = kind === 'road' ? 115 : 145; // font size, 0.1 mm
  const circ = 2 * Math.PI * (wheelRadius - 0.013) * 1e4;
  ctx.fillStyle = '#fff';
  ctx.font = `italic bold ${size}px "${LABEL_FONT}"`;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = size * 0.07;
  ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // The second text sits on the seam: drawn at both ends.
  for (const [text, at] of [[texts[0], 0.5], [texts[1], 0], [texts[1], 1]] as const) {
    if (!text.trim()) continue;
    // Units: 0.1 mm on the tyre, origin at the text's centre.
    ctx.setTransform(LABEL_W / circ, 0, 0, LABEL_H / (TREAD_HALF[kind] * LABEL_SPAN * 1e4), at * LABEL_W, 0);
    ctx.translate(0, kind === 'road' ? 85 : 100);
    const max = circ * 0.35;
    const half = Math.min(ctx.measureText(text).width, max) / 2;
    ctx.fillText(text, 0, 0, max);
    ctx.strokeText(text, 0, 0, max); // heavier than the font's only weight
    ctx.fillRect(-half - size * 0.6 - 350, -size * 0.05, 350, size * 0.1);
    ctx.fillRect(half + size * 0.6, -size * 0.05, 350, size * 0.1);
  }
}

/** Tyre material hook: vertex colours on the tread, the material's own colour on
 *  the sidewalls with a crisp edge, and the lettering dark or light on top. */
const shaderFor = (kind: TireKind) => (shader: THREE.WebGLProgramParametersWithUniforms) => {
  shader.uniforms.tireLabel = { value: getLabel(kind) };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float wall;\nvarying vec2 vWall;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = vec2(uv.x, wall);');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vWall;\nuniform sampler2D tireLabel;')
    .replace(
      '#include <color_fragment>',
      `float across = abs(vWall.y);
      float wallEdge = fwidth(across);
      float onWall = smoothstep(1.0 - wallEdge, 1.0 + wallEdge, across);
      // Seen from either side the text runs left to right, its top at the tread.
      vec2 labelUv = vec2(vWall.y > 0.0 ? -vWall.x : vWall.x, 1.0 - (across - 1.0) / ${LABEL_SPAN.toFixed(1)});
      float label = texture2D(tireLabel, labelUv).a;
      vec3 ink = dot(diffuse, vec3(0.2126, 0.7152, 0.0722)) > 0.1 ? vec3(0.015) : vec3(0.65);
      diffuseColor.rgb = mix(vColor.rgb, mix(diffuse, ink, label), onWall);`,
    );
};
export const tireShader = { road: shaderFor('road'), gravel: shaderFor('gravel') };

const cache: Partial<Record<TireKind, TireMaps>> = {};

/** Tyre maps of a kind, tiled for the given outer radius (one radius per kind). */
export function getTireMaps(kind: TireKind, wheelRadius: number): TireMaps {
  const maps = (cache[kind] ??= build(kind));
  const repeat = Math.round((2 * Math.PI * wheelRadius) / TILE);
  maps.normalMap.repeat.x = maps.roughnessMap.repeat.x = repeat;
  return maps;
}
