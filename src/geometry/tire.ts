import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RimParams } from '../state/types';
import { RIM_OUTER_RADIUS, rimBeadHalf } from './rim';

/** Bead-to-bead arc of the tyre cross-section (m), roughly: scales the relief maps. */
export const TIRE_ARC = { road: 0.073, gravel: 0.102 };

/** Tread centre to where the sidewall begins, along the cross-section (m). */
export const TREAD_HALF = { road: 0.0135, gravel: 0.0215 };

/** Height of the gravel tyre's centre knobs: the casing sits this far inside the outer radius. */
const KNOB_H = 0.0017;
const SEGMENTS = 180;

/**
 * Gravel tread, one pitch (m): fast-rolling low blocks down the middle, taller
 * ones on the shoulders. `w0`–`w1` across the tyre from the tread centre,
 * `at` / `len` along it in pitches, `h` height. Mirrored to the other side
 * half a pitch on.
 */
const PITCH = 0.0092;
const KNOBS = [
  { w0: 0.0006, w1: 0.0054, at: 0.0, len: 0.68, h: KNOB_H },
  { w0: 0.0064, w1: 0.0106, at: 0.5, len: 0.56, h: KNOB_H },
  { w0: 0.0117, w1: 0.0150, at: 0.0, len: 0.5, h: 0.0016 },
  { w0: 0.0160, w1: 0.0212, at: 0.5, len: 0.66, h: 0.0023 },
];

const TREAD = new THREE.Color('#3b3b3c');
const GROOVE = new THREE.Color('#212122');

/**
 * Tyre around the y axis (like the rim lathe): a round casing whose sidewalls
 * run down into the rim between its hooks. Road tyres are slicks, gravel tyres
 * (knobs) carry modelled blocks. Vertex colours shade the tread; the attribute
 * `wall` runs across it, negative on one side, passing ±1 where the sidewall begins (coloured by rendering/tire.ts).
 * @param minor — half the tyre width
 * @param wheelRadius — outer radius (contact patch)
 */
export function buildTireGeometry(minor: number, wheelRadius: number, rim: RimParams, knobs: boolean): THREE.BufferGeometry {
  const a = knobs ? minor - 0.0008 : minor; // shoulder knobs make up the rest of the width
  const c = wheelRadius - (knobs ? KNOB_H : 0) - a;

  // Half profile from the crown: circle to just past the widest point, then a
  // curve into the bead seat, running straight down at the rim.
  const LAST = 1.83; // rad
  const half: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = (i / 16) * LAST;
    half.push(new THREE.Vector2(c + a * Math.cos(t), a * Math.sin(t)));
  }
  const p0 = half[16];
  const bead = new THREE.Vector2(RIM_OUTER_RADIUS - 0.001, rimBeadHalf(rim));
  const reach = (p0.x - bead.x) * 0.45;
  const side = new THREE.CubicBezierCurve(
    p0,
    new THREE.Vector2(p0.x - Math.sin(LAST) * reach, p0.y + Math.cos(LAST) * reach),
    new THREE.Vector2(bead.x + reach, bead.y),
    bead,
  );
  half.push(...side.getPoints(8).slice(1));
  const profile = [...half.slice(1).reverse().map((p) => new THREE.Vector2(p.x, -p.y)), ...half];

  const geo = new THREE.LatheGeometry(profile, SEGMENTS);
  // v by arc length, so the relief is evenly scaled across the tyre.
  const arc = [0];
  for (let j = 1; j < profile.length; j++) arc.push(arc[j - 1] + profile[j].distanceTo(profile[j - 1]));
  const total = arc[arc.length - 1];
  const uv = geo.attributes.uv;
  const color = new Float32Array(uv.count * 3);
  const wall = new Float32Array(uv.count);
  const treadHalf = TREAD_HALF[knobs ? 'gravel' : 'road'];
  for (let i = 0; i < uv.count; i++) {
    const s = arc[i % profile.length];
    uv.setY(i, s / total);
    (knobs ? GROOVE : TREAD).toArray(color, i * 3);
    wall[i] = (s - total / 2) / treadHalf;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.setAttribute('wall', new THREE.BufferAttribute(wall, 1));
  if (!knobs) return geo;
  const blocks = buildKnobs(a, c, wheelRadius, total);
  const merged = mergeGeometries([geo, blocks]);
  geo.dispose();
  blocks.dispose();
  return merged;
}

/** All knobs as one geometry: octagonal blocks with drafted flanks. */
function buildKnobs(a: number, c: number, wheelRadius: number, total: number): THREE.BufferGeometry {
  const count = Math.round((2 * Math.PI * wheelRadius) / PITCH);
  const pos: number[] = [];
  const nor: number[] = [];
  const uvs: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const n = new THREE.Vector3();
  const e = new THREE.Vector3();
  // (along the tread in pitches, across it in metres, height) → surface point
  const at = (u: number, w: number, h: number) => {
    const phi = (u / count) * Math.PI * 2;
    const r = c + (a + h) * Math.cos(w / a);
    return new THREE.Vector3(r * Math.sin(phi), (a + h) * Math.sin(w / a), r * Math.cos(phi));
  };
  const push = (p: THREE.Vector3, nr: THREE.Vector3, u: number, w: number, shade: THREE.Color) => {
    pos.push(p.x, p.y, p.z);
    nor.push(nr.x, nr.y, nr.z);
    uvs.push(u / count, 0.5 + w / total);
    col.push(shade.r, shade.g, shade.b);
    return pos.length / 3 - 1;
  };
  const CUT = 0.72; // corner cut, of the half size
  const OCT = [[1, -CUT], [1, CUT], [CUT, 1], [-CUT, 1], [-1, CUT], [-1, -CUT], [-CUT, -1], [CUT, -1]];
  for (let k = 0; k < count; k++) {
    for (const mirror of [1, -1]) {
      for (const b of KNOBS) {
        const u0 = k + b.at + (mirror < 0 ? 0.5 : 0);
        const w0 = (mirror * (b.w0 + b.w1)) / 2;
        const hw = (b.w1 - b.w0) / 2;
        const hu = b.len / 2;
        const draft = 0.0004;
        const top = OCT.map(([x, y]) => [u0 + x * hu, w0 + y * hw] as const);
        const base = OCT.map(([x, y]) => [u0 + x * (hu + draft / PITCH), w0 + y * (hw + draft)] as const);
        const tp = top.map(([u, w]) => at(u, w, b.h));
        const bp = base.map(([u, w]) => at(u, w, -0.0002));
        const first = pos.length / 3;
        top.forEach(([u, w], i) => push(tp[i], n.copy(tp[i]).sub(at(u, w, 0)).normalize(), u, w, TREAD));
        for (let i = 1; i < 7; i++) idx.push(first, first + i, first + i + 1);
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8;
          n.subVectors(bp[i], tp[i]).cross(e.subVectors(tp[j], tp[i])).normalize();
          const v0 = push(tp[i], n, ...top[i], TREAD);
          push(tp[j], n, ...top[j], TREAD);
          push(bp[j], n, ...base[j], GROOVE);
          push(bp[i], n, ...base[i], GROOVE);
          idx.push(v0, v0 + 3, v0 + 1, v0 + 1, v0 + 3, v0 + 2);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('wall', new THREE.BufferAttribute(new Float32Array(pos.length / 3), 1)); // all tread
  geo.setIndex(idx);
  return geo;
}
