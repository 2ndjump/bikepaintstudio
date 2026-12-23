import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDesignStore } from '../../state/designStore';
import { useUIStore } from '../../state/uiStore';
import { isRimZone } from '../../state/types';
import { useT } from '../../i18n/useT';
import type { I18nKey } from '../../i18n/strings';

interface Step {
  /** `data-tour` name of the element to point at; none = the bike itself. */
  target?: string;
  title: I18nKey;
  text: I18nKey;
  /** Card next to the target (side panels) instead of below or above it. */
  beside?: boolean;
}

const GAP = 14; // px between target and card, and to the window edge
const PAD = 5; // px the ring stands off the target

/** "?" button at the end of the toolbar that starts a short tour of the studio. */
export function HelpTour() {
  const [steps, setSteps] = useState<Step[] | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const t = useT();

  function start() {
    // The tour explains the frame view.
    const { activeZone, setActiveZone } = useDesignStore.getState();
    const { galleryOpen, setActiveDividerId } = useUIStore.getState();
    if (isRimZone(activeZone)) {
      setActiveDividerId(null);
      setActiveZone('topTube');
    }
    const touch = window.matchMedia('(pointer: coarse)').matches;
    setSteps([
      { title: 'tourView', text: touch ? 'tourViewTouch' : 'tourViewMouse' },
      ...(galleryOpen ? [{ target: 'templates', title: 'templates', text: 'tourTemplates' } as const] : []),
      { target: 'paint', title: 'tourPaint', text: 'tourPaintText', beside: true },
      { target: 'zones', title: 'tourZones', text: 'tourZonesText', beside: true },
      { target: 'dividers', title: 'dividers', text: 'tourDividers', beside: true },
      { target: 'layers', title: 'layers', text: 'tourLayers', beside: true },
      { target: 'wheels', title: 'modeWheels', text: 'tourWheels' },
      { target: 'parts', title: 'parts', text: 'tourParts' },
      { target: 'more', title: 'save', text: 'tourSave' },
    ]);
  }

  return (
    <>
      <button ref={button} type="button" className="m3-btn m3-btn-sm m3-btn-tonal" title={t('tour')} aria-label={t('tour')} onClick={start}>
        ?
      </button>
      {steps &&
        // In the body: the toolbar's backdrop filter would trap fixed children.
        createPortal(
          <TourCard
            steps={steps}
            onClose={() => {
              setSteps(null);
              button.current?.focus();
            }}
          />,
          document.body,
        )}
    </>
  );
}

function TourCard({ steps, onClose }: { steps: Step[]; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const ring = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const t = useT();
  const step = steps[index];
  const last = index === steps.length - 1;

  // Follows the target every frame: panels scroll, grow and move while the
  // tour is open (the studio stays usable underneath).
  useLayoutEffect(() => {
    // The layer panel exists twice, one of them hidden.
    const find = () =>
      [...document.querySelectorAll<HTMLElement>(`[data-tour="${step.target ?? 'view'}"]`)].find((el) => el.getClientRects().length > 0);
    find()?.scrollIntoView({ block: 'nearest' });
    let frame = 0;
    const place = () => {
      frame = requestAnimationFrame(place);
      const c = card.current!;
      const r = step.target ? find()?.getBoundingClientRect() : undefined;
      const maxX = innerWidth - c.offsetWidth - GAP;
      const maxY = innerHeight - c.offsetHeight - GAP;
      let x = (innerWidth - c.offsetWidth) / 2;
      // No target: under the toolbar, clear of the templates at the bottom.
      let y = document.querySelector('.toolbar')!.getBoundingClientRect().bottom + GAP;
      ring.current!.hidden = !r;
      if (r) {
        ring.current!.style.cssText = `left:${r.left - PAD}px;top:${r.top - PAD}px;width:${r.width + 2 * PAD}px;height:${r.height + 2 * PAD}px`;
        const right = r.right + PAD + GAP;
        const left = r.left - PAD - GAP - c.offsetWidth;
        const below = r.bottom + PAD + GAP;
        if (step.beside && (right <= maxX || left >= GAP)) {
          x = right <= maxX ? right : left;
          y = r.top;
        } else {
          x = r.left + r.width / 2 - c.offsetWidth / 2;
          y = below <= maxY ? below : r.top - PAD - GAP - c.offsetHeight;
        }
      }
      c.style.left = `${Math.max(GAP, Math.min(x, maxX))}px`;
      c.style.top = `${Math.max(GAP, Math.min(y, maxY))}px`;
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <div ref={ring} className="tour-ring" />
      <div ref={card} role="dialog" aria-label={t('tour')} className="glass glass-solid tour-card">
        <div aria-live="polite">
          <h2>{t(step.title)}</h2>
          <p>{t(step.text)}</p>
        </div>
        <button type="button" className="m3-icon-btn m3-icon-btn-sm tour-close" title={t('tourClose')} aria-label={t('tourClose')} onClick={onClose}>
          ✕
        </button>
        <div className="flex items-center gap-1.5 mt-3">
          <span className="m3-label mr-auto">
            {index + 1}/{steps.length}
          </span>
          {index > 0 && (
            <button type="button" className="m3-btn m3-btn-sm m3-btn-text" onClick={() => setIndex(index - 1)}>
              {t('tourBack')}
            </button>
          )}
          <button type="button" className="m3-btn m3-btn-sm m3-btn-accent" autoFocus onClick={() => (last ? onClose() : setIndex(index + 1))}>
            {t(last ? 'tourDone' : 'tourNext')}
          </button>
        </div>
      </div>
    </>
  );
}
