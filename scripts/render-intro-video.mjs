// Renders the start page's background video (public/assets/intro.mp4), its
// upright crop for phones (intro-phone.mp4) and the poster (intro.webp) in the
// running app: camera moves around the complete bikes of a few templates,
// dissolving into each other, looping, with a light blur baked in.
//
//   npm run dev        (then, in a second terminal)
//   node scripts/render-intro-video.mjs [dev-server-url]
//
// Drives a headless Chromium like render-template-thumbs.mjs and encodes with
// Blender (BLENDER = its executable). Needs Node 22+.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const URL = process.argv[2] ?? 'http://localhost:5173/';
const BROWSER = process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const BLENDER = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';
const TEMPLATES = path.resolve(import.meta.dirname, '../src/templates');
const OUT = path.resolve(import.meta.dirname, '../public/assets');
const PORT = 9340;
const W = 2560;
const H = 1440;
const PHONE_W = 720;
const PHONE_H = 1280;
const FPS = 24;
const BLUR = 1.5; // px at W
const SHOT = Math.round(4.2 * FPS); // frames, including the dissolve into the next shot
const DISSOLVE = Math.round(0.8 * FPS);

// Camera moves, each value [from, to]: the turntable's angle, the point on the
// bike to look at (x forward, y up from the floor), distance (m) and elevation (rad).
const SHOTS = [
  { id: 'race', yaw: [-1.15, -0.55], x: [0.15, 0.09], y: [0.5, 0.45], dist: [2.0, 2.3], el: [0.06, 0.18] },
  { id: 'oilslick', yaw: [-0.25, -0.75], x: [-0.1, 0.4], y: [0.62, 0.68], dist: [0.95, 1.05], el: [0.3, 0.2] },
  { id: 'neontt', yaw: [1.05, 0.5], x: [-0.35, -0.1], y: [0.42, 0.5], dist: [1.4, 1.8], el: [0.05, 0.2] },
  { id: 'glitch', yaw: [-1.25, -0.8], x: [0.6, 0.45], y: [0.4, 0.45], dist: [1.15, 1.45], el: [0.03, 0.1] },
  { id: 'fade', yaw: [-0.3, 0.3], x: [0.09, 0.09], y: [0.5, 0.5], dist: [2.5, 2.1], el: [0.5, 0.3] },
  { id: 'tricolore', yaw: [-0.95, -0.4], x: [0.5, 0.25], y: [0.85, 0.7], dist: [0.95, 1.2], el: [0.12, 0.25] },
  { id: 'chameleon', yaw: [0.55, -0.35], x: [0.05, 0.15], y: [0.5, 0.55], dist: [1.6, 1.6], el: [0.12, 0.12] },
  { id: 'splatter', yaw: [-0.2, -0.75], x: [-0.2, 0.1], y: [0.35, 0.45], dist: [1.2, 2.2], el: [0.08, 0.16] },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'intro-'));
