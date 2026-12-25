import { create } from 'zustand';
import {
  ALL_ZONES,
  DEFAULT_CHAMELEON_COLORS,
  DEFAULT_VARIANT,
  SIDEWALL_BLACK,
  type BikeVariant,
  type DesignState,
  type Divider,
  type FinishType,
  type Layer,
  type ZoneId,
  type ZoneState,
  isFrameZone,
  makeDefaultZoneState,
} from './types';
import {
  type HistoryState,
  makeEmptyHistory,
  pushHistory,
  snapshotDesign,
} from './history';
import { DEFAULT_PALETTE, useUIStore } from './uiStore';

// Defaults fill in fields that legacy persisted layers may lack; the spread
// then overrides them with whatever the stored layer actually has. `layer` is
// spread as Partial because at runtime those fields may be absent even though
// the type says otherwise.
function migrateLayer(layer: Layer): Layer {
  if (layer.type === 'image') {
    // Legacy uniform `scale` → per-axis scaleX/scaleY.
    const legacyScale = (layer as { scale?: number }).scale;
    return {
      hueShift: 0,
      dodge: 0,
      burn: 0,
      levelsBlack: 0,
      levelsGamma: 1,
      levelsWhite: 1,
      scaleX: legacyScale ?? 1,
      scaleY: legacyScale ?? 1,
      ...(layer as Partial<typeof layer>),
    } as Layer;
  }
  if (layer.type === 'decal') {
    return { letterSpacing: 0, glyphRotation: 0, ...(layer as Partial<typeof layer>) } as Layer;
  }
  if (layer.type === 'pattern') {
    return {
      rotationX: 0,
      rotationY: 0,
      scaleX: 1,
      scaleY: 1,
      ...(layer as Partial<typeof layer>),
    } as Layer;
  }
  return layer;
}

/** Older saves confined a pattern to a shape by clipping a pattern layer to
 *  the layer below; that is now the shape's own pattern fill. */
function clipsToFills(layers: Layer[]): Layer[] {
  const out: Layer[] = [];
  for (const l of layers) {
    const below = out[out.length - 1];
    if (
      l.clip &&
      l.type === 'pattern' &&
      below &&
      !below.fill &&
      (below.type === 'shape' || below.type === 'decal' || below.type === 'image')
    ) {
      out[out.length - 1] = {
        ...below,
        fill: {
          pattern: l.pattern,
          color: l.color,
          scale: l.scale,
          rotation: l.rotation,
          intensity: l.intensity * l.opacity,
        },
      };
      continue;
    }
    out.push(l);
  }
  return out;
}

/** Older saves repeated each rim layer on its own; now the whole wheel does.
 *  Where the layers differ, the copies become layers of their own. */
function repeatToWheel(layers: Layer[]): { layers: Layer[]; repeat?: number } {
  const count = (l: Layer) => Math.max(1, Math.round((l as { repeat?: number }).repeat ?? 1));
  if (!layers.some((l) => 'repeat' in l)) return { layers };
  const strip = (l: Layer): Layer => {
    const copy = { ...l };
    delete (copy as { repeat?: number }).repeat;
    return copy;
  };
  const counts = new Set(layers.filter((l) => 'x' in l).map(count));
  if (counts.size === 1) return { layers: layers.map(strip), repeat: [...counts][0] };
  return {
    layers: layers.flatMap((l) =>
      'x' in l
        ? Array.from({ length: count(l) }, (_, k) => ({
            ...strip(l),
            id: k ? newLayerId(l.type) : l.id,
            x: (l.x + k / count(l)) % 1,
          }) as Layer)
        : [strip(l)],
    ),
  };
}

function migrateZone(zone: Partial<ZoneState> | undefined, fallbackColor: string): ZoneState {
  const base = makeDefaultZoneState(fallbackColor);
  if (!zone) return base;

  // Drop legacy standalone 'distortion' layers — effects are now a per-layer
  // property and there's no clean 1:1 conversion for a stack-wide distortion.
  const rawLayers = zone.layers
    ? zone.layers.filter((l) => (l as { type?: string }).type !== 'distortion')
    : undefined;

  // Legacy designs stored the base color as the bottom-most solid layer.
  // Promote it to the dedicated baseColor field and drop it from the stack.
  let layers = rawLayers ? rawLayers.map(migrateLayer) : base.layers;
  let baseColor = zone.baseColor;
  if (baseColor === undefined && layers.length > 0 && layers[0].type === 'solid') {
    baseColor = layers[0].color;
    layers = layers.slice(1);
  }
  layers = clipsToFills(layers);
  // Layers below the dividers sit at the bottom of the stack (they could be anywhere once).
  layers = [...layers.filter((l) => l.belowDivider), ...layers.filter((l) => !l.belowDivider)];
  const wheel = repeatToWheel(layers);

  return {
    finish: zone.finish ?? base.finish,
    baseColor: baseColor ?? base.baseColor,
    chameleonColors:
      zone.chameleonColors && zone.chameleonColors.length === 3
        ? ([...zone.chameleonColors] as [string, string, string])
        : ([...DEFAULT_CHAMELEON_COLORS] as [string, string, string]),
    layers: wheel.layers,
    repeat: zone.repeat ?? wheel.repeat,
  };
}

