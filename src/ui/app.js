import './styles.css';
import { toTcvn3 } from '../core/tcvn3.js';
import {
  readWorkbookSheets,
  parsePastedGrid,
  guessHeaderRowIndex,
  detectColumnMapping,
  extractRoster,
} from '../core/excelParser.js';
import { resolveGridDimensions, paginateTags } from '../core/layoutEngine.js';
import { loadModeSettings, saveModeSettings, resetModeSettings } from '../core/presets.js';
import { buildRosterDocx } from '../core/docxExporter.js';
import { fitTagText } from './textFit.js';

const DEMO_ROSTER = [
  { id: 'd-1', name: 'NGUYỄN ANH VŨ', squad: 'Tiểu đội 1', unit: 'Trung đội 1', role: 'Chiến sĩ', selected: true },
  { id: 'd-2', name: 'TRẦN NGỌC LONG', squad: 'Tiểu đội 1', unit: 'Trung đội 1', role: 'Chiến sĩ', selected: true },
  { id: 'd-3', name: 'NGUYỄN SANG TRỌNG', squad: 'Tiểu đội 1', unit: 'Trung đội 1', role: 'Chiến sĩ', selected: true },
  { id: 'd-4', name: 'DƯƠNG ĐỖ Q. ANH', squad: 'Tiểu đội 1', unit: 'Trung đội 1', role: 'Chiến sĩ', selected: true },
  { id: 'd-5', name: 'NGUYỄN HỮU CƯƠNG', squad: 'Tiểu đội 1', unit: 'Trung đội 1', role: 'Chiến sĩ', selected: true },
  { id: 'd-6', name: 'TRẦN TRỌNG NGHĨA', squad: 'Tiểu đội 1', unit: 'Trung đội 1', role: 'Chiến sĩ', selected: true },
  { id: 'd-7', name: 'LÊ Đ. ANH TUẤN', squad: 'Tiểu đội 1', unit: 'Trung đội 1', role: 'Chiến sĩ', selected: true },
  { id: 'd-8', name: 'NGUYỄN DUY KHANH', squad: 'Tiểu đội 1', unit: 'Trung đội 1', role: 'Chiến sĩ', selected: true },
  { id: 'd-9', name: 'NGUYỄN DUY SANG', squad: 'Tiểu đội 1', unit: 'Trung đội 1', role: 'Tiểu đội trưởng', selected: true },
  { id: 'd-10', name: 'PHẠM MINH HIẾU', squad: 'Tiểu đội 2', unit: 'Trung đội 1', role: 'Chiến sĩ', selected: true },
  { id: 'd-11', name: 'VÕ QUỐC BẢO', squad: 'Tiểu đội 2', unit: 'Trung đội 1', role: 'Chiến sĩ', selected: true },
  { id: 'd-12', name: 'HOÀNG GIA HUY', squad: 'Tiểu đội 2', unit: 'Trung đội 1', role: 'Chiến sĩ', selected: true },
];

const NAME_FONTS = {
  condensed: "'Roboto Condensed', 'Arial Narrow', sans-serif",
  sans: "'Segoe UI', Arial, sans-serif",
  serif: "'Times New Roman', Times, serif",
  vnhelvet: "'.VnHelvetInsH', 'Roboto Condensed', sans-serif",
};

const SUB_FONTS = {
  Calibri: "Calibri, 'Segoe UI', Arial, sans-serif",
  Arial: 'Arial, Helvetica, sans-serif',
  'Times New Roman': "'Times New Roman', Times, serif",
};

const state = {
  mode: 'bed',
  settings: {
    bed: loadModeSettings('bed'),
    rack595: loadModeSettings('rack595'),
  },
  roster: DEMO_ROSTER.map((r) => ({ ...r })),
  importSource: null, // { sheetNames, sheets, activeSheet, headerRowIndex, mapping }
  searchQuery: '',
  filterGroup: '',
  zoom: 0.72,
  showPasteBox: false,
  statusMsg: 'Đang hiển thị danh sách mẫu. Hãy chọn file Excel hoặc dán danh sách của bạn.',
};

function currentSettings() {
  return state.settings[state.mode];
}

function updateSettings(patch, rerenderControls = true) {
  state.settings[state.mode] = { ...currentSettings(), ...patch };
  saveModeSettings(state.mode, state.settings[state.mode]);
  if (rerenderControls) renderControls();
  renderPreview();
}

let manualSeq = 0;

