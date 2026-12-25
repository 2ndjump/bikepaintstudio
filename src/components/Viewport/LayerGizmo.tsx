import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { layerGroup, useDesignStore } from '../../state/designStore';
import { useUIStore } from '../../state/uiStore';
import type { Layer, ZoneId } from '../../state/types';
import { ZONE_CANVAS_DIMS } from '../../rendering/LayerCompositor';
import { layerBox, type LayerBox } from '../../rendering/layerBox';
import { getZoneAspect } from '../../rendering/zoneMetrics';
import { uvToSurface } from '../../rendering/surfaceUV';
import { useT } from '../../i18n/useT';
import { layerLabel } from '../LayerTypes/layerKinds';
import { viewportState, zoneMesh } from './viewportBridge';

type V2 = [number, number];

/** Where the selected layer sits on screen this frame. */
interface Frame {
  c: V2;
  /** Screen vectors of the box's half-axes (local x, local y). */
  ax: V2;
  ay: V2;
  /** Screen vectors of one canvas px along canvas x and y. */
  jx: V2;
  jy: V2;
  /** Canvas → screen keeps (+1) or mirrors (−1) orientation. */
  flip: number;
  box: LayerBox;
  /** Screen position of box point (s, t) (±1 = the box's edges) on the surface,
   *  and whether that side of the part faces the camera. Null: off the part. */
  at: (s: number, t: number) => { p: V2; front: boolean } | null;
}

// Handle ids: corners scale uniformly, edges stretch one axis (shape/image),
// 'rot' rotates.
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;
const EDGES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1], // top: carries the rotate handle
] as const;

const SIDE_STEPS = 16; // outline points per side of the box
const PROBE = 8; // canvas px used to measure the local canvas → screen map
const MIN_HALF = 12; // keep tiny layers grabbable (screen px)
const ROT_OFFSET = 28;

const _eye = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _ray = new THREE.Raycaster();

function add(a: V2, b: V2, k = 1): V2 {
  return [a[0] + b[0] * k, a[1] + b[1] * k];
}
function len(a: V2) {
  return Math.hypot(a[0], a[1]);
}

/** Double-arrow cursor closest to a screen direction (y down). */
function resizeCursor([x, y]: V2) {
  const step = Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 4;
  return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][step % 4];
}

