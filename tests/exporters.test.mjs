import test from 'node:test';
import assert from 'node:assert/strict';
import { patternToSvg, patternToDxf, swatchesToSvg } from '../js/exporters.mjs';

const fixture = {
  width: 20,
  height: 10,
  paths: [
    { kind: 'polyline', points: [{ x: 1, y: 1 }, { x: 19, y: 1 }] },
    { kind: 'polyline', points: [{ x: 1, y: 5 }, { x: 19, y: 5 }] },
  ],
  stats: { segmentCount: 2, rowCount: 2 },
};

test('patternToSvg exports a dimensioned SVG viewBox and cut geometry', () => {
  const svg = patternToSvg(fixture, { unit: 'mm', title: 'Living Hinge' });
  assert.match(svg, /viewBox="0 0 20 10"/);
  assert.match(svg, /width="20mm"/);
  assert.match(svg, /Living Hinge/);
  assert.match(svg, /<polyline/);
});

test('patternToDxf exports line entities in a valid ENTITIES section', () => {
  const dxf = patternToDxf(fixture);
  assert.match(dxf, /SECTION\s+2\s+ENTITIES/);
  assert.match(dxf, /\s0\s+LINE\s/);
  assert.match(dxf, /ENDSEC/);
  assert.match(dxf, /EOF/);
});

test('swatchesToSvg exports labels for each variant', () => {
  const svg = swatchesToSvg([
    { label: 'A', spacing: 3, pattern: fixture },
    { label: 'B', spacing: 4, pattern: fixture },
  ], { unit: 'mm' });
  assert.match(svg, />A · 3 mm</);
  assert.match(svg, />B · 4 mm</);
});

test('inch swatches use physical gaps, margins, engraving and cut strokes', () => {
  const pattern = { width: 1, height: 2, paths: [] };
  const svg = swatchesToSvg([
    { label: 'A', spacing: 2.5 / 25.4, pattern },
    { label: 'B', spacing: 3 / 25.4, pattern },
  ], { unit: 'in' });
  const near = (inches, mm) => assert.ok(Math.abs(Number(inches) * 25.4 - mm) < 0.002);
  const [, width, height] = svg.match(/width="([\d.]+)in" height="([\d.]+)in"/);
  near(width, 2 * 25.4 + 8 + 6);
  near(height, 2 * 25.4 + 7 + 6);
  assert.ok(svg.includes(`viewBox="0 0 ${width} ${height}"`));
  const offsets = [...svg.matchAll(/translate\(([\d.]+) ([\d.]+)\)/g)];
  near(offsets[0][1], 3);
  near(offsets[0][2], 10);
  near(offsets[1][1], 3 + 25.4 + 8);
  near(svg.match(/stroke-width="([\d.]+)"/)[1], 0.1);
  near(svg.match(/font-size="([\d.]+)"/)[1], 4);
  near(svg.match(/<text[^>]+ y="(-[\d.]+)"/)[1], -2);
  assert.match(svg, />A · 0\.0984 in</);
  assert.match(svg, />B · 0\.1181 in</);
  const empty = swatchesToSvg([], { unit: 'in' });
  near(empty.match(/width="([\d.]+)in"/)[1], 20);
});
