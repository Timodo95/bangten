import { resolveGridDimensions, paginateTags } from './layoutEngine.js';
import { toTcvn3 } from './tcvn3.js';

const WORD_NAME_FONTS = {
  condensed: 'Roboto Condensed',
  sans: 'Arial',
  serif: 'Times New Roman',
  vnhelvet: '.VnHelvetInsH',
};

const WORD_SUB_FONTS = {
  Calibri: 'Calibri',
  Arial: 'Arial',
  'Times New Roman': 'Times New Roman',
};

function mmToTwips(mm) {
  return Math.round((mm * 1440) / 25.4);
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// IEEE 802.3 CRC-32 lookup table for uncompressed ZIP entries.
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Package UTF-8 string entries into an uncompressed (STORED) ZIP Uint8Array. */
function buildStoredZip(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const { name, content } of entries) {
    const nameBytes = encoder.encode(name);
    const dataBytes = typeof content === 'string' ? encoder.encode(content) : content;
    const sum = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, sum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, sum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);

    localParts.push(local, dataBytes);
    cdParts.push(cd);
    offset += local.length + dataBytes.length;
  }

  const cdSize = cdParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + cdSize + eocd.length);
  let cursor = 0;
  for (const part of localParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  for (const part of cdParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  out.set(eocd, cursor);
  return out;
}

function borderXml(settings) {
  const style = settings?.borderStyle || 'double';
  if (style === 'none') {
    if (settings?.cutGuides) {
      const b = 'w:val="dashed" w:sz="4" w:space="0" w:color="9AA3AB"';
      return `<w:tcBorders><w:top ${b}/><w:left ${b}/><w:bottom ${b}/><w:right ${b}/></w:tcBorders>`;
    }
    return '<w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>';
  }
  const attr =
    style === 'single'
      ? 'w:val="single" w:sz="12" w:space="0" w:color="000000"'
      : 'w:val="double" w:sz="8" w:space="0" w:color="000000"';
  return `<w:tcBorders><w:top ${attr}/><w:left ${attr}/><w:bottom ${attr}/><w:right ${attr}/></w:tcBorders>`;
}

const NO_BORDERS =
  '<w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>';
const ZERO_CELL_MARGINS =
  '<w:tcMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar>';

function paragraphXml(text, font, sizePt, bold = false, color = '000000', spaceAfterTwips = 0) {
  const halfPts = Math.max(2, Math.round(sizePt * 2));
  const f = escapeXml(font);
  return (
    `<w:p><w:pPr><w:jc w:val="center"/>` +
    `<w:spacing w:before="0" w:after="${spaceAfterTwips}" w:line="240" w:lineRule="auto"/></w:pPr>` +
    `<w:r><w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/>` +
    `${bold ? '<w:b/><w:bCs/>' : ''}<w:color w:val="${color}"/>` +
    `<w:sz w:val="${halfPts}"/><w:szCs w:val="${halfPts}"/></w:rPr>` +
    `<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`
  );
}

function emptyCellXml(widthTwips) {
  return (
    `<w:tc><w:tcPr><w:tcW w:w="${widthTwips}" w:type="dxa"/>${NO_BORDERS}${ZERO_CELL_MARGINS}</w:tcPr>` +
    `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>` +
    `<w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p></w:tc>`
  );
}

function tagCellXml(cell, widthTwips, mode, settings, fitted, bordersXml) {
  const padLR = mmToTwips(2.2);
  const padTB = mmToTwips(1.2);
  const tcMar = `<w:tcMar><w:top w:w="${padTB}" w:type="dxa"/><w:left w:w="${padLR}" w:type="dxa"/><w:bottom w:w="${padTB}" w:type="dxa"/><w:right w:w="${padLR}" w:type="dxa"/></w:tcMar>`;

  let contentXml = '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>';
  if (cell && cell.kind === 'person') {
    const p = cell.person;
    const isTcvn3 = settings.nameFontFamily === 'vnhelvet';
    const nameFont = WORD_NAME_FONTS[settings.nameFontFamily] ?? WORD_NAME_FONTS.condensed;
    const subFont = WORD_SUB_FONTS[settings.subFontFamily] ?? WORD_SUB_FONTS.Calibri;
    const rawName = settings.uppercaseName || isTcvn3 ? p.name.toUpperCase() : p.name;
    const displayName = isTcvn3 ? toTcvn3(rawName) : rawName;

    const namePt = fitted?.namePt ?? (Number(settings.nameFontSizePt) || 18);
    const subPt = fitted?.subPt ?? (Number(settings.subFontSizePt) || 14);
    const extraPt = fitted?.extraPt ?? (Number(settings.extraFontSizePt) || 11);

    const paras = [];
    const hasBedSub = mode === 'bed' && settings.showSquad && p.squad;
    const extras = [];
    if (mode === 'bed') {
      if (settings.showRole && p.role) extras.push(p.role);
      if (settings.showUnit && p.unit) extras.push(p.unit);
    }

    paras.push(paragraphXml(displayName, nameFont, namePt, true, '000000', hasBedSub || extras.length ? 30 : 0));
    if (hasBedSub) {
      paras.push(paragraphXml(p.squad, subFont, subPt, false, '000000', extras.length ? 20 : 0));
    }
    if (extras.length > 0) {
      paras.push(paragraphXml(extras.join(' • '), subFont, extraPt, false, '111111', 0));
    }
    contentXml = paras.join('');
  }

  return (
    `<w:tc><w:tcPr><w:tcW w:w="${widthTwips}" w:type="dxa"/>` +
    `${bordersXml}${tcMar}<w:vAlign w:val="center"/></w:tcPr>${contentXml}</w:tc>`
  );
}

function buildPageTableXml(pageCells, layout, mode, settings, fittedByIndex, pageStartIndex, maxTableHeightTwips) {
  const cellW = mmToTwips(layout.cellWidthMm);
  const gapTwips = mmToTwips(Math.max(0, Number(settings.gapMm) || 0));
  const totalGapH = Math.max(0, layout.rows - 1) * gapTwips;
  let cellH = mmToTwips(layout.cellHeightMm);
  if (layout.rows * cellH + totalGapH + 20 > maxTableHeightTwips) {
    cellH = Math.max(200, Math.floor((maxTableHeightTwips - 20 - totalGapH) / layout.rows));
  }
  const hasGap = gapTwips > 0;
  const borders = borderXml(settings);

  const colWidths = [];
  for (let c = 0; c < layout.cols; c++) {
    colWidths.push(cellW);
    if (hasGap && c < layout.cols - 1) colWidths.push(gapTwips);
  }
  const totalWidth = colWidths.reduce((s, w) => s + w, 0);
  const tblGrid = `<w:tblGrid>${colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
  const tblPr =
    `<w:tblPr><w:tblW w:w="${totalWidth}" w:type="dxa"/><w:jc w:val="center"/>` +
    `<w:tblLayout w:type="fixed"/>${NO_BORDERS}</w:tblPr>`;

  const rowCount = Math.ceil(pageCells.length / layout.cols);
  const rowsXml = [];

  for (let r = 0; r < rowCount; r++) {
    const tcs = [];
    for (let c = 0; c < layout.cols; c++) {
      const idx = r * layout.cols + c;
      const cell = idx < pageCells.length ? pageCells[idx] : null;
      if (cell) {
        tcs.push(tagCellXml(cell, cellW, mode, settings, fittedByIndex?.[pageStartIndex + idx], borders));
      } else {
        tcs.push(emptyCellXml(cellW));
      }
      if (hasGap && c < layout.cols - 1) {
        tcs.push(emptyCellXml(gapTwips));
      }
    }
    rowsXml.push(`<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${cellH}" w:hRule="exact"/></w:trPr>${tcs.join('')}</w:tr>`);

    if (hasGap && r < rowCount - 1) {
      const spacerTcs = colWidths.map((w) => emptyCellXml(w)).join('');
      rowsXml.push(`<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${gapTwips}" w:hRule="exact"/></w:trPr>${spacerTcs}</w:tr>`);
    }
  }

  return `<w:tbl>${tblPr}${tblGrid}${rowsXml.join('')}</w:tbl>`;
}

