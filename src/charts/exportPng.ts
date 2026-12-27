import { wrapText } from './hooks';
import { FONT, INK, MUTED, TEXT } from './theme';

const SCALE = 2;
const PADDING = 24;
const FOOTNOTE = 'Kết quả đúng theo giả định đã nhập, không phải dự báo.';

/** Runs `draw` with labels that follow a sideways scroll back at their own place. */
function unpinned<T>(chart: SVGSVGElement, draw: () => T): T {
  const pinned = [...chart.querySelectorAll('[data-pinned]')].map((element) => ({ element, at: element.getAttribute('transform') }));
  pinned.forEach(({ element }) => element.removeAttribute('transform'));
  try {
    return draw();
  } finally {
    pinned.forEach(({ element, at }) => at && element.setAttribute('transform', at));
  }
}

/** The shapes of a chart as an image. Text is left out: an SVG image cannot use the fonts of the page. */
async function drawShapes(chart: SVGSVGElement): Promise<HTMLImageElement> {
  const copy = unpinned(chart, () => chart.cloneNode(true) as SVGSVGElement);
  copy.querySelectorAll('[data-screen-only], text').forEach((element) => element.remove());
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  // Lines and dots at the very edge may reach a little outside the drawing.
  const { width, height } = size(chart);
  const unit = width / chart.viewBox.baseVal.width;
  copy.setAttribute('viewBox', [-PADDING, -PADDING, width + 2 * PADDING, height + 2 * PADDING].map((v) => v / unit).join(' '));
  copy.setAttribute('width', String((width + 2 * PADDING) * SCALE));
  copy.setAttribute('height', String((height + 2 * PADDING) * SCALE));
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  return image;
}

const size = (chart: SVGSVGElement) => ({ width: chart.width.baseVal.value, height: chart.height.baseVal.value });

const ALIGN: Record<string, CanvasTextAlign> = { start: 'left', middle: 'center', end: 'right' };

/** Draws one text of the chart where it stands on the page, with the page's own font. */
function drawText(pen: CanvasRenderingContext2D, text: SVGTextElement) {
  const style = getComputedStyle(text);
  const matrix = text.getCTM();
  const x = text.x.baseVal.length ? text.x.baseVal.getItem(0).value : 0;
  const y = text.y.baseVal.length ? text.y.baseVal.getItem(0).value : 0;
  pen.save();
  if (matrix) pen.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
  pen.font = `${style.fontWeight} ${style.fontSize} ${FONT}, sans-serif`;
  pen.textAlign = ALIGN[style.textAnchor] ?? 'left';
  if (style.stroke !== 'none') {
    pen.strokeStyle = style.stroke;
    pen.lineWidth = parseFloat(style.strokeWidth);
    pen.lineJoin = 'round';
    pen.strokeText(text.textContent, x, y);
  }
  pen.fillStyle = style.fill;
  pen.fillText(text.textContent, x, y);
  pen.restore();
}

/** Turns a chart on the page into a PNG with its title, note and the "not a forecast" line drawn in. */
export async function chartToPng(chart: SVGSVGElement, title: string, note?: string): Promise<Blob> {
  await Promise.all([400, 500, 600].map((weight) => document.fonts.load(`${weight} ${TEXT}px ${FONT}`, title + FOOTNOTE)));
  const shapes = await drawShapes(chart);
  const { width: chartWidth, height: chartHeight } = size(chart);
  const titleLines = wrapText(title, chartWidth, 600, 18);
  const noteLines = wrapText(note ?? '', chartWidth, 400, TEXT);
  const footLines = wrapText(FOOTNOTE, chartWidth, 400, TEXT);
  const chartTop = PADDING + titleLines.length * 25 + noteLines.length * 20 + 16;
  const footTop = chartTop + chartHeight + 16;

  const canvas = document.createElement('canvas');
  canvas.width = (chartWidth + 2 * PADDING) * SCALE;
  canvas.height = Math.ceil(footTop + footLines.length * 20 + PADDING - 8) * SCALE;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.scale(SCALE, SCALE);

  const write = (lines: string[], top: number, lineHeight: number, font: string, colour: string) => {
    pen.font = `${font} ${FONT}, sans-serif`;
    pen.fillStyle = colour;
    lines.forEach((line, i) => pen.fillText(line, PADDING, top + i * lineHeight));
  };
  write(titleLines, PADDING + 18, 25, '600 18px', INK);
  write(noteLines, PADDING + titleLines.length * 25 + 14, 20, `400 ${TEXT}px`, MUTED);
  write(footLines, footTop + 14, 20, `400 ${TEXT}px`, MUTED);

  pen.drawImage(shapes, 0, chartTop - PADDING, chartWidth + 2 * PADDING, chartHeight + 2 * PADDING);
  pen.translate(PADDING, chartTop);
  unpinned(chart, () =>
    chart.querySelectorAll<SVGTextElement>('text').forEach((text) => {
      if (!text.closest('[data-screen-only]')) drawText(pen, text);
    }),
  );

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('empty picture'))), 'image/png'),
  );
}

export function savePng(blob: Blob, fileName: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${fileName}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
