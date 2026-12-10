const A4_PORTRAIT = { pageWidthMm: 210, pageHeightMm: 297 };
const A4_LANDSCAPE = { pageWidthMm: 297, pageHeightMm: 210 };

/** Compute physical A4 page and tag cell dimensions in millimeters. */
export function resolveGridDimensions(settings) {
  const { pageWidthMm, pageHeightMm } =
    settings?.orientation === 'landscape' ? A4_LANDSCAPE : A4_PORTRAIT;
  const margin = Math.max(0, Number(settings?.marginMm) || 0);
  const gap = Math.max(0, Number(settings?.gapMm) || 0);
  const printableW = pageWidthMm - margin * 2;
  const printableH = pageHeightMm - margin * 2;

  if (settings?.sizingMode === 'fixed') {
    const cellW = Number(settings?.cellWidthMm) || 0;
    const cellH = Number(settings?.cellHeightMm) || 0;
    if (cellW <= 0 || cellH <= 0 || printableW < cellW || printableH < cellH) {
      return {
        cols: 1,
        rows: 1,
        perPage: 1,
        cellWidthMm: Math.max(1, cellW),
        cellHeightMm: Math.max(1, cellH),
        pageWidthMm,
        pageHeightMm,
        fitsOnPage: false,
      };
    }
    const cols = Math.max(1, Math.floor((printableW + gap) / (cellW + gap)));
    const rows = Math.max(1, Math.floor((printableH + gap) / (cellH + gap)));
    return {
      cols,
      rows,
      perPage: cols * rows,
      cellWidthMm: cellW,
      cellHeightMm: cellH,
      pageWidthMm,
      pageHeightMm,
      fitsOnPage: true,
    };
  }

  const cols = Math.max(1, Math.floor(Number(settings?.cols) || 1));
  const rows = Math.max(1, Math.floor(Number(settings?.rows) || 1));
  const rawW = (printableW - (cols - 1) * gap) / cols;
  const rawH = (printableH - (rows - 1) * gap) / rows;

  return {
    cols,
    rows,
    perPage: cols * rows,
    cellWidthMm: Math.max(1, rawW),
    cellHeightMm: Math.max(1, rawH),
    pageWidthMm,
    pageHeightMm,
    fitsOnPage: rawW > 0 && rawH > 0,
  };
}

/** Paginate selected people and optional blank slots into A4 page arrays. */
export function paginateTags(people, settings) {
  const { perPage } = resolveGridDimensions(settings);
  const items = [];

  for (const person of people ?? []) {
    if (person && person.selected !== false) {
      items.push({ kind: 'person', person });
    }
  }

  const extraBlanks = Math.max(0, Math.floor(Number(settings?.blankCount) || 0));
  for (let i = 0; i < extraBlanks; i++) {
    items.push({ kind: 'blank' });
  }

  if (items.length === 0) return [];

  const pages = [];
  for (let i = 0; i < items.length; i += perPage) {
    pages.push(items.slice(i, i + perPage));
  }

  if (settings?.fillLastPage) {
    const last = pages[pages.length - 1];
    while (last.length < perPage) {
      last.push({ kind: 'blank' });
    }
  }

  return pages;
}
