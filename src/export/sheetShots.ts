import * as THREE from 'three';
import { viewportState } from '../components/Viewport/viewportBridge';
import { TURNTABLE } from '../components/Viewport/startView';
import { FRAME_ZONES } from '../geometry/bikeModel';
import type { I18nKey } from '../i18n/strings';
import { useDesignStore } from '../state/designStore';
import { isRimZone, ZONE_LABELS, type RimZone, type ZoneId } from '../state/types';
import { useUIStore } from '../state/uiStore';

export type SheetScope = 'all' | 'frame' | 'wheels';

/** Image size in px (all views). */
export const SHOT_W = 1600;
export const SHOT_H = 1000;
/** Long lens: close to a technical side view, little perspective. */
const FOV = 20;
/** Room around the subject. */
const MARGIN = 1.08;

interface Shot {
  /** Caption: the part (details only) and the view. */
  part?: string;
  view: I18nKey;
  detail?: boolean;
  /** Turntable angle (0 = right side, bike facing right) and tilt towards the
   *  camera (rad; +90° = from above, −90° = from below). */
  yaw: number;
  roll?: number;
  /** Camera height angle (rad). */
  el?: number;
  frame?: boolean;
  wheels?: RimZone[];
  /** Fit this part instead of everything shown … */
  zone?: ZoneId;
  /** … or only its upper / lower piece. */
  half?: 'top' | 'bottom';
}

const RIGHT = 0;
const LEFT = Math.PI;
const UP = Math.PI / 2;

function shotList(scope: SheetScope): Shot[] {
  const shots: Shot[] = [];
  if (scope !== 'wheels') {
    const show: Pick<Shot, 'frame' | 'wheels'> = { frame: true, wheels: scope === 'all' ? ['frontRim', 'rearRim'] : [] };
    shots.push(
      { ...show, view: 'viewRight', yaw: RIGHT },
      { ...show, view: 'viewLeft', yaw: LEFT },
      { ...show, view: 'viewFrontSide', yaw: -0.7, el: 0.12 },
      { ...show, view: 'viewRearSide', yaw: 0.7, el: 0.12 },
      { ...show, view: 'viewFront', yaw: -Math.PI / 2 },
      { ...show, view: 'viewRear', yaw: Math.PI / 2 },
      { ...show, view: 'viewTop', yaw: RIGHT, roll: UP },
      { ...show, view: 'viewBottom', yaw: RIGHT, roll: -UP },
    );
    for (const zone of FRAME_ZONES) {
      const detail = { frame: true, detail: true, zone, part: ZONE_LABELS[zone] };
      shots.push({ ...detail, view: 'viewRight', yaw: RIGHT }, { ...detail, view: 'viewLeft', yaw: LEFT });
      if (zone === 'topTube') shots.push({ ...detail, view: 'viewTop', yaw: RIGHT, roll: UP });
      if (zone === 'downTube') shots.push({ ...detail, view: 'viewBottom', yaw: RIGHT, roll: -UP });
    }
  }
  if (scope !== 'frame') {
    for (const zone of ['frontRim', 'rearRim'] as const) {
      const wheel = { wheels: [zone], detail: true, part: ZONE_LABELS[zone] };
      shots.push(
        { ...wheel, view: 'viewRight', yaw: RIGHT },
        { ...wheel, view: 'viewLeft', yaw: LEFT },
        { ...wheel, view: 'viewFrontSide', yaw: -0.9, el: 0.1 },
        { ...wheel, view: 'viewUpperHalf', yaw: RIGHT, zone, half: 'top' },
        { ...wheel, view: 'viewLowerHalf', yaw: RIGHT, zone, half: 'bottom' },
      );
    }
  }
  return shots;
}

export interface SheetImage {
  part?: string;
  view: I18nKey;
  detail: boolean;
  /** JPEG data URL. */
  data: string;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function hasAncestor(o: THREE.Object3D, name: string): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.name === name) return true;
  return false;
}

/** Point the camera at the points so that they just fill the image. */
function fit(camera: THREE.PerspectiveCamera, points: THREE.Vector3[], el: number): void {
  const back = new THREE.Vector3(0, Math.sin(el), Math.cos(el));
  const up = new THREE.Vector3(0, Math.cos(el), -Math.sin(el));
  const box = new THREE.Box3();
  // In camera axes: x right, y up, z towards the camera.
  const local = points.map((p) => new THREE.Vector3(p.x, p.dot(up), p.dot(back)));
  for (const p of local) box.expandByPoint(p);
  const c = box.getCenter(new THREE.Vector3());
  const tanV = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) / MARGIN;
  const tanH = (tanV * SHOT_W) / SHOT_H;
  let dist = 0;
  for (const p of local) {
    dist = Math.max(dist, p.z - c.z + Math.abs(p.x - c.x) / tanH, p.z - c.z + Math.abs(p.y - c.y) / tanV);
  }
  const target = new THREE.Vector3(c.x, 0, 0).addScaledVector(up, c.y).addScaledVector(back, c.z);
  camera.position.copy(target).addScaledVector(back, dist);
  camera.lookAt(target);
}