function isLocalFontAvailable(fontName) {
  if (typeof document === 'undefined') return true;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return true;
  const sample = 'NGUYỄN ANH VŨ ĐẶNG 0123456789';
  const measure = (font) => {
    ctx.font = `48px ${font}`;
    return ctx.measureText(sample).width;
  };
  const quoted = `'${fontName}'`;
  return (
    measure(`${quoted}, monospace`) !== measure('monospace') ||
    measure(`${quoted}, serif`) !== measure('serif')
  );
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getFilteredRoster() {
  const q = state.searchQuery.trim().toLowerCase();
  const grp = state.filterGroup;
  return state.roster.filter((person) => {
    const groupLabel = person.squad || person.unit || '';
    if (grp && groupLabel !== grp) return false;
    if (!q) return true;
    return (
      person.name.toLowerCase().includes(q) ||
      person.squad.toLowerCase().includes(q) ||
      person.unit.toLowerCase().includes(q) ||
      person.role.toLowerCase().includes(q)
    );
  });
}

function maxGridCols(grid) {
  return grid.reduce((max, r) => Math.max(max, r.length), 0);
}

function applyImportGrid(workbookData, activeSheet) {
  const grid = workbookData.sheets[activeSheet] ?? [];
  const headerRowIndex = guessHeaderRowIndex(grid);
  const maxCols = maxGridCols(grid);
  const mapping =
    headerRowIndex >= 0
      ? detectColumnMapping(grid[headerRowIndex] ?? [])
      : { nameCol: maxCols > 0 ? 0 : -1, squadCol: maxCols > 1 ? 1 : -1, unitCol: -1, roleCol: -1 };
  state.importSource = {
    sheetNames: workbookData.sheetNames,
    sheets: workbookData.sheets,
    activeSheet,
    headerRowIndex,
    mapping,
  };
  reextractFromImport();
}

function reextractFromImport() {
  if (!state.importSource) return;
  const { sheets, activeSheet, headerRowIndex, mapping } = state.importSource;
  const grid = sheets[activeSheet] ?? [];
  state.roster = extractRoster(grid, headerRowIndex, mapping);
  state.filterGroup = '';
  state.statusMsg = `Đã nạp ${state.roster.length} người từ "${activeSheet}".`;
}

function handleFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const wbData = readWorkbookSheets(reader.result);
      if (wbData.sheetNames.length === 0) {
        state.statusMsg = 'File không có sheet dữ liệu nào.';
        renderImportConfig();
        return;
      }
      applyImportGrid(wbData, wbData.sheetNames[0]);
      renderImportConfig();
      renderRosterSection();
      renderPreview();
    } catch (err) {
      state.statusMsg = `Không đọc được file Excel: ${err?.message ?? err}`;
      renderImportConfig();
    }
  };
  reader.readAsArrayBuffer(file);
}

