import * as THREE from 'three';
import { viewportState } from '../components/Viewport/viewportBridge';
import { dividerUniforms } from '../rendering/dividers';
import { fillShape } from '../rendering/LayerCompositor';
import type { Divider, ZoneId } from '../state/types';

const MASK = 64;
/** Share of a part's surface points a divider must colour to count. */
const MIN_SHARE = 0.003;

function shapeMask(d: Divider): Uint8ClampedArray {
  const c = document.createElement('canvas');
  c.width = c.height = MASK;
  const ctx = c.getContext('2d')!;
  ctx.translate(MASK / 2, MASK / 2);
  fillShape(ctx, d.shape ?? 'rectangle', MASK, MASK);
  return ctx.getImageData(0, 0, MASK, MASK).data;
}

/**
 * The dividers that show on a part: the topmost one at each of its vertices,
 * measured the way the paint shader does (see dividerMask in dividers.ts).
 */
export function dividersOn(zone: ZoneId, dividers: Divider[]): Divider[] {
  const mesh = viewportState()?.scene.getObjectByName(`zone:${zone}`) as THREE.Mesh | undefined;
  if (!mesh || !dividers.length) return [];
  const geo = dividerUniforms.uDivGeo.value;
  const ext = dividerUniforms.uDivExt.value;
  const masks = dividers.map((d) => (d.kind === 'shape' ? shapeMask(d) : null));
  const covers = (i: number, p: THREE.Vector3): boolean => {
    const [a, b, c, s] = geo.subarray(i * 4, i * 4 + 4);
    const mask = masks[i];
    if (!mask) return p.x * a + p.y * b < c;
    const u = (c * (p.x - a) + s * (p.y - b)) / ext[i * 4] + 0.5;
    const v = (-s * (p.x - a) + c * (p.y - b)) / ext[i * 4 + 1] + 0.5;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return false;
    return mask[(Math.floor((1 - v) * (MASK - 1)) * MASK + Math.floor(u * MASK)) * 4 + 3] > 127;
  };
  mesh.updateWorldMatrix(true, false);
  const toBike = new THREE.Matrix4().multiplyMatrices(dividerUniforms.uDivBikeInv.value, mesh.matrixWorld);
  const pos = mesh.geometry.getAttribute('position');
  const hits = dividers.map(() => 0);
  const p = new THREE.Vector3();
  for (let k = 0; k < pos.count; k++) {
    p.fromBufferAttribute(pos, k).applyMatrix4(toBike);
    for (let i = dividers.length - 1; i >= 0; i--) {
      if (!covers(i, p)) continue;
      hits[i]++;
      break;
    }
  }
  return dividers.filter((_, i) => hits[i] > pos.count * MIN_SHARE);
}