function migrateDesign(state: DesignState): DesignState {
  // Legacy designs split the fork into 'forkLegs' + 'forkCrown'; both now map
  // to the single 'fork' zone (prefer the old legs as the merged source).
  const legacy = (state.zones ?? {}) as Record<string, Partial<ZoneState> | undefined>;
  const zones = Object.fromEntries(
    ALL_ZONES.map((z) => {
      const src = legacy[z] ?? (z === 'fork' ? legacy.forkLegs ?? legacy.forkCrown : undefined);
      // Designs from before the bar tape was a zone keep it black.
      return [z, migrateZone(src, z === 'barTape' ? DEFAULT_ZONE_COLORS.barTape : '#cccccc')];
    }),
  ) as Record<ZoneId, ZoneState>;
  return {
    activeZone: state.activeZone && ALL_ZONES.includes(state.activeZone) ? state.activeZone : 'topTube',
    zones,
    rim: {
      depth: state.rim?.depth ?? 50,
      width: state.rim?.width ?? 25,
      spokeCount: state.rim?.spokeCount ?? 20,
      sidewall: state.rim?.sidewall ?? SIDEWALL_BLACK,
      tireLabel: state.rim?.tireLabel ?? null,
    },
    dividers: Array.isArray(state.dividers) ? state.dividers : [],
    variant: {
      discipline: state.variant?.discipline === 'road' ? 'road' : DEFAULT_VARIANT.discipline,
      style: state.variant?.style === 'aero' ? 'aero' : DEFAULT_VARIANT.style,
    },
  };
}

/**
 * Apply a finish/colour change. The rims and the bar tape are independent (only
 * that zone is changed); frame zones are global — changing one updates the whole
 * frame at once.
 */
function applyFrameOrOwn(
  zones: Record<ZoneId, ZoneState>,
  target: ZoneId,
  fn: (zone: ZoneState) => ZoneState,
): Record<ZoneId, ZoneState> {
  if (!isFrameZone(target)) {
    return { ...zones, [target]: fn(zones[target]) };
  }
  return Object.fromEntries(
    (Object.keys(zones) as ZoneId[]).map((z) => [z, isFrameZone(z) ? fn(zones[z]) : zones[z]]),
  ) as Record<ZoneId, ZoneState>;
}

// All frame zones default to matte gray; rims and bar tape to matte black.
const DEFAULT_ZONE_COLORS: Record<ZoneId, string> = {
  headTube: '#888888',
  topTube: '#888888',
  downTube: '#888888',
  seatTube: '#888888',
  seatStays: '#888888',
  chainStays: '#888888',
  fork: '#888888',
  frontRim: '#1a1a1a',
  rearRim: '#1a1a1a',
  barTape: '#1a1a1a',
};

const DEFAULT_RIM: DesignState['rim'] = { depth: 50, width: 25, spokeCount: 20, sidewall: SIDEWALL_BLACK, tireLabel: null };

function buildInitialZones(): Record<ZoneId, ZoneState> {
  return Object.fromEntries(
    ALL_ZONES.map((z) => [z, makeDefaultZoneState(DEFAULT_ZONE_COLORS[z])]),
  ) as Record<ZoneId, ZoneState>;
}

/** The design the studio opens with: a glossy light blue frame with the app's
 *  name on both sides of the down tube. ("Start over" gives an unpainted bike.) */
function buildStartZones(): Record<ZoneId, ZoneState> {
  const zones = applyFrameOrOwn(buildInitialZones(), 'downTube', (z) => ({
    ...z,
    finish: 'glossy',
    baseColor: '#7cc4ea',
  }));
  const wordmark = (x: number, rotation: number): Layer => ({
    id: newLayerId('decal'),
    name: 'Text',
    type: 'decal',
    text: 'bikepaintstudio',
    font: 'Pacifico',
    size: 34,
    color: '#12304f',
    outlineColor: '#000000',
    outlineWidth: 0,
    letterSpacing: 2,
    x,
    y: 0.52,
    rotation,
    glyphRotation: 0,
    bold: false,
    italic: false,
    underline: false,
    strikethrough: false,
    visible: true,
    opacity: 1,
    blendMode: 'normal',
  });
  zones.downTube.layers = [wordmark(0.775, 180), wordmark(0.225, 0)];
  return zones;
}

