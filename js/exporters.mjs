function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function number(value) {
  return Number(value.toFixed ? value.toFixed(4) : value);
}

function polylineMarkup(path, offsetX = 0, offsetY = 0) {
  const points = path.points.map((p) => `${number(p.x + offsetX)},${number(p.y + offsetY)}`).join(' ');
  return `<polyline points="${points}" />`;
}

export function patternToSvg(pattern, options = {}) {
  const unit = options.unit || 'mm';
  const title = options.title || 'Living Hinge Pattern';
  const description = options.description || 'Parametric living hinge cut pattern';
  const lines = pattern.paths.map((path) => `    ${polylineMarkup(path)}`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${number(pattern.width)}${escapeXml(unit)}" height="${number(pattern.height)}${escapeXml(unit)}" viewBox="0 0 ${number(pattern.width)} ${number(pattern.height)}">
  <title>${escapeXml(title)}</title>
  <desc>${escapeXml(description)}</desc>
  <g id="CUT" fill="none" stroke="#ff0000" stroke-width="0.1" vector-effect="non-scaling-stroke">
${lines}
  </g>
</svg>\n`;
}

function dxfLine(a, b) {
  return `0\nLINE\n8\nCUT\n10\n${number(a.x)}\n20\n${number(a.y)}\n30\n0\n11\n${number(b.x)}\n21\n${number(b.y)}\n31\n0\n`;
}

export function patternToDxf(pattern) {
  const entities = [];
  for (const path of pattern.paths) {
    for (let i = 0; i < path.points.length - 1; i += 1) {
      entities.push(dxfLine(path.points[i], path.points[i + 1]));
    }
  }
  return `0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${entities.join('')}0\nENDSEC\n0\nEOF\n`;
}

export function swatchesToSvg(variants, options = {}) {
  const unit = options.unit || 'mm';
  const valid = variants.filter((item) => item.pattern && !item.pattern.errors?.length);
  // One viewBox unit corresponds to one unit of the supplied geometry.
  const mm = unit === 'in' ? 1 / 25.4 : 1;
  const gap = 8 * mm;
  const labelHeight = 7 * mm;
  const outer = 3 * mm;
  const strokeWidth = Number((0.1 * mm).toFixed(6));
  const maxHeight = valid.reduce((max, item) => Math.max(max, item.pattern.height), 0);
  let cursorX = outer;
  const chunks = [];

  for (const item of valid) {
    const width = item.pattern.width;
    const x = cursorX;
    const y = outer + labelHeight;
    chunks.push(`  <g transform="translate(${number(x)} ${number(y)})">`);
    chunks.push(`    <g class="cut" fill="none" stroke="#ff0000" stroke-width="${strokeWidth}" vector-effect="non-scaling-stroke">`);
    chunks.push(`      <rect x="0" y="0" width="${number(width)}" height="${number(item.pattern.height)}" />`);
    for (const path of item.pattern.paths) chunks.push(`      ${polylineMarkup(path)}`);
    chunks.push('    </g>');
    const spacing = unit === 'in' && typeof item.spacing === 'number' ? number(item.spacing) : item.spacing;
    chunks.push(`    <text class="engrave" x="0" y="${number(-2 * mm)}" font-family="Arial, sans-serif" font-size="${number(4 * mm)}" fill="#000000">${escapeXml(item.label)} · ${escapeXml(spacing)} ${escapeXml(unit)}</text>`);
    chunks.push('  </g>');
    cursorX += width + gap;
  }

  const totalWidth = Math.max(cursorX - gap + outer, 20 * mm);
  const totalHeight = maxHeight + labelHeight + outer * 2;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${number(totalWidth)}${escapeXml(unit)}" height="${number(totalHeight)}${escapeXml(unit)}" viewBox="0 0 ${number(totalWidth)} ${number(totalHeight)}">
  <title>Living Hinge Test Swatches</title>
  <desc>Six spacing variants for material testing. Red geometry is intended for cutting; black labels identify each spacing value.</desc>
${chunks.join('\n')}
</svg>\n`;
}
