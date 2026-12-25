import { layerLabel, PATTERNS } from '../components/LayerTypes/layerKinds';
import { FINISHES } from '../components/Sidebar/finishes';
import type { I18nKey } from '../i18n/strings';
import { layerFinish } from '../rendering/finish';
import { isFrameZone, isRimZone, ZONE_LABELS, ZONES_PARAMETRIC } from '../state/types';
import type { DesignState, Divider, FinishType, Layer, PatternKind, ZoneId } from '../state/types';
import { dividersOn } from './dividerParts';
import type { SheetScope } from './sheetShots';

type T = (key: I18nKey) => string;

/** One coat or graphic: what it is and the colours in it. */
export interface SpecLine {
  text: string;
  colors: string[];
}

export interface PaintSpec {
  /** Every colour once, with where it is used. */
  colors: { hex: string; uses: string[] }[];
  /** The finishes in use. */
  finishes: FinishType[];
  /** Per part, from the base coat up. */
  parts: { zone: ZoneId; finish: string; lines: SpecLine[] }[];
}

export const finishName = (f: FinishType, t: T) => t(FINISHES.find((x) => x.value === f)!.labelKey);
const patternName = (p: PatternKind, t: T) => t(PATTERNS.find((x) => x.value === p)?.labelKey ?? 'pattern');
const percent = (v: number) => `${Math.round(v * 100)} %`;

function layerLine(layer: Layer, partFinish: FinishType, repeat: number, t: T): SpecLine {
  const label = layerLabel(layer, t);
  const kind = t(layer.type === 'decal' ? 'text' : layer.type === 'solid' ? 'color' : layer.type);
  const text = [layer.type === 'decal' ? `${kind} „${label.replace(/\s+/g, ' ')}“ (${layer.font})` : `${kind} ${label}`];
  const colors: string[] = [];
  if (layer.type === 'image') text.push(t('sheetImageColors'));
  else colors.push(layer.color);
  if (layer.type === 'decal' && layer.outlineWidth > 0) {
    text.push(t('outline'));
    colors.push(layer.outlineColor);
  }
  if (layer.fill) {
    text.push(`${t('pattern')} ${patternName(layer.fill.pattern, t)}`);
    colors.push(layer.fill.color);
  }
  if (repeat > 1 && 'x' in layer) text.push(`${repeat}×`);
  if (layer.opacity < 1) text.push(`${t('opacity')} ${percent(layer.opacity)}`);
  const finish = layerFinish(layer.finish, partFinish);
  if (finish !== partFinish) text.push(finishName(finish, t));
  return { text: text.join(', '), colors };
}

function dividerLine(d: Divider, t: T): SpecLine {
  const text = [t(d.kind === 'shape' ? 'sheetDividerShape' : 'sheetDividerLine')];
  const colors = [d.color];
  if (d.pattern) {
    text.push(`${t('pattern')} ${patternName(d.pattern, t)}`);
    colors.push(d.patternColor ?? '#0a0a0a');
  }
  if (d.softness) text.push(`${t('dividerSoftness')} ${percent(d.softness)}`);
  return { text: text.join(', '), colors };
}

/** What the painter needs to know about the design, in words and hex values. */
export function paintSpec(design: DesignState, scope: SheetScope, t: T): PaintSpec {
  const colors = new Map<string, Set<string>>();
  const note = (hexes: string[], where: string) => {
    for (const h of hexes) {
      const hex = h.toUpperCase();
      if (!colors.has(hex)) colors.set(hex, new Set());
      colors.get(hex)!.add(where);
    }
  };
  const finishes = new Set<FinishType>();
  const zones = ZONES_PARAMETRIC.filter((z) => (scope === 'frame' ? isFrameZone(z) : scope === 'wheels' ? isRimZone(z) : true));

  const parts = zones.map((z) => {
    const { finish, baseColor, chameleonColors, layers, repeat = 1 } = design.zones[z];
    finishes.add(finish);
    const lines: SpecLine[] = [{ text: t('baseColor'), colors: [baseColor] }];
    const flip = { text: t('sheetFlip'), colors: [...chameleonColors] };
    if (finish === 'chameleon') lines.push(flip);
    // The dividers colour the frame only, over the base coat and under the layers.
    if (isFrameZone(z)) {
      for (const d of dividersOn(z, design.dividers)) {
        const line = dividerLine(d, t);
        // Several lines often repeat a colour (stripes): once is enough.
        if (!lines.some((l) => l.text === line.text && l.colors.join() === line.colors.join())) lines.push(line);
      }
    }
    for (const l of layers) {
      if (!l.visible || l.opacity === 0) continue;
      const own = layerFinish(l.finish, finish);
      finishes.add(own);
      lines.push(layerLine(l, finish, repeat, t));
      // Shown right after the layer that flips on a part that doesn't.
      if (own === 'chameleon' && finish !== 'chameleon') lines.push(flip);
    }
    for (const l of lines) note(l.colors, ZONE_LABELS[z]);
    return { zone: z, finish: finishName(finish, t), lines };
  });

  return {
    colors: [...colors].map(([hex, uses]) => ({ hex, uses: [...uses] })),
    finishes: [...finishes],
    parts,
  };
}
