/** Fit tag text inside a fixed box without wrapping the name or overflowing vertically. */
export function fitTagText(innerEl, options) {
  if (!innerEl) return;
  const nameEl = innerEl.querySelector('.tag-name');
  const subEl = innerEl.querySelector('.tag-sub');
  const extraEl = innerEl.querySelector('.tag-extra');

  let namePt = Number(options?.nameFontSizePt) || 18;
  let subPt = Number(options?.subFontSizePt) || 14;
  let extraPt = Number(options?.extraFontSizePt) || 11;

  if (nameEl) nameEl.style.fontSize = `${namePt}pt`;
  if (subEl) subEl.style.fontSize = `${subPt}pt`;
  if (extraEl) extraEl.style.fontSize = `${extraPt}pt`;

  if (options?.autoFitName !== false && nameEl && nameEl.clientWidth > 0) {
    while (nameEl.scrollWidth > nameEl.clientWidth && namePt > 8) {
      namePt = Math.max(8, namePt - 0.5);
      nameEl.style.fontSize = `${namePt}pt`;
    }
  }

  if (innerEl.clientHeight > 0) {
    while (innerEl.scrollHeight > innerEl.clientHeight && ((subEl && subPt > 7) || (extraEl && extraPt > 7))) {
      if (subEl && subPt > 7) {
        subPt = Math.max(7, subPt - 0.5);
        subEl.style.fontSize = `${subPt}pt`;
      }
      if (extraEl && extraPt > 7) {
        extraPt = Math.max(7, extraPt - 0.5);
        extraEl.style.fontSize = `${extraPt}pt`;
      }
    }
    while (innerEl.scrollHeight > innerEl.clientHeight && nameEl && namePt > 8) {
      namePt = Math.max(8, namePt - 0.5);
      nameEl.style.fontSize = `${namePt}pt`;
    }
  }
}