function buildShell() {
  const root = document.getElementById('app');
  root.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="app-header">
          <h1>In Bảng Tên &amp; Kệ 595</h1>
          <span class="badge">Offline A4</span>
        </div>

        <section class="card" id="sec-mode"></section>
        <section class="card" id="sec-import"></section>
        <section class="card" id="sec-roster"></section>
        <section class="card" id="sec-layout"></section>
        <section class="card" id="sec-typo"></section>
      </aside>

      <main class="preview-pane">
        <div class="preview-toolbar">
          <div class="summary-pill" id="summary-pill"></div>
          <div class="zoom-group">
            <label for="zoom-range">Thu phóng:</label>
            <input id="zoom-range" type="range" min="40" max="115" step="5" value="${Math.round(state.zoom * 100)}" />
            <span id="zoom-label">${Math.round(state.zoom * 100)}%</span>
            <button type="button" id="btn-export-docx">Xuất Word (.docx)</button>
            <button type="button" class="primary" id="btn-print">In / Lưu PDF</button>
          </div>
        </div>
        <div class="preview-stage" id="preview-stage"></div>
      </main>
    </div>
  `;

  if (!document.getElementById('print-page-style')) {
    const st = document.createElement('style');
    st.id = 'print-page-style';
    document.head.appendChild(st);
  }

  document.getElementById('zoom-range').addEventListener('input', (e) => {
    state.zoom = Number(e.target.value) / 100;
    document.getElementById('zoom-label').textContent = `${e.target.value}%`;
    renderPreview();
  });

  document.getElementById('btn-export-docx').addEventListener('click', exportWordDocx);

  document.getElementById('btn-print').addEventListener('click', () => {
    window.print();
  });
}

function exportWordDocx() {
  const s = currentSettings();
  const fittedByIndex = [...document.querySelectorAll('#preview-stage .tag-inner')].map((innerEl) => ({
    namePt: parseFloat(innerEl.querySelector('.tag-name')?.style.fontSize) || undefined,
    subPt: parseFloat(innerEl.querySelector('.tag-sub')?.style.fontSize) || undefined,
    extraPt: parseFloat(innerEl.querySelector('.tag-extra')?.style.fontSize) || undefined,
  }));
  const bytes = buildRosterDocx(state.roster, s, { mode: state.mode, fittedByIndex });
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = state.mode === 'rack595' ? 'tem-ke-595.docx' : 'tem-giuong.docx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderModeTabs() {
  const sec = document.getElementById('sec-mode');
  sec.innerHTML = `
    <div class="card-title"><span>1. Loại tem cần in</span></div>
    <div class="mode-tabs">
      <button type="button" class="mode-tab ${state.mode === 'bed' ? 'active' : ''}" data-mode="bed">
        Tem giường
        <small>Tên + Tiểu đội (5×3 cm / tự nhập mm)</small>
      </button>
      <button type="button" class="mode-tab ${state.mode === 'rack595' ? 'active' : ''}" data-mode="rack595">
        Tem kệ giáp 595
        <small>Chỉ Tên (5×3 cm / 6×3 cm)</small>
      </button>
    </div>
  `;
  sec.querySelectorAll('.mode-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.mode;
      if (next === state.mode) return;
      state.mode = next;
      renderModeTabs();
      renderControls();
      renderPreview();
    });
  });
}

function renderImportConfig() {
  const sec = document.getElementById('sec-import');
  const imp = state.importSource;

  let mappingHtml = '';
  if (imp) {
    const grid = imp.sheets[imp.activeSheet] ?? [];
    const headerRow = imp.headerRowIndex >= 0 ? (grid[imp.headerRowIndex] ?? []) : [];
    const maxCols = Math.max(headerRow.length, maxGridCols(grid));
    const colOpts = (selectedIdx) => {
      const none = `<option value="-1" ${selectedIdx === -1 ? 'selected' : ''}>(Không dùng)</option>`;
      const cols = Array.from({ length: maxCols }, (_, idx) => {
        const lbl = headerRow[idx] ?? '';
        const text = imp.headerRowIndex >= 0 && lbl ? `Cột ${idx + 1}: ${escapeHtml(lbl)}` : `Cột ${idx + 1}`;
        return `<option value="${idx}" ${selectedIdx === idx ? 'selected' : ''}>${text}</option>`;
      });
      return none + cols.join('');
    };
    const rowOpts = [
      `<option value="-1" ${imp.headerRowIndex === -1 ? 'selected' : ''}>Không có dòng tiêu đề (lấy từ dòng 1)</option>`,
      ...grid.slice(0, 15).map((row, idx) => {
        const preview = row.filter(Boolean).slice(0, 3).join(' | ');
        return `<option value="${idx}" ${imp.headerRowIndex === idx ? 'selected' : ''}>Dòng ${idx + 1}${preview ? `: ${escapeHtml(preview.slice(0, 36))}` : ''}</option>`;
      }),
    ].join('');

    mappingHtml = `
      <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);">
        <div class="grid-2">
          <div class="field">
            <label>Chọn Sheet</label>
            <select id="imp-sheet">
              ${imp.sheetNames.map((n) => `<option value="${escapeHtml(n)}" ${n === imp.activeSheet ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Dòng tiêu đề cột</label>
            <select id="imp-header-row">${rowOpts}</select>
          </div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Cột Họ và tên</label><select id="map-name">${colOpts(imp.mapping.nameCol)}</select></div>
          <div class="field"><label>Cột Tiểu đội</label><select id="map-squad">${colOpts(imp.mapping.squadCol)}</select></div>
          <div class="field"><label>Cột Đơn vị</label><select id="map-unit">${colOpts(imp.mapping.unitCol)}</select></div>
          <div class="field"><label>Cột Chức vụ</label><select id="map-role">${colOpts(imp.mapping.roleCol)}</select></div>
        </div>
      </div>
    `;
  }

  sec.innerHTML = `
    <div class="card-title"><span>2. Nhập danh sách Excel</span></div>
    <div class="dropzone" id="dropzone">
      <strong>Chọn hoặc kéo file Excel (.xlsx, .xls, .csv)</strong>
      <span>Hỗ trợ danh sách 20–50+ người, đọc trực tiếp trên máy</span>
      <input type="file" id="file-input" accept=".xlsx,.xls,.csv" style="display:none" />
    </div>
    <div class="btn-row">
      <button type="button" class="sm" id="btn-toggle-paste">${state.showPasteBox ? 'Ẩn ô dán' : 'Dán từ Excel / Bảng'}</button>
      <button type="button" class="sm" id="btn-load-demo">Nạp lại mẫu</button>
    </div>
    ${
      state.showPasteBox
        ? `<div class="paste-box">
            <textarea id="paste-area" placeholder="Copy vùng dữ liệu trong Excel (gồm cả tiêu đề nếu có) rồi dán vào đây..."></textarea>
            <div class="btn-row"><button type="button" class="sm primary" id="btn-apply-paste">Nạp dữ liệu vừa dán</button></div>
          </div>`
        : ''
    }
    <p class="hint">${escapeHtml(state.statusMsg)}</p>
    ${mappingHtml}
  `;

  const dz = document.getElementById('dropzone');
  const fi = document.getElementById('file-input');
  dz.addEventListener('click', () => fi.click());
  fi.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    handleFile(file);
  });
  dz.addEventListener('dragover', (e) => {
    e.preventDefault();
    dz.classList.add('dragover');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('dragover');
    handleFile(e.dataTransfer?.files?.[0]);
  });

  document.getElementById('btn-toggle-paste').addEventListener('click', () => {
    state.showPasteBox = !state.showPasteBox;
    renderImportConfig();
  });

  document.getElementById('btn-load-demo').addEventListener('click', () => {
    state.importSource = null;
    state.roster = DEMO_ROSTER.map((r) => ({ ...r }));
    state.filterGroup = '';
    state.statusMsg = 'Đã nạp lại danh sách mẫu (12 người).';
    renderImportConfig();
    renderRosterSection();
    renderPreview();
  });

  if (state.showPasteBox) {
    document.getElementById('btn-apply-paste').addEventListener('click', () => {
      const txt = document.getElementById('paste-area').value;
      const grid = parsePastedGrid(txt);
      if (grid.length === 0) {
        state.statusMsg = 'Chưa có dữ liệu hợp lệ trong ô dán.';
        renderImportConfig();
        return;
      }
      applyImportGrid({ sheetNames: ['Dữ liệu dán'], sheets: { 'Dữ liệu dán': grid } }, 'Dữ liệu dán');
      state.showPasteBox = false;
      renderImportConfig();
      renderRosterSection();
      renderPreview();
    });
  }

  if (imp) {
    document.getElementById('imp-sheet').addEventListener('change', (e) => {
      applyImportGrid({ sheetNames: imp.sheetNames, sheets: imp.sheets }, e.target.value);
      renderImportConfig();
      renderRosterSection();
      renderPreview();
    });
    document.getElementById('imp-header-row').addEventListener('change', (e) => {
      imp.headerRowIndex = Number(e.target.value);
      const grid = imp.sheets[imp.activeSheet] ?? [];
      if (imp.headerRowIndex >= 0) {
        imp.mapping = detectColumnMapping(grid[imp.headerRowIndex] ?? []);
      }
      reextractFromImport();
      renderImportConfig();
      renderRosterSection();
      renderPreview();
    });
    const bindMap = (id, key) => {
      document.getElementById(id).addEventListener('change', (e) => {
        imp.mapping[key] = Number(e.target.value);
        reextractFromImport();
        const hintEl = sec.querySelector('.hint');
        if (hintEl) hintEl.textContent = state.statusMsg;
        renderRosterSection();
        renderPreview();
      });
    };
    bindMap('map-name', 'nameCol');
    bindMap('map-squad', 'squadCol');
    bindMap('map-unit', 'unitCol');
    bindMap('map-role', 'roleCol');
  }
}