/** Generate a standalone .docx Uint8Array matching the A4 tag layout and styling. */
export function buildRosterDocx(people, settings, options = {}) {
  const mode = options.mode === 'rack595' ? 'rack595' : 'bed';
  const layout = resolveGridDimensions(settings);
  const pages = paginateTags(people, settings);
  const fittedByIndex = options.fittedByIndex ?? null;

  const pageW = mmToTwips(layout.pageWidthMm);
  const pageH = mmToTwips(layout.pageHeightMm);
  const margin = mmToTwips(Math.max(0, Number(settings?.marginMm) || 0));
  // Reserve 40 twips at bottom margin so the trailing empty paragraph after a full table does not spill onto a blank page.
  const bottomMargin = Math.max(0, margin - 40);
  const orientAttr = settings?.orientation === 'landscape' ? ' w:orient="landscape"' : '';

  const printableH = Math.max(400, pageH - margin - bottomMargin);

  const bodyParts = [];
  let flatIdx = 0;
  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const pageCells = pages[pIdx];
    bodyParts.push(buildPageTableXml(pageCells, layout, mode, settings, fittedByIndex, flatIdx, printableH));
    flatIdx += pageCells.length;
    if (pIdx < pages.length - 1) {
      bodyParts.push(
        `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>`,
      );
    } else {
      bodyParts.push(
        `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>`,
      );
    }
  }

  if (pages.length === 0) {
    bodyParts.push('<w:p/>');
  }

  const sectPr =
    `<w:sectPr><w:pgSz w:w="${pageW}" w:h="${pageH}"${orientAttr}/>` +
    `<w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${bottomMargin}" w:left="${margin}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;

  const documentXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:body>${bodyParts.join('')}${sectPr}</w:body></w:document>`;

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `</Types>`;

  const relsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `</Relationships>`;

  return buildStoredZip([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: relsXml },
    { name: 'word/document.xml', content: documentXml },
  ]);
}
