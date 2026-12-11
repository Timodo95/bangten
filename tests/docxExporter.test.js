import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRosterDocx } from '../src/core/docxExporter.js';
import { DEFAULT_SETTINGS } from '../src/core/presets.js';

/** Minimal STORED ZIP reader to verify generated .docx archive entries and contents. */
function readStoredZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const entries = new Map();
  let offset = 0;

  while (offset + 4 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const method = view.getUint16(offset + 8, true);
    const size = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    assert.equal(method, 0);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));
    const text = decoder.decode(bytes.subarray(dataStart, dataStart + size));
    entries.set(name, text);
    offset = dataStart + size;
  }

  return entries;
}

test('builds a valid stored ZIP .docx with required OOXML parts', () => {
  const people = [
    { id: '1', name: 'NGUYỄN ANH VŨ', squad: 'Tiểu đội 1', unit: 'Trung đội 1', role: 'Chiến sĩ', selected: true },
    { id: '2', name: 'TRẦN & LÊ <TEST>', squad: 'Tiểu đội 2', unit: '', role: '', selected: true },
  ];
  const docx = buildRosterDocx(people, DEFAULT_SETTINGS.bed, { mode: 'bed' });
  assert.ok(docx instanceof Uint8Array);
  assert.equal(docx[0], 0x50);
  assert.equal(docx[1], 0x4b);

  const entries = readStoredZip(docx);
  assert.ok(entries.has('[Content_Types].xml'));
  assert.ok(entries.has('_rels/.rels'));
  assert.ok(entries.has('word/document.xml'));

  const docXml = entries.get('word/document.xml');
  assert.ok(docXml.includes('NGUYỄN ANH VŨ'));
  assert.ok(docXml.includes('Tiểu đội 1'));
  assert.ok(docXml.includes('TRẦN &amp; LÊ &lt;TEST&gt;'));
  assert.ok(docXml.includes('<w:jc w:val="center"/>'));
  assert.ok(docXml.includes('w:val="double"'));
});

test('supports rack595 name-only mode, landscape A4, cutGuides, and TCVN3', () => {
  const people = Array.from({ length: 30 }, (_, i) => ({
    id: `p-${i + 1}`,
    name: 'NGUYỄN ANH VŨ',
    squad: 'Tiểu đội 1',
    selected: true,
  }));
  const settings = {
    ...DEFAULT_SETTINGS.rack595,
    orientation: 'landscape',
    borderStyle: 'none',
    cutGuides: true,
    nameFontFamily: 'vnhelvet',
  };
  const docx = buildRosterDocx(people, settings, { mode: 'rack595' });
  const docXml = readStoredZip(docx).get('word/document.xml');

  // 30 people on landscape A4 50x30 with margin=8, gap=3 (5x5 = 25/page) -> 2 pages, 1 page break
  assert.ok(docXml.includes('w:orient="landscape"'));
  assert.ok(docXml.includes('w:val="dashed"'));
  assert.ok(docXml.includes('NGUYÔN ANH Vò'));
  assert.ok(!docXml.includes('Tiểu đội 1'));
  assert.equal((docXml.match(/w:br w:type="page"/g) || []).length, 1);
});

test('emits exact page breaks between multi-page tables', () => {
  const people = Array.from({ length: 25 }, (_, i) => ({
    id: `p-${i + 1}`,
    name: `NGƯỜI ${i + 1}`,
    squad: 'Tiểu đội 1',
    selected: true,
  }));
  const docx = buildRosterDocx(people, DEFAULT_SETTINGS.bed, { mode: 'bed' });
  const docXml = readStoredZip(docx).get('word/document.xml');

  // 25 people at 24/page -> 2 pages -> 1 page break
  assert.equal((docXml.match(/w:br w:type="page"/g) || []).length, 1);
});
