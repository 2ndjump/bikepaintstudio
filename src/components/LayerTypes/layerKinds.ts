import type { Layer, PatternKind, ShapeKind } from '../../state/types';
import type { I18nKey } from '../../i18n/strings';

export const SHAPES: { value: ShapeKind; labelKey: I18nKey }[] = [
  { value: 'rectangle', labelKey: 'shapeRectangle' },
  { value: 'circle', labelKey: 'shapeCircle' },
  { value: 'triangle', labelKey: 'shapeTriangle' },
  { value: 'diamond', labelKey: 'shapeDiamond' },
  { value: 'pentagon', labelKey: 'shapePentagon' },
  { value: 'hexagon', labelKey: 'shapeHexagon' },
  { value: 'star', labelKey: 'shapeStar' },
  { value: 'heart', labelKey: 'shapeHeart' },
  { value: 'ring', labelKey: 'shapeRing' },
  { value: 'cross', labelKey: 'shapeCross' },
  { value: 'arrow', labelKey: 'shapeArrow' },
  { value: 'lightning', labelKey: 'shapeLightning' },
  { value: 'chevron', labelKey: 'shapeChevron' },
  { value: 'wave', labelKey: 'shapeWave' },
  { value: 'blob', labelKey: 'shapeBlob' },
];

export const PATTERNS: { value: PatternKind; labelKey: I18nKey }[] = [
  { value: 'hexagons', labelKey: 'patternHexagons' },
  { value: 'stripes', labelKey: 'patternStripes' },
  { value: 'carbon', labelKey: 'patternCarbon' },
  { value: 'smoke', labelKey: 'patternSmoke' },
  { value: 'thread', labelKey: 'patternThread' },
  { value: 'splashes', labelKey: 'patternSplashes' },
  { value: 'topo', labelKey: 'patternTopo' },
  { value: 'marble', labelKey: 'patternMarble' },
  { value: 'voronoi', labelKey: 'patternVoronoi' },
  { value: 'camo', labelKey: 'patternCamo' },
  { value: 'digicamo', labelKey: 'patternDigiCamo' },
  { value: 'circuit', labelKey: 'patternCircuit' },
  { value: 'mesh', labelKey: 'patternMesh' },
  { value: 'forged', labelKey: 'patternForged' },
  { value: 'dots', labelKey: 'patternDots' },
  { value: 'checker', labelKey: 'patternChecker' },
  { value: 'dashes', labelKey: 'patternDashes' },
  { value: 'doodles', labelKey: 'patternDoodles' },
  { value: 'confetti', labelKey: 'patternConfetti' },
  { value: 'blobs', labelKey: 'patternBlobs' },
  { value: 'zebra', labelKey: 'patternZebra' },
  { value: 'contours', labelKey: 'patternContours' },
  { value: 'speedlines', labelKey: 'patternSpeedlines' },
];

/** What a layer is called in the UI: its text, shape or pattern; images and
 *  legacy solid layers keep their own name. */
export function layerLabel(layer: Layer, t: (key: I18nKey) => string): string {
  switch (layer.type) {
    case 'decal':
      return layer.text.trim() || t('text');
    case 'shape':
      return t(SHAPES.find((s) => s.value === layer.shape)?.labelKey ?? 'shape');
    case 'pattern':
      return t(PATTERNS.find((p) => p.value === layer.pattern)?.labelKey ?? 'pattern');
    default:
      return layer.name;
  }
}