function renderRosterSection() {
  const sec = document.getElementById('sec-roster');
  const groups = [...new Set(state.roster.map((p) => p.squad || p.unit).filter(Boolean))];
  const selectedCount = state.roster.filter((p) => p.selected !== false).length;

  sec.innerHTML = `
    <div class="card-title">
      <span>3. Danh sách duyệt in (${selectedCount}/${state.roster.length})</span>
      <button type="button" class="sm" id="btn-add-row">+ Thêm người</button>
    </div>
    <div class="roster-controls">
      <input type="text" id="roster-search" placeholder="Tìm tên, tiểu đội..." value="${escapeHtml(state.searchQuery)}" />
      <select id="roster-group">
        <option value="">Tất cả nhóm</option>
        ${groups.map((g) => `<option value="${escapeHtml(g)}" ${state.filterGroup === g ? 'selected' : ''}>${escapeHtml(g)}</option>`).join('')}
      </select>
    </div>
    <div class="btn-row" style="margin-top:0;margin-bottom:8px;">
      <button type="button" class="sm" id="btn-sel-all">Chọn hết (đang lọc)</button>
      <button type="button" class="sm" id="btn-unsel-all">Bỏ chọn</button>
      <button type="button" class="sm" id="btn-clear-all">Xóa danh sách</button>
    </div>
    <div class="roster-table-wrap">
      <table class="roster-table">
        <thead>
          <tr>
            <th style="width:24px;"></th>
            <th>Họ và tên</th>
            <th style="width:36%;">Tiểu đội</th>
            <th style="width:24px;"></th>
          </tr>
        </thead>
        <tbody id="roster-tbody"></tbody>
      </table>
    </div>
  `;

  document.getElementById('roster-search').addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderRosterRows();
  });
  document.getElementById('roster-group').addEventListener('change', (e) => {
    state.filterGroup = e.target.value;
    renderRosterRows();
  });
  document.getElementById('btn-sel-all').addEventListener('click', () => {
    const visible = new Set(getFilteredRoster().map((p) => p.id));
    state.roster.forEach((p) => {
      if (visible.has(p.id)) p.selected = true;
    });
    renderRosterSection();
    renderPreview();
  });
  document.getElementById('btn-unsel-all').addEventListener('click', () => {
    const visible = new Set(getFilteredRoster().map((p) => p.id));
    state.roster.forEach((p) => {
      if (visible.has(p.id)) p.selected = false;
    });
    renderRosterSection();
    renderPreview();
  });
  document.getElementById('btn-clear-all').addEventListener('click', () => {
    state.roster = [];
    renderRosterSection();
    renderPreview();
  });
  document.getElementById('btn-add-row').addEventListener('click', () => {
    state.searchQuery = '';
    state.roster.push({
      id: `manual-${++manualSeq}-${Date.now()}`,
      name: 'NGUYỄN VĂN MỚI',
      squad: state.filterGroup || 'Tiểu đội 1',
      unit: '',
      role: '',
      selected: true,
    });
    renderRosterSection();
    renderPreview();
  });

  renderRosterRows();
}