/** Project the selected layer's box onto the screen (null: not on screen). */
function measure(layer: Layer): (Frame & { hidden: boolean }) | null {
  const st = viewportState();
  const zone = useDesignStore.getState().activeZone;
  const box = layerBox(zone, layer);
  const mesh = st && zoneMesh(st.scene, zone);
  if (!st || !box || !mesh) return null;
  const { w, h } = ZONE_CANVAS_DIMS[zone];
  const camera = st.camera;
  camera.getWorldPosition(_eye);
  const rect = st.gl.domElement.getBoundingClientRect();
  const at = (x: number, y: number) => uvToSurface(mesh, x / w, 1 - y / h, _eye);
  const screen = (p: THREE.Vector3): V2 => {
    const q = p.clone().project(camera);
    return [(q.x * 0.5 + 0.5) * rect.width, (-q.y * 0.5 + 0.5) * rect.height];
  };
  const [cx, cy] = box.c;
  const P = at(cx, cy);
  if (!P) return null;
  const c = screen(P);
  // Local linear map canvas px → screen px, probed on either side.
  const probe = (dx: number, dy: number): V2 | null => {
    for (const s of [1, -1]) {
      const q = at(cx + dx * s, cy + dy * s);
      if (q) {
        const p = screen(q);
        return [((p[0] - c[0]) / PROBE) * s, ((p[1] - c[1]) / PROBE) * s];
      }
    }
    return null;
  };
  const jx = probe(PROBE, 0);
  const jy = probe(0, PROBE);
  if (!jx || !jy) return null;
  const map = (v: V2): V2 => [jx[0] * v[0] + jy[0] * v[1], jx[1] * v[0] + jy[1] * v[1]];
  let ax = map(box.ax);
  let ay = map(box.ay);
  if (len(ax) < MIN_HALF) ax = len(ax) > 1e-6 ? [(ax[0] / len(ax)) * MIN_HALF, (ax[1] / len(ax)) * MIN_HALF] : [MIN_HALF, 0];
  if (len(ay) < MIN_HALF) ay = len(ay) > 1e-6 ? [(ay[0] / len(ay)) * MIN_HALF, (ay[1] / len(ay)) * MIN_HALF] : [0, MIN_HALF];
  // On the far side of the part (behind its own surface)?
  _ray.set(_eye, P.clone().sub(_eye).normalize());
  const hit = _ray.intersectObject(mesh, false)[0];
  const hidden = !!hit && hit.distance < _eye.distanceTo(P) - 0.003;
  const flip = Math.sign(jx[0] * jy[1] - jx[1] * jy[0]) || 1;
  // Tiny layers: the outline and handles keep clear of each other (MIN_HALF).
  // Goes by the size seen head-on, so a layer seen at a slant isn't "tiny".
  _normal.setFromMatrixColumn(st.camera.matrixWorld, 0).multiplyScalar(0.01).add(P);
  const pxPerUnit = len(add(screen(_normal.clone()), c, -1)) / 0.01;
  const grow = (v: V2) => {
    const n = len(v) || 1;
    const [dx, dy] = [(v[0] / n) * PROBE, (v[1] / n) * PROBE];
    const q = at(cx + dx, cy + dy) ?? at(cx - dx, cy - dy);
    return q ? Math.max(1, MIN_HALF / ((q.distanceTo(P) / PROBE) * n * pxPerUnit)) : 1;
  };
  const ex = grow(box.ax);
  const ey = grow(box.ay);
  const onBox: Frame['at'] = (s, t) => {
    const x = cx + box.ax[0] * s * ex + box.ay[0] * t * ey;
    const y = cy + box.ax[1] * s * ex + box.ay[1] * t * ey;
    // Past the part's end the paint is cut off there, and so is the outline.
    const q = uvToSurface(mesh, x / w, Math.min(0.999, Math.max(0.001, 1 - y / h)), _eye, _normal);
    return q && { p: screen(q), front: _normal.dot(_eye.clone().sub(q)) > 0 };
  };
  return { c, ax, ay, jx, jy, flip, hidden, box, at: onBox };
}

