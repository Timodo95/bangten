import test from 'node:test';
import assert from 'node:assert/strict';
import { toTcvn3 } from '../src/core/tcvn3.js';

test('converts uppercase and lowercase Vietnamese NFC strings to TCVN3', () => {
  assert.equal(toTcvn3('NGUYỄN ANH VŨ'), 'NGUYÔN ANH Vò');
  assert.equal(toTcvn3('ĐẶNG'), '§ÆNG');
  assert.equal(toTcvn3('Tiểu đội 1'), 'TiÓu ®éi 1');
});

test('normalizes NFD decomposed Vietnamese input before TCVN3 mapping', () => {
  const nfd = 'NGUYỄN ANH VŨ'.normalize('NFD');
  assert.equal(toTcvn3(nfd), toTcvn3('NGUYỄN ANH VŨ'));
});

test('handles empty, nullish, and ASCII strings safely', () => {
  assert.equal(toTcvn3(''), '');
  assert.equal(toTcvn3(null), '');
  assert.equal(toTcvn3('ABC 123'), 'ABC 123');
});
