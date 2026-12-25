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

const LIST: { id: string; nameKey: I18nKey; category: string }[] = [
  { id: 'race', nameKey: 'tplRace', category: 'racy' },
  { id: 'teamblock', nameKey: 'tplTeamblock', category: 'racy' },
  { id: 'celeste', nameKey: 'tplCeleste', category: 'racy' },
  { id: 'frontsplit', nameKey: 'tplFrontsplit', category: 'racy' },
  { id: 'giallo', nameKey: 'tplGiallo', category: 'racy' },
  { id: 'polka', nameKey: 'tplPolka', category: 'racy' },
  { id: 'number', nameKey: 'tplNumber', category: 'racy' },
  { id: 'stealth', nameKey: 'tplStealth', category: 'aggressive' },
  { id: 'digicamo', nameKey: 'tplDigicamo', category: 'aggressive' },
  { id: 'splatter', nameKey: 'tplSplatter', category: 'aggressive' },
  { id: 'glitch', nameKey: 'tplGlitch', category: 'aggressive' },
  { id: 'wave', nameKey: 'tplWave', category: 'artistic' },
  { id: 'nightride', nameKey: 'tplNightride', category: 'artistic' },
  { id: 'doodle', nameKey: 'tplDoodle', category: 'artistic' },
  { id: 'flow', nameKey: 'tplFlow', category: 'artistic' },
  { id: 'spectrum', nameKey: 'tplSpectrum', category: 'artistic' },
  { id: 'fade', nameKey: 'tplFade', category: 'artistic' },
  { id: 'marble', nameKey: 'tplMarble', category: 'artistic' },
  { id: 'retro', nameKey: 'tplRetro', category: 'heritage' },
  { id: 'script', nameKey: 'tplScript', category: 'heritage' },
  { id: 'throwback', nameKey: 'tplThrowback', category: 'heritage' },
  { id: 'minimal', nameKey: 'tplMinimal', category: 'clean' },
  { id: 'topo', nameKey: 'tplTopo', category: 'clean' },
  { id: 'sage', nameKey: 'tplSage', category: 'clean' },
  { id: 'terracotta', nameKey: 'tplTerracotta', category: 'clean' },
  { id: 'lavender', nameKey: 'tplLavender', category: 'clean' },
  { id: 'chameleon', nameKey: 'tplChameleon', category: 'chameleon' },
  { id: 'milkyway', nameKey: 'tplMilkyway', category: 'chameleon' },
  { id: 'aurora', nameKey: 'tplAurora', category: 'chameleon' },
  { id: 'midnight', nameKey: 'tplMidnight', category: 'chameleon' },
];

export const TEMPLATES = LIST.map((t) => ({
  ...t,
  thumb: thumbs[`./thumbs/${t.id}.webp`],
  wheelThumb: thumbs[`./thumbs/wheels/${t.id}.webp`],
  /** Fetched on demand, so the designs stay out of the main bundle. */
  load: designs[`./${t.id}.json`],
}));
