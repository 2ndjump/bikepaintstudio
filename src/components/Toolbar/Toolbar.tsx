import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { loadDesignFile, startOver, useDesignStore, type DesignFile } from '../../state/designStore';
import { isRimZone, type DesignState } from '../../state/types';
import { useUIStore, type BikePart, type Lang } from '../../state/uiStore';
import { useT } from '../../i18n/useT';
import type { I18nKey } from '../../i18n/strings';
import type { SheetScope } from '../../export/sheetShots';
import { exportPaintSheet } from '../../export/paintSheet';
import { Spinner } from '../ui/Spinner';
import { HelpTour } from './HelpTour';
import { ModeTabs } from './ModeTabs';

/** Minimal shape of the File System Access API's save picker (not in lib.dom). */
type ShowSaveFilePicker = (opts: {
  suggestedName?: string;
  types?: { description?: string; accept: Record<string, string[]> }[];
}) => Promise<{
  createWritable: () => Promise<{
    write: (data: string) => Promise<void>;
    close: () => Promise<void>;
  }>;
}>;

const SHEET_SCOPES: { scope: SheetScope; labelKey: I18nKey }[] = [
  { scope: 'all', labelKey: 'sheetAll' },
  { scope: 'frame', labelKey: 'sheetFrame' },
  { scope: 'wheels', labelKey: 'sheetWheels' },
];

