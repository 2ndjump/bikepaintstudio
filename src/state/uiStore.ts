import { create } from 'zustand';

export type Lang = 'de' | 'en';

/** Starter set of session favourites — freely editable via the Palette panel. */
export const DEFAULT_PALETTE = ['#1a1a1a', '#e8e8e8', '#c62828', '#1565c0', '#2e7d32', '#f9a825'];

/** Colours used last that aren't in the palette, newest first; one row in the
 *  ColorPicker, remembered per browser. */
const RECENT_KEY = 'bps.recentColors';
const RECENT_MAX = 7;
function readRecentColors(): string[] {
  try {
    return (localStorage.getItem(RECENT_KEY) ?? '').split(',').filter((c) => /^#[0-9a-f]{3,8}$/.test(c)).slice(0, RECENT_MAX);
  } catch {
    return [];
  }
}

/** The template strip's open/closed choice, remembered per browser. */
const GALLERY_KEY = 'bps.galleryOpen';
function readGalleryOpen(): boolean {
  try {
    return localStorage.getItem(GALLERY_KEY) !== '0';
  } catch {
    return true;
  }
}

/** The template strip's category filter ('all' or a category id), remembered too. */
const GALLERY_CATEGORY_KEY = 'bps.galleryCategory';
function readGalleryCategory(): string {
  try {
    return localStorage.getItem(GALLERY_CATEGORY_KEY) ?? 'all';
  } catch {
    return 'all';
  }
}

/** Add-on parts of the bike that can be shown (Viewport/BikeParts). */
export type BikePart = 'saddle' | 'cockpit' | 'drivetrain';

/** Which of them are shown, remembered too (none by default). */
const PARTS_KEY = 'bps.parts';
function readParts(): Record<BikePart, boolean> {
  let on: string[] = [];
  try {
    on = (localStorage.getItem(PARTS_KEY) ?? '').split(',');
  } catch {
    // storage blocked: start without parts
  }
  return { saddle: on.includes('saddle'), cockpit: on.includes('cockpit'), drivetrain: on.includes('drivetrain') };
}

interface UIState {
  /** Start page → waiting for the bike → camera flight → studio (Start/StartPage). */
  intro: 'start' | 'starting' | 'flight' | 'studio';
  lang: Lang;
  /** Session-scoped favourite colours, shown as quick-picks in every ColorPicker. */
  palette: string[];
  /** Colours used last (not those in the palette), newest first. */
  recentColors: string[];
  /** Divider currently being edited — only its guide line + handles are shown. */
  activeDividerId: string | null;
  /** Layer (of the active zone) being edited: expanded in the panel, with
   *  move/scale/rotate handles on the model. */
  selectedLayerId: string | null;
  /** Wheel designer: the preview wheel turns by itself (pause/play). */
  wheelSpin: boolean;
  /** Wheel designer: riding speed the preview wheel turns at (km/h). */
  wheelKmh: number;
  /** Template strip at the bottom edge shown. */
  galleryOpen: boolean;
  /** Template strip filter: 'all' or a template category id. */
  galleryCategory: string;
  /** Add-on parts shown on the bike. */
  parts: Record<BikePart, boolean>;
  /** Holds the wheel still while the pointer is on a layer handle or a layer
   *  is being dragged, so a moving target can be grabbed. */
  spinHold: boolean;
  /** True while a PNG is captured: on-canvas guides and highlights hide. */
  capturing: boolean;
  /** A bike model (GLB) is being fetched — first load or a variant switch. */
  modelLoading: boolean;
  /** Id of the template being loaded from the strip (null = none). */
  templateLoading: string | null;
  setIntro(intro: UIState['intro']): void;
  setLang(lang: Lang): void;
  addPaletteColor(color: string): void;
  removePaletteColor(color: string): void;
  setPalette(palette: string[]): void;
  addRecentColor(color: string): void;
  setActiveDividerId(id: string | null): void;
  setSelectedLayerId(id: string | null): void;
  setWheelSpin(on: boolean): void;
  setWheelKmh(kmh: number): void;
  setGalleryOpen(open: boolean): void;
  setGalleryCategory(category: string): void;
  togglePart(part: BikePart): void;
  setSpinHold(on: boolean): void;
  setCapturing(on: boolean): void;
  setModelLoading(on: boolean): void;
  setTemplateLoading(id: string | null): void;
}

export const useUIStore = create<UIState>((set) => ({
  intro: new URLSearchParams(window.location.search).get('start') === '0' || window.location.hash === '#studio' ? 'studio' : 'start',
  lang: 'de',
  palette: DEFAULT_PALETTE,
  recentColors: readRecentColors(),
  activeDividerId: null,
  selectedLayerId: null,
  wheelSpin: true,
  wheelKmh: 1,
  galleryOpen: readGalleryOpen(),
  galleryCategory: readGalleryCategory(),
  parts: readParts(),
  spinHold: false,
  capturing: false,
  modelLoading: false,
  templateLoading: null,
  setIntro: (intro) => set({ intro }),
  setLang: (lang) => set({ lang }),
  setActiveDividerId: (activeDividerId) => set({ activeDividerId }),
  setSelectedLayerId: (selectedLayerId) => set({ selectedLayerId }),
  setWheelSpin: (wheelSpin) => set({ wheelSpin }),
  setWheelKmh: (wheelKmh) => set({ wheelKmh }),
  setGalleryOpen: (galleryOpen) => {
    try {
      localStorage.setItem(GALLERY_KEY, galleryOpen ? '1' : '0');
    } catch {
      // storage blocked: the choice just isn't remembered
    }
    set({ galleryOpen });
  },
  setGalleryCategory: (galleryCategory) => {
    try {
      localStorage.setItem(GALLERY_CATEGORY_KEY, galleryCategory);
    } catch {
      // storage blocked: the choice just isn't remembered
    }
    set({ galleryCategory });
  },
  togglePart: (part) =>
    set((s) => {
      const parts = { ...s.parts, [part]: !s.parts[part] };
      try {
        localStorage.setItem(PARTS_KEY, Object.keys(parts).filter((p) => parts[p as BikePart]).join(','));
      } catch {
        // storage blocked: the choice just isn't remembered
      }
      return { parts };
    }),
  setSpinHold: (spinHold) => set({ spinHold }),
  setCapturing: (capturing) => set({ capturing }),
  setModelLoading: (modelLoading) => set({ modelLoading }),
  setTemplateLoading: (templateLoading) => set({ templateLoading }),
  addPaletteColor: (color) =>
    set((s) => {
      const c = color.toLowerCase();
      if (s.palette.some((x) => x.toLowerCase() === c)) return s; // dedupe
      return { palette: [...s.palette, c] };
    }),
  removePaletteColor: (color) =>
    set((s) => ({ palette: s.palette.filter((x) => x.toLowerCase() !== color.toLowerCase()) })),
  setPalette: (palette) => set({ palette }),
  addRecentColor: (color) =>
    set((s) => {
      const c = color.toLowerCase();
      if (s.palette.some((x) => x.toLowerCase() === c)) return s;
      const recentColors = [c, ...s.recentColors.filter((x) => x !== c)].slice(0, RECENT_MAX);
      try {
        localStorage.setItem(RECENT_KEY, recentColors.join(','));
      } catch {
        // storage blocked: the colours just aren't remembered
      }
      return { recentColors };
    }),
}));
