import { translate, type I18nKey } from '../i18n/strings';
import { useDesignStore } from '../state/designStore';
import type { FinishType } from '../state/types';
import { useUIStore } from '../state/uiStore';
import { paintSpec, finishName, type SpecLine } from './paintSpec';
import { SHOT_H, SHOT_W, takeShots, type SheetImage, type SheetScope } from './sheetShots';

// A4 portrait, millimetres.
const W = 210;
const H = 297;
const M = 14;
const INNER = W - 2 * M;
const BOTTOM = H - 16;
const LINE = 4.4;
/** Where the colours of a coat or graphic start (room for three). */
const COLOR_X = 124;

const FINISH_TEXT: Record<FinishType, I18nKey> = {
  matte: 'sheetMatte',
  satin: 'sheetSatin',
  glossy: 'sheetGlossy',
  metallic: 'sheetMetallic',
  chameleon: 'sheetChameleon',
};

/** The PDF's built-in font only has the western European characters. */
const latin = (s: string) => s.replace(/[^\x20-\x7e\xa0-\xff„“”‚‘’–—…•]/g, '?');

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

const SCOPE_TITLE: Record<SheetScope, I18nKey> = { all: 'sheetAll', frame: 'sheetFrame', wheels: 'sheetWheels' };

/** Renders the painter's sheet (views, colours, finish) and downloads it as a PDF. */
export async function exportPaintSheet(scope: SheetScope, onProgress: (done: number, total: number) => void): Promise<void> {
  const { lang } = useUIStore.getState();
  const t = (key: I18nKey) => translate(key, lang);
  const design = useDesignStore.getState();
  const spec = paintSpec(design, scope, t);
  // Only fetched when a sheet is made.
  const [{ jsPDF }, images] = await Promise.all([import('jspdf'), takeShots(scope, onProgress)]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  let y = M;

  const newPage = () => {
    doc.addPage();
    y = M;
  };
  const need = (h: number) => {
    if (y + h > BOTTOM) newPage();
  };
  const font = (size: number, bold = false, grey = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(grey ? 105 : 25);
  };
  const wrap = (s: string, width: number): string[] => doc.splitTextToSize(latin(s), width);
  const heading = (key: I18nKey, room: number) => {
    need(12 + room);
    y += 7;
    font(12, true);
    doc.text(t(key), M, y);
    y += 2.5;
    doc.setDrawColor(200);
    doc.line(M, y, W - M, y);
    y += 5;
  };
  const swatch = (hex: string, x: number, top: number, w: number, h: number) => {
    doc.setFillColor(...rgb(hex));
    doc.setDrawColor(150);
    doc.rect(x, top, w, h, 'FD');
  };
  /** A coat or graphic: what it is, then a swatch and hex value per colour. */
  const specLine = (line: SpecLine, x: number) => {
    font(9);
    const text = wrap(line.text, COLOR_X - 4 - x);
    need(text.length * LINE);
    doc.text(text, x, y);
    font(9, false, true);
    line.colors.forEach((c, i) => {
      const cx = COLOR_X + i * 24;
      swatch(c, cx, y - 3, 3.4, 3.4);
      doc.text(c.toUpperCase(), cx + 4.8, y);
    });
    y += text.length * LINE + 1;
  };
  const image = (img: SheetImage, x: number, top: number, w: number) => {
    const h = (w * SHOT_H) / SHOT_W;
    doc.addImage(img.data, 'JPEG', x, top, w, h);
    doc.setDrawColor(215);
    doc.rect(x, top, w, h);
    font(8.5, false, true);
    const view = t(img.view);
    doc.text(img.part ? `${img.part}, ${view[0].toLowerCase()}${view.slice(1)}` : view, x, top + h + 4);
  };

  // Title and main view.
  font(20, true);
  y += 5;
  doc.text(t('sheetTitle'), M, y);
  y += 7;
  font(10, false, true);
  const { variant, rim } = design;
  const model = `${t(variant.discipline === 'gravel' ? 'variantGravel' : 'variantRoad')} ${t(variant.style === 'aero' ? 'variantAero' : 'variantClassic')}`;
  doc.text([t(SCOPE_TITLE[scope]), model, new Date().toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB')].join('  ·  '), M, y);
  y += 5;
  if (scope !== 'frame') {
    doc.text(`${t('rims')}: ${t('depth')} ${rim.depth} mm, ${t('width')} ${rim.width} mm, ${rim.spokeCount} ${t('spokes')}`, M, y);
    y += 5;
  }
  const [hero, ...rest] = images;
  image(hero, M, y, INNER);
  y += (INNER * SHOT_H) / SHOT_W + 5;

  // Colours.
  heading('sheetColors', 12);
  for (const { hex, uses } of spec.colors) {
    font(9);
    const text = wrap(uses.join(', '), W - M - 100);
    const h = Math.max(10, text.length * LINE + 3);
    need(h);
    swatch(hex, M, y - 3, 16, 7.5);
    font(10, true);
    doc.text(hex, M + 21, y + 2);
    font(9);
    doc.text(`RGB ${rgb(hex).join(' / ')}`, M + 44, y + 2);
    doc.text(text, 100, y + (text.length > 1 ? 0 : 2));
    y += h;
  }
  font(8.5, false, true);
  const note = wrap(t('sheetColorNote'), INNER);
  need(note.length * LINE);
  doc.text(note, M, y + 1);
  y += note.length * LINE;

  // Finish.
  heading('paintFinish', 8);
  for (const f of spec.finishes) {
    const text = wrap(t(FINISH_TEXT[f]), W - M - 50);
    need(text.length * LINE + 2);
    font(9, true);
    doc.text(finishName(f, t), M, y);
    font(9);
    doc.text(text, 50, y);
    y += text.length * LINE + 2;
  }

  // Build-up per part.
  heading('sheetParts', 14);
  for (const part of spec.parts) {
    need(2 * LINE + 1); // name and finish stay together
    font(9, true);
    doc.text(part.name, M, y);
    font(9, false, true);
    doc.text(part.finish, M, y + LINE);
    if (part.lines.length === 1) part.lines.push({ text: '', colors: [] }); // as tall as name + finish
    for (const line of part.lines) specLine(line, 50);
    y += 2.5;
  }

  if (spec.dividers.length) {
    heading('dividers', 18);
    font(8.5, false, true);
    doc.text(wrap(t('sheetDividerNote'), INNER), M, y);
    y += LINE + 2;
    for (const line of spec.dividers) specLine(line, M);
  }

  // Views, two per row; the details start on their own page.
  const gap = 6;
  const cw = (INNER - gap) / 2;
  const rowH = (cw * SHOT_H) / SHOT_W + 8;
  const grid = (title: I18nKey, list: SheetImage[]) => {
    if (!list.length) return;
    newPage();
    heading(title, rowH);
    list.forEach((img, i) => {
      if (i % 2 === 0) need(rowH);
      image(img, M + (i % 2) * (cw + gap), y, cw);
      if (i % 2 === 1) y += rowH;
    });
  };
  grid('sheetViews', rest.filter((i) => !i.detail));
  grid('sheetDetails', rest.filter((i) => i.detail));

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    font(8, false, true);
    doc.text('Bike Paint Studio', M, H - 8);
    doc.text(`${p} / ${pages}`, W - M, H - 8, { align: 'right' });
  }
  doc.save(`${t('sheetFile')}.pdf`);
}
