# TODO

## Studio environment

Replace the procedural studio in `src/components/Viewport/StudioEnvironment.tsx`
(grey gradient + 3 white softboxes → PMREM) with the studio from
`blender/build_studio.py`, but **brighter/whiter**:

- Cyclorama backdrop (floor curving into the back wall) — light/white instead
  of the dark Blender one.
- Area lights: key softbox front-left, fill front-right, overhead top strip,
  and two tall rim strips behind left/right.
- Blender uses AgX "High Contrast", exposure −0.2; the web app uses ACES,
  exposure 1.05.
- **The bike rotates on its own, independent of the studio.** The backdrop and
  lights stay fixed; dragging turns the bike (turntable), it doesn't orbit
  the camera around the whole scene.

## Model variations

Offer variants of the 3D model along two axes:

- **Road ↔ gravel** (geometry, tire width, clearance).
- **Aero ↔ classic/relaxed look** (tube shapes and profiles).

## UI rebuild

- **Liquid-glass look:** floating, slightly transparent side panels.
- **Pattern previews:** show a visible thumbnail for each pattern.
- **Wheel designer:** a dedicated area for designing the wheels, with a
  spinning preview.
- **Frame editing:** make placing and editing objects more intuitive, while
  keeping today's level of control and the global dividers.

## Design templates

Ship a set of ready-made designs out of the box that can be loaded and then
modified.

## Next round

- **Repeat a rim layer:** option to repeat a layer around the rim on halves,
  thirds, quarters or fifths; use it in the templates too.
- **Chameleon template:** darker and more subtle.
- **Chameleon category:** several chameleon templates in their own template
  category, also with several different finishes.
- **Text layers follow their text:** a text layer always resizes to the text
  typed in (frame too).
- **Finish per layer:** set the finish on each layer. Dividers in particular
  don't work properly on chameleon.
- **Remove the layer's mirrored buttons:** unnecessary, duplicating covers it.
- **Group layers:** group layers to scale or move them together.
- **Pattern per layer:** replace the current layer link function with the
  option to add a pattern to each layer. A global pattern stays possible.
