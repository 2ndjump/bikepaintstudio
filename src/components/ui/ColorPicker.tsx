import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { HexColorPicker, HexColorInput } from 'react-colorful';
import { useUIStore } from '../../state/uiStore';
import { useT } from '../../i18n/useT';

interface Props {
  value: string;
  onChange: (color: string) => void;
  label?: string;
  /** Render the trigger as a bare colour swatch (no hex text / field box). */
  swatchOnly?: boolean;
  /** Extra classes for the swatch trigger (e.g. size) when swatchOnly. */
  swatchClassName?: string;
  /** Render the trigger as a plain button with this content (e.g. a "+") instead
   *  of a colour swatch — used for the palette "add colour" flow. */
  triggerContent?: ReactNode;
  triggerClassName?: string;
  /** When set, the popover shows a confirm button; clicking it calls onConfirm
   *  with the current value and closes. Turns the picker into a pick-then-confirm
   *  flow (and hides the session-palette shortcut). */
  onConfirm?: (color: string) => void;
  confirmLabel?: string;
}

const POPOVER_WIDTH = 208; // matches w-52

export function ColorPicker({
  value,
  onChange,
  label,
  swatchOnly,
  swatchClassName,
  triggerContent,
  triggerClassName,
  onConfirm,
  confirmLabel,
}: Props) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  /** Last colour picked since the popover opened. */
  const picked = useRef<string | null>(null);
  const palette = useUIStore((s) => s.palette);
  const recent = useUIStore((s) => s.recentColors);
  const recentColors = recent.filter((c) => !palette.some((p) => p.toLowerCase() === c));
  const t = useT();

  // The popover is portalled to <body> with position:fixed so it escapes the
  // sidebar's overflow clipping. Position it from the trigger rect, flipping to
  // the left / above when it would run past the viewport edge.
  useLayoutEffect(() => {
    const el = triggerRef.current;
    if (!open || !el || !popRef.current) return;
    const height = popRef.current.offsetHeight;
    const rect = el.getBoundingClientRect();
    let left = rect.left;
    if (left + POPOVER_WIDTH > window.innerWidth - 8) left = rect.right - POPOVER_WIDTH;
    left = Math.max(8, left);
    let top = rect.bottom + 4;
    if (top + height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - height - 4);
    }
    setCoords({ top, left });
  }, [open]);

  // A colour counts as used once the popover closes, not at every step of a drag.
  useEffect(() => {
    if (!open) return;
    return () => {
      if (picked.current) useUIStore.getState().addRecentColor(picked.current);
      picked.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    }
    // A scroll of any ancestor would detach a fixed popover from its trigger —
    // just close it instead of chasing the position.
    function onScrollOrResize() {
      setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open]);

  function toggle() {
    setOpen((v) => !v);
  }

  function commit(color: string) {
    onChange(color);
    if (!onConfirm) picked.current = color;
  }

  const swatches = (colors: string[]) => (
    <div className="flex flex-wrap gap-1">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => {
            commit(c);
            if (!onConfirm) setOpen(false);
          }}
          title={c}
          className="h-5 w-5 rounded-md border border-black/15 hover:scale-110 transition-transform"
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  );

  return (
    <div ref={triggerRef} className="relative">
      {label && <div className="m3-label mb-1">{label}</div>}
      {triggerContent !== undefined ? (
        <button type="button" onClick={toggle} aria-label="Pick colour" className={triggerClassName}>
          {triggerContent}
        </button>
      ) : swatchOnly ? (
        <button
          type="button"
          onClick={toggle}
          aria-label="Pick colour"
          className={`rounded-md border border-black/15 shadow-inner shrink-0 ${
            swatchClassName ?? 'h-6 w-6'
          }`}
          style={{ backgroundColor: value }}
        />
      ) : (
        <button
          type="button"
          onClick={toggle}
          className="flex items-center gap-2 w-full rounded-lg border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-high)] hover:border-[var(--md-outline)] px-2 py-1.5 transition"
        >
          <span
            className="inline-block h-4 w-6 rounded shadow-inner border border-black/15 flex-shrink-0"
            style={{ backgroundColor: value }}
          />
          <span className="text-xs font-mono text-[var(--md-on-surface)] uppercase">{value}</span>
        </button>
      )}

      {open &&
        createPortal(
          <div
            ref={popRef}
            className="glass glass-solid fixed z-50 p-3 flex flex-col gap-2.5 w-52"
            style={{ top: coords.top, left: coords.left }}
          >
            {/* Hue/saturation picker */}
            <HexColorPicker color={value} onChange={commit} style={{ width: '100%', height: '140px' }} />

            {/* Hex input */}
            <div className="flex items-center gap-1.5 bg-[var(--md-surface-container-high)] rounded-lg border border-[var(--md-outline-variant)] px-2 py-1">
              <span className="text-[var(--md-on-surface-variant)] text-xs font-mono">#</span>
              <HexColorInput
                color={value}
                onChange={commit}
                prefixed={false}
                className="bg-transparent text-[var(--md-on-surface)] text-xs font-mono w-full outline-none uppercase tracking-wider"
              />
            </div>

            {/* Session palette — favourite colours managed in the Palette panel.
                Hidden in the palette's own add flow (onConfirm). */}
            {!onConfirm && palette.length > 0 && (
              <div>
                <div className="m3-section-title mb-1">
                  {t('palette')}
                </div>
                {swatches(palette)}
              </div>
            )}

            {recentColors.length > 0 && (
              <div>
                <div className="m3-section-title mb-1">{t('recentColors')}</div>
                {swatches(recentColors)}
              </div>
            )}

            {/* Confirm button (pick-then-confirm flow). */}
            {onConfirm && (
              <button
                type="button"
                onClick={() => {
                  onConfirm(value);
                  setOpen(false);
                }}
                className="m3-btn m3-btn-filled m3-btn-sm w-full"
              >
                {confirmLabel ?? '✓'}
              </button>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
