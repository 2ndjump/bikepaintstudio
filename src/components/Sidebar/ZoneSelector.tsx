import { useDesignStore } from '../../state/designStore';
import { useUIStore } from '../../state/uiStore';
import { isFrameZone, ZONE_LABELS, ZONES_PARAMETRIC, type ZoneId } from '../../state/types';
import { useT } from '../../i18n/useT';
import { ColorPicker } from '../ui/ColorPicker';

interface Props {
  /** Number of zone buttons per row (1 for the narrow left rail, 2 in the
   *  wider right panel / mobile). */
  columns?: 1 | 2;
  /** The bar tape on its own (its own section) instead of the frame zones. */
  barTape?: boolean;
}

export function ZoneSelector({ columns = 1, barTape = false }: Props) {
  const activeZone = useDesignStore((s) => s.activeZone);
  const setActiveZone = useDesignStore((s) => s.setActiveZone);
  const setZoneBaseColor = useDesignStore((s) => s.setZoneBaseColor);
  const zones = useDesignStore((s) => s.zones);
  const setActiveDividerId = useUIStore((s) => s.setActiveDividerId);
  const t = useT();

  // Selecting a zone drops any divider being edited (so its handles disappear).
  const selectZone = (z: ZoneId) => {
    if (barTape) showCockpit();
    setActiveZone(z);
    setActiveDividerId(null);
  };

  // The tape sits on the handlebar, which may be switched off.
  const showCockpit = () => {
    const { parts, togglePart } = useUIStore.getState();
    if (!parts.cockpit) togglePart('cockpit');
  };

  const gridClass = columns === 2 ? 'grid grid-cols-2 gap-1.5' : 'space-y-1';
  const compact = columns === 2;

  const shownZones: ZoneId[] = barTape ? ['barTape'] : ZONES_PARAMETRIC.filter(isFrameZone);

  const renderZone = (z: ZoneId) => {
    const active = z === activeZone;
    const color = zones[z]?.baseColor ?? '#888888';
    const hasLayers = (zones[z]?.layers?.length ?? 0) > 0;
    return (
      <div
        key={z}
        className={`m3-chip relative [&_button]:cursor-pointer w-full flex items-center gap-2 ${compact ? 'px-2 text-xs' : ''} ${
          active ? 'm3-chip-active' : ''
        }`}
      >
        {/* Colour indicator that opens a picker for this zone's base colour
            (frame zones share one global colour, rims are own). */}
        <div className="relative z-10">
          <ColorPicker
            value={color}
            swatchOnly
            swatchClassName="h-6 w-6"
            onChange={(c) => {
              if (barTape) showCockpit();
              setZoneBaseColor(z, c);
            }}
          />
        </div>
        {/* ::after stretches the click area over the whole chip. */}
        <button
          onClick={() => selectZone(z)}
          className="flex-1 min-w-0 flex items-center gap-2 text-left bg-transparent after:absolute after:-inset-px"
        >
          <span className="flex-1 truncate">{barTape ? t('barTapePaint') : ZONE_LABELS[z]}</span>
          {/* Dot marking zones that carry one or more layers. */}
          {hasLayers && (
            <span
              className="relative z-10 flex-none rounded-full"
              style={{ width: 7, height: 7, background: 'var(--md-primary)' }}
              title={t('hasLayers')}
            />
          )}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-2">
      <div className="m3-section-title" title={barTape ? undefined : t('zoneClickHint')}>
        {t(barTape ? 'barTape' : 'zones')}
      </div>
      <div className={gridClass}>{shownZones.map(renderZone)}</div>
    </div>
  );
}
