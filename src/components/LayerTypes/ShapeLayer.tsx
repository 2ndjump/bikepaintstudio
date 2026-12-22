import { useDesignStore } from '../../state/designStore';
import type { ShapeKind, ShapeLayer, ZoneId } from '../../state/types';
import { useT } from '../../i18n/useT';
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

  return (
    <div className="space-y-2">
      <ShapeKindSelect value={layer.shape} onChange={(shape) => updateLayer(zoneId, layer.id, { shape })} />
    </div>
  );
}