function renderRosterRows() {
  const tbody = document.getElementById('roster-tbody');
  if (!tbody) return;
  const rows = getFilteredRoster();
  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:12px;">Không có dòng nào.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map(
      (p) => `
      <tr data-id="${escapeHtml(p.id)}">
        <td><input type="checkbox" class="row-chk" ${p.selected !== false ? 'checked' : ''} /></td>
        <td><input type="text" class="row-name" value="${escapeHtml(p.name)}" /></td>
        <td><input type="text" class="row-squad" value="${escapeHtml(p.squad)}" /></td>
        <td><button type="button" class="btn-del" title="Xóa">×</button></td>
      </tr>
    `,
    )
    .join('');

  tbody.querySelectorAll('tr').forEach((tr) => {
    const id = tr.dataset.id;
    const person = state.roster.find((r) => r.id === id);
    if (!person) return;

    tr.querySelector('.row-chk').addEventListener('change', (e) => {
      person.selected = e.target.checked;
      const countEl = document.querySelector('#sec-roster .card-title span');
      if (countEl) {
        const selectedCount = state.roster.filter((p) => p.selected !== false).length;
        countEl.textContent = `3. Danh sách duyệt in (${selectedCount}/${state.roster.length})`;
      }
      renderPreview();
    });
    tr.querySelector('.row-name').addEventListener('input', (e) => {
      person.name = e.target.value;
      renderPreview();
    });
    tr.querySelector('.row-squad').addEventListener('input', (e) => {
      person.squad = e.target.value;
      renderPreview();
    });
    tr.querySelector('.row-squad').addEventListener('change', () => {
      const groupSel = document.getElementById('roster-group');
      if (!groupSel) return;
      const groups = [...new Set(state.roster.map((p) => p.squad || p.unit).filter(Boolean))];
      groupSel.innerHTML = `<option value="">Tất cả nhóm</option>${groups.map((g) => `<option value="${escapeHtml(g)}" ${state.filterGroup === g ? 'selected' : ''}>${escapeHtml(g)}</option>`).join('')}`;
    });
    tr.querySelector('.btn-del').addEventListener('click', () => {
      state.roster = state.roster.filter((r) => r.id !== id);
      renderRosterSection();
      renderPreview();
    });
  });
}

