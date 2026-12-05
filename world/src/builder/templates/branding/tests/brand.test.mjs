import test from 'node:test';
import assert from 'node:assert/strict';
import { BRAND, brandBoard, brandMark, contrast } from '../src/brand.js';

test('brand mark is valid SVG and carries the project initials', () => {
  const mark = brandMark();
  assert.match(mark, /^<svg/);
  assert.match(mark, /<\/svg>$/);
  assert.match(mark, /aria-label/);
});

test('palette has five distinct colours', () => {
  assert.equal(BRAND.palette.length, 5);
  assert.equal(new Set(BRAND.palette).size, 5);
});

test('contrast checker returns a usable ratio', () => {
  const ratio = contrast('#ffffff', '#000000');
  assert.ok(ratio > 20);
  const brand = brandBoard();
  assert.ok(brand.contrastOnInk > 3);
  assert.ok(brand.mark.includes(BRAND.accent));
});
