import { useState } from 'react';
import { useDesignStore } from '../../state/designStore';
import { SIDEWALL_BLACK, SIDEWALL_BROWN, SIDEWALL_YELLOW } from '../../state/types';
import { TIRE_TEXTS } from '../../rendering/tire';
import { useT } from '../../i18n/useT';
import { ColorPicker } from '../ui/ColorPicker';
import { Slider } from '../ui/Slider';

const SIDEWALLS = [
  { color: SIDEWALL_BLACK, label: 'sidewallBlack' },
  { color: SIDEWALL_BROWN, label: 'sidewallBrown' },
  { color: SIDEWALL_YELLOW, label: 'sidewallYellow' },
] as const;

/** The lettering's texts, in the order of TIRE_TEXTS. */
const LABEL_FIELDS = ['tireLabelModel', 'tireLabelMaker', 'tireLabelSize', 'tireLabelPressure'] as const;

export function RimPanel() {
  const rim = useDesignStore((s) => s.rim);
  const setRim = useDesignStore((s) => s.setRim);
  const t = useT();
  const isCustom = !SIDEWALLS.some((s) => s.color === rim.sidewall);
  /** The free colour to come back to after trying a classic one. */
  const [custom, setCustom] = useState(isCustom ? rim.sidewall : '#c62828');
  const pickCustom = (color: string) => {
    setCustom(color);
    setRim({ sidewall: color });
  };
  const label = rim.tireLabel;
  const labelDefaults = TIRE_TEXTS[useDesignStore((s) => s.variant.discipline)];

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
            title={`${t('classic')} ${t(label).toLowerCase()}`}
            onClick={() => setRim({ sidewall: color })}
            aria-pressed={rim.sidewall === color}
            className={`m3-seg flex-1 ${rim.sidewall === color ? 'm3-seg-active' : ''}`}
          >
            {t(label)}
          </button>
        ))}
        <button
          type="button"
          title={t('sidewallCustomHint')}
          onClick={() => pickCustom(custom)}
          aria-pressed={isCustom}
          className={`m3-seg flex-1 ${isCustom ? 'm3-seg-active' : ''}`}
        >
          {t('sidewallCustom')}
        </button>
      </div>
      {isCustom && <ColorPicker value={rim.sidewall} onChange={pickCustom} />}
      <div className="m3-label">{t('tireLabel')}</div>
      <div className="m3-segmented w-full" role="group">
        {([null, LABEL_FIELDS.map(() => '')]).map((value) => {
          const active = !value === !label;
          return (
            <button
              key={value ? 'classic' : 'none'}
              type="button"
              onClick={() => !active && setRim({ tireLabel: value })}
              aria-pressed={active}
              className={`m3-seg flex-1 ${active ? 'm3-seg-active' : ''}`}
            >
              {t(value ? 'classic' : 'tireLabelNone')}
            </button>
          );
        })}
      </div>
      {label && (
        <div className="grid grid-cols-2 gap-1.5">
          {LABEL_FIELDS.map((key, i) => (
            <label key={key} className={`m3-label flex flex-col gap-1 ${i > 1 ? 'col-span-2' : ''}`}>
              {t(key)}
              <input
                className="m3-field"
                placeholder={labelDefaults[i]}
                value={label[i] ?? ''}
                onChange={(e) => setRim({ tireLabel: LABEL_FIELDS.map((_, k) => (k === i ? e.target.value : (label[k] ?? ''))) })}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