/** World positions of the meshes' vertices (thinned out: only for framing). */
function vertices(meshes: THREE.Mesh[]): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const m of meshes) {
    const pos = m.geometry.getAttribute('position');
    const step = Math.max(1, Math.floor(pos.count / 3000));
    for (let i = 0; i < pos.count; i += step) out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
  }
  return out;
}

/**
 * Photographs the design for the painter's sheet with the live scene (the
 * caller covers it meanwhile) and puts everything back afterwards. Add-on
 * parts are left out: they hide paint.
 */
export async function takeShots(scope: SheetScope, onProgress: (done: number, total: number) => void): Promise<SheetImage[]> {
  const design = useDesignStore.getState();
  const { activeZone } = design;
  const ui = useUIStore.getState();
  ui.setCapturing(true);
  // The wheel designer hides the bike.
  if (isRimZone(activeZone)) design.setActiveZone('topTube');
  await wait(300);

  const st = viewportState()!;
  const camera = st.camera as THREE.PerspectiveCamera;
  const controls = st.controls as unknown as { enabled: boolean };
  const table = st.scene.getObjectByName(TURNTABLE)!;
  const before = {
    camera: camera.clone(),
    rotation: table.rotation.clone(),
    size: { ...st.size },
    dpr: st.viewport.dpr,
    frameloop: st.frameloop,
  };
  const meshes: THREE.Mesh[] = [];
  table.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  const visible = meshes.map((m) => m.visible);

  try {
    controls.enabled = false;
    st.setDpr(1);
    st.setSize(SHOT_W, SHOT_H);
    await wait(200); // the post-processing buffers follow the size
    st.setFrameloop('never');
    camera.clearViewOffset();
    camera.zoom = 1;
    camera.fov = FOV;
    camera.aspect = SHOT_W / SHOT_H;
    camera.updateProjectionMatrix();

    const shots = shotList(scope);
    const images: SheetImage[] = [];
    for (const [i, shot] of shots.entries()) {
      onProgress(i, shots.length);
      await wait(0); // let the progress paint
      const shown = meshes.filter((m) => {
        const wheel = shot.wheels?.some((z) => hasAncestor(m, `wheel:${z}`));
        // Without wheels the brake rotors would float in the air.
        const frame = shot.frame && hasAncestor(m, 'frameset') && (m.name !== 'hw_steel' || shot.wheels?.length);
        return wheel || frame;
      });
      for (const m of meshes) {
        m.visible = shown.includes(m) || (m.name === 'floorShadow' && !!shot.frame && !!shot.wheels?.length && !shot.roll);
      }
      table.rotation.set(shot.roll ?? 0, shot.yaw, 0);
      table.updateMatrixWorld(true);
      let points = vertices(shot.zone ? shown.filter((m) => m.name === `zone:${shot.zone}`) : shown);
      if (shot.half) {
        const box = new THREE.Box3().setFromPoints(points);
        const cut = THREE.MathUtils.lerp(box.min.y, box.max.y, shot.half === 'top' ? 0.68 : 0.32);
        points = points.filter((p) => (shot.half === 'top' ? p.y > cut : p.y < cut));
      }
      fit(camera, points, shot.el ?? 0);
      st.advance(performance.now());
      images.push({
        part: shot.part,
        view: shot.view,
        detail: !!shot.detail,
        data: st.gl.domElement.toDataURL('image/jpeg', 0.9),
      });
    }
    return images;
  } finally {
    meshes.forEach((m, i) => (m.visible = visible[i]));
    table.rotation.copy(before.rotation);
    st.setDpr(before.dpr);
    st.setSize(before.size.width, before.size.height, before.size.top, before.size.left);
    st.setFrameloop(before.frameloop);
    await wait(100);
    camera.copy(before.camera);
    camera.updateProjectionMatrix();
    controls.enabled = true;
    ui.setCapturing(false);
    if (isRimZone(activeZone)) design.setActiveZone(activeZone);
  }
}
