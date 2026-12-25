import type { PatternKind, PatternLayer } from '../state/types';

const cache = new Map<string, HTMLCanvasElement>();

/**
 * How far to spread an organic (noise) pattern before it repeats, vs geometric
 * patterns that are meant to tile regularly. The factor scales BOTH the tile's
 * feature count (period/cells) here AND its on-surface span in the compositor
 * (drawPattern), so the feature size is unchanged but the same tile recurs far
 * less often — killing the obvious repetition.
 */
export function patternRepeat(pattern: PatternKind): number {
  switch (pattern) {
    case 'forged':
    case 'marble':
    case 'camo':
    case 'digicamo':
    case 'topo':
    case 'smoke':
    case 'voronoi':
      return 4;
    default:
      return 1; // geometric: hexagons, stripes, carbon, circuit, mesh, …
  }
}

// Tiles render at a fixed high resolution; the compositor (drawPattern) scales
// them down to the on-surface size (layer.scale), so fine detail no longer
// degrades / pixelates at small scales.
const TILE = 512;

export async function renderPattern(layer: PatternLayer): Promise<HTMLCanvasElement> {
  // scale no longer affects the tile (it's applied at composite time), so it's
  // out of the cache key — different scales share one high-res tile.
  const key = `${layer.pattern}|${layer.color}|${layer.intensity}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const size = TILE;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Transparent background: the layer below (or the base color) shows through.
  drawPatternTile(ctx, size, layer);

  cache.set(key, canvas);
  if (cache.size > 48) {
    const first = cache.keys().next().value;
    if (first) cache.delete(first);
  }
  return canvas;
}

/** Draw one periodic tile of `layer.pattern` (layer colour, intensity as alpha). */
function drawPatternTile(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.globalAlpha = layer.intensity;

  if (layer.pattern === 'hexagons') drawHexagons(ctx, size, layer);
  else if (layer.pattern === 'stripes') drawStripes(ctx, size, layer);
  else if (layer.pattern === 'carbon') drawCarbon(ctx, size, layer);
  else if (layer.pattern === 'smoke') drawSmoke(ctx, size, layer);
  else if (layer.pattern === 'thread') drawThread(ctx, size, layer);
  else if (layer.pattern === 'splashes') drawSplashes(ctx, size, layer);
  else if (layer.pattern === 'topo') drawTopo(ctx, size, layer);
  else if (layer.pattern === 'marble') drawMarble(ctx, size, layer);
  else if (layer.pattern === 'voronoi') drawVoronoi(ctx, size, layer);
  else if (layer.pattern === 'camo') drawCamo(ctx, size, layer, false);
  else if (layer.pattern === 'digicamo') drawCamo(ctx, size, layer, true);
  else if (layer.pattern === 'circuit') drawCircuit(ctx, size, layer);
  else if (layer.pattern === 'mesh') drawMesh(ctx, size, layer);
  else if (layer.pattern === 'forged') drawForged(ctx, size, layer);
  else if (layer.pattern === 'dots') drawDots(ctx, size, layer);
  else if (layer.pattern === 'checker') drawChecker(ctx, size, layer);
  else if (layer.pattern === 'dashes') drawDashes(ctx, size, layer);
  else if (layer.pattern === 'doodles') drawDoodles(ctx, size, layer);
  else if (layer.pattern === 'confetti') drawConfetti(ctx, size, layer);
  else if (layer.pattern === 'blobs') drawBlobs(ctx, size, layer);
  else if (layer.pattern === 'zebra') drawZebra(ctx, size, layer);
  else if (layer.pattern === 'contours') drawContours(ctx, size, layer);
  else if (layer.pattern === 'speedlines') drawSpeedlines(ctx, size, layer);
}

const thumbCache = new Map<PatternKind, string>();

/**
 * A small preview of `pattern` as a white-on-transparent PNG data URL, drawn
 * by the same tile code as the paint. Used as a CSS mask, so the swatch can
 * take any colours without re-rendering (cached once per pattern). Organic
 * patterns spread 4× more features over their tile (patternRepeat), so only
 * a matching crop is shown to keep their feature size readable.
 */
export function patternThumbnail(pattern: PatternKind, size: number): string {
  const cached = thumbCache.get(pattern);
  if (cached) return cached;
  const full = size * patternRepeat(pattern);
  const tile = document.createElement('canvas');
  tile.width = full;
  tile.height = full;
  drawPatternTile(tile.getContext('2d')!, full, {
    pattern,
    color: '#ffffff',
    intensity: 1,
  } as PatternLayer);
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  out.getContext('2d')!.drawImage(tile, 0, 0, size, size, 0, 0, size, size);
  const url = out.toDataURL();
  thumbCache.set(pattern, url);
  return url;
}

function drawHexagons(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  const r = size / 8;
  const hexW = Math.sqrt(3) * r;
  const hexH = 2 * r;
  const vStep = hexH * 0.75;
  ctx.strokeStyle = layer.color;
  ctx.lineWidth = Math.max(0.5, r * 0.15);

  for (let y = -r; y < size + hexH; y += vStep) {
    const rowIndex = Math.round((y + r) / vStep);
    const xOff = rowIndex % 2 === 0 ? 0 : hexW / 2;
    for (let x = -hexW; x < size + hexW; x += hexW) {
      drawHex(ctx, x + xOff, y, r);
    }
  }
}

function drawHex(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
}

function drawStripes(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  const w = Math.max(2, size / 6);
  ctx.fillStyle = layer.color;
  for (let x = 0; x < size + w; x += w * 2) {
    ctx.fillRect(x, -size, w, size * 3);
  }
}

function drawCarbon(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  const cell = size / 4;
  ctx.fillStyle = layer.color;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const cx = x * cell;
      const cy = y * cell;
      const checker = (x + y) % 2 === 0;
      ctx.save();
      ctx.translate(cx + cell / 2, cy + cell / 2);
      ctx.rotate(checker ? Math.PI / 4 : -Math.PI / 4);
      const w = cell * 0.95;
      const h = cell * 0.35;
      // Threads fade to transparent at their edges so the surface below
      // reads as the gaps in the weave.
      const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, layer.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }
}

function hash2(x: number, y: number, seed = 0): number {
  let h = x * 374761393 + y * 668265263 + seed * 2147483647;
  h = (h ^ (h >> 13)) * 1274126177;
  h = h ^ (h >> 16);
  return ((h >>> 0) % 10000) / 10000;
}

function valueNoiseTiled(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const wrap = (v: number) => ((v % period) + period) % period;
  const a = hash2(wrap(xi), wrap(yi), seed);
  const b = hash2(wrap(xi + 1), wrap(yi), seed);
  const c = hash2(wrap(xi), wrap(yi + 1), seed);
  const d = hash2(wrap(xi + 1), wrap(yi + 1), seed);
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function fbmTiled(x: number, y: number, period: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoiseTiled(x * freq, y * freq, period * freq, seed + i);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const s = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function drawSmoke(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  // Smoke fades from transparent (thin) to the foreground color (dense) so the
  // surface below shows through the wisps. putImageData bypasses globalAlpha,
  // so fold the layer intensity into the per-pixel alpha here.
  const imgData = ctx.getImageData(0, 0, size, size);
  const [fr, fg, fb] = parseHex(layer.color);
  const period = 4 * patternRepeat(layer.pattern);
  const scale = period / size;
  const seed = 7;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbmTiled(x * scale, y * scale, period, 5, seed);
      const t = Math.max(0, Math.min(1, (n - 0.3) * 2.2));
      const idx = (y * size + x) * 4;
      imgData.data[idx] = fr;
      imgData.data[idx + 1] = fg;
      imgData.data[idx + 2] = fb;
      imgData.data[idx + 3] = Math.round(t * layer.intensity * 255);
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

function drawThread(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.strokeStyle = layer.color;
  ctx.lineWidth = Math.max(0.6, size / 240);
  const count = Math.max(30, Math.round(size / 3));
  const rng = (i: number) => hash2(i, i * 13, 99);
  for (let i = 0; i < count; i++) {
    const y0 = rng(i) * size;
    const y1 = y0 + (rng(i + count) - 0.5) * size * 0.3;
    ctx.beginPath();
    ctx.moveTo(-size * 0.2, y0);
    ctx.lineTo(size * 1.2, y1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-size * 0.2, y0 + size);
    ctx.lineTo(size * 1.2, y1 + size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-size * 0.2, y0 - size);
    ctx.lineTo(size * 1.2, y1 - size);
    ctx.stroke();
  }
}

function drawSplashes(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.fillStyle = layer.color;
  const count = Math.max(20, Math.round(size / 12));
  const rng = (i: number, s: number) => hash2(i, s, 101);
  for (let i = 0; i < count; i++) {
    const cx = rng(i, 1) * size;
    const cy = rng(i, 2) * size;
    const r = (0.4 + rng(i, 3) * 2.5) * (size / 80);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        ctx.beginPath();
        ctx.arc(cx + dx * size, cy + dy * size, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const droplets = Math.floor(rng(i, 4) * 5) + 1;
    for (let j = 0; j < droplets; j++) {
      const a = rng(i + j, 5) * Math.PI * 2;
      const d = rng(i + j, 6) * r * 4 + r * 0.5;
      const dr = (0.1 + rng(i + j, 7) * 0.5) * r;
      const dcx = cx + Math.cos(a) * d;
      const dcy = cy + Math.sin(a) * d;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          ctx.beginPath();
          ctx.arc(dcx + dx * size, dcy + dy * size, dr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

/* ------------------------------------------------------------------ *
 * New high-detail patterns
 * ------------------------------------------------------------------ */

/** Topographic contour lines from tiled fBm. */
function drawTopo(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  const img = ctx.getImageData(0, 0, size, size);
  const [r, g, b] = parseHex(layer.color);
  const period = 6 * patternRepeat(layer.pattern);
  const scale = period / size;
  const seed = 21;
  const bands = 8; // number of contour levels across the height field
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbmTiled(x * scale, y * scale, period, 5, seed);
      const v = n * bands;
      const d = Math.abs(v - Math.round(v)); // 0 on a contour line … 0.5 between
      const line = 1 - smoothstep(0.03, 0.09, d);
      const idx = (y * size + x) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = Math.round(line * layer.intensity * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Marble veins via domain-warped tiled fBm. */
function drawMarble(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  const img = ctx.getImageData(0, 0, size, size);
  const [r, g, b] = parseHex(layer.color);
  const period = 5 * patternRepeat(layer.pattern);
  const scale = period / size;
  const seed = 41;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const qx = fbmTiled(x * scale, y * scale, period, 4, seed);
      const qy = fbmTiled(x * scale + 1.7, y * scale + 4.3, period, 4, seed + 10);
      const val = fbmTiled(
        x * scale + (qx - 0.5) * 1.6,
        y * scale + (qy - 0.5) * 1.6,
        period,
        4,
        seed + 20,
      );
      // Sharp bright vein where the warped field crosses its midline.
      const vein = Math.pow(1 - Math.abs(2 * val - 1), 6);
      const idx = (y * size + x) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = Math.round(vein * layer.intensity * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Voronoi crackle / cells: bright borders between jittered cells (tiled). */
function drawVoronoi(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  const img = ctx.getImageData(0, 0, size, size);
  const [r, g, b] = parseHex(layer.color);
  const cells = 6 * patternRepeat(layer.pattern); // feature-point grid across the tile
  const cs = size / cells;
  const seed = 55;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = Math.floor(x / cs);
      const gy = Math.floor(y / cs);
      let f1 = Infinity;
      let f2 = Infinity;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cxw = ((gx + ox) % cells + cells) % cells;
          const cyw = ((gy + oy) % cells + cells) % cells;
          const px = (gx + ox + hash2(cxw, cyw, seed)) * cs;
          const py = (gy + oy + hash2(cxw, cyw, seed + 1)) * cs;
          const dx = x - px;
          const dy = y - py;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < f1) {
            f2 = f1;
            f1 = dist;
          } else if (dist < f2) {
            f2 = dist;
          }
        }
      }
      const edge = 1 - smoothstep(0.0, cs * 0.14, f2 - f1); // thin bright border
      const idx = (y * size + x) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = Math.round(edge * layer.intensity * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Camouflage: two-tone irregular patches (organic) or grid-quantised (digital). */
function drawCamo(
  ctx: CanvasRenderingContext2D,
  size: number,
  layer: PatternLayer,
  digital: boolean,
) {
  const img = ctx.getImageData(0, 0, size, size);
  const [r, g, b] = parseHex(layer.color);
  const rep = patternRepeat(layer.pattern);
  const period = 5 * rep;
  const scale = period / size;
  const seed = 63;
  const cell = size / (40 * rep); // pixel size for digital camo (keeps ratio to patches)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sx = x;
      let sy = y;
      if (digital) {
        sx = Math.floor(x / cell) * cell;
        sy = Math.floor(y / cell) * cell;
      }
      const n = fbmTiled(sx * scale, sy * scale, period, 4, seed);
      // Two overlapping patch levels → dense / mid / clear.
      const t = n > 0.58 ? 1 : n > 0.44 ? 0.55 : 0;
      const idx = (y * size + x) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = Math.round(t * layer.intensity * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** PCB-style circuit: through-going traces on a grid, with vias/pads. */
function drawCircuit(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.strokeStyle = layer.color;
  ctx.fillStyle = layer.color;
  ctx.lineWidth = Math.max(1, size / 200);
  const n = 10;
  const step = size / n;
  const seed = 77;

  // Full-length traces wrap cleanly across the tile edges.
  for (let i = 0; i < n; i++) {
    const gy = i * step + step / 2;
    if (hash2(i, 0, seed) > 0.4) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(size, gy);
      ctx.stroke();
    }
    const gx = i * step + step / 2;
    if (hash2(0, i, seed + 1) > 0.4) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, size);
      ctx.stroke();
    }
  }

  // Short L-connectors + vias at grid nodes.
  for (let iy = 0; iy < n; iy++) {
    for (let ix = 0; ix < n; ix++) {
      const cx = ix * step + step / 2;
      const cy = iy * step + step / 2;
      const h = hash2(ix, iy, seed + 2);
      if (h > 0.72) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + step * (h > 0.86 ? 1 : -1), cy);
        ctx.lineTo(cx + step * (h > 0.86 ? 1 : -1), cy + step * (h > 0.86 ? 1 : -1));
        ctx.stroke();
      }
      if (hash2(ix, iy, seed + 3) > 0.6) {
        const rad = size / 90;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            ctx.beginPath();
            ctx.arc(cx + dx * size, cy + dy * size, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  }
}

/**
 * Forged-carbon / hydro-dip marble: strongly domain-warped fBm makes organic
 * dark clouds (drawn in layer.color) over a bright base, with thin bright cracks
 * where the base shows through — the classic marbled forged-carbon look.
 */
function drawForged(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  const img = ctx.getImageData(0, 0, size, size);
  const [r, g, b] = parseHex(layer.color);
  const rep = patternRepeat(layer.pattern);
  const period = 5 * rep;
  const scale = period / size;
  const dPeriod = 15 * rep; // higher-frequency mottle (integer → tiles cleanly)
  const dScale = dPeriod / size;
  const seed = 88;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Strong domain warp for the flowing marble structure.
      const qx = fbmTiled(x * scale, y * scale, period, 4, seed);
      const qy = fbmTiled(x * scale + 3.1, y * scale + 6.7, period, 4, seed + 9);
      const n = fbmTiled(
        x * scale + (qx - 0.5) * 2.6,
        y * scale + (qy - 0.5) * 2.6,
        period,
        5,
        seed + 17,
      );
      // Broad, high-contrast, soft-edged dark clouds.
      let cloud = smoothstep(0.3, 0.56, n);
      // Fine mottle so the clouds aren't flat.
      const detail = fbmTiled(x * dScale, y * dScale, dPeriod, 3, seed + 31);
      cloud *= 0.8 + 0.45 * detail;
      // Thin bright cracks along the warped field's midline — subtract so the
      // base coat shows through as veins.
      const crack = Math.pow(1 - Math.abs(2 * n - 1), 9);
      const a = Math.max(0, Math.min(1, cloud - crack * 0.9));
      const idx = (y * size + x) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = Math.round(a * layer.intensity * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Fine technical grid/mesh with heavier major lines. */
function drawMesh(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.strokeStyle = layer.color;
  const n = 16;
  const step = size / n;
  const minor = Math.max(0.5, size / 900);
  const major = Math.max(1.2, size / 320);
  for (let i = 0; i <= n; i++) {
    const p = i * step;
    ctx.lineWidth = i % 4 === 0 ? major : minor;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
}

/* ------------------------------------------------------------------ *
 * Graphic patterns: one colour each, made to be stacked in several
 * ------------------------------------------------------------------ */

/** Smooth closed path through the points (begins the path, doesn't fill it). */
export function smoothClosedPath(ctx: CanvasRenderingContext2D, pts: number[][]): void {
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => pts[(i + k + n) % n]);
    ctx.bezierCurveTo(
      b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6,
      c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6,
      c[0], c[1],
    );
  }
  ctx.closePath();
}

/** Draw the same thing in the eight neighbouring tiles too, so whatever crosses
 *  an edge continues on the other side. */
function drawWrapped(ctx: CanvasRenderingContext2D, size: number, draw: () => void): void {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      ctx.save();
      ctx.translate(dx, dy);
      draw();
      ctx.restore();
    }
  }
}

/** Polka dots, every other row shifted by half a step. */
function drawDots(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.fillStyle = layer.color;
  const step = size / 2;
  for (const [x, y] of [[0.5, 0.5], [1.5, 0.5], [0, 1.5], [1, 1.5], [2, 1.5]]) {
    ctx.beginPath();
    ctx.arc(x * step, y * step, step * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawChecker(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.fillStyle = layer.color;
  const c = size / 4;
  for (let y = 0; y < 4; y++) {
    for (let x = y % 2; x < 4; x += 2) ctx.fillRect(x * c, y * c, c, c);
  }
}

/** Rounded dashes and dots in lanes, like lights passing at night. */
function drawDashes(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.strokeStyle = layer.color;
  ctx.lineCap = 'round';
  const lane = size / 6;
  ctx.lineWidth = lane * 0.6;
  // Per lane: start and length, in lane widths.
  const marks = [[0.4, 1.7], [3.6, 0], [1.9, 2.6], [5, 0.6], [2.7, 0], [4.3, 1.1]];
  drawWrapped(ctx, size, () => {
    marks.forEach(([y, len], i) => {
      ctx.beginPath();
      ctx.moveTo((i + 0.5) * lane, y * lane);
      ctx.lineTo((i + 0.5) * lane, (y + len) * lane + 0.01);
      ctx.stroke();
    });
  });
}

/** Hand-drawn marks, each within ±10. */
const DOODLES = [
  'M-8 4Q0 -10 8 4', 'M-8 -4L-3 5L1 -5L5 5L9 -4', 'M-8 6L-9 -5L-4 0L0 -8L4 0L9 -5L8 6Z',
  'M0 8C-2 2 -8 0 -9 -6M0 8C1 1 7 -1 8 -7M0 8L0 -9',
  'M-7 0A7 7 0 1 1 7 0A7 7 0 1 1 -7 0M-2 -1L-2 1M2 -1L2 1',
  'M-9 0Q-5 -7 0 0T9 0', 'M-6 -6L6 6M6 -6L-6 6', 'M0 9C-12 0 -7 -9 0 -3C7 -9 12 0 0 9',
  'M-3 -9L-5 0L2 -1L-1 9', 'M-9 5Q-4 -8 -1 4Q2 -8 9 -5', 'M-8 -6L-8 6M-3 -7L-3 6M2 -6L2 7', 'M-9 -3L9 -5M-8 3L8 1',
];

/** One mark per cell of a 3 × 3 grid, turned and nudged at random. */
function drawDoodles(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.strokeStyle = layer.color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = ctx.lineJoin = 'round';
  const cell = size / 3;
  for (let i = 0; i < 9; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    ctx.save();
    ctx.translate((col + 0.5) * cell, (row + 0.5) * cell);
    ctx.rotate(hash2(col, row, 131) * Math.PI * 2);
    const k = (cell / 26) * (0.9 + 0.3 * hash2(col, row, 132));
    ctx.scale(k, k);
    ctx.stroke(new Path2D(DOODLES[(i * 5) % DOODLES.length]));
    ctx.restore();
  }
}

/** Nineties confetti: zigzags, triangles and rings, loosely scattered. */
function drawConfetti(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.strokeStyle = ctx.fillStyle = layer.color;
  ctx.lineJoin = 'round';
  const marks: [string, boolean, number, number, number][] = [
    ['M-13 3L-8 -4L-3 3L3 -4L8 3L13 -4', false, 0.2, 0.18, 0.4],
    ['M0 -9L8.5 6L-8.5 6Z', true, 0.7, 0.38, 1.9],
    ['M5 0A5 5 0 1 1 -5 0A5 5 0 1 1 5 0', false, 0.3, 0.64, 0],
    ['M-13 3L-8 -4L-3 3L3 -4L8 3L13 -4', false, 0.8, 0.86, 2.2],
  ];
  drawWrapped(ctx, size, () => {
    for (const [d, filled, x, y, angle] of marks) {
      ctx.save();
      ctx.translate(x * size, y * size);
      ctx.rotate(angle);
      ctx.scale(size / 110, size / 110);
      ctx.lineWidth = 3.4;
      if (filled) ctx.fill(new Path2D(d));
      else ctx.stroke(new Path2D(d));
      ctx.restore();
    }
  });
}

/** Large organic blobs. */
function drawBlobs(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.fillStyle = layer.color;
  // Centre and radii, as fractions of the tile.
  const blobs = [[0.28, 0.24, 0.29, 0.2], [0.76, 0.66, 0.22, 0.27], [0.24, 0.8, 0.12, 0.13]];
  drawWrapped(ctx, size, () => {
    blobs.forEach(([x, y, rx, ry], b) => {
      const pts = Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2;
        const k = 0.72 + 0.56 * hash2(i, b, 141);
        return [(x + rx * k * Math.cos(a)) * size, (y + ry * k * Math.sin(a)) * size];
      });
      smoothClosedPath(ctx, pts);
      ctx.fill();
    });
  });
}

/** Brushed bands across the tile whose edges and thickness wander. */
function drawZebra(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.fillStyle = layer.color;
  const n = 5;
  const step = size / n;
  drawWrapped(ctx, size, () => {
    for (let b = 0; b < n; b++) {
      const edge = (i: number, side: number) => {
        const a = (i / 32) * Math.PI * 2;
        const mid = 0.22 * Math.sin(a + b * 1.9) + 0.07 * Math.sin(2 * a + b * 3.1);
        const half = 0.25 + 0.1 * Math.sin(a + b * 4.3);
        ctx.lineTo((i / 32) * size, (b + 0.5 + mid + side * half) * step);
      };
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) edge(i, -1);
      for (let i = 32; i >= 0; i--) edge(i, 1);
      ctx.closePath();
      ctx.fill();
    }
  });
}

/** Even contour lines of gentle hills (topo is the rugged version). */
function drawContours(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  const img = ctx.getImageData(0, 0, size, size);
  const [r, g, b] = parseHex(layer.color);
  // Height field: a sum of waves with whole periods over the tile.
  const waves = Array.from({ length: 9 }, (_, i) => ({
    kx: Math.round((hash2(i, 1, 151) - 0.5) * 6),
    ky: Math.round((hash2(i, 2, 151) - 0.5) * 6) || 1,
    p: hash2(i, 3, 151) * Math.PI * 2,
    a: 0.5 + hash2(i, 4, 151),
  }));
  const half = Math.max(0.4, size / 190); // half the line width
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let h = 0;
      let gx = 0;
      let gy = 0;
      for (const w of waves) {
        const arg = ((w.kx * x + w.ky * y) / size) * Math.PI * 2 + w.p;
        const c = w.a * Math.cos(arg);
        h += w.a * Math.sin(arg);
        gx += c * w.kx;
        gy += c * w.ky;
      }
      const v = h / 1.3;
      const slope = ((Math.hypot(gx, gy) * Math.PI * 2) / size) / 1.3;
      const dist = Math.abs(v - Math.round(v)) / Math.max(slope, 1e-3); // px to the line
      const idx = (y * size + x) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = Math.round((1 - smoothstep(half - 0.6, half + 0.6, dist)) * layer.intensity * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Lines across the tile, from hair-thin to nearly solid. */
function drawSpeedlines(ctx: CanvasRenderingContext2D, size: number, layer: PatternLayer) {
  ctx.fillStyle = layer.color;
  const n = 16;
  const step = size / n;
  for (let i = 0; i < n; i++) ctx.fillRect(0, i * step, size, step * (0.06 + (0.9 * i) / (n - 1)));
}