/** The outermost point facing the camera on the way from box point `a` to `b`. */
function lastVisible(f: Frame, a: V2, b: V2): { p: V2; k: number } | null {
  const on = (k: number) => f.at(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
  for (let i = SIDE_STEPS; i >= 0; i--) {
    let k = i / SIDE_STEPS;
    let q = on(k);
    if (!q?.front) continue;
    // Close in on the part's silhouette, so the handle doesn't hop in steps.
    for (let step = 0.5 / SIDE_STEPS; i < SIDE_STEPS && step > 0.001; step /= 2) {
      const next = on(k + step);
      if (next?.front) [q, k] = [next, k + step];
    }
    return { p: q.p, k };
  }
  return null;
}

/** Where the handle of corner/edge (sx, sy) goes: on the outline or, where that
 *  is behind the part, at the last bit of the layer still in view (null: none). */
function handleSpot(f: Frame, sx: number, sy: number): V2 | null {
  const spots =
    sx && sy
      ? [lastVisible(f, [0, sy], [sx, sy]), lastVisible(f, [sx, 0], [sx, sy])]
      : [lastVisible(f, [0, 0], [sx, sy])];
  const best = spots.reduce((m, q) => (q && (!m || q.k > m.k) ? q : m), null);
  return (best ?? lastVisible(f, [0, 0], [sx, sy]))?.p ?? null;
}

/** The box's outline on the surface as an SVG path; what lies behind the part
 *  is left out. */
function outline(f: Frame): string {
  let d = '';
  let pen = false; // one run per visible stretch, so the dashes flow on
  for (let i = 0; i <= SIDE_STEPS * 4; i++) {
    const side = Math.floor(i / SIDE_STEPS) % 4;
    const k = (i % SIDE_STEPS) / SIDE_STEPS;
    const [a, b] = [CORNERS[side], CORNERS[(side + 1) % 4]];
    const q = f.at(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
    if (q?.front) d += `${pen ? 'L' : 'M'}${q.p}`;
    pen = !!q?.front;
  }
  return d;
}

/** Box coordinates (±1 = the edges of `box`) of the surface under screen point
 *  `p`; beyond the part's silhouette they go on in a straight line. */
function toBox(f: Frame, zone: ZoneId, p: V2): V2 | null {
  const st = viewportState();
  const mesh = st && zoneMesh(st.scene, zone);
  if (!st || !mesh) return null;
  const rect = st.gl.domElement.getBoundingClientRect();
  const { w, h } = ZONE_CANVAS_DIMS[zone];
  const { ax, ay, c } = f.box;
  const hit = (q: V2): V2 | null => {
    _ndc.set((q[0] / rect.width) * 2 - 1, 1 - (q[1] / rect.height) * 2);
    _ray.setFromCamera(_ndc, st.camera);
    const uv = _ray.intersectObject(mesh, false)[0]?.uv;
    if (!uv) return null;
    let dx = uv.x * w - c[0];
    dx -= Math.round(dx / w) * w; // the short way around the tube
    const dy = (1 - uv.y) * h - c[1];
    const det = ax[0] * ay[1] - ay[0] * ax[1];
    return [(dx * ay[1] - dy * ay[0]) / det, (ax[0] * dy - ax[1] * dx) / det];
  };
  const direct = hit(p);
  if (direct) return direct;
  let lo = 0;
  let edge = hit(f.c);
  if (!edge) return null;
  for (let step = 0.5; step > 0.004; step /= 2) {
    const q = hit(add(f.c, add(p, f.c, -1), lo + step));
    if (q) [edge, lo] = [q, lo + step];
  }
  const rest = add(p, f.c, -1).map((v) => v * (1 - lo)) as V2;
  const det = f.ax[0] * f.ay[1] - f.ay[0] * f.ax[1] || 1;
  return [
    edge[0] + (rest[0] * f.ay[1] - rest[1] * f.ay[0]) / det,
    edge[1] + (f.ax[0] * rest[1] - f.ax[1] * rest[0]) / det,
  ];
}

/** The layer and the placeable layers grouped with it, as they are now. */
function groupOf(zone: ZoneId, l0: Layer): Layer[] {
  const layers = useDesignStore.getState().zones[zone].layers;
  return layerGroup(layers, l0.id).filter((l) => l.type === 'shape' || l.type === 'image' || l.type === 'decal');
}

/** Patches that turn `members` by `d` degrees about the centre of `l0`, measured
 *  on the surface (canvas y scaled like the text, see LayerCompositor.drawDecal). */
function turned(zone: ZoneId, l0: Layer, members: Layer[], d: number): Record<string, Partial<Layer>> {
  const { w, h } = ZONE_CANVAS_DIMS[zone];
  const aspect = getZoneAspect(zone);
  const ky = aspect !== undefined && isFinite((aspect * h) / w) ? (aspect * h) / w : 1;
  const rad = (d * Math.PI) / 180;
  const patches: Record<string, Partial<Layer>> = {};
  for (const l of members) {
    if (!('x' in l) || !('x' in l0)) continue;
    let r = l.rotation + d;
    // Text runs −180…180, shapes/images 0…360.
    r = l.type === 'decal' ? ((((r + 180) % 360) + 360) % 360) - 180 : ((r % 360) + 360) % 360;
    patches[l.id] = { rotation: r };
    if (l !== l0) {
      const sx = (l.x - l0.x) * w;
      const sy = ((l.y - l0.y) * h) / ky;
      const rx = sx * Math.cos(rad) - sy * Math.sin(rad);
      const ry = sx * Math.sin(rad) + sy * Math.cos(rad);
      Object.assign(patches[l.id], { x: l0.x + rx / w, y: l0.y + (ry * ky) / h });
    }
  }
  return patches;
}

const ARROWS: Record<string, V2> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Canvas offset (shares of its width/height) of a half-pixel step in screen
 *  direction `dir`, along whichever canvas axis runs that way, so a layer stays
 *  in line with its tube. */
function nudgeStep(zone: ZoneId, layer: Layer, dir: V2): V2 {
  const { w, h } = ZONE_CANVAS_DIMS[zone];
  // Off the part there is nothing to measure: go by the canvas axes.
  const { jx, jy } = measure(layer) ?? { jx: [1, 0] as V2, jy: [0, 1] as V2 };
  const straight = Math.abs(jx[0] * jy[1]) >= Math.abs(jx[1] * jy[0]);
  const alongX = straight === (dir[0] !== 0);
  const j = alongX ? jx : jy;
  const sign = Math.sign(j[0] * dir[0] + j[1] * dir[1]) || 1;
  // Capped where the surface is seen edge-on.
  const step = sign * Math.min(0.5 / len(j) / (alongX ? w : h), 0.005);
  return alongX ? [step, 0] : [0, step];
}

/**
 * Transform handles for the selected layer, drawn over the canvas: an outline
 * of its box on the model, corner handles (scale), edge handles (stretch one
 * axis — shapes and images) and a rotate handle (Shift snaps to 15°). Moving
 * is done by dragging the layer itself (EditControls). Arrow keys nudge it,
 * Ctrl + left/right turns it by 1° (Shift: bigger steps). Tracks the layer every
 * frame, so it follows the turntable and the spinning wheel.
 */
export function LayerGizmo() {
  const selId = useUIStore((s) => s.selectedLayerId);
  const capturing = useUIStore((s) => s.capturing);
  const zone = useDesignStore((s) => s.activeZone);
  const layer = useDesignStore((s) => s.zones[s.activeZone]?.layers.find((l) => l.id === selId));
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const stem = useRef<SVGLineElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const frame = useRef<Frame | null>(null);
  const placeable = !!layer && layer.type !== 'pattern' && layer.type !== 'solid';
  const stretchable = layer?.type === 'shape' || layer?.type === 'image';

  useEffect(() => {
    if (!placeable || !selId) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const cur = useDesignStore
        .getState()
        .zones[useDesignStore.getState().activeZone]?.layers.find((l) => l.id === selId);
      const f = cur && cur.visible ? measure(cur) : null;
      const el = root.current;
      if (!el) return;
      const path = f && outline(f);
      if (!f || !path) {
        // Not on screen, or all of it behind the part.
        el.style.display = 'none';
        frame.current = null;
        return;
      }
      el.style.display = '';
      el.style.opacity = f.hidden ? '0.35' : '1';
      el.style.pointerEvents = 'none';
      frame.current = f;
      const corners = CORNERS.map(([sx, sy]) => handleSpot(f, sx, sy));
      const edges = EDGES.map(([sx, sy]) => handleSpot(f, sx, sy));
      line.current?.setAttribute('d', path);
      const top = edges[3];
      const dir: V2 = [-f.ay[0] / len(f.ay), -f.ay[1] / len(f.ay)];
      const rot = top && add(top, dir, ROT_OFFSET);
      stem.current?.setAttribute('x1', String(top?.[0] ?? 0));
      stem.current?.setAttribute('y1', String(top?.[1] ?? 0));
      stem.current?.setAttribute('x2', String(rot?.[0] ?? 0));
      stem.current?.setAttribute('y2', String(rot?.[1] ?? 0));
      const place = (id: string, p: V2 | null, out: V2, resize?: V2) => {
        const hEl = el.querySelector<HTMLElement>(`[data-h="${id}"]`);
        if (!hEl) return;
        hEl.style.display = p ? '' : 'none';
        if (!p) return;
        hEl.style.transform = `translate(${p[0]}px, ${p[1]}px)`;
        hEl.style.pointerEvents = f.hidden ? 'none' : 'auto';
        hEl.style.setProperty('--out-x', String(out[0] / (len(out) || 1)));
        hEl.style.setProperty('--out-y', String(out[1] / (len(out) || 1)));
        if (resize) hEl.style.cursor = resizeCursor(resize);
      };
      // Corners point along the bisector of their edges, however long the box is.
      const ux = add([0, 0], f.ax, 1 / len(f.ax));
      const uy = add([0, 0], f.ay, 1 / len(f.ay));
      const outward = (sx: number, sy: number) => add(add([0, 0], ux, sx), uy, sy);
      CORNERS.forEach(([sx, sy], i) => place(`c${sx}${sy}`, corners[i], outward(sx, sy), outward(sx, sy)));
      EDGES.forEach(([sx, sy], i) => place(`e${sx}${sy}`, edges[i], outward(sx, sy), sx ? f.ax : f.ay));
      place('rot', rot, dir);
      if (label.current) {
        const spots = [...corners, ...edges].filter((p) => p !== null);
        const ys = spots.map((p) => p[1]);
        const xs = spots.map((p) => p[0]);
        label.current.style.display = spots.length ? '' : 'none';
        label.current.style.transform = `translate(${Math.min(...xs)}px, ${Math.max(...ys) + 10}px)`;
      }
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [placeable, selId, zone]);

  useEffect(() => {
    if (!placeable || !selId) return;
    const onKey = (e: KeyboardEvent) => {
      const dir = ARROWS[e.key];
      const el = e.target as HTMLElement | null;
      if (!dir || e.altKey || e.metaKey || el?.closest?.('input, textarea, select, [contenteditable]')) return;
      const l0 = useDesignStore.getState().zones[zone].layers.find((l) => l.id === selId);
      if (!l0?.visible) return;
      e.preventDefault();
      const members = groupOf(zone, l0);
      if (e.ctrlKey) {
        if (dir[0]) useDesignStore.getState().updateLayers(zone, turned(zone, l0, members, dir[0] * (e.shiftKey ? 15 : 1)));
        return;
      }
      const [dx, dy] = nudgeStep(zone, l0, dir);
      const k = e.shiftKey ? 10 : 1;
      const patches: Record<string, Partial<Layer>> = {};
      for (const l of members) {
        if (!('x' in l)) continue;
        const x = l.x + dx * k;
        patches[l.id] = { x: x - Math.floor(x), y: l.y + dy * k };
      }
      useDesignStore.getState().updateLayers(zone, patches);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placeable, selId, zone]);

  if (!placeable || !layer || capturing) return null;

  /** Pass a finger on to the canvas, for the two-finger view gestures. */
  function toCanvas(e: PointerEvent) {
    viewportState()?.gl.domElement.dispatchEvent(new PointerEvent('pointerdown', e));
  }

  /** Drag a handle: `apply` gets the pointer (screen px, canvas-relative).
   *  A second finger undoes the drag of `members` and moves the view instead. */
  function startDrag(e: React.PointerEvent, members: Layer[], apply: (p: V2, f: Frame, ev: PointerEvent) => void) {
    const f = frame.current;
    if (!f) return;
    e.stopPropagation();
    e.preventDefault();
    // preventDefault keeps the focus where it was: free the keys from a field.
    (document.activeElement as HTMLElement | null)?.blur();
    const rect = (root.current!.parentElement as HTMLElement).getBoundingClientRect();
    const ui = useUIStore.getState();
    ui.setSpinHold(true);
    let last: PointerEvent | null = null;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      last = ev;
      apply([ev.clientX - rect.left, ev.clientY - rect.top], f, ev);
    };
    const second = (ev: PointerEvent) => {
      if (ev.pointerType !== 'touch' || ev.isPrimary) return;
      up();
      if (last) useDesignStore.getState().updateLayers(zone, Object.fromEntries(members.map((l) => [l.id, l])));
      toCanvas(last ?? e.nativeEvent);
    };
    const up = () => {
      window.removeEventListener('pointerdown', second, true);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      useUIStore.getState().setSpinHold(false);
    };
    window.addEventListener('pointerdown', second, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  /** Scale about the centre so the handle at box point (sx, sy) follows the
   *  pointer over the surface; an edge handle stretches only its own axis. */
  function startScale(e: React.PointerEvent, sx: number, sy: number) {
    const l0 = layer!;
    const f = frame.current;
    if (!f) return;
    const axis = !sy ? 'x' : !sx ? 'y' : null;
    const rect = (root.current!.parentElement as HTMLElement).getBoundingClientRect();
    const start = toBox(f, zone, [e.clientX - rect.left, e.clientY - rect.top]);
    if (!start) return;
    // Corners: both axes count by their length on screen.
    const wx = sx * len(f.ax) ** 2;
    const wy = sy * len(f.ay) ** 2;
    const [ox, oy] = f.box.pivot ?? [0, 0];
    const sized = (l: Layer, k: number): Partial<Layer> => {
      if (l.type === 'shape') {
        return {
          width: axis === 'y' ? l.width : clamp(l.width * k, 0.02, 1),
          height: axis === 'x' ? l.height : clamp(l.height * k, 0.02, 1),
        };
      }
      if (l.type === 'image') {
        return {
          scaleX: axis === 'y' ? l.scaleX : clamp(l.scaleX * k, 0.05, 3),
          scaleY: axis === 'x' ? l.scaleY : clamp(l.scaleY * k, 0.05, 3),
        };
      }
      if (l.type === 'decal') return { size: Math.round(clamp(l.size * k, 8, 256)) };
      return {};
    };
    // A uniform scale takes the whole group along, about this layer's centre;
    // stretching one axis stays with this layer.
    const members = axis ? [l0] : groupOf(zone, l0);
    startDrag(e, members, (p) => {
      const q = toBox(f, zone, p);
      if (!q) return;
      const k = Math.max(0.02, 1 + ((q[0] - start[0]) * wx + (q[1] - start[1]) * wy) / (wx * (sx - ox) + wy * (sy - oy)));
      const patches: Record<string, Partial<Layer>> = {};
      for (const l of members) {
        patches[l.id] = sized(l, k);
        if (l !== l0 && 'x' in l && 'x' in l0) {
          Object.assign(patches[l.id], { x: l0.x + (l.x - l0.x) * k, y: l0.y + (l.y - l0.y) * k });
        }
      }
      useDesignStore.getState().updateLayers(zone, patches);
    });
  }

  function startRotate(e: React.PointerEvent) {
    const l0 = layer!;
    const f = frame.current;
    if (!f || (l0.type !== 'shape' && l0.type !== 'image' && l0.type !== 'decal')) return;
    const rect = (root.current!.parentElement as HTMLElement).getBoundingClientRect();
    const a0 = Math.atan2(e.clientY - rect.top - f.c[1], e.clientX - rect.left - f.c[0]);
    const r0 = l0.rotation;
    const members = groupOf(zone, l0);
    startDrag(e, members, (p, _f, ev) => {
      const a = Math.atan2(p[1] - f.c[1], p[0] - f.c[0]);
      let deg = r0 + (((a - a0) * 180) / Math.PI) * f.flip;
      if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
      deg = Math.round(deg);
      useDesignStore.getState().updateLayers(zone, turned(zone, l0, members, deg - r0));
    });
  }

  const hold = (on: boolean) => () => useUIStore.getState().setSpinHold(on);
  const handleProps = (id: string) => ({
    'data-h': id,
    onPointerEnter: hold(true),
    onPointerLeave: hold(false),
  });

  return (
    <div
      ref={root}
      className="gizmo"
      style={{ display: 'none' }}
      onPointerDownCapture={(e) => {
        // A second finger never grabs a handle.
        if (e.pointerType !== 'touch' || e.isPrimary) return;
        e.stopPropagation();
        toCanvas(e.nativeEvent);
      }}
    >
      <svg className="absolute inset-0 w-full h-full overflow-visible">
        <path ref={line} className="gizmo-box" />
        <line ref={stem} className="gizmo-stem" />
      </svg>
      {CORNERS.map(([sx, sy]) => (
        <div
          key={`c${sx}${sy}`}
          {...handleProps(`c${sx}${sy}`)}
          className="gizmo-handle"
          title={t('handleScale')}
          onPointerDown={(e) => startScale(e, sx, sy)}
        />
      ))}
      {stretchable &&
        EDGES.map(([sx, sy]) => (
          <div
            key={`e${sx}${sy}`}
            {...handleProps(`e${sx}${sy}`)}
            className="gizmo-handle gizmo-handle-edge"
            title={t('handleStretch')}
            onPointerDown={(e) => startScale(e, sx, sy)}
          />
        ))}
      <div
        {...handleProps('rot')}
        className="gizmo-handle gizmo-handle-rot"
        title={t('handleRotate')}
        onPointerDown={startRotate}
      />
      <div ref={label} className="gizmo-label">
        {layerLabel(layer, t)}
      </div>
    </div>
  );
}