const browser = spawn(BROWSER, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${path.join(tmp, 'profile')}`,
  `--window-size=${W},${H}`,
  '--no-first-run',
  '--enable-unsafe-swiftshader',
  'about:blank',
]);

let count = 0;
try {
  let targets;
  for (let i = 0; i < 50 && !targets; i++) {
    await sleep(200);
    targets = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json(), () => undefined);
  }
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    pending.get(msg.id)?.(msg);
    pending.delete(msg.id);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++seq, (msg) => (msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)));
      ws.send(JSON.stringify({ id: seq, method, params }));
    });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };

  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL });
  while (!(await evaluate('document.readyState === "complete" && !!document.querySelector("canvas")').catch(() => false))) {
    await sleep(500);
  }
  await sleep(4000);
  await evaluate(`(async () => {
    const url = (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(f));
    window.__store = await import(url('/src/state/designStore.ts'));
    const { useUIStore } = await import(url('/src/state/uiStore.ts'));
    useUIStore.setState({ capturing: true, parts: { saddle: true, cockpit: true, drivetrain: true } });
    // The blur and the dissolves happen on this canvas.
    const out = Object.assign(document.createElement('canvas'), { width: ${W}, height: ${H} });
    const ctx = out.getContext('2d');
    const kept = {};
    const lerp = ([a, b], k) => a + (b - a) * k;
    window.__frame = async (shot, k, keep, under, alpha) => {
      const st = window.__r3f.get();
      const cam = st.camera;
      cam.clearViewOffset();
      cam.zoom = 1;
      cam.updateProjectionMatrix();
      const table = st.scene.getObjectByName('turntable');
      const yaw = lerp(shot.yaw, k);
      table.rotation.y = yaw;
      const dx = lerp(shot.x, k) - table.position.x;
      const look = [table.position.x + dx * Math.cos(yaw), lerp(shot.y, k) - 0.266, -dx * Math.sin(yaw)];
      const d = lerp(shot.dist, k);
      const el = lerp(shot.el, k);
      cam.position.set(look[0], look[1] + d * Math.sin(el), look[2] + d * Math.cos(el));
      cam.lookAt(...look);
      st.advance(performance.now());
      ctx.globalAlpha = 1;
      if (under) {
        ctx.drawImage(kept[under], 0, 0);
        kept[under].close();
      }
      ctx.globalAlpha = alpha;
      ctx.filter = 'blur(${BLUR}px)';
      // Slightly larger than the frame: the blur would fade its edges out.
      ctx.drawImage(st.gl.domElement, -${3 * BLUR}, -${3 * BLUR}, ${W + 6 * BLUR}, ${H + 6 * BLUR});
      ctx.filter = 'none';
      if (keep) kept[keep] = await createImageBitmap(out);
      return out.toDataURL('image/jpeg', 0.95).slice(23);
    };
    window.__blend = (a, b, alpha) => {
      ctx.globalAlpha = 1;
      ctx.drawImage(kept[a], 0, 0);
      ctx.globalAlpha = alpha;
      ctx.drawImage(kept[b], 0, 0);
      return out.toDataURL('image/jpeg', 0.95).slice(23);
    };
  })()`);

  const save = (b64) => fs.writeFileSync(path.join(tmp, `${String(++count).padStart(5, '0')}.jpg`), Buffer.from(b64, 'base64'));
  const tail = SHOT - DISSOLVE;
  for (const [i, shot] of SHOTS.entries()) {
    await evaluate(`window.__r3f.get().setFrameloop('always')`);
    await evaluate(`window.__store.loadDesignFile(${fs.readFileSync(path.join(TEMPLATES, `${shot.id}.json`), 'utf8')})`);
    await sleep(5000); // GLBs, fonts and layer textures
    await evaluate(`window.__r3f.get().setFrameloop('never')`);
    for (let f = 0; f < SHOT; f++) {
      const head = f < DISSOLVE;
      // The first shot's head and every shot's tail wait for the dissolve.
      const keep = head && i === 0 ? `first${f}` : f >= tail ? `tail${i}_${f - tail}` : null;
      const under = head && i > 0 ? `tail${i - 1}_${f}` : null;
      const jpg = await evaluate(
        `window.__frame(${JSON.stringify(shot)}, ${f / (SHOT - 1)}, ${JSON.stringify(keep)}, ${JSON.stringify(under)}, ${under ? (f + 1) / (DISSOLVE + 1) : 1})`,
      );
      if (!keep) save(jpg);
    }
    console.log(`${shot.id} done`);
  }
  for (let f = 0; f < DISSOLVE; f++) {
    save(await evaluate(`window.__blend('tail${SHOTS.length - 1}_${f}', 'first${f}', ${(f + 1) / (DISSOLVE + 1)})`));
  }
  const poster = await evaluate(`(async () => {
    const im = new Image();
    im.src = 'data:image/jpeg;base64,${fs.readFileSync(path.join(tmp, '00001.jpg')).toString('base64')}';
    await im.decode();
    const c = Object.assign(document.createElement('canvas'), { width: ${W}, height: ${H} });
    c.getContext('2d').drawImage(im, 0, 0);
    return c.toDataURL('image/webp', 0.7).slice(23);
  })()`);
  fs.writeFileSync(path.join(OUT, 'intro.webp'), Buffer.from(poster, 'base64'));
  ws.close();
} finally {
  browser.kill();
}

const py = `
import bpy
s = bpy.context.scene
ed = s.sequence_editor_create()
st = ed.strips.new_image("f", ${JSON.stringify(path.join(tmp, '00001.jpg'))}, 1, 1)
for i in range(2, ${count + 1}):
    st.elements.append("%05d.jpg" % i)
s.frame_start, s.frame_end = 1, ${count}
st.frame_final_duration = ${count}
r = s.render
r.resolution_x, r.resolution_y, r.resolution_percentage = ${W}, ${H}, 100
r.fps, r.use_sequencer = ${FPS}, True
s.view_settings.view_transform = "Standard"
r.image_settings.media_type = "VIDEO"
r.image_settings.file_format = "FFMPEG"
f = r.ffmpeg
f.format, f.codec, f.audio_codec = "MPEG4", "H264", "NONE"
f.constant_rate_factor, f.ffmpeg_preset, f.gopsize = "VERYLOW", "BEST", 120
r.use_file_extension = False
r.filepath = ${JSON.stringify(path.join(OUT, 'intro.mp4'))}
bpy.ops.render.render(animation=True)
# Phones held upright only show the middle of the picture: just that part, smaller.
r.resolution_x, r.resolution_y = ${PHONE_W}, ${PHONE_H}
st.transform.scale_x = st.transform.scale_y = ${PHONE_H / H}
r.filepath = ${JSON.stringify(path.join(OUT, 'intro-phone.mp4'))}
bpy.ops.render.render(animation=True)
`;
fs.writeFileSync(path.join(tmp, 'encode.py'), py);
const enc = spawnSync(BLENDER, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', path.join(tmp, 'encode.py')], { encoding: 'utf8' });
if (enc.status !== 0) throw new Error(enc.stdout.slice(-2000) + enc.stderr);
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
for (const f of ['intro.mp4', 'intro-phone.mp4', 'intro.webp']) console.log(`${f}  ${(fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0)} KB`);