function renderControls() {
  const s = currentSettings();
  const layout = resolveGridDimensions(s);
  const secLayout = document.getElementById('sec-layout');
  const secTypo = document.getElementById('sec-typo');

  const quickPresetsHtml =
    s.sizingMode === 'grid'
      ? `
      <div class="btn-row">
        <button type="button" class="sm ${s.cols === 3 && s.rows === 5 ? 'pill-active' : ''}" data-preset="3x5">3×5 (15/tờ)</button>
        <button type="button" class="sm ${s.cols === 3 && s.rows === 4 ? 'pill-active' : ''}" data-preset="3x4">3×4 (12/tờ)</button>
        <button type="button" class="sm ${s.cols === 2 && s.rows === 4 ? 'pill-active' : ''}" data-preset="2x4">2×4 (8/tờ)</button>
      </div>`
      : `
      <div class="btn-row">
        <button type="button" class="sm ${s.cellWidthMm === 50 && s.cellHeightMm === 30 ? 'pill-active' : ''}" data-preset="50x30">5×3 cm</button>
        <button type="button" class="sm ${s.cellWidthMm === 60 && s.cellHeightMm === 30 ? 'pill-active' : ''}" data-preset="60x30">6×3 cm</button>
        <button type="button" class="sm ${s.cellWidthMm === 50 && s.cellHeightMm === 25 ? 'pill-active' : ''}" data-preset="50x25">5×2.5 cm</button>
      </div>`;

  secLayout.innerHTML = `
    <div class="card-title">
      <span>4. Bố cục tờ A4</span>
      <button type="button" class="sm" id="btn-reset-mode">Mặc định</button>
    </div>

    ${
      state.mode === 'bed'
        ? `<div class="checks">
            <label class="check-item"><input type="checkbox" id="opt-squad" ${s.showSquad ? 'checked' : ''} /> Hiện Tiểu đội</label>
            <label class="check-item"><input type="checkbox" id="opt-role" ${s.showRole ? 'checked' : ''} /> Hiện Chức vụ</label>
            <label class="check-item"><input type="checkbox" id="opt-unit" ${s.showUnit ? 'checked' : ''} /> Hiện Đơn vị</label>
          </div>`
        : ''
    }

    <div class="grid-2" style="margin-top:6px;">
      <div class="field">
        <label>Cách chia kích thước</label>
        <select id="opt-sizing">
          <option value="grid" ${s.sizingMode === 'grid' ? 'selected' : ''}>Chia đều lưới (Cột × Hàng)</option>
          <option value="fixed" ${s.sizingMode === 'fixed' ? 'selected' : ''}>Kích thước cố định (mm)</option>
        </select>
      </div>
      <div class="field">
        <label>Hướng giấy A4</label>
        <select id="opt-orient">
          <option value="portrait" ${s.orientation === 'portrait' ? 'selected' : ''}>A4 Dọc</option>
          <option value="landscape" ${s.orientation === 'landscape' ? 'selected' : ''}>A4 Ngang</option>
        </select>
      </div>
    </div>

    ${quickPresetsHtml}

    ${
      s.sizingMode === 'grid'
        ? `<div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Số cột</label><input type="number" id="opt-cols" min="1" max="10" value="${s.cols}" /></div>
            <div class="field"><label>Số hàng</label><input type="number" id="opt-rows" min="1" max="15" value="${s.rows}" /></div>
          </div>`
        : `<div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Dài / Rộng tem (mm)</label><input type="number" id="opt-cellw" min="10" max="280" step="0.5" value="${s.cellWidthMm}" /></div>
            <div class="field"><label>Cao tem (mm)</label><input type="number" id="opt-cellh" min="10" max="280" step="0.5" value="${s.cellHeightMm}" /></div>
          </div>`
    }

    <div class="grid-3" style="margin-top:8px;">
      <div class="field"><label>Lề giấy (mm)</label><input type="number" id="opt-margin" min="0" max="30" value="${s.marginMm}" /></div>
      <div class="field"><label>Hở giữa tem (mm)</label><input type="number" id="opt-gap" min="0" max="20" value="${s.gapMm}" /></div>
      <div class="field"><label>Ô trống thêm</label><input type="number" id="opt-blanks" min="0" max="60" value="${s.blankCount}" /></div>
    </div>

    <div class="checks" style="margin-top:8px;">
      <label class="check-item"><input type="checkbox" id="opt-fill-last" ${s.fillLastPage ? 'checked' : ''} /> Bù khung trống đủ trang cuối</label>
      <label class="check-item"><input type="checkbox" id="opt-cut-guides" ${s.cutGuides ? 'checked' : ''} /> Hiện nét đứt cắt</label>
    </div>

    <div id="layout-feedback">
      ${
        !layout.fitsOnPage
          ? `<div class="warn-banner">Kích thước tem hoặc lề đang vượt quá khổ giấy A4. Hãy giảm kích thước hoặc lề giấy.</div>`
          : `<p class="hint">Mỗi tem: ~${layout.cellWidthMm.toFixed(1)} × ${layout.cellHeightMm.toFixed(1)} mm (${layout.cols}×${layout.rows} = ${layout.perPage} tem/tờ)</p>`
      }
    </div>
  `;

  secTypo.innerHTML = `
    <div class="card-title"><span>5. Kiểu chữ &amp; Viền khung</span></div>
    <div class="grid-2">
      <div class="field">
        <label>Font Tên</label>
        <select id="opt-name-font">
          <option value="condensed" ${s.nameFontFamily === 'condensed' ? 'selected' : ''}>Roboto Condensed (Đậm hẹp chuẩn)</option>
          <option value="sans" ${s.nameFontFamily === 'sans' ? 'selected' : ''}>Sans-serif (Segoe UI / Arial)</option>
          <option value="serif" ${s.nameFontFamily === 'serif' ? 'selected' : ''}>Times New Roman</option>
          <option value="vnhelvet" ${s.nameFontFamily === 'vnhelvet' ? 'selected' : ''}>.VnHelvetInsH (TCVN3 máy có cài)</option>
        </select>
      </div>
      <div class="field">
        <label>Cỡ chữ Tên (pt)</label>
        <input type="number" id="opt-name-size" min="8" max="42" step="0.5" value="${s.nameFontSizePt}" />
      </div>
    </div>
    ${
      state.mode === 'bed'
        ? `<div class="grid-2" style="margin-top:6px;">
            <div class="field">
              <label>Font Tiểu đội / Phụ</label>
              <select id="opt-sub-font">
                <option value="Calibri" ${s.subFontFamily === 'Calibri' ? 'selected' : ''}>Calibri (Mặc định)</option>
                <option value="Arial" ${s.subFontFamily === 'Arial' ? 'selected' : ''}>Arial</option>
                <option value="Times New Roman" ${s.subFontFamily === 'Times New Roman' ? 'selected' : ''}>Times New Roman</option>
              </select>
            </div>
            <div class="field">
              <label>Cỡ chữ Tiểu đội (pt)</label>
              <input type="number" id="opt-sub-size" min="7" max="28" step="0.5" value="${s.subFontSizePt}" />
            </div>
          </div>`
        : ''
    }
    <div class="grid-2" style="margin-top:6px;">
      <div class="field">
        <label>Kiểu khung viền</label>
        <select id="opt-border">
          <option value="double" ${s.borderStyle === 'double' ? 'selected' : ''}>Viền kép đậm-mảnh (Giống mẫu)</option>
          <option value="single" ${s.borderStyle === 'single' ? 'selected' : ''}>Viền đơn đen</option>
          <option value="none" ${s.borderStyle === 'none' ? 'selected' : ''}>Không viền</option>
        </select>
      </div>
      <div class="checks" style="align-items:center;margin-top:14px;">
        <label class="check-item"><input type="checkbox" id="opt-upper" ${s.uppercaseName ? 'checked' : ''} /> In hoa Tên</label>
        <label class="check-item"><input type="checkbox" id="opt-autofit" ${s.autoFitName ? 'checked' : ''} /> Tự co tên dài</label>
      </div>
    </div>
    ${
      s.nameFontFamily === 'vnhelvet'
        ? `${
            !isLocalFontAvailable('.VnHelvetInsH')
              ? `<div class="warn-banner">Máy này chưa có font <b>.VnHelvetInsH</b> nên bản xem trước/in có thể hiện ký tự lạ. Hãy cài font .VnHelvetInsH hoặc chuyển lại sang <b>Roboto Condensed</b>.</div>`
              : `<p class="hint">Đang bật chế độ TCVN3 cho font <b>.VnHelvetInsH</b>: chữ tự chuyển sang mã TCVN3 và in hoa để tránh lỗi dấu.</p>`
          }`
        : ''
    }
  `;

  // Wire layout listeners
  secLayout.querySelector('#btn-reset-mode').addEventListener('click', () => {
    state.settings[state.mode] = resetModeSettings(state.mode);
    renderControls();
    renderPreview();
  });

  if (state.mode === 'bed') {
    secLayout.querySelector('#opt-squad').addEventListener('change', (e) => updateSettings({ showSquad: e.target.checked }, false));
    secLayout.querySelector('#opt-role').addEventListener('change', (e) => updateSettings({ showRole: e.target.checked }, false));
    secLayout.querySelector('#opt-unit').addEventListener('change', (e) => updateSettings({ showUnit: e.target.checked }, false));
  }

  secLayout.querySelector('#opt-sizing').addEventListener('change', (e) => updateSettings({ sizingMode: e.target.value }));
  secLayout.querySelector('#opt-orient').addEventListener('change', (e) => updateSettings({ orientation: e.target.value }));

  secLayout.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.preset;
      if (p === '3x5') updateSettings({ sizingMode: 'grid', cols: 3, rows: 5 });
      else if (p === '3x4') updateSettings({ sizingMode: 'grid', cols: 3, rows: 4 });
      else if (p === '2x4') updateSettings({ sizingMode: 'grid', cols: 2, rows: 4 });
      else if (p === '50x30') updateSettings({ sizingMode: 'fixed', cellWidthMm: 50, cellHeightMm: 30 });
      else if (p === '60x30') updateSettings({ sizingMode: 'fixed', cellWidthMm: 60, cellHeightMm: 30 });
      else if (p === '50x25') updateSettings({ sizingMode: 'fixed', cellWidthMm: 50, cellHeightMm: 25 });
    });
  });

  const bindNum = (rootEl, selector, key, min = 0) => {
    const el = rootEl.querySelector(selector);
    if (!el) return;
    el.addEventListener('input', () => {
      if (el.value.trim() === '') return;
      const val = Number(el.value);
      if (Number.isFinite(val) && val >= min) updateSettings({ [key]: val }, false);
    });
    el.addEventListener('blur', () => {
      const val = Number(el.value);
      if (el.value.trim() === '' || !Number.isFinite(val) || val < min) {
        el.value = String(currentSettings()[key]);
      }
    });
  };
  bindNum(secLayout, '#opt-cols', 'cols', 1);
  bindNum(secLayout, '#opt-rows', 'rows', 1);
  bindNum(secLayout, '#opt-cellw', 'cellWidthMm', 1);
  bindNum(secLayout, '#opt-cellh', 'cellHeightMm', 1);
  bindNum(secLayout, '#opt-margin', 'marginMm', 0);
  bindNum(secLayout, '#opt-gap', 'gapMm', 0);
  bindNum(secLayout, '#opt-blanks', 'blankCount', 0);

  secLayout.querySelector('#opt-fill-last').addEventListener('change', (e) => updateSettings({ fillLastPage: e.target.checked }, false));
  secLayout.querySelector('#opt-cut-guides').addEventListener('change', (e) => updateSettings({ cutGuides: e.target.checked }, false));

  // Wire typo listeners
  secTypo.querySelector('#opt-name-font').addEventListener('change', (e) => updateSettings({ nameFontFamily: e.target.value }));
  bindNum(secTypo, '#opt-name-size', 'nameFontSizePt', 1);
  const subFontEl = secTypo.querySelector('#opt-sub-font');
  if (subFontEl) subFontEl.addEventListener('change', (e) => updateSettings({ subFontFamily: e.target.value }, false));
  bindNum(secTypo, '#opt-sub-size', 'subFontSizePt', 1);
  secTypo.querySelector('#opt-border').addEventListener('change', (e) => updateSettings({ borderStyle: e.target.value }, false));
  secTypo.querySelector('#opt-upper').addEventListener('change', (e) => updateSettings({ uppercaseName: e.target.checked }, false));
  secTypo.querySelector('#opt-autofit').addEventListener('change', (e) => updateSettings({ autoFitName: e.target.checked }, false));
}

