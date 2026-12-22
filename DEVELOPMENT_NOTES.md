# Development notes

Context to pick up development on a new machine: project shape, gotchas worth
knowing, and known leftovers. Features and commands are in `README.md`; open
work is in `TODO.md`.

## How it works

Each paint zone (frame tubes, fork, rims) has a layer stack (patterns,
images, text, shapes, per-layer effects). The stack composites onto an
offscreen canvas per zone; that canvas becomes a `CanvasTexture` bound as the
zone material's `map`. Colour dividers / global shapes are drawn in world
space inside the material shader. The zone's finish
(matt / satin / gloss / metallic / chameleon) drives the PBR params.

## Key files

| File | What it does |
|---|---|
| `src/geometry/frameModel.ts` | Procedural gravel frameset in millimetre space; builds per-zone tube lofts (`zones`), base-colour-only junction pieces (`zonesPlain`), and `alu`/`dark` hardware buckets. |
| `src/geometry/loft.ts` | Lofts a tapered, superelliptic tube along a Catmull-Rom curve. |
| `src/geometry/rim.ts` | Aero rim lathe profile + UV remap so decals read the same on both sidewalls. |
| `src/geometry/tire.ts` | Tyre seated between the rim hooks: slick for road, modelled knobs for gravel (picked by tyre width in `Wheel.tsx`). Fine relief (shoulder grooves, casing threads) comes from `src/rendering/tire.ts`. |
| `src/components/Viewport/BikeFrame.tsx` | Renders the frame model with `ZonePaintedMaterial`. |
| `src/components/Viewport/ZoneMaterial.tsx` | The painted material per zone (compositor texture + finish), shared by frame and rims. |
| `src/components/Viewport/StudioEnvironment.tsx` | Procedural studio env (grey gradient + 3 softboxes → PMREM), reflection source only. |
| `src/rendering/LayerCompositor.ts` | Offscreen canvas + per-layer draw functions, one compositor per zone. |
| `src/rendering/dividers.ts` | Shared shader uniforms + atlas for world-space dividers and global shapes. |
| `src/rendering/chameleon.ts` | Chameleon flip colour over the viewing angle (GLSL, OKLab). |
| `src/rendering/selfReflection.ts` | The frame mirrored in its own paint: mirror ray vs. tube capsules (`tubes` in the GLB extras). |
| `src/rendering/finish.ts` | Per-finish PBR presets. |
| `src/rendering/zoneMetrics.ts` | Per-zone surface aspect so decals stay isotropic on the tubes. |
| `src/state/designStore.ts` | Zustand store: zones, layers, dividers, palette, import/export. `history.ts` holds undo/redo. |
| `src/state/types.ts` | Shared types (`ZoneId`, `Layer`, `ZoneState`, `RimParams`, finishes). |
| `blender/` | Separate Blender gravel-bike model (`run_all.py` builds frame, wheels, studio). Not used by the web app. |

## Gotchas

- **"See-through walls" at tube joints is shading, not transparency.** When
  two meshes meet with very different normals, IBL/specular shading differs on
  each side and the boundary reads as a hole. Diagnose by swapping materials
  to `MeshBasicMaterial` at runtime: if the artifact vanishes, it's shading.
  The current studio env + ACES tone mapping keep this invisible.
- **A dark line at a joint that moves when you orbit is a self-shadow**, not
  geometry. Fix by disabling `castShadow` on the offending mesh.
- **`useSyncExternalStore` snapshots must be referentially stable** — see the
  `cachedEntries` cache in `src/fonts/fontLoader.ts`.

## Leftovers

- `src/rendering/carbon.ts` (procedural carbon normal map) is not wired in.
- `public/assets/road_bike.glb` is unused (the GLB code path was removed).
- `Cockpit.tsx` and `Accessories.tsx` in `src/components/Viewport/` render
  nothing and are not imported anywhere.
- Camera state isn't persisted (OrbitControls resets on HMR).
- There are no tests.
