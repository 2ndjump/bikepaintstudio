import { useDesignStore } from '../../state/designStore';
import type { Layer, ZoneId } from '../../state/types';
import { useT } from '../../i18n/useT';
import { ColorPicker } from '../ui/ColorPicker';
import { Slider } from '../ui/Slider';
import { PatternPicker } from '../ui/PatternPicker';

/** A pattern inside the layer's own outline (text, shape, image); just an add
 *  button until there is one. */
export function FillEditor({ layer, zoneId }: { layer: Layer; zoneId: ZoneId }) {
  const updateLayer = useDesignStore((s) => s.updateLayer);
  const t = useT();
  const fill = layer.fill;
  const base = 'color' in layer ? layer.color : '#888888';
  const set = (patch: Partial<NonNullable<Layer['fill']>>) =>
    fill && updateLayer(zoneId, layer.id, { fill: { ...fill, ...patch } });

  if (!fill) {
    return (
      <button
        type="button"
        className="m3-btn m3-btn-tonal m3-btn-sm flex-1"
        onClick={() =>
          updateLayer(zoneId, layer.id, {
            fill: { pattern: 'hexagons', color: '#141414', scale: 10, rotation: 0, intensity: 1 },
          })
        }
      >
        {t('addPattern')}
      </button>
    );
  }

  return (
    <div className="w-full pt-2 border-t border-[var(--md-outline-variant)] space-y-2">
      <div className="m3-label">{t('layerFill')}</div>
      <PatternPicker
        value={fill.pattern}
        noneLabel={t('dividerPatternNone')}
        color={fill.color}
        background={base}
        onChange={(pattern) =>
          updateLayer(zoneId, layer.id, { fill: pattern ? { ...fill, pattern } : undefined })
        }
      />
      <ColorPicker value={fill.color} label={t('color')} onChange={(color) => set({ color })} />
      <Slider label={t('scale')} min={1} max={60} step={0.5} value={fill.scale} onChange={(v) => set({ scale: v })} />
      <Slider
        label={t('rotation')}
        unit="°"
        min={0}
        max={360}
        step={15}
        value={fill.rotation}
        onChange={(v) => set({ rotation: v })}
      />
      <Slider
        label={t('intensity')}
        unit="%"
        scale={100}
        min={0}
        max={1}
        step={0.01}
        value={fill.intensity}
        onChange={(v) => set({ intensity: v })}
      />
    </div>
  );
}