function renderPreview() {
  const s = currentSettings();
  const layout = resolveGridDimensions(s);
  const pages = paginateTags(state.roster, s);
  const selectedCount = state.roster.filter((p) => p.selected !== false).length;

  const pageStyle = document.getElementById('print-page-style');
  if (pageStyle) {
    pageStyle.textContent = `@page { size: A4 ${s.orientation === 'landscape' ? 'landscape' : 'portrait'}; margin: 0; }`;
  }

  const summaryEl = document.getElementById('summary-pill');
  const modeLabel = state.mode === 'bed' ? 'Tem giường' : 'Tem kệ giáp 595';
  const blankTxt = s.blankCount > 0 ? ` + ${s.blankCount} ô trống` : '';
  summaryEl.textContent = `${modeLabel} • ${selectedCount} người${blankTxt} • ${layout.perPage} tem/tờ → ${pages.length} tờ A4`;

  // Update dimension hint/warning live without rebuilding numeric inputs.
  const feedbackEl = document.getElementById('layout-feedback');
  if (feedbackEl) {
    feedbackEl.innerHTML = !layout.fitsOnPage
      ? `<div class="warn-banner">Kích thước tem hoặc lề đang vượt quá khổ giấy A4. Hãy giảm kích thước hoặc lề giấy.</div>`
      : `<p class="hint">Mỗi tem: ~${layout.cellWidthMm.toFixed(1)} × ${layout.cellHeightMm.toFixed(1)} mm (${layout.cols}×${layout.rows} = ${layout.perPage} tem/tờ)</p>`;
  }

  const presetMatch = s.sizingMode === 'grid' ? `${s.cols}x${s.rows}` : `${s.cellWidthMm}x${s.cellHeightMm}`;
  document.querySelectorAll('#sec-layout [data-preset]').forEach((btn) => {
    btn.classList.toggle('pill-active', btn.dataset.preset === presetMatch);
  });

  const exportBtn = document.getElementById('btn-export-docx');
  if (exportBtn) exportBtn.disabled = pages.length === 0;

  const stage = document.getElementById('preview-stage');
  if (pages.length === 0) {
    stage.innerHTML = `<div class="empty-state"><h3>Chưa có người nào được chọn</h3><p>Hãy nạp file Excel, dán danh sách hoặc tích chọn người ở cột bên trái để xem trước bản in A4.</p></div>`;
    return;
  }

  const nameFontCss = NAME_FONTS[s.nameFontFamily] ?? NAME_FONTS.condensed;
  const subFontCss = SUB_FONTS[s.subFontFamily] ?? SUB_FONTS.Calibri;
  const isTcvn3 = s.nameFontFamily === 'vnhelvet';
  const borderClass = `border-${s.borderStyle || 'double'}`;

  stage.innerHTML = pages
    .map((cells) => {
      const cellsHtml = cells
        .map((cell) => {
          if (cell.kind === 'blank') {
            return `<div class="tag-cell ${s.cutGuides ? 'cut-guides' : ''}"><div class="tag-box ${borderClass}"><div class="tag-inner"></div></div></div>`;
          }
          const p = cell.person;
          // .VnHelvetInsH is all-caps; forcing uppercase avoids U+00AD (lowercase 'ư') disappearing in HTML.
          const rawName = s.uppercaseName || isTcvn3 ? p.name.toUpperCase() : p.name;
          const displayName = isTcvn3 ? toTcvn3(rawName) : rawName;

          let subHtml = '';
          let extraHtml = '';
          if (state.mode === 'bed') {
            if (s.showSquad && p.squad) {
              subHtml = `<div class="tag-sub" style="font-family:${subFontCss};font-size:${s.subFontSizePt}pt;">${escapeHtml(p.squad)}</div>`;
            }
            const extras = [];
            if (s.showRole && p.role) extras.push(p.role);
            if (s.showUnit && p.unit) extras.push(p.unit);
            if (extras.length > 0) {
              extraHtml = `<div class="tag-extra" style="font-family:${subFontCss};font-size:${s.extraFontSizePt}pt;">${escapeHtml(extras.join(' • '))}</div>`;
            }
          }

          return `
            <div class="tag-cell ${s.cutGuides ? 'cut-guides' : ''}">
              <div class="tag-box ${borderClass}">
                <div class="tag-inner">
                  <div class="tag-name" style="font-family:${nameFontCss};font-size:${s.nameFontSizePt}pt;">${escapeHtml(displayName)}</div>
                  ${subHtml}
                  ${extraHtml}
                </div>
              </div>
            </div>
          `;
        })
        .join('');

      const safeMarginMm = Math.max(0, Number(s.marginMm) || 0);
      const safeGapMm = Math.max(0, Number(s.gapMm) || 0);
      return `
        <div class="a4-page-wrap" style="width:${layout.pageWidthMm * state.zoom}mm;height:${layout.pageHeightMm * state.zoom}mm;">
          <div class="a4-page" style="width:${layout.pageWidthMm}mm;height:${layout.pageHeightMm}mm;padding:${safeMarginMm}mm;transform:scale(${state.zoom});transform-origin:top left;">
            <div class="tag-grid" style="grid-template-columns:repeat(${layout.cols}, ${layout.cellWidthMm}mm);grid-auto-rows:${layout.cellHeightMm}mm;gap:${safeGapMm}mm;">
              ${cellsHtml}
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  // Auto-fit text inside each rendered cell after layout
  stage.querySelectorAll('.tag-inner').forEach((innerEl) => {
    fitTagText(innerEl, {
      autoFitName: s.autoFitName,
      nameFontSizePt: s.nameFontSizePt,
      subFontSizePt: s.subFontSizePt,
      extraFontSizePt: s.extraFontSizePt,
    });
  });
}

function init() {
  buildShell();
  renderModeTabs();
  renderImportConfig();
  renderRosterSection();
  renderControls();
  renderPreview();
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      renderPreview();
    });
  }
}

init();
