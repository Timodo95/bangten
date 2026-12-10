import * as XLSX from 'xlsx';

function normalizeLabel(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Read an Excel/CSV buffer into sheet names and trimmed 2D string grids. */
export function readWorkbookSheets(buffer) {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheets = {};
  for (const name of wb.SheetNames) {
    const raw = XLSX.utils.sheet_to_json(wb.Sheets[name], {
      header: 1,
      defval: '',
      raw: false,
    });
    sheets[name] = raw.map((row) => row.map((cell) => String(cell ?? '').trim()));
  }
  return { sheetNames: [...wb.SheetNames], sheets };
}

/** Parse tab-separated text pasted from Excel or CSV lines. */
export function parsePastedGrid(text) {
  const lines = String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');
  const grid = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const sep = line.includes('\t') ? '\t' : ',';
    grid.push(line.split(sep).map((cell) => cell.trim()));
  }
  return grid;
}

const HEADER_HINTS = ['ho va ten', 'ho ten', 'ten', 'tieu doi', 'don vi', 'chuc vu', 'stt'];

/** Guess the header row index by finding the first row with >=2 known header hints. */
export function guessHeaderRowIndex(grid) {
  const limit = Math.min(grid.length, 15);
  let bestIdx = 0;
  let bestScore = 0;
  for (let i = 0; i < limit; i++) {
    let score = 0;
    for (const cell of grid[i]) {
      const norm = normalizeLabel(cell);
      if (!norm) continue;
      if (HEADER_HINTS.some((hint) => norm === hint || norm.includes(hint))) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
    if (score >= 2) return i;
  }
  return bestScore > 0 ? bestIdx : 0;
}

/** Detect column indices for name, squad, unit, and role from header labels. */
export function detectColumnMapping(headers) {
  const norms = headers.map(normalizeLabel);
  const findCol = (pred, exclude = []) =>
    norms.findIndex((h, idx) => !exclude.includes(idx) && h && pred(h));

  let nameCol = findCol((h) => h.includes('ho va ten') || h.includes('ho ten'));
  if (nameCol === -1) {
    nameCol = findCol((h) => h === 'ten' || h.includes('ten sinh vien') || h.includes('ten quan nhan'));
  }

  let squadCol = findCol((h) => h.includes('tieu doi') || h.includes('trung doi'), [nameCol]);
  if (squadCol === -1) {
    squadCol = findCol((h) => h.includes('don vi'), [nameCol]);
  }

  const unitCol = findCol(
    (h) => h.includes('don vi') || h.includes('dai doi') || h.includes('lop'),
    [nameCol, squadCol],
  );
  const roleCol = findCol(
    (h) => h.includes('chuc vu') || h.includes('chuc danh'),
    [nameCol, squadCol, unitCol],
  );

  return { nameCol, squadCol, unitCol, roleCol };
}

/** Build roster objects starting after headerRowIndex (-1 means no header row). */
export function extractRoster(grid, headerRowIndex, mapping) {
  const startRow = headerRowIndex >= 0 ? headerRowIndex + 1 : 0;
  const { nameCol = -1, squadCol = -1, unitCol = -1, roleCol = -1 } = mapping ?? {};
  if (nameCol < 0) return [];

  const cellAt = (row, col) => (col >= 0 && col < row.length ? String(row[col] ?? '').trim() : '');
  const roster = [];

  for (let i = startRow; i < grid.length; i++) {
    const row = grid[i];
    const name = cellAt(row, nameCol);
    if (!name) continue;
    roster.push({
      id: `row-${i}-${roster.length + 1}`,
      name,
      squad: cellAt(row, squadCol),
      unit: cellAt(row, unitCol),
      role: cellAt(row, roleCol),
      selected: true,
    });
  }
  return roster;
}
