import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

/** Distance (px) the pointer travels before a press becomes a drag. */
const THRESHOLD = 4;
/** Zone (px) at the edges of the panel that scrolls it during a drag. */
const EDGE = 36;

/** The panel (or page) that scrolls `el`. */
function scrollerOf(el: HTMLElement): Element {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  }
  return document.scrollingElement!;
}

/**
 * Drag to reorder a vertical list whose entries carry `data-item="<id>"`: the
 * entry follows the pointer and a line shows where it will land. `onDrop` gets
 * the number of other entries above that spot. Mouse drags start anywhere on
 * the pressed element, touch only on a `.layer-grip` (the rest scrolls).
 */
export function useListDrag(onDrop: (id: string, gap: number) => void) {
  const listRef = useRef<HTMLDivElement>(null);
  /** The entry being dragged and the y of the drop line within the list. */
  const [drag, setDrag] = useState<{ id: string; line: number } | null>(null);

  function startDrag(e: ReactPointerEvent<HTMLElement>, id: string) {
    if (e.button !== 0 || (e.pointerType !== 'mouse' && !(e.target as Element).closest('.layer-grip'))) return;
    const list = listRef.current!;
    const row = e.currentTarget.closest<HTMLElement>('[data-item]')!;
    const y0 = e.clientY;
    const grab = y0 - row.getBoundingClientRect().top;
    let y = y0;
    let dy = 0;
    let gap = 0;
    let frame = 0;

    const tick = () => {
      const scroller = scrollerOf(list);
      const box = scroller.getBoundingClientRect();
      const viewTop = Math.max(box.top, 0) + EDGE;
      const viewBottom = Math.min(box.bottom, window.innerHeight) - EDGE;
      // Scroll only while there is more of the list that way.
      const seen = list.getBoundingClientRect();
      if (y < viewTop && seen.top < viewTop) scroller.scrollTop -= 6;
      else if (y > viewBottom && seen.bottom > viewBottom) scroller.scrollTop += 6;

      // Kept inside the list: sticking out would make the panel longer and longer.
      const area = list.getBoundingClientRect();
      const now = row.getBoundingClientRect();
      dy += Math.max(area.top, Math.min(y - grab, area.bottom - now.height)) - now.top;
      row.style.transform = `translateY(${dy}px)`;

      // It passes an entry by covering half of it.
      const { top, bottom } = row.getBoundingClientRect();
      const items = [...list.querySelectorAll<HTMLElement>('[data-item]')];
      const from = items.indexOf(row);
      const rects = items.filter((el) => el !== row).map((el) => el.getBoundingClientRect());
      gap = rects.filter((r, i) => (r.top + r.bottom) / 2 < (i < from ? top : bottom)).length;
      const above = rects[gap - 1]?.bottom ?? rects[0].top - 6;
      const below = rects[gap]?.top ?? above + 6;
      const line = Math.round((above + below) / 2 - area.top);
      setDrag((d) => (d?.line === line ? d : { id, line }));

      frame = requestAnimationFrame(tick);
    };
    const move = (ev: PointerEvent) => {
      y = ev.clientY;
      if (!frame && Math.abs(y - y0) > THRESHOLD) tick();
    };
    const end = (drop: boolean) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key, true);
      if (!frame) return;
      cancelAnimationFrame(frame);
      row.style.transform = '';
      setDrag(null);
      // The release must not also select the row.
      const swallow = (ev: MouseEvent) => ev.stopPropagation();
      window.addEventListener('click', swallow, true);
      setTimeout(() => window.removeEventListener('click', swallow, true));
      if (drop) onDrop(id, gap);
    };
    const up = () => end(true);
    const cancel = () => end(false);
    const key = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') cancel();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key, true);
  }

  return { listRef, drag, startDrag };
}
