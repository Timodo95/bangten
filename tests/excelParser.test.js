import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  readWorkbookSheets,
  guessHeaderRowIndex,
  detectColumnMapping,
  extractRoster,
  parsePastedGrid,
} from '../src/core/excelParser.js';

function makeSampleXlsxBuffer() {
  const aoa = [
    ['DANH SÁCH BIÊN CHẾ TRUNG ĐỘI 1'],
    [''],
    ['STT', 'Họ và tên', 'Tiểu đội', 'Đơn vị', 'Chức vụ'],
    ['1', '  NGUYỄN ANH VŨ  ', 'Tiểu đội 1', 'Đại đội 1', 'Chiến sĩ'],
    ['2', 'TRẦN NGỌC LONG', 'Tiểu đội 1', 'Đại đội 1', 'Tiểu đội trưởng'],
    ['3', 'LÊ Đ. ANH TUẤN', 'Tiểu đội 2', 'Đại đội 1', 'Chiến sĩ'],
    ['4', '   ', 'Tiểu đội 2', 'Đại đội 1', ''],
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  XLSX.utils.book_append_sheet(wb, ws, 'TrungDoi1');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}

test('reads workbook sheet names and normalized 2D grid', () => {
  const { sheetNames, sheets } = readWorkbookSheets(makeSampleXlsxBuffer());
  assert.deepEqual(sheetNames, ['TrungDoi1']);
  assert.equal(sheets.TrungDoi1[0][0], 'DANH SÁCH BIÊN CHẾ TRUNG ĐỘI 1');
  assert.equal(sheets.TrungDoi1[3][1], 'NGUYỄN ANH VŨ');
});

test('guesses header row index skipping banner/title rows', () => {
  const { sheets } = readWorkbookSheets(makeSampleXlsxBuffer());
  assert.equal(guessHeaderRowIndex(sheets.TrungDoi1), 2);
});

test('detects Vietnamese column mapping including combined squad/unit column', () => {
  assert.deepEqual(
    detectColumnMapping(['STT', 'Họ và tên', 'Tiểu đội', 'Đơn vị', 'Chức vụ']),
    { nameCol: 1, squadCol: 2, unitCol: 3, roleCol: 4 },
  );
  assert.deepEqual(
    detectColumnMapping(['Họ tên', 'Đơn vị / Tiểu đội']),
    { nameCol: 0, squadCol: 1, unitCol: -1, roleCol: -1 },
  );
});

test('extracts roster rows skipping blank names and setting selected=true', () => {
  const { sheets } = readWorkbookSheets(makeSampleXlsxBuffer());
  const grid = sheets.TrungDoi1;
  const headerIdx = guessHeaderRowIndex(grid);
  const mapping = detectColumnMapping(grid[headerIdx]);
  const roster = extractRoster(grid, headerIdx, mapping);

  assert.equal(roster.length, 3);
  assert.deepEqual(
    roster.map(({ name, squad, unit, role, selected }) => ({ name, squad, unit, role, selected })),
    [
      { name: 'NGUYỄN ANH VŨ', squad: 'Tiểu đội 1', unit: 'Đại đội 1', role: 'Chiến sĩ', selected: true },
      { name: 'TRẦN NGỌC LONG', squad: 'Tiểu đội 1', unit: 'Đại đội 1', role: 'Tiểu đội trưởng', selected: true },
      { name: 'LÊ Đ. ANH TUẤN', squad: 'Tiểu đội 2', unit: 'Đại đội 1', role: 'Chiến sĩ', selected: true },
    ],
  );
  assert.ok(roster.every((r) => typeof r.id === 'string' && r.id.length > 0));
});

test('parses tab-separated pasted Excel text', () => {
  const grid = parsePastedGrid('NGUYỄN ANH VŨ\tTiểu đội 1\r\nTRẦN NGỌC LONG\tTiểu đội 1\r\n\r\n');
  assert.deepEqual(grid, [
    ['NGUYỄN ANH VŨ', 'Tiểu đội 1'],
    ['TRẦN NGỌC LONG', 'Tiểu đội 1'],
  ]);
});

test('decodes UTF-8 CSV buffers without BOM cleanly', () => {
  const csv = 'Họ và tên,Tiểu đội\nNGUYỄN ANH VŨ,Tiểu đội 1\n';
  const bytes = new TextEncoder().encode(csv);
  const { sheetNames, sheets } = readWorkbookSheets(bytes.buffer);
  assert.equal(sheetNames.length, 1);
  assert.deepEqual(sheets[sheetNames[0]][0], ['Họ và tên', 'Tiểu đội']);
  assert.deepEqual(sheets[sheetNames[0]][1], ['NGUYỄN ANH VŨ', 'Tiểu đội 1']);
});

test('does not false-match multi-keyword banner rows or headerless data rows', () => {
  const withBanner = [
    ['ĐƠN VỊ: ĐẠI ĐỘI 1', '', 'TIỂU ĐỘI 1'],
    ['STT', 'Họ và tên', 'Tiểu đội', 'Đơn vị'],
    ['1', 'NGUYỄN ANH VŨ', 'Tiểu đội 1', 'Đại đội 1'],
  ];
  assert.equal(guessHeaderRowIndex(withBanner), 1);

  const headerless = [
    ['NGUYỄN ANH VŨ', 'Tiểu đội 1'],
    ['TRẦN NGỌC LONG', 'Tiểu đội 1'],
  ];
  assert.equal(guessHeaderRowIndex(headerless), -1);

  const punctuatedHeaders = [
    ['STT.', 'Họ tên:', 'Tiểu đội:'],
    ['1', 'NGUYỄN ANH VŨ', 'Tiểu đội 1'],
  ];
  assert.equal(guessHeaderRowIndex(punctuatedHeaders), 0);
  assert.deepEqual(
    detectColumnMapping(punctuatedHeaders[0]),
    { nameCol: 1, squadCol: 2, unitCol: -1, roleCol: -1 },
  );
});
