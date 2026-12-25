import { useDesignStore } from '../../state/designStore';
import { SIDEWALL_BLACK, SIDEWALL_CLASSIC } from '../../state/types';
import { useT } from '../../i18n/useT';
import { ColorPicker } from '../ui/ColorPicker';
import { Slider } from '../ui/Slider';

const SIDEWALLS = [
  { color: SIDEWALL_BLACK, label: 'sidewallBlack' },
  { color: SIDEWALL_CLASSIC, label: 'sidewallClassic' },
] as const;

export function RimPanel() {
  const rim = useDesignStore((s) => s.rim);
  const setRim = useDesignStore((s) => s.setRim);
  const t = useT();

  return (
    <div className="space-y-2.5">
      <div className="m3-section-title" title={t('rimGeometryBoth')}>
        {t('rimGeometry')}
      </div>
      <Slider
        label={t('depth')}
        unit="mm"
        min={18}
        max={95}
        step={1}
        value={rim.depth}
        onChange={(v) => setRim({ depth: v })}
      />
      <Slider
        label={t('width')}
        unit="mm"
        min={15}
        max={40}
        step={1}
        value={rim.width}
        onChange={(v) => setRim({ width: v })}
      />
      <Slider
        label={t('spokes')}
        min={16}
        max={36}
        step={2}
        value={rim.spokeCount}
        onChange={(v) => setRim({ spokeCount: Math.round(v / 2) * 2 })}
      />
      <div className="m3-section-title" title={t('rimGeometryBoth')}>
        {t('sidewalls')}
      </div>
      <div className="m3-segmented w-full" role="group">
        {SIDEWALLS.map(({ color, label }) => (
          <button
            key={color}
            type="button"
            onClick={() => setRim({ sidewall: color })}
            aria-pressed={rim.sidewall === color}
            className={`m3-seg flex-1 ${rim.sidewall === color ? 'm3-seg-active' : ''}`}
          >
            {t(label)}
          </button>
        ))}
      </div>
      <ColorPicker value={rim.sidewall} onChange={(c) => setRim({ sidewall: c })} />
    </div>
  );
}