interface DesignActions {
  setActiveZone(zone: ZoneId): void;
  setFinish(zone: ZoneId, finish: FinishType): void;
  setBaseColor(zone: ZoneId, color: string): void;
  /** Set the base colour of a single zone only (overrides the global frame
   *  colour for that zone). */
  setZoneBaseColor(zone: ZoneId, color: string): void;
  setChameleonColor(zone: ZoneId, index: 0 | 1 | 2, color: string): void;
  updateLayer(zone: ZoneId, layerId: string, patch: Partial<Layer>): void;
  /** Patch several layers in one step (a layer group), keyed by layer id. */
  updateLayers(zone: ZoneId, patches: Record<string, Partial<Layer>>): void;
  addLayer(zone: ZoneId, layer: Layer): void;
  removeLayer(zone: ZoneId, layerId: string): void;
  /** Put a layer at `index` (0 = bottom, counted without it), under or over the
   *  dividers (absent = like its new neighbours). */
  moveLayer(zone: ZoneId, layerId: string, index: number, below?: boolean): void;
  duplicateLayer(zone: ZoneId, layerId: string): void;
  setRim(patch: Partial<DesignState['rim']>): void;
  /** Repeat all placed layers of a rim this many times around the wheel. */
  setRimRepeat(zone: ZoneId, repeat: number): void;
  /** Copy one rim's whole paint (finish, colours, layers) onto the other. */
  copyRimDesign(from: ZoneId, to: ZoneId): void;
  setVariant(patch: Partial<BikeVariant>): void;
  addDivider(): void;
  addDividerShape(): void;
  updateDivider(id: string, patch: Partial<Divider>): void;
  reorderDivider(id: string, direction: -1 | 1): void;
  removeDivider(id: string): void;
  loadDesign(state: DesignState): void;
  /** Take only a design's wheels (both rim zones + rim geometry); the frame,
   *  dividers and variant stay. */
  loadRims(state: DesignState): void;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
}

interface InternalState {
  history: HistoryState;
}

type Store = DesignState & DesignActions & InternalState;

