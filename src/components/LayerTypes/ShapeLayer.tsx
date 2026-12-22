import { useDesignStore } from '../../state/designStore';
import type { ShapeKind, ShapeLayer, ZoneId } from '../../state/types';
import { useT } from '../../i18n/useT';
import { ColorPicker } from '../ui/ColorPicker';
import { Slider } from '../ui/Slider';
import { SHAPES } from './layerKinds';

interface Props {
  layer: ShapeLayer;
  zoneId: ZoneId;
}

/** Dropdown of all shape outlines (shared with the global shapes in DividerPanel). */
export function ShapeKindSelect({
  value,
  onChange,
}: {
  value: ShapeKind;
  onChange: (shape: ShapeKind) => void;
}) {
  const t = useT();
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as ShapeKind)} className="m3-field">
      {SHAPES.map((s) => (
        <option key={s.value} value={s.value}>
          {t(s.labelKey)}
        </option>
      ))}
    </select>
  );
}

export function ShapeLayerEditor({ layer, zoneId }: Props) {
  const updateLayer = useDesignStore((s) => s.updateLayer);
  const t = useT();

  return (
    <div className="space-y-2">
      <ShapeKindSelect value={layer.shape} onChange={(shape) => updateLayer(zoneId, layer.id, { shape })} />

      <ColorPicker
        value={layer.color}
        label={t('color')}
        onChange={(color) => updateLayer(zoneId, layer.id, { color })}
      />

      <div className="grid grid-cols-2 gap-x-3 gap-y-2">
        <Slider
          label={t('width')}
          unit="%"
          scale={100}
          min={0.02}
          max={1}
          step={0.01}
          value={layer.width}
          onChange={(v) => updateLayer(zoneId, layer.id, { width: v })}
        />
        <Slider
          label={t('height')}
          unit="%"
          scale={100}
          min={0.02}
          max={1}
          step={0.01}
          value={layer.height}
          onChange={(v) => updateLayer(zoneId, layer.id, { height: v })}
        />
        <Slider
          label="X"
          unit="%"
          scale={100}
          min={0}
          max={1}
          step={0.01}
          value={layer.x}
          onChange={(v) => updateLayer(zoneId, layer.id, { x: v })}
        />
        <Slider
          label="Y"
          unit="%"
          scale={100}
          min={0}
          max={1}
          step={0.01}
          value={layer.y}
          onChange={(v) => updateLayer(zoneId, layer.id, { y: v })}
        />
      </div>
      <Slider
        label={t('rotation')}
        unit="°"
        min={0}
        max={360}
        step={15}
        value={layer.rotation}
        onChange={(v) => updateLayer(zoneId, layer.id, { rotation: v })}
      />
    </div>
  );
}
