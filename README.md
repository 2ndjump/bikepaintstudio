# Bike Paint Studio

An interactive 3D bike‑frame paint configurator. Design a road/gravel bike's
paint scheme in real time on a 3D model built in Blender — pick colours and
finishes per part, stack patterns / images / text / shapes, cut the frame into
colour zones, and drag decals straight onto the model.

**Live:** https://2ndjump.github.io/bikepaintstudio/

## Features

### 3D model & view
- Four framesets built in Blender (one seamless carbon shell each: head tube,
  top/down/seat tubes, seat & chain stays, fork): **Road / Gravel** (geometry,
  tire width, clearances) × **Classic / Aero** (tube profiles). Switching keeps
  the design. The wheels are procedural (adjustable rims); everything stands in
  a bright white studio (cyclorama + softbox lights, a web port of the Blender
  studio).
- Turntable view: right‑drag spins the bike (the studio stays put) and tilts
  the camera; pan / zoom, PNG snapshot export.

### Start page
- Opens with a camera tour of the templates; starting the studio flies the
  camera into the start view. Add `?start=0` (or `#studio`) to the URL to skip it. Re-render the
  video with `node scripts/render-intro-video.mjs`.

### Tour
- The "?" at the end of the toolbar walks through the controls (texts in
  `src/i18n/strings.ts`, steps in `src/components/Toolbar/HelpTour.tsx`).

### Painter's PDF
- "…" menu: frame and wheels, frame only or wheels only. Views from all sides,
  close-ups per part, colours (HEX/RGB), finish and the build-up of each part
  (`src/export`).

### Paint zones
- Paint each part independently: the frame tubes, the fork, and each rim are
  separate zones (the frame shares one global base colour; the rims are their
  own). The bar tape sits in its own "Add-on parts" section and takes colours and layers too.
- **Finishes:** matte, satin, glossy, metallic, and an iridescent chameleon
  finish.

### Layers (per zone)
Stack any number of layers, each with its own blend mode, opacity, visibility,
reordering (drag and drop, or the arrows), and duplicate (with horizontal/vertical mirror):
- **Patterns** — hexagons, stripes, carbon, smoke, thread, splashes,
  topographic, marble, voronoi, camo, digital camo, circuit, mesh, forged
  carbon, dots, checkerboard, light dashes, doodles, confetti, blobs, zebra,
  contour lines, speed lines.
- **Images** — upload your own, with brightness / contrast / saturation / hue,
  dodge & burn, and levels adjustments.
- **Text** — upload fonts or use system fonts; size, colour, outline, letter
  spacing, per‑letter rotation, and **bold / italic / underline / strikethrough**.
- **Shapes** — 15 shapes (rectangle, triangle, circle, diamond, pentagon,
  hexagon, star, heart, ring, cross, arrow, lightning, chevron, wave, blob).
- **Per‑layer effects** — Gaussian, directional, and motion blur.
- **Advanced settings** — a layer's blend mode and an image's adjustments, folded
  away until needed.
- **Clipping masks** — link a layer to the one below so a pattern only shows
  inside a shape.

### Colour dividers
- Global, world‑space cut lines that recolour across parts with one clean line
  (e.g. everything below the line turns blue), positioned by dragging handles in
  the viewport.
- Global **shapes** in the same list: a shape (star, arrow, lightning, …)
  projected onto the side profile across all tubes, edited with a transform
  box in the viewport (move, resize from corners/edges, rotate; Shift snaps
  to 5°) or with the panel sliders.
- Each layer can sit **above or below** the dividers: drag it across the dashed
  divider line in the layer list.

### Direct editing on the model
- A tool switch in the header toggles between orbiting the bike and editing
  layers.
- In edit mode, **drag** a text/shape layer on the model to move it and
  **Shift‑drag or right‑drag** to rotate it — on the frame and the rims.

### Wheels
- Adjustable rim geometry: depth, width, and spoke count; tyre sidewalls in
  classic black, brown or yellow or any other colour, with classic lettering.
- Repeat: all texts, shapes and images of a wheel once to five times around it.

### Project & palette
- A session colour palette of favourites, shown in every colour picker.
- **Save / load** the whole design as JSON (choose the filename), including the
  palette.
- **Templates:** 30 ready-made designs (`src/templates/`, same JSON format)
  to load and modify. Thumbnails: `node scripts/render-template-thumbs.mjs`
  with the dev server running.
- Undo / redo, and German / English UI.

## Getting started

```bash
npm install
npm run dev        # start the dev server (http://localhost:5173)
npm run build      # type-check (tsc -b) + production build to dist/
npm run preview    # preview the production build
npm run lint       # run ESLint
```

## Tech stack

- **React 19** + **TypeScript** + **Vite**
- **three.js** via **@react-three/fiber** and **@react-three/drei**
- **zustand** for state, **Tailwind CSS v4** for styling, **react-colorful** for
  colour pickers

Paint is composited per zone onto a 2D canvas that is applied as the material's
colour map, so patterns, images, text, and shapes all share one layer pipeline;
colour dividers are drawn in the material shader in world space.

The frame models come from `blender/`: `build_frame.py` builds a variant,
`export_variants.py` adds the paint UVs (u around each tube, v along it) and
writes `public/assets/bike_<road|gravel>_<classic|aero>.glb`. Run it inside
Blender (`exec(open(r"<repo>/blender/export_variants.py").read())`) after
changing the frame scripts; `run_all.py` builds the full Blender scene with
wheels and studio for renders.

## Deployment

Pushing to `Main` triggers a GitHub Actions workflow that builds the app and
deploys it to GitHub Pages.
