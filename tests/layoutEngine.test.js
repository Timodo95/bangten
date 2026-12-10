import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveGridDimensions, paginateTags } from '../src/core/layoutEngine.js';

test('computes grid mode dimensions for 3x5 portrait A4', () => {
  const layout = resolveGridDimensions({
    sizingMode: 'grid',
    orientation: 'portrait',
    marginMm: 10,
    gapMm: 4,
    cols: 3,
    rows: 5,
  });
  assert.equal(layout.pageWidthMm, 210);
  assert.equal(layout.pageHeightMm, 297);
  assert.equal(layout.cols, 3);
  assert.equal(layout.rows, 5);
  assert.equal(layout.perPage, 15);
  assert.equal(layout.fitsOnPage, true);
  assert.ok(Math.abs(layout.cellWidthMm - 182 / 3) < 0.01);
  assert.ok(Math.abs(layout.cellHeightMm - 52.2) < 0.01);
});

test('auto-packs fixed 50x30mm and 60x30mm tags onto A4', () => {
  const layout50 = resolveGridDimensions({
    sizingMode: 'fixed',
    orientation: 'portrait',
    marginMm: 8,
    gapMm: 3,
    cellWidthMm: 50,
    cellHeightMm: 30,
  });
  assert.equal(layout50.cols, 3);
  assert.equal(layout50.rows, 8);
  assert.equal(layout50.perPage, 24);
  assert.equal(layout50.cellWidthMm, 50);
  assert.equal(layout50.cellHeightMm, 30);
  assert.equal(layout50.fitsOnPage, true);

  const layout60Tight = resolveGridDimensions({
    sizingMode: 'fixed',
    orientation: 'portrait',
    marginMm: 5,
    gapMm: 2,
    cellWidthMm: 60,
    cellHeightMm: 30,
  });
  assert.equal(layout60Tight.cols, 3);
  assert.equal(layout60Tight.rows, 9);
  assert.equal(layout60Tight.perPage, 27);
  assert.equal(layout60Tight.fitsOnPage, true);
});

test('flags fitsOnPage=false safely for oversized or non-positive fixed dimensions', () => {
  const tooWide = resolveGridDimensions({
    sizingMode: 'fixed',
    orientation: 'portrait',
    marginMm: 10,
    gapMm: 2,
    cellWidthMm: 250,
    cellHeightMm: 30,
  });
  assert.equal(tooWide.fitsOnPage, false);
  assert.equal(tooWide.cols, 1);
  assert.equal(tooWide.rows, 1);
  assert.equal(tooWide.perPage, 1);

  const zeroDim = resolveGridDimensions({
    sizingMode: 'fixed',
    orientation: 'portrait',
    marginMm: 10,
    gapMm: 2,
    cellWidthMm: 0,
    cellHeightMm: 30,
  });
  assert.equal(zeroDim.fitsOnPage, false);
  assert.equal(zeroDim.perPage, 1);

  const hugeMarginGrid = resolveGridDimensions({
    sizingMode: 'grid',
    orientation: 'portrait',
    marginMm: 120,
    gapMm: 4,
    cols: 3,
    rows: 5,
  });
  assert.equal(hugeMarginGrid.fitsOnPage, false);
  assert.ok(hugeMarginGrid.cellWidthMm >= 1);
  assert.ok(hugeMarginGrid.cellHeightMm >= 1);
});

test('paginates 47 selected people into 4 A4 pages (15+15+15+2)', () => {
  const people = Array.from({ length: 48 }, (_, i) => ({
    id: `p-${i + 1}`,
    name: `NGƯỜI ${i + 1}`,
    squad: 'Tiểu đội 1',
    unit: '',
    role: '',
    selected: i < 47, // 48th person deselected
  }));
  const pages = paginateTags(people, {
    sizingMode: 'grid',
    orientation: 'portrait',
    marginMm: 10,
    gapMm: 4,
    cols: 3,
    rows: 5,
    blankCount: 0,
    fillLastPage: false,
  });
  assert.equal(pages.length, 4);
  assert.deepEqual(pages.map((p) => p.length), [15, 15, 15, 2]);
  assert.equal(pages[0][0].kind, 'person');
  assert.equal(pages[3][1].person.name, 'NGƯỜI 47');
});

test('supports blankCount and fillLastPage padding', () => {
  const people = Array.from({ length: 47 }, (_, i) => ({
    id: `p-${i + 1}`,
    name: `NGƯỜI ${i + 1}`,
    squad: 'Tiểu đội 1',
    selected: true,
  }));
  const filled = paginateTags(people, {
    sizingMode: 'grid',
    orientation: 'portrait',
    marginMm: 10,
    gapMm: 4,
    cols: 3,
    rows: 5,
    blankCount: 0,
    fillLastPage: true,
  });
  assert.equal(filled.length, 4);
  assert.equal(filled[3].length, 15);
  assert.equal(filled[3][2].kind, 'blank');

  const extra = paginateTags(people, {
    sizingMode: 'grid',
    orientation: 'portrait',
    marginMm: 10,
    gapMm: 4,
    cols: 3,
    rows: 5,
    blankCount: 4,
    fillLastPage: false,
  });
  assert.equal(extra.length, 4);
  assert.equal(extra[3].length, 6);
  assert.deepEqual(
    extra[3].map((c) => c.kind),
    ['person', 'person', 'blank', 'blank', 'blank', 'blank'],
  );
});
