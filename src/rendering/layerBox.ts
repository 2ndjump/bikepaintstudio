import type { Layer, ZoneId } from '../state/types';
import { getLoadedImage, ZONE_CANVAS_DIMS } from './LayerCompositor';
import { getZoneAspect } from './zoneMetrics';

/**
 * A placed layer's footprint on its zone canvas (pixels): centre `c` and the
 * two half-axis vectors `ax` (local x) and `ay` (local y), so the corners are
 * c ± ax ± ay. Mirrors the transforms in LayerCompositor's draw functions.
 * Patterns (and solids) cover the whole zone and have no box.
 */
export interface LayerBox {
  c: [number, number];
  ax: [number, number];
  ay: [number, number];
  /** The point the layer scales and turns about, in box coordinates (±1 = the
   *  edges); default: the centre. */
  pivot?: [number, number];
}

let measureCtx: CanvasRenderingContext2D | null = null;

const INK_PX = 64; // glyph size the ink is traced at
const inkCache = new Map<string, [number, number][]>();

/** Left and right ink edge of every pixel row of a glyph, around the point it
 *  is drawn at (centre / middle), in units of the font size. `width` (same
 *  units) tells the real font from the fallback shown until it has loaded. */
function glyphInk(style: string, font: string, ch: string, width: number): [number, number][] {
  const key = `${style}|${font}|${ch}|${width.toFixed(3)}`;
  const cached = inkCache.get(key);
  if (cached) return cached;
  const n = INK_PX * 3;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.font = `${style} ${INK_PX}px "${font}", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, n / 2, n / 2);
  const { data } = ctx.getImageData(0, 0, n, n);
  const points: [number, number][] = [];
  for (let y = 0; y < n; y++) {
    let x0 = -1;
    let x1 = -1;
    for (let x = 0; x < n; x++) {
      if (data[(y * n + x) * 4 + 3] < 64) continue;
      if (x0 < 0) x0 = x;
      x1 = x + 1;
    }
    if (x0 < 0) continue;
    for (const x of [x0, x1]) points.push([(x - n / 2) / INK_PX, (y + 0.5 - n / 2) / INK_PX]);
  }
  inkCache.set(key, points);
  return points;
}

export function layerBox(zone: ZoneId, layer: Layer): LayerBox | null {
  const { w, h } = ZONE_CANVAS_DIMS[zone];
  const isRim = zone === 'frontRim' || zone === 'rearRim';
  if (layer.type === 'shape' || layer.type === 'image') {
    let hw: number;
    let hh: number;
    if (layer.type === 'shape') {
      hw = (w * layer.width) / 2;
      hh = (h * layer.height) / 2;
    } else {
      const img = getLoadedImage(layer.src);
      const base = Math.min(w, h);
      const max = img ? Math.max(img.width, img.height) : 1;
      hw = ((img ? img.width / max : 1) * base * layer.scaleX) / 2;
      hh = ((img ? img.height / max : 1) * base * layer.scaleY) / 2;
    }
    const a = (layer.rotation * Math.PI) / 180;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    return { c: [w * layer.x, h * layer.y], ax: [cs * hw, sn * hw], ay: [-sn * hh, cs * hh] };
  }
  if (layer.type === 'decal') {
    const px = layer.size * 0.01 * Math.min(w, h);
    measureCtx ??= document.createElement('canvas').getContext('2d');
    const ctx = measureCtx!;
    const style = `${layer.italic ? 'italic ' : ''}${layer.bold ? 700 : 400}`;
    ctx.font = `${style} ${px}px "${layer.font}", sans-serif`;
    const chars = [...layer.text];
    let total = (layer.letterSpacing ?? 0) * Math.max(0, chars.length - 1);
    const glyphs = chars.map((ch) => ctx.measureText(ch));
    for (const m of glyphs) total += m.width;
    // Extents of the ink: each glyph's, turned by glyphRotation.
    const g = ((layer.glyphRotation ?? 0) * Math.PI) / 180;
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    const include = (x: number, y: number) => {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    };
    let cursor = -total / 2;
    for (const [i, m] of glyphs.entries()) {
      const mid = cursor + m.width / 2;
      for (const [x, y] of glyphInk(style, layer.font, chars[i], m.width / px)) {
        include(mid + (x * Math.cos(g) - y * Math.sin(g)) * px, (x * Math.sin(g) + y * Math.cos(g)) * px);
      }
      cursor += m.width + (layer.letterSpacing ?? 0);
    }
    for (const x of [-total / 2, total / 2]) {
      if (layer.strikethrough) include(x, 0);
      if (layer.underline) include(x, px * 0.455);
    }
    if (x0 > x1) [x0, x1, y0, y1] = [-px / 4, px / 4, -px / 4, px / 4]; // nothing to see (blank text)
    const hw = (x1 - x0) / 2 + layer.outlineWidth;
    const hh = (y1 - y0) / 2 + layer.outlineWidth;
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    // translate → scale(1, ky) → rotate(rotation + 90° on tubes).
    const aspect = getZoneAspect(zone);
    const ky = aspect !== undefined && isFinite((aspect * h) / w) ? (aspect * h) / w : 1;
    const a = ((layer.rotation + (isRim ? 0 : 90)) * Math.PI) / 180;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    return {
      c: [w * layer.x + cs * mx - sn * my, h * layer.y + ky * (sn * mx + cs * my)],
      ax: [cs * hw, ky * sn * hw],
      ay: [-sn * hh, ky * cs * hh],
      pivot: [-mx / hw, -my / hh],
    };
  }
  return null;
}

/** Is canvas point (x, y) inside the box? Also tries the u-wrapped copies and,
 *  on rims, the layer's `repeat` copies around the wheel. */
export function boxContains(zone: ZoneId, box: LayerBox, x: number, y: number, repeat = 1): boolean {
  const { w } = ZONE_CANVAS_DIMS[zone];
  const [axx, axy] = box.ax;
  const [ayx, ayy] = box.ay;
  const det = axx * ayy - ayx * axy;
  if (Math.abs(det) < 1e-9) return false;
  const n = Math.max(1, Math.round(repeat));
  const offs = Array.from({ length: n }, (_, k) => [0, w, -w].map((o) => o - (k * w) / n)).flat();
  for (const off of offs) {
    const dx = x + off - box.c[0];
    const dy = y - box.c[1];
    const s = (dx * ayy - dy * ayx) / det;
    const t = (axx * dy - axy * dx) / det;
    if (Math.abs(s) <= 1 && Math.abs(t) <= 1) return true;
  }
  return false;
}

/** Topmost visible, placeable layer of the zone under canvas point (x, y). */
export function pickLayer(zone: ZoneId, layers: Layer[], x: number, y: number): Layer | null {
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i];
    if (!l.visible) continue;
    const box = layerBox(zone, l);
    if (box && boxContains(zone, box, x, y, l.repeat)) return l;
  }
  return null;
}
