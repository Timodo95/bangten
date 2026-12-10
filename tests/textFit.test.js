import test from 'node:test';
import assert from 'node:assert/strict';
import { fitTagText } from '../src/ui/textFit.js';

function makeMockBox({ nameWidth, maxNameWidth, heightForSize }) {
  const nameEl = {
    style: { fontSize: '' },
    clientWidth: maxNameWidth,
    get scrollWidth() {
      const pt = parseFloat(this.style.fontSize) || 18;
      return nameWidth(pt);
    },
  };
  const subEl = { style: { fontSize: '' } };
  const extraEl = { style: { fontSize: '' } };
  const innerEl = {
    clientHeight: 100,
    get scrollHeight() {
      const namePt = parseFloat(nameEl.style.fontSize) || 18;
      const subPt = parseFloat(subEl.style.fontSize) || 14;
      return heightForSize(namePt, subPt);
    },
    querySelector(sel) {
      if (sel === '.tag-name') return nameEl;
      if (sel === '.tag-sub') return subEl;
      if (sel === '.tag-extra') return extraEl;
      return null;
    },
  };
  return { innerEl, nameEl, subEl, extraEl };
}

test('shrinks name font size until scrollWidth fits clientWidth', () => {
  const { innerEl, nameEl } = makeMockBox({
    maxNameWidth: 160,
    nameWidth: (pt) => pt * 11, // 18*11=198 > 160; fits at 14.5pt (159.5 <= 160)
    heightForSize: () => 60,
  });

  fitTagText(innerEl, {
    autoFitName: true,
    nameFontSizePt: 18,
    subFontSizePt: 14,
    extraFontSizePt: 11,
  });

  assert.equal(nameEl.style.fontSize, '14.5pt');
});

test('shrinks secondary lines when vertical height overflows', () => {
  const { innerEl, subEl } = makeMockBox({
    maxNameWidth: 200,
    nameWidth: () => 120,
    heightForSize: (namePt, subPt) => namePt * 2 + subPt * 5, // 36 + 70 = 106 > 100; at subPt=12.5 -> 36+62.5=98.5
  });

  fitTagText(innerEl, {
    autoFitName: true,
    nameFontSizePt: 18,
    subFontSizePt: 14,
    extraFontSizePt: 11,
  });

  assert.equal(subEl.style.fontSize, '12.5pt');
});

test('handles vertical overflow cleanly when subEl and extraEl are null (rack595 mode)', () => {
  const nameEl = {
    style: { fontSize: '' },
    clientWidth: 160,
    scrollWidth: 100,
  };
  const innerEl = {
    clientHeight: 40,
    get scrollHeight() {
      const pt = parseFloat(nameEl.style.fontSize) || 28;
      return pt * 2.5; // 28*2.5=70 > 40; shrinks to 16pt -> 40 <= 40
    },
    querySelector(sel) {
      return sel === '.tag-name' ? nameEl : null;
    },
  };

  fitTagText(innerEl, {
    autoFitName: true,
    nameFontSizePt: 28,
    subFontSizePt: 14,
    extraFontSizePt: 11,
  });

  assert.equal(nameEl.style.fontSize, '16pt');
});