/** `floating`: the desktop glass bar over the full-window studio. */
export function Toolbar({ floating = false }: { floating?: boolean }) {
  const state = useDesignStore();
  const t = useT();
  const lang = useUIStore((s) => s.lang);
  const setLang = useUIStore((s) => s.setLang);
  const galleryOpen = useUIStore((s) => s.galleryOpen);
  const setGalleryOpen = useUIStore((s) => s.setGalleryOpen);
  const undo = useDesignStore((s) => s.undo);
  const redo = useDesignStore((s) => s.redo);
  const pastLen = useDesignStore((s) => s.history.past.length);
  const futureLen = useDesignStore((s) => s.history.future.length);
  /** Progress of the painter's PDF being made (null = none). */
  const [sheet, setSheet] = useState<string | null>(null);

  async function exportSheet(scope: SheetScope) {
    setSheet('');
    try {
      await exportPaintSheet(scope, (done, total) => setSheet(`${done + 1}/${total}`));
    } catch (e) {
      console.error('Paint sheet export failed', e);
      window.alert(t('sheetError'));
    } finally {
      setSheet(null);
    }
  }

  async function exportJSON() {
    const snapshot: DesignState & { palette: string[] } = {
      activeZone: state.activeZone,
      zones: state.zones,
      rim: state.rim,
      dividers: state.dividers,
      variant: state.variant,
      palette: useUIStore.getState().palette,
    };
    const json = JSON.stringify(snapshot, null, 2);
    const suggestedName = 'bike-design.json';

    // Preferred: the native save dialog lets the user set the name + location.
    const picker = (window as unknown as { showSaveFilePicker?: ShowSaveFilePicker })
      .showSaveFilePicker;
    if (picker) {
      try {
        const handle = await picker({
          suggestedName,
          types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(json);
        await writable.close();
        return;
      } catch (e) {
        if ((e as DOMException)?.name === 'AbortError') return; // user cancelled
        // otherwise fall through to the download fallback below
      }
    }

    // Fallback (browsers without the File System Access API): prompt for a name.
    const name = window.prompt(t('save'), suggestedName);
    if (name === null) return; // cancelled
    const filename = name.trim() ? (name.endsWith('.json') ? name : `${name}.json`) : suggestedName;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importJSON() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          loadDesignFile(JSON.parse(reader.result as string) as DesignFile);
        } catch (e) {
          console.error('Invalid design JSON', e);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }

  async function exportPNG() {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas');
    if (!canvas) return;
    // Hide on-canvas guides (divider lines, hover/selection tints) for a
    // couple of frames so the image shows only the bike.
    const ui = useUIStore.getState();
    ui.setCapturing(true);
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    await frame();
    await frame();
    canvas.toBlob((blob) => {
      useUIStore.getState().setCapturing(false);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'bike-preview.png';
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  }

  const langOptions: Lang[] = ['de', 'en'];

  return (
    <header
      data-overlay="top"
      className={`glass toolbar flex items-center gap-2 px-3 ${floating ? 'toolbar-floating' : ''}`}
    >
      {/* Left and right clusters share the free width equally, so undo/redo
          sits in the middle whenever there is room (never overlapping). */}
      <div className="flex-1 flex items-center gap-2 min-w-max">
        <img
          src={`${import.meta.env.BASE_URL}logo-bps.svg`}
          alt="Bike Paint Studio"
          title="Bike Paint Studio"
          width={69}
          height={42}
          className="mr-1 shrink-0"
        />
        <ModeTabs />
        <StartOver />
      </div>

      <div className="history-group" role="group" aria-label="history">
        <button className="history-btn" onClick={undo} disabled={pastLen === 0} title={t('undo')} aria-label={t('undo')}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 14 4 9l5-5" />
            <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
          </svg>
        </button>
        <button className="history-btn" onClick={redo} disabled={futureLen === 0} title={t('redo')} aria-label={t('redo')}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 14 5-5-5-5" />
            <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
          </svg>
        </button>
      </div>

      <div className="flex-1 flex items-center justify-end gap-2 min-w-max">
        <div data-tour="parts">
          <PartsMenu />
        </div>
        <SegmentedControl>
          {langOptions.map((l) => (
            <SegmentButton key={l} active={lang === l} onClick={() => setLang(l)}>
              {l.toUpperCase()}
            </SegmentButton>
          ))}
        </SegmentedControl>

        <div data-tour="more">
          <DropMenu
            title={t('more')}
            className="m3-btn-tonal"
            icon={
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="5" cy="12" r="2" />
                <circle cx="12" cy="12" r="2" />
                <circle cx="19" cy="12" r="2" />
              </svg>
            }
          >
            {(close) => (
              <>
                <button
                  role="menuitemcheckbox"
                  aria-checked={galleryOpen}
                  className="menu-item"
                  onClick={() => {
                    setGalleryOpen(!galleryOpen);
                    close();
                  }}
                >
                  {t('templates')}
                  {galleryOpen && <span aria-hidden="true">✓</span>}
                </button>
                <button role="menuitem" className="menu-item" onClick={() => { close(); exportPNG(); }}>
                  {t('pngExport')}
                </button>
                <button role="menuitem" className="menu-item" onClick={() => { close(); exportJSON(); }}>
                  {t('save')}
                </button>
                <button role="menuitem" className="menu-item" onClick={() => { close(); importJSON(); }}>
                  {t('load')}
                </button>
                <p className="menu-title menu-divider">{t('sheetMenu')}</p>
                {SHEET_SCOPES.map(({ scope, labelKey }) => (
                  <button key={scope} role="menuitem" className="menu-item" onClick={() => { close(); exportSheet(scope); }}>
                    {t(labelKey)}
                  </button>
                ))}
              </>
            )}
          </DropMenu>
        </div>
        <HelpTour />
      </div>

      {sheet !== null &&
        // Covers the studio, which poses for the pictures meanwhile.
        createPortal(
          <div className="sheet-busy" role="status">
            <Spinner size={22} />
            {t('sheetBusy')} {sheet}
          </div>,
          document.body,
        )}
    </header>
  );
}

/** Resets what is being edited: the wheels in the wheel designer; for the frame
 *  it asks whether the wheels go too. */
function StartOver() {
  const t = useT();
  const wheels = useDesignStore((s) => isRimZone(s.activeZone));
  const icon = (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
  if (wheels) {
    return (
      <button className="m3-btn m3-btn-accent m3-btn-sm" title={t('startOverWheelsHint')} onClick={() => startOver('wheels')}>
        {icon}
        {t('startOver')}
      </button>
    );
  }
  return (
    <DropMenu title={t('startOverHint')} label={t('startOver')} className="m3-btn-accent" menuClassName="start-menu" icon={icon}>
      {(close) => (
        <>
          <p className="menu-title">{t('startOverAsk')}</p>
          <button role="menuitem" className="menu-item" onClick={() => { close(); startOver('frame'); }}>
            {t('startOverFrame')}
          </button>
          <button role="menuitem" className="menu-item" onClick={() => { close(); startOver('all'); }}>
            {t('startOverAll')}
          </button>
        </>
      )}
    </DropMenu>
  );
}

/** Tick the add-on parts to show; not in the wheel designer, where the bike is hidden. */
function PartsMenu() {
  const t = useT();
  const parts = useUIStore((s) => s.parts);
  const togglePart = useUIStore((s) => s.togglePart);
  const wheels = useDesignStore((s) => isRimZone(s.activeZone));
  if (wheels) return null;
  const items: BikePart[] = ['saddle', 'cockpit', 'drivetrain'];
  return (
    <DropMenu
      title={t('partsHint')}
      label={t('parts')}
      className="m3-btn-tonal"
      icon={
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      }
    >
      {/* Stays open on a pick, so several can be ticked in one go. */}
      {() =>
        items.map((p) => (
          <button key={p} role="menuitemcheckbox" aria-checked={parts[p]} className="menu-item" onClick={() => togglePart(p)}>
            {t(p)}
            {/* Hidden rather than left out, so the open menu keeps its width. */}
            <span className={parts[p] ? '' : 'invisible'} aria-hidden="true">✓</span>
          </button>
        ))
      }
    </DropMenu>
  );
}

/** Button with a small drop-down; closes on a pick, an outside press or Escape. */
function DropMenu({
  title,
  label,
  icon,
  className,
  menuClassName = '',
  children,
}: {
  title: string;
  label?: string;
  icon: React.ReactNode;
  className: string;
  menuClassName?: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        className={`m3-btn m3-btn-sm ${className}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label ?? title}
        title={title}
        onClick={() => setOpen(!open)}
      >
        {icon}
        {label}
      </button>
      {open && (
        <div role="menu" className={`glass glass-solid more-menu ${menuClassName}`}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

function SegmentedControl({ children }: { children: React.ReactNode }) {
  return (
    <div className="m3-segmented" role="group">
      {children}
    </div>
  );
}

function SegmentButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button onClick={onClick} className={`m3-seg ${active ? 'm3-seg-active' : ''}`}>
      {children}
    </button>
  );
}