export const useDesignStore = create<Store>((set, get) => {
  const recordHistory = () => {
    const current = get();
    const snap = snapshotDesign(current);
    return pushHistory(current.history, snap);
  };

  return {
    activeZone: 'topTube',
    zones: buildStartZones(),
    rim: DEFAULT_RIM,
    dividers: [],
    variant: DEFAULT_VARIANT,
    history: makeEmptyHistory(),

    setActiveZone: (zone) => set({ activeZone: zone }),

    // Finish + base/chameleon colours apply to the whole FRAME (isFrameZone)
    // at once; the other zones are changed individually. Per-zone layers stay
    // independent regardless.
    setFinish: (zone, finish) => {
      const history = recordHistory();
      set((s) => ({
        history,
        zones: applyFrameOrOwn(s.zones, zone, (z) => ({ ...z, finish })),
      }));
    },

    setBaseColor: (zone, color) => {
      const history = recordHistory();
      set((s) => ({
        history,
        zones: applyFrameOrOwn(s.zones, zone, (z) => ({ ...z, baseColor: color })),
      }));
    },

    // Per-zone override: only this zone's base colour changes.
    setZoneBaseColor: (zone, color) => {
      const history = recordHistory();
      set((s) => ({
        history,
        zones: { ...s.zones, [zone]: { ...s.zones[zone], baseColor: color } },
      }));
    },

    setChameleonColor: (zone, index, color) => {
      const history = recordHistory();
      set((s) => ({
        history,
        zones: applyFrameOrOwn(s.zones, zone, (z) => {
          const next = [...z.chameleonColors] as [string, string, string];
          next[index] = color;
          return { ...z, chameleonColors: next };
        }),
      }));
    },

    updateLayer: (zone, layerId, patch) => {
      const history = recordHistory();
      set((s) => ({
        history,
        zones: {
          ...s.zones,
          [zone]: {
            ...s.zones[zone],
            layers: s.zones[zone].layers.map((l) =>
              l.id === layerId ? ({ ...l, ...patch } as Layer) : l,
            ),
          },
        },
      }));
    },

    addLayer: (zone, layer) => {
      const history = recordHistory();
      set((s) => ({
        history,
        zones: {
          ...s.zones,
          [zone]: { ...s.zones[zone], layers: [...s.zones[zone].layers, layer] },
        },
      }));
    },

    removeLayer: (zone, layerId) => {
      const history = recordHistory();
      set((s) => ({
        history,
        zones: {
          ...s.zones,
          [zone]: {
            ...s.zones[zone],
            layers: s.zones[zone].layers.filter((l) => l.id !== layerId),
          },
        },
      }));
    },

    updateLayers: (zone, patches) => {
      const history = recordHistory();
      set((s) => ({
        history,
        zones: {
          ...s.zones,
          [zone]: {
            ...s.zones[zone],
            layers: s.zones[zone].layers.map((l) =>
              patches[l.id] ? ({ ...l, ...patches[l.id] } as Layer) : l,
            ),
          },
        },
      }));
    },

    duplicateLayer: (zone, layerId) => {
      const history = recordHistory();
      set((s) => {
        const layers = s.zones[zone].layers;
        const idx = layers.findIndex((l) => l.id === layerId);
        if (idx < 0) return s;
        const src = layers[idx];
        const clone: Layer = { ...src, id: newLayerId(src.type), name: src.name + ' copy' };
        const next = [...layers];
        next.splice(idx + 1, 0, clone);
        return {
          history,
          zones: { ...s.zones, [zone]: { ...s.zones[zone], layers: next } },
        };
      });
    },

    moveLayer: (zone, layerId, index, below) => {
      const layers = get().zones[zone].layers;
      const next = movedLayers(layers, layerId, index, below);
      if (next === layers) return;
      const history = recordHistory();
      set((s) => ({
        history,
        zones: { ...s.zones, [zone]: { ...s.zones[zone], layers: next } },
      }));
    },

    setRim: (patch) => {
      const history = recordHistory();
      set((s) => ({ history, rim: { ...s.rim, ...patch } }));
    },

    setRimRepeat: (zone, repeat) => {
      const history = recordHistory();
      set((s) => ({ history, zones: { ...s.zones, [zone]: { ...s.zones[zone], repeat } } }));
    },

    copyRimDesign: (from, to) => {
      const history = recordHistory();
      set((s) => {
        const src = structuredClone(s.zones[from]);
        src.layers = src.layers.map((l) => ({ ...l, id: newLayerId(l.type) }));
        return { history, zones: { ...s.zones, [to]: src } };
      });
    },

    // Swap the frame model; the paint (zones, layers, dividers) carries over.
    setVariant: (patch) => {
      const history = recordHistory();
      set((s) => ({ history, variant: { ...s.variant, ...patch } }));
    },

    // Global colour dividers (world-space cut lines). New ones default to a
    // slightly tilted line across the mid of the bike, tinting below it; the
    // handles sit on the seat tube (rear) and fork (front) so they're easy to
    // grab. The drawn line extends past them to still cut the whole bike.
    addDivider: () => {
      const history = recordHistory();
      const divider: Divider = {
        id: newLayerId('div'),
        color: '#1565c0',
        ax: -0.08,
        ay: 0.25,
        bx: 0.53,
        by: 0.28,
        softness: 0,
      };
      set((s) => ({ history, dividers: [...s.dividers, divider] }));
    },

    // A global shape: projected onto the side profile, centred on the down tube.
    addDividerShape: () => {
      const history = recordHistory();
      const divider: Divider = {
        id: newLayerId('div'),
        kind: 'shape',
        color: '#1565c0',
        ax: 0,
        ay: 0,
        bx: 0,
        by: 0,
        shape: 'star',
        cx: 0.25,
        cy: 0.2,
        w: 0.14,
        h: 0.14,
        rotation: 0,
      };
      set((s) => ({ history, dividers: [...s.dividers, divider] }));
    },

    updateDivider: (id, patch) => {
      const history = recordHistory();
      set((s) => ({
        history,
        dividers: s.dividers.map((d) => (d.id === id ? { ...d, ...patch } : d)),
      }));
    },

    reorderDivider: (id, direction) => {
      const history = recordHistory();
      set((s) => {
        const dividers = [...s.dividers];
        const idx = dividers.findIndex((d) => d.id === id);
        if (idx < 0) return s;
        const target = idx + direction;
        if (target < 0 || target >= dividers.length) return s;
        [dividers[idx], dividers[target]] = [dividers[target], dividers[idx]];
        return { history, dividers };
      });
    },

    removeDivider: (id) => {
      const history = recordHistory();
      set((s) => ({ history, dividers: s.dividers.filter((d) => d.id !== id) }));
    },

    loadDesign: (state) => {
      const history = recordHistory();
      const migrated = migrateDesign(state);
      set({
        history,
        activeZone: migrated.activeZone,
        zones: migrated.zones,
        rim: migrated.rim,
        dividers: migrated.dividers,
        variant: migrated.variant,
      });
    },

    loadRims: (state) => {
      const history = recordHistory();
      const { zones, rim } = migrateDesign(state);
      set((s) => ({
        history,
        zones: { ...s.zones, frontRim: zones.frontRim, rearRim: zones.rearRim },
        rim,
      }));
    },

    undo: () => {
      const s = get();
      if (s.history.past.length === 0) return;
      const prev = s.history.past[s.history.past.length - 1];
      const current = snapshotDesign(s);
      set({
        activeZone: prev.activeZone,
        zones: prev.zones,
        rim: prev.rim,
        dividers: prev.dividers,
        variant: prev.variant,
        history: {
          past: s.history.past.slice(0, -1),
          future: [...s.history.future, current],
        },
      });
    },

    redo: () => {
      const s = get();
      if (s.history.future.length === 0) return;
      const next = s.history.future[s.history.future.length - 1];
      const current = snapshotDesign(s);
      set({
        activeZone: next.activeZone,
        zones: next.zones,
        rim: next.rim,
        dividers: next.dividers,
        variant: next.variant,
        history: {
          past: [...s.history.past, current],
          future: s.history.future.slice(0, -1),
        },
      });
    },

    canUndo: () => get().history.past.length > 0,
    canRedo: () => get().history.future.length > 0,
  };
});

