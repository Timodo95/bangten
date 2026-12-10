# Bed Tag & Kệ Giáp 595 Generator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an offline-capable local web application (packaged as a single self-contained HTML file via Vite) that imports 20–50+ person rosters from Excel/clipboard, lets the user preview and customize military-style A4 bed name tags and `5×3 cm` / `6×3 cm` Kệ Giáp 595 name-only tags, and prints or saves exact A4 PDFs.

**Architecture:** Pure client-side ES module app using Vite + `vite-plugin-singlefile` so the built `dist/index.html` opens offline with zero server or CDN dependencies. Core logic (`tcvn3`, `excelParser`, `layoutEngine`, `presets`) is isolated in dependency-light `.js` modules tested directly with Node's built-in `node --test`, while `src/ui/` renders the two-column workspace and `@page` millimeter-accurate A4 print sheets.

**Tech Stack:** Node.js `v26`, Vite, `vite-plugin-singlefile`, `xlsx` (SheetJS), `@fontsource/roboto-condensed` (local condensed bold Unicode font), `node:test` + `node:assert/strict`.

**Spec:** [2026-12-03-bed-tag-generator-design.md](file:///d:/vibe%20coding/bangten/docs/superpowers/specs/2026-12-03-bed-tag-generator-design.md)

## Global Constraints

- **Offline 100%:** Bundle `xlsx` and local fallback fonts inside the build; zero runtime CDN requests.
- **Khổ giấy A4 vật lý:** Exact metric `210mm × 297mm` (portrait) or `297mm × 210mm` (landscape); `@media print` hides all UI controls and never splits a tag box across pages.
- **Hai chế độ tách biệt & lưu riêng trong `localStorage`:**
  - `bed` (*Tem giường*): 2 lines default (`HỌ TÊN IN HOA` at `18pt` + `Tiểu đội` at `14pt`), optional `Chức vụ` / `Đơn vị` on a compact 3rd line (`11pt`), default `3 × 5` grid (15 tags/A4 portrait), double black border (`outer thick`, `inner thin`).
  - `rack595` (*Tem kệ giáp 595*): 1 line only (`HỌ TÊN IN HOA`), default `50mm × 30mm` (`5×3 cm`) with quick preset `60mm × 30mm` (`6×3 cm`) or custom `mm`, default `14pt`, double black border.
- **Song song Unicode & `.VnHelvetInsH` (TCVN3):** Default condensed bold Unicode font (`Roboto Condensed` 700), plus toggleable `.VnHelvetInsH` option that converts Unicode text to TCVN3 automatically.
- **Không xuất `.docx` và không làm tem đồ dùng vật tư.**

## Review Focus

- **Excel banner/title rows above the table:** Real unit `.xlsx` sheets often place 1–4 title rows (`DANH SÁCH TRUNG ĐỘI 1...`) above `STT | Họ và tên | Tiểu đội`; `excelParser` must support auto-guessing and manually selecting `headerRowIndex` instead of hardcoding row `0`.
- **NFD vs NFC Unicode & `Đ/đ` in TCVN3 conversion:** Copied Vietnamese text in NFD decomposed form must normalize via `.normalize('NFC')` before TCVN3 lookup so accents never drop or turn into garbage.
- **Fixed-mm boxes exceeding A4 printable area or `0`/negative inputs:** `layoutEngine` must reject or clamp non-positive dimensions and clearly flag `fitsOnPage: false` (instead of producing `0` columns or an infinite loop) when `cellWidthMm`/`cellHeightMm` + margins exceed A4.
- **Long 4–5 word names wrapping or clipping inside `3×5` or `50×30mm` cells:** `fitTagText` must enforce single-line name rendering and step down `fontSize` until `scrollWidth <= clientWidth` (and shrink secondary lines if `scrollHeight > clientHeight`).
- **Browser print margins adding an extra blank page on full `3×5` A4 sheets:** Print CSS must set `@page { size: A4 <orientation>; margin: 0; }`, apply `marginMm` as inner padding on `.a4-page` with `box-sizing: border-box`, and set `-webkit-print-color-adjust: exact`.

---

### Task 1: Project Scaffolding & Test Runner Setup

**Files:**
- Create: `package.json`
- Create: `vite.config.js`
- Create: `.gitignore`
- Create: `index.html`

**Interfaces:**
- Produces: Working `npm test` (`node --test tests/*.test.js`), `npm run dev`, and `npm run build` producing single-file `dist/index.html`.

- [ ] **Step 1: Initialize git repo (if not initialized) and write `.gitignore` + `package.json`**

Write `.gitignore` ignoring `node_modules/`, `dist/`, `.superpowers/`.
Write `package.json` with `"type": "module"`, scripts `dev`, `build`, `preview`, `test` (`"node --test tests/*.test.js"`), dependencies `xlsx` and `@fontsource/roboto-condensed`, devDependencies `vite` and `vite-plugin-singlefile`.

- [ ] **Step 2: Install dependencies and verify toolchain**

Run: `npm install`
Expected: `node_modules/` populated with `vite`, `vite-plugin-singlefile`, `xlsx`, `@fontsource/roboto-condensed`, zero errors.

- [ ] **Step 3: Create `vite.config.js` and minimal `index.html`**

Configure `viteSingleFile()` in `vite.config.js` with `base: './'`. Create minimal `index.html` (`lang="vi"`) loading `/src/ui/app.js`.

- [ ] **Step 4: Verify `vite build` succeeds cleanly (after creating empty placeholder `src/ui/app.js` or verifying in Task 6)**

Run: `node -e "import('xlsx').then(x => console.log(typeof x.read))"`
Expected: Prints `function`.

- [ ] **Step 5: Commit**

```bash
git init
git add .gitignore package.json package-lock.json vite.config.js index.html
git commit -m "chore: initialize vite singlefile project with xlsx and local font"
```

---

### Task 2: Unicode-to-TCVN3 Converter (`src/core/tcvn3.js`)

**Files:**
- Create: `src/core/tcvn3.js`
- Test: `tests/tcvn3.test.js`

**Interfaces:**
- Produces: `toTcvn3(text: string): string`

- [ ] **Step 1: Write the failing test in `tests/tcvn3.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { toTcvn3 } from '../src/core/tcvn3.js';

test('converts uppercase and lowercase Vietnamese NFC strings to TCVN3', () => {
  assert.equal(toTcvn3('NGUYỄN ANH VŨ'), 'NGUYÔN ANH Vò');
  assert.equal(toTcvn3('ĐẶNG'), '§ÆNG');
  assert.equal(toTcvn3('Tiểu đội 1'), 'TiÓu ®éi 1');
});

test('normalizes NFD decomposed Vietnamese input before TCVN3 mapping', () => {
  const nfd = 'NGUYE\u0302\u0303N ANH VU\u0303'.normalize('NFD');
  assert.equal(toTcvn3(nfd), toTcvn3('NGUYỄN ANH VŨ'));
});

test('handles empty, nullish, and ASCII strings safely', () => {
  assert.equal(toTcvn3(''), '');
  assert.equal(toTcvn3(null), '');
  assert.equal(toTcvn3('ABC 123'), 'ABC 123');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/tcvn3.test.js`
Expected: FAIL with module not found (`Cannot find module '.../src/core/tcvn3.js'`).

- [ ] **Step 3: Implement `toTcvn3(text)` in `src/core/tcvn3.js`**

Normalize input with `String(text ?? '').normalize('NFC')` and map all 134 Vietnamese accented characters (lowercase & uppercase `ă, â, đ, ê, ô, ơ, ư` + tone marks; note that uppercase `À..Ỷ` in TCVN3 `.Vn*H` uppercase/all-caps fonts share TCVN3 slots or map standard TCVN3 table — specifically for `.VnHelvetInsH` which is an all-caps `.Vn...H` font, verify standard TCVN3 byte mapping for `À Á Ả Ã Ạ`, `Ă`, `Â`, `Đ`, `Ê`, `Ô`, `Ơ`, `Ư`, `Ỳ..Ỵ`: in TCVN3 standard, `Đ` = `§` (`0xA7`), `Â` = `¢` (`0xA2`), `Ă` = `¡` (`0xA1`), `Ê` = `£` (`0xA3`), `Ô` = `¤` (`0xA4`), `Ơ` = `¥` (`0xA5`), `Ư` = `¦` (`0xA6`), and toned vowels map to their TCVN3 extended Latin-1 code points `0xB5..0xF9` because `.VnHelvetInsH` renders all ASCII & TCVN3 lowercase glyph slots as uppercase!).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/tcvn3.test.js`
Expected: PASS (3/3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/tcvn3.js tests/tcvn3.test.js
git commit -m "feat: add Unicode to TCVN3 converter with NFD normalization"
```

---

### Task 3: Excel, CSV & Clipboard Roster Parser (`src/core/excelParser.js`)

**Files:**
- Create: `src/core/excelParser.js`
- Test: `tests/excelParser.test.js`

**Interfaces:**
- Produces:
  - `readWorkbookSheets(buffer: ArrayBuffer | Uint8Array): { sheetNames: string[], sheets: Record<string, string[][]> }`
  - `guessHeaderRowIndex(grid: string[][]): number`
  - `detectColumnMapping(headers: string[]): { nameCol: number, squadCol: number, unitCol: number, roleCol: number }`
  - `extractRoster(grid: string[][], headerRowIndex: number, mapping: { nameCol: number, squadCol: number, unitCol: number, roleCol: number }): Array<{ id: string, name: string, squad: string, unit: string, role: string, selected: boolean }>`
  - `parsePastedGrid(text: string): string[][]`

- [ ] **Step 1: Write the failing test in `tests/excelParser.test.js`**

Test:
1. Reading an in-memory XLSX buffer built with `XLSX.utils.aoa_to_sheet` containing 2 title rows (`DANH SÁCH TRUNG ĐỘI 1`, blank row), header row `['STT', 'Họ và tên', 'Tiểu đội', 'Đơn vị', 'Chức vụ']`, and 3 person rows (plus 1 trailing blank row).
2. `guessHeaderRowIndex(grid)` returns `2` (skipping banner rows).
3. `detectColumnMapping(headers)` finds `nameCol: 1, squadCol: 2, unitCol: 3, roleCol: 4` across common Vietnamese header variations (`Họ tên`, `Họ và tên`, `Tiểu đội`, `Đơn vị/Tiểu đội`, `Chức vụ`).
4. `extractRoster(...)` returns 3 objects with `selected: true`, trims whitespace, skips blank-name rows, and handles when a single column `"Đơn vị / Tiểu đội"` is mapped to `squadCol` while `unitCol: -1` / `roleCol: -1`.
5. `parsePastedGrid("NGUYỄN ANH VŨ\tTiểu đội 1\nTRẦN NGỌC LONG\tTiểu đội 1")` parses tab-separated clipboard text cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/excelParser.test.js`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/core/excelParser.js`**

Use `XLSX.read(buffer, { type: 'array' })` and `XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false })` so every cell is trimmed string. Implement `guessHeaderRowIndex` by scanning the first 15 rows for keywords (`tên`, `họ`, `tiểu đội`, `đơn vị`). Implement `detectColumnMapping` with accent-insensitive normalized matching. Implement `extractRoster` generating stable row IDs and skipping rows where `name` is empty.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/excelParser.test.js`
Expected: PASS (5/5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/excelParser.js tests/excelParser.test.js
git commit -m "feat: add Excel, CSV, and clipboard roster parser"
```

---

### Task 4: A4 Grid, Fixed-mm Layout & Pagination Engine (`src/core/layoutEngine.js`)

**Files:**
- Create: `src/core/layoutEngine.js`
- Test: `tests/layoutEngine.test.js`

**Interfaces:**
- Produces:
  - `resolveGridDimensions(settings: ModeSettings): { cols: number, rows: number, perPage: number, cellWidthMm: number, cellHeightMm: number, pageWidthMm: number, pageHeightMm: number, fitsOnPage: boolean }`
  - `paginateTags(people: PersonRow[], settings: ModeSettings): Array<Array<{ kind: 'person', person: PersonRow } | { kind: 'blank' }>>`

- [ ] **Step 1: Write the failing test in `tests/layoutEngine.test.js`**

Test:
1. Grid mode (`bed` default: portrait A4 `210×297mm`, `marginMm: 10`, `gapMm: 4`, `cols: 3`, `rows: 5`): `perPage === 15`, `cellWidthMm` ≈ `(190 - 8)/3 = 60.67`, `cellHeightMm` ≈ `(277 - 16)/5 = 52.2`, `fitsOnPage === true`.
2. Fixed mode (`rack595` default `50×30mm`, portrait A4 `210×297mm`, `marginMm: 8`, `gapMm: 3`): printable `194×281mm` packs `cols: 3` (`3*50 + 2*3 = 156 <= 194`), `rows: 8` (`8*30 + 7*3 = 261 <= 281`), `perPage === 24`, `cellWidthMm === 50`, `cellHeightMm === 30`. Also verify `60×30mm` with `marginMm: 8`, `gapMm: 2` packs `3 × 8` or `3 × 9` (`9*30 + 8*2 = 286` vs `281`), exact arithmetic matches formula.
3. Invalid / oversized fixed dimensions (`cellWidthMm: 250` on portrait A4 `210mm`, or `cellWidthMm: 0`): returns `fitsOnPage: false`, `cols: 1, rows: 1, perPage: 1` (never `0` or infinite loop).
4. `paginateTags` with 47 selected people + `perPage: 15`: returns 4 pages (`15 + 15 + 15 + 2`) when `blankCount: 0` and `fillLastPage: false`.
5. `paginateTags` with 47 people + `fillLastPage: true`: pads page 4 with 13 `{ kind: 'blank' }` slots (total 15 on page 4). With `blankCount: 4`, adds 4 blank slots after people (`47 + 4 = 51` -> 4 pages, last page has 6 cells).
6. Unselected people (`selected: false`) are excluded before pagination.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/layoutEngine.test.js`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/core/layoutEngine.js`**

Pure arithmetic for `A4_PORTRAIT = { w: 210, h: 297 }`, `A4_LANDSCAPE = { w: 297, h: 210 }`:
- For `sizingMode === 'grid'`: clamp `cols >= 1`, `rows >= 1`, compute cell sizes from printable area `(pageW - 2*margin - (cols-1)*gap) / cols`. `fitsOnPage = cellWidthMm > 0 && cellHeightMm > 0`.
- For `sizingMode === 'fixed'`: `cols = Math.floor((printableW + gap) / (cellW + gap))`, `rows = Math.floor((printableH + gap) / (cellH + gap))`; if `cols < 1 || rows < 1 || cellW <= 0 || cellH <= 0`, return `fitsOnPage: false, cols: 1, rows: 1, perPage: 1`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/layoutEngine.test.js`
Expected: PASS (6/6 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/layoutEngine.js tests/layoutEngine.test.js
git commit -m "feat: add A4 grid and fixed-mm layout and pagination engine"
```

---

### Task 5: Mode Presets & `localStorage` Persistence (`src/core/presets.js`)

**Files:**
- Create: `src/core/presets.js`
- Test: `tests/presets.test.js`

**Interfaces:**
- Produces:
  - `DEFAULT_SETTINGS: { bed: ModeSettings, rack595: ModeSettings }`
  - `loadModeSettings(mode: 'bed' | 'rack595', storage?: Storage): ModeSettings`
  - `saveModeSettings(mode: 'bed' | 'rack595', settings: ModeSettings, storage?: Storage): void`
  - `resetModeSettings(mode: 'bed' | 'rack595', storage?: Storage): ModeSettings`

- [ ] **Step 1: Write the failing test in `tests/presets.test.js`**

Test with a mock `Map`-backed storage object:
1. `DEFAULT_SETTINGS.bed` has `sizingMode: 'grid'`, `cols: 3`, `rows: 5`, `nameFontSizePt: 18`, `subFontSizePt: 14`, `showSquad: true`, `showRole: false`, `showUnit: false`, `nameFontFamily: 'condensed'`, `subFontFamily: 'Calibri'`, `borderStyle: 'double'`.
2. `DEFAULT_SETTINGS.rack595` has `sizingMode: 'fixed'`, `cellWidthMm: 50`, `cellHeightMm: 30`, `nameFontSizePt: 14`, `borderStyle: 'double'`.
3. Saving `bed` settings does not overwrite `rack595` settings; `loadModeSettings` merges missing new keys with defaults and ignores corrupt JSON in storage without throwing.
4. `resetModeSettings` restores exact defaults.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/presets.test.js`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/core/presets.js`**

Use distinct storage keys `bangten:settings:v1:bed` and `bangten:settings:v1:rack595`, wrapping `localStorage` access in `try/catch` so corrupt data or restricted storage falls back cleanly to cloned defaults.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/presets.test.js`
Expected: PASS (4/4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/core/presets.js tests/presets.test.js
git commit -m "feat: add per-mode presets and resilient localStorage persistence"
```

---

### Task 6: Auto-Fit Text Helper & Print-Exact A4 UI (`src/ui/textFit.js`, `src/ui/styles.css`, `src/ui/app.js`)

**Files:**
- Create: `src/ui/textFit.js`
- Create: `src/ui/styles.css`
- Create: `src/ui/app.js`
- Modify: `index.html`

**Interfaces:**
- Consumes: `toTcvn3` (`src/core/tcvn3.js`), `excelParser` (`src/core/excelParser.js`), `layoutEngine` (`src/core/layoutEngine.js`), `presets` (`src/core/presets.js`)
- Produces: Full interactive Vietnamese UI + exact `@media print` A4 rendering.

- [ ] **Step 1: Implement `src/ui/textFit.js`**

Export `fitTagText(tagEl, options)`:
- When `autoFitName` is true, start `.tag-name` at `nameFontSizePt` (`pt`) and step down by `0.5pt` (min `8pt`) while `nameEl.scrollWidth > nameEl.clientWidth` (with `white-space: nowrap`).
- If `tagEl.scrollHeight > tagEl.clientHeight` (e.g., when 3rd line `Chức vụ / Đơn vị` is enabled), step down secondary lines by `0.5pt` (min `7pt`) until content fits inside the double border.

- [ ] **Step 2: Write `src/ui/styles.css`**

Include:
- `@import '@fontsource/roboto-condensed/700.css';` (offline bundled bold condensed Unicode font).
- Clean two-column layout: left scrollable control/roster panel (`380px–420px`), right light-gray preview workspace with zoom slider (`50%–125%`).
- `.tag-box.border-double` reproducing the reference Word double black border (`border: 3px double #000` or `outline` + inner `border` for crisp thick-outer / thin-inner look matching the uploaded image: `border: 3px solid #000; padding: 2px;` with inner `.tag-inner { border: 1px solid #000; width: 100%; height: 100%; }` — this renders an exact thick-outer + thin-inner military double frame at any DPI and prints razor-sharp!).
- `@page { size: A4 portrait; margin: 0; }` (dynamically updated via a `<style id="page-orientation-style">` when switching portrait/landscape) and `@media print` hiding `.sidebar`, `.preview-toolbar`, resetting preview zoom `transform: none`, and forcing `page-break-after: always` between `.a4-page` elements (except `:last-child`).

- [ ] **Step 3: Implement `src/ui/app.js` and wire `index.html`**

Build the interactive Vietnamese UI with:
- **Sample / Demo roster preloaded on first open** (or 1-click "Nạp danh sách mẫu" + clear instructions) so the user immediately sees an A4 preview on launch, replaced as soon as they upload `.xlsx`/`.xls`/`.csv` or paste from Excel.
- **Excel import controls:** File dropzone/input, paste textarea/Ctrl+V support, Sheet selector (when >1 sheet), Header row number selector (`Dòng tiêu đề`), Column mapping dropdowns (`Họ và tên`, `Tiểu đội`, `Đơn vị`, `Chức vụ`).
- **Roster table:** Search/filter by `Tiểu đội`/`Đơn vị`, Select All / Deselect All, checkbox per row, inline editable cells (`name`, `squad`, `unit`, `role`), `+ Thêm người`, `Xóa`.
- **Mode & customization panel:**
  - Mode tabs: `Tem giường (2 dòng)` | `Tem kệ giáp 595 (Chỉ Tên)`
  - Fields (for `bed`): checkboxes `Hiện Tiểu đội`, `Hiện Chức vụ`, `Hiện Đơn vị`
  - Sizing: Toggle `Chia lưới (Cột × Hàng)` vs `Kích thước cố định (cm/mm)`, quick buttons (`3×5`, `2×4` for bed; `5×3 cm`, `6×3 cm` for rack595), inputs for `marginMm`, `gapMm`, orientation (`Dọc`/`Ngang`), warning banner if `!layout.fitsOnPage`
  - Blank slots: `Thêm ô trống dự phòng` input + `Bù đủ trang cuối` toggle
  - Typography & border: Font selector (`Roboto Condensed (Unicode chuẩn)`, `Arial Narrow / Sans`, `.VnHelvetInsH (TCVN3)` with note), font sizes, `Tự co tên dài`, `Viền kép đậm-mảnh` / `Viền đơn` / `Nét đứt cắt`
  - `Khôi phục mặc định` button
- **Preview & Print:** Summary (`47 người + 0 ô trống → 4 tờ A4 (15 tem/tờ)`), zoom control, `In / Lưu PDF` (`window.print()`).

- [ ] **Step 4: Run `npm test` and `npm run build`**

Run: `npm test && npm run build`
Expected: All unit tests pass, `dist/index.html` builds cleanly as a single self-contained offline HTML file with zero network dependencies.

- [ ] **Step 5: Browser smoke verification**

Start `npm run preview` (or open `dist/index.html`) and verify in headless/browser check:
- Switching between `Tem giường` (`3×5`, 15/page) and `Tem kệ giáp 595` (`50×30mm`, `60×30mm`) updates page count and preview dimensions accurately.
- Uploading/pasting a 47-person list produces 4 A4 pages in `bed` mode (`15+15+15+2`).
- Toggling `.VnHelvetInsH (TCVN3)` converts displayed tag text cleanly without errors, and switching back restores Unicode.
- Creating a convenient Windows launcher `Mo-Phan-Mem.bat` (opens `dist\index.html` in default browser) if helpful, and verifying print preview CSS renders A4 pages cleanly without UI chrome.

- [ ] **Step 6: Commit**

```bash
git add src/ui/ index.html tests/
git commit -m "feat: implement A4 bed tag and rack 595 generator UI and print layout"
```

---

## Self-Review Check

- **Spec coverage:** Excel/CSV + paste import (Task 3), Sheet & header row selection (Task 3 + 6), flat column mapping + inline table edit/filter/select (Task 3 + 6), `Tem giường` 2-line + optional 3rd line `Chức vụ`/`Đơn vị` (Task 5 + 6), `Tem kệ giáp 595` fixed `5×3cm`/`6×3cm` name-only mode (Task 4 + 5 + 6), double thick-thin border & `.VnHelvetInsH` TCVN3 + local Unicode condensed font (Task 2 + 6), auto-fit long names (Task 6), blank slots & fill last page (Task 4 + 6), per-mode `localStorage` (Task 5), offline single-file build & A4 `@media print` (Task 1 + 6).
- **Consistency:** Function names `toTcvn3`, `readWorkbookSheets`, `guessHeaderRowIndex`, `detectColumnMapping`, `extractRoster`, `parsePastedGrid`, `resolveGridDimensions`, `paginateTags`, `loadModeSettings`, `saveModeSettings`, `resetModeSettings`, `fitTagText` match across all tasks.
- **Review Focus tests:** Every failure mode in Review Focus has explicit test assertions in Tasks 2, 3, 4, and browser smoke verification in Task 6.
