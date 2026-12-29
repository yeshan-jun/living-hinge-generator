import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHingeWidth,
  validateSettings,
  generatePattern,
  generateSwatchVariants,
} from '../js/geometry.mjs';

test('calculateHingeWidth uses centerline arc length', () => {
  const width = calculateHingeWidth({ insideRadius: 20, thickness: 3, angleDeg: 90 });
  assert.ok(Math.abs(width - 33.7721) < 0.001);
});

test('validateSettings rejects a bridge that is not larger than kerf', () => {
  const errors = validateSettings({
    width: 40,
    height: 100,
    cutLength: 15,
    bridge: 0.1,
    spacing: 4,
    kerf: 0.15,
  });
  assert.ok(errors.some((message) => message.includes('Bridge')));
});

test('generatePattern keeps straight pattern geometry inside the requested area', () => {
  const result = generatePattern({
    pattern: 'straight',
    width: 40,
    height: 80,
    cutLength: 14,
    bridge: 3,
    spacing: 4,
    kerf: 0.15,
    margin: 2,
  });
  assert.equal(result.width, 40);
  assert.equal(result.height, 80);
  assert.ok(result.paths.length > 5);
  for (const path of result.paths) {
    for (const point of path.points) {
      assert.ok(point.x >= 0 && point.x <= 40);
      assert.ok(point.y >= 0 && point.y <= 80);
    }
  }
});

test('generatePattern supports all advertised pattern styles', () => {
  for (const pattern of ['straight', 'diamond', 'cross', 'wave']) {
    const result = generatePattern({
      pattern,
      width: 35,
      height: 60,
      cutLength: 12,
      bridge: 3,
      spacing: 4,
      kerf: 0.15,
      margin: 2,
    });
    assert.ok(result.paths.length > 0, `${pattern} should create paths`);
  }
});

test('generateSwatchVariants creates six spacing variants around the base value', () => {
  const variants = generateSwatchVariants({
    pattern: 'straight',
    width: 30,
    height: 50,
    cutLength: 12,
    bridge: 3,
    spacing: 4,
    kerf: 0.15,
    margin: 2,
  });
  assert.equal(variants.length, 6);
  assert.deepEqual(variants.map((item) => item.spacing), [2.5, 3, 3.5, 4, 4.5, 5]);
});

test('inch swatches preserve the millimeter pitch, minimum spacing and kerf checks', () => {
  const settings = { unit: 'in', width: 1, height: 2, cutLength: 0.4, bridge: 0.1, spacing: 0.1575 };
  const variants = generateSwatchVariants(settings);
  const expected = [2.5, 3, 3.5, 4, 4.5, 5];
  assert.equal(variants.length, expected.length);
  for (const [index, item] of variants.entries()) {
    assert.ok(Math.abs(item.spacing * 25.4 - expected[index]) < 1e-9);
    assert.equal(item.pattern.spacing, item.spacing);
  }
  const [first] = generateSwatchVariants({ ...settings, spacing: 1 / 25.4, kerf: 0.6 / 25.4 });
  assert.ok(Math.abs(first.spacing * 25.4 - 0.5) < 1e-9);
  assert.ok(first.pattern.errors.some((message) => message.includes('spacing')));
  assert.equal(first.pattern.width, 1);
});

test('switching to inches keeps cuts at exact row and column boundaries', () => {
  const mm = { width: 32, height: 92, cutLength: 15, bridge: 3, spacing: 4, margin: 1, kerf: 0.15 };
  // The form displays four decimal places after converting to inches.
  const inches = Object.fromEntries(Object.entries(mm).map(([key, value]) => [key, Number((value / 25.4).toFixed(4))]));
  for (const pattern of ['straight', 'diamond', 'cross', 'wave']) {
    const reference = generateSwatchVariants({ ...mm, pattern });
    const variants = generateSwatchVariants({ ...inches, pattern, unit: 'in' });
    for (const [index, item] of variants.entries()) {
      const expected = reference[index].pattern;
      assert.deepEqual(item.pattern.stats, expected.stats, pattern);
      for (const [i, path] of item.pattern.paths.entries()) {
        for (const [j, point] of path.points.entries()) {
          const target = expected.paths[i].points[j];
          assert.ok(Math.abs(point.x * 25.4 - target.x) < 0.002, pattern);
          assert.ok(Math.abs(point.y * 25.4 - target.y) < 0.002, pattern);
        }
      }
    }
  }
});