/** A saved design file (Save/Load JSON and the bundled templates). */
export type DesignFile = DesignState & { palette?: string[] };

/** Load a design file: replaces the design (undoable) and takes its palette. */
export function loadDesignFile(data: DesignFile): void {
  useDesignStore.getState().loadDesign(data);
  if (Array.isArray(data.palette)) useUIStore.getState().setPalette(data.palette);
}

/** Start over unpainted (undoable): the frame (with its dividers), the wheels or
 *  both. Keeps the chosen model; only a full restart resets the palette. */
export function startOver(scope: 'frame' | 'wheels' | 'all'): void {
  const { activeZone, variant, zones, rim, loadRims } = useDesignStore.getState();
  const blank = { activeZone, variant, zones: buildInitialZones(), rim: DEFAULT_RIM, dividers: [] };
  if (scope === 'wheels') loadRims(blank);
  else if (scope === 'all') loadDesignFile({ ...blank, palette: DEFAULT_PALETTE });
  else loadDesignFile({ ...blank, rim, zones: { ...blank.zones, frontRim: zones.frontRim, rearRim: zones.rearRim } });
}

/** The layers grouped with `id` (itself included): the run of layers joined
 *  by `group` (each grouped with the one below it). */
export function layerGroup(layers: Layer[], id: string): Layer[] {
  const i = layers.findIndex((l) => l.id === id);
  if (i < 0) return [];
  let lo = i;
  while (lo > 0 && layers[lo].group) lo--;
  let hi = i;
  while (hi < layers.length - 1 && layers[hi + 1].group) hi++;
  return layers.slice(lo, hi + 1);
}

/** `layers` with one moved (see moveLayer). The ones below the dividers stay
 *  together at the bottom; a moved layer leaves its group, or joins the one it
 *  is put into. Returns `layers` itself when nothing changes. */
function movedLayers(layers: Layer[], id: string, index: number, below?: boolean): Layer[] {
  const from = layers.findIndex((l) => l.id === id);
  if (from < 0) return layers;
  const layer = layers[from];
  const next = layers.filter((l) => l !== layer);
  const isBelow =
    below ?? (next[index]?.belowDivider || (!!layer.belowDivider && (index === 0 || !!next[index - 1].belowDivider)));
  if (index === from && isBelow === !!layer.belowDivider) return layers;
  // The layer that was linked to this one keeps its link only if there is more of the group below.
  if (next[from]?.group && !layer.group) next[from] = { ...next[from], group: false };
  next.splice(index, 0, { ...layer, belowDivider: isBelow, group: index > 0 && !!next[index]?.group });
  // Groups don't reach across the dividers.
  return next.map((l, i) => (l.group && !!l.belowDivider !== !!next[i - 1]?.belowDivider ? { ...l, group: false } : l));
}

export function newLayerId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}
