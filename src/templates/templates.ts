import type { I18nKey } from '../i18n/strings';
import type { DesignFile } from '../state/designStore';

/**
 * Bundled ready-made designs: plain saved-design files (<id>.json, the Save
 * format) with a render of each as a thumbnail — the whole bike
 * (thumbs/<id>.webp) and its front wheel alone for the wheel designer
 * (thumbs/wheels/<id>.webp). Regenerate both sets with `npm run dev`, then
 * `node scripts/render-template-thumbs.mjs`.
 */
const designs = import.meta.glob<DesignFile>('./*.json', { import: 'default' });
const thumbs = import.meta.glob<string>('./thumbs/**/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
});

/** Gallery filter groups (metadata only; not part of the saved design). */
export const CATEGORIES: { id: string; nameKey: I18nKey }[] = [
  { id: 'racy', nameKey: 'catRacy' },
  { id: 'aggressive', nameKey: 'catAggressive' },
  { id: 'artistic', nameKey: 'catArtistic' },
  { id: 'heritage', nameKey: 'catHeritage' },
  { id: 'clean', nameKey: 'catClean' },
  { id: 'chameleon', nameKey: 'catChameleon' },
];

/** `name` is the wordmark on the bike. */
const LIST: { id: string; name: string; category: string }[] = [
  { id: 'race', name: 'Attacco', category: 'racy' },
  { id: 'teamblock', name: 'Veltrix', category: 'racy' },
  { id: 'celeste', name: 'Leggera', category: 'racy' },
  { id: 'frontsplit', name: 'Corsaro', category: 'racy' },
  { id: 'giallo', name: 'Maglia', category: 'racy' },
  { id: 'polka', name: 'Grimpeur', category: 'racy' },
  { id: 'number', name: 'Rally', category: 'racy' },
  { id: 'stealth', name: 'Nocturne', category: 'aggressive' },
  { id: 'digicamo', name: 'Phalanx', category: 'aggressive' },
  { id: 'splatter', name: 'Kraken', category: 'aggressive' },
  { id: 'glitch', name: 'Syntax', category: 'aggressive' },
  { id: 'wave', name: 'Onda', category: 'artistic' },
  { id: 'nightride', name: 'Nightride', category: 'artistic' },
  { id: 'doodle', name: 'Scribble', category: 'artistic' },
  { id: 'flow', name: 'Fluida', category: 'artistic' },
  { id: 'spectrum', name: 'Kinetic', category: 'artistic' },
  { id: 'fade', name: 'Horizon', category: 'artistic' },
  { id: 'marble', name: 'Marmora', category: 'artistic' },
  { id: 'retro', name: 'Arvenne', category: 'heritage' },
  { id: 'script', name: 'Salvia', category: 'heritage' },
  { id: 'throwback', name: 'Radical', category: 'heritage' },
  { id: 'minimal', name: 'Alba', category: 'clean' },
  { id: 'topo', name: 'Contour', category: 'clean' },
  { id: 'sage', name: 'Moss', category: 'clean' },
  { id: 'terracotta', name: 'Terra', category: 'clean' },
  { id: 'lavender', name: 'Lavande', category: 'clean' },
  { id: 'chameleon', name: 'Amethyst', category: 'chameleon' },
  { id: 'milkyway', name: 'Pearl', category: 'chameleon' },
  { id: 'aurora', name: 'Aurora', category: 'chameleon' },
  { id: 'midnight', name: 'Midnight', category: 'chameleon' },
];

export const TEMPLATES = LIST.map((t) => ({
  ...t,
  thumb: thumbs[`./thumbs/${t.id}.webp`],
  wheelThumb: thumbs[`./thumbs/wheels/${t.id}.webp`],
  /** Fetched on demand, so the designs stay out of the main bundle. */
  load: designs[`./${t.id}.json`],
}));
