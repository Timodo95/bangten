// Standard TCVN3 (ABC) mapping used by legacy .Vn*H fonts such as .VnHelvetInsH.
const PAIRS = [
  ['Ă', 0xA1], ['Â', 0xA2], ['Ê', 0xA3], ['Ô', 0xA4], ['Ơ', 0xA5], ['Ư', 0xA6], ['Đ', 0xA7],
  ['ă', 0xA8], ['â', 0xA9], ['ê', 0xAA], ['ô', 0xAB], ['ơ', 0xAC], ['ư', 0xAD], ['đ', 0xAE],
  ['àÀ', 0xB5], ['ảẢ', 0xB6], ['ãÃ', 0xB7], ['áÁ', 0xB8], ['ạẠ', 0xB9],
  ['ằẰ', 0xBB], ['ẳẲ', 0xBC], ['ẵẴ', 0xBD], ['ắẮ', 0xBE], ['ặẶ', 0xC6],
  ['ầẦ', 0xC7], ['ẩẨ', 0xC8], ['ẫẪ', 0xC9], ['ấẤ', 0xCA], ['ậẬ', 0xCB],
  ['èÈ', 0xCC], ['ẻẺ', 0xCE], ['ẽẼ', 0xCF], ['éÉ', 0xD0], ['ẹẸ', 0xD1],
  ['ềỀ', 0xD2], ['ểỂ', 0xD3], ['ễỄ', 0xD4], ['ếẾ', 0xD5], ['ệỆ', 0xD6],
  ['ìÌ', 0xD7], ['ỉỈ', 0xD8], ['ĩĨ', 0xDC], ['íÍ', 0xDD], ['ịỊ', 0xDE],
  ['òÒ', 0xDF], ['ỏỎ', 0xE1], ['õÕ', 0xE2], ['óÓ', 0xE3], ['ọỌ', 0xE4],
  ['ồỒ', 0xE5], ['ổỔ', 0xE6], ['ỗỖ', 0xE7], ['ốỐ', 0xE8], ['ộỘ', 0xE9],
  ['ờỜ', 0xEA], ['ởỞ', 0xEB], ['ỡỠ', 0xEC], ['ớỚ', 0xED], ['ợỢ', 0xEE],
  ['ùÙ', 0xEF], ['ủỦ', 0xF1], ['ũŨ', 0xF2], ['úÚ', 0xF3], ['ụỤ', 0xF4],
  ['ừỪ', 0xF5], ['ửỬ', 0xF6], ['ữỮ', 0xF7], ['ứỨ', 0xF8], ['ựỰ', 0xF9],
  ['ỳỲ', 0xFA], ['ỷỶ', 0xFB], ['ỹỸ', 0xFC], ['ýÝ', 0xFD], ['ỵỴ', 0xFE],
];

const UNICODE_TO_TCVN3 = new Map();
for (const [chars, code] of PAIRS) {
  const mapped = String.fromCharCode(code);
  for (const ch of chars) UNICODE_TO_TCVN3.set(ch, mapped);
}

/** Convert Unicode Vietnamese text (NFC or NFD) into TCVN3 encoding. */
export function toTcvn3(text) {
  if (!text) return '';
  const nfc = String(text).normalize('NFC');
  let out = '';
  for (const ch of nfc) {
    out += UNICODE_TO_TCVN3.get(ch) ?? ch;
  }
  return out;
}
