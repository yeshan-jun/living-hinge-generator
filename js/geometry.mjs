const EPSILON = 1e-9;

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function point(x, y) {
  return { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
}

function polyline(points, meta = {}) {
  return { kind: 'polyline', points, ...meta };
}

export function calculateHingeWidth({ insideRadius, thickness, angleDeg }) {
  const radius = finiteNumber(insideRadius);
  const material = finiteNumber(thickness);
  const angle = finiteNumber(angleDeg);
  if (![radius, material, angle].every(Number.isFinite) || radius < 0 || material < 0 || angle <= 0) {
    return NaN;
  }
  const centerlineRadius = radius + material / 2;
  return centerlineRadius * (angle * Math.PI / 180);
}

export function validateSettings(settings) {
  const errors = [];
  const width = finiteNumber(settings.width);
  const height = finiteNumber(settings.height);
  const cutLength = finiteNumber(settings.cutLength);
  const bridge = finiteNumber(settings.bridge);
  const spacing = finiteNumber(settings.spacing);
  const kerf = finiteNumber(settings.kerf ?? 0);
  const margin = finiteNumber(settings.margin ?? 0);

  if (!Number.isFinite(width) || width <= 0) errors.push('Hinge width must be greater than 0.');
  if (!Number.isFinite(height) || height <= 0) errors.push('Hinge height must be greater than 0.');
  if (!Number.isFinite(cutLength) || cutLength <= 0) errors.push('Cut length must be greater than 0.');
  if (!Number.isFinite(bridge) || bridge <= 0) errors.push('Bridge width must be greater than 0.');
  if (Number.isFinite(bridge) && Number.isFinite(kerf) && bridge <= kerf) {
    errors.push('Bridge width must be larger than the laser kerf.');
  }
  if (!Number.isFinite(spacing) || spacing <= 0) errors.push('Cut spacing must be greater than 0.');
  if (Number.isFinite(spacing) && Number.isFinite(kerf) && spacing <= kerf) {
    errors.push('Cut spacing must be larger than the laser kerf.');
  }
  if (!Number.isFinite(kerf) || kerf < 0) errors.push('Laser kerf must be 0 or greater.');
  if (!Number.isFinite(margin) || margin < 0) errors.push('Edge margin must be 0 or greater.');
  if (Number.isFinite(width) && Number.isFinite(margin) && width <= margin * 2) {
    errors.push('Edge margin leaves no usable hinge width.');
  }
  if (Number.isFinite(height) && Number.isFinite(margin) && height <= margin * 2) {
    errors.push('Edge margin leaves no usable hinge height.');
  }
  if (Number.isFinite(cutLength) && Number.isFinite(height) && Number.isFinite(margin) && cutLength > height - margin * 2 + EPSILON) {
    errors.push('Cut length is longer than the usable hinge height.');
  }
  return errors;
}

function generateStraight(settings) {
  const { width, height, cutLength, bridge, spacing, margin } = settings;
  const paths = [];
  const minX = margin;
  const maxX = width - margin;
  const minY = margin;
  const maxY = height - margin;
  const pitchY = cutLength + bridge;
  let column = 0;

  for (let x = minX; x <= maxX + EPSILON; x += spacing, column += 1) {
    const offset = column % 2 === 0 ? 0 : pitchY / 2;
    for (let y = minY - offset; y < maxY; y += pitchY) {
      const y1 = clamp(y, minY, maxY);
      const y2 = clamp(y + cutLength, minY, maxY);
      if (y2 - y1 > Math.max(0.01, settings.kerf)) {
        paths.push(polyline([point(x, y1), point(x, y2)], { role: 'cut' }));
      }
    }
  }
  return paths;
}

function generateDiamond(settings) {
  const { width, height, cutLength, bridge, spacing, margin } = settings;
  const paths = [];
  const minX = margin;
  const maxX = width - margin;
  const minY = margin;
  const maxY = height - margin;
  const cellW = Math.max(spacing * 2, settings.kerf * 4);
  const cellH = cutLength + bridge;
  const halfW = Math.min(cellW * 0.42, Math.max(spacing * 0.7, settings.kerf * 2));
  const halfH = Math.min(cutLength / 2, cellH * 0.42);

  let row = 0;
  for (let cy = minY + cellH / 2; cy <= maxY - cellH / 2 + EPSILON; cy += cellH, row += 1) {
    const offset = row % 2 ? cellW / 2 : 0;
    for (let cx = minX + cellW / 2 - offset; cx <= maxX - cellW / 2 + EPSILON; cx += cellW) {
      if (cx - halfW < minX || cx + halfW > maxX || cy - halfH < minY || cy + halfH > maxY) continue;
      paths.push(polyline([
        point(cx, cy - halfH),
        point(cx + halfW, cy),
        point(cx, cy + halfH),
        point(cx - halfW, cy),
        point(cx, cy - halfH),
      ], { role: 'cut' }));
    }
  }
  return paths;
}

function generateCross(settings) {
  const { width, height, cutLength, bridge, spacing, margin } = settings;
  const paths = [];
  const minX = margin;
  const maxX = width - margin;
  const minY = margin;
  const maxY = height - margin;
  const stepX = Math.max(spacing * 2.4, settings.kerf * 5);
  const stepY = cutLength + bridge;
  const verticalHalf = Math.min(cutLength * 0.32, stepY * 0.34);
  const horizontalHalf = Math.min(spacing * 0.75, stepX * 0.28);

  let row = 0;
  for (let cy = minY + stepY / 2; cy <= maxY - stepY / 2 + EPSILON; cy += stepY, row += 1) {
    const offset = row % 2 ? stepX / 2 : 0;
    for (let cx = minX + stepX / 2 - offset; cx <= maxX - stepX / 2 + EPSILON; cx += stepX) {
      if (cx - horizontalHalf < minX || cx + horizontalHalf > maxX) continue;
      paths.push(polyline([point(cx, cy - verticalHalf), point(cx, cy + verticalHalf)], { role: 'cut' }));
      paths.push(polyline([point(cx - horizontalHalf, cy), point(cx + horizontalHalf, cy)], { role: 'cut' }));
    }
  }
  return paths;
}

function generateWave(settings) {
  const { width, height, cutLength, bridge, spacing, margin } = settings;
  const paths = [];
  const minX = margin;
  const maxX = width - margin;
  const minY = margin;
  const maxY = height - margin;
  const pitchY = cutLength + bridge;
  const amplitude = Math.min(spacing * 0.28, Math.max(0.2, spacing / 3));
  let column = 0;

  for (let baseX = minX; baseX <= maxX + EPSILON; baseX += spacing, column += 1) {
    const offset = column % 2 ? pitchY / 2 : 0;
    for (let y = minY - offset; y < maxY; y += pitchY) {
      const startY = clamp(y, minY, maxY);
      const endY = clamp(y + cutLength, minY, maxY);
      if (endY - startY <= Math.max(0.01, settings.kerf)) continue;
      const points = [];
      const steps = 12;
      for (let i = 0; i <= steps; i += 1) {
        const ratio = i / steps;
        const py = startY + (endY - startY) * ratio;
        const px = clamp(baseX + Math.sin(ratio * Math.PI * 2) * amplitude, minX, maxX);
        points.push(point(px, py));
      }
      paths.push(polyline(points, { role: 'cut' }));
    }
  }
  return paths;
}

function normalizeSettings(settings) {
  return {
    pattern: ['straight', 'diamond', 'cross', 'wave'].includes(settings.pattern) ? settings.pattern : 'straight',
    width: finiteNumber(settings.width),
    height: finiteNumber(settings.height),
    cutLength: finiteNumber(settings.cutLength),
    bridge: finiteNumber(settings.bridge),
    spacing: finiteNumber(settings.spacing),
    kerf: finiteNumber(settings.kerf ?? 0),
    margin: finiteNumber(settings.margin ?? 0),
  };
}

function countSegments(paths) {
  return paths.reduce((total, item) => total + Math.max(0, item.points.length - 1), 0);
}

export function generatePattern(settings) {
  const normalized = normalizeSettings(settings);
  const errors = validateSettings(normalized);
  if (errors.length) {
    return {
      width: Number.isFinite(normalized.width) ? normalized.width : 0,
      height: Number.isFinite(normalized.height) ? normalized.height : 0,
      paths: [],
      errors,
      stats: { segmentCount: 0, pathCount: 0, rowCount: 0 },
    };
  }

  const generators = {
    straight: generateStraight,
    diamond: generateDiamond,
    cross: generateCross,
    wave: generateWave,
  };
  const paths = generators[normalized.pattern](normalized);
  const distinctRows = new Set(paths.flatMap((item) => item.points.map((p) => p.y.toFixed(2))));

  return {
    ...normalized,
    paths,
    errors: [],
    stats: {
      segmentCount: countSegments(paths),
      pathCount: paths.length,
      rowCount: distinctRows.size,
    },
  };
}

function mapSwatchLengths(values, convert) {
  const result = { ...values };
  for (const key of ['width', 'height', 'cutLength', 'bridge', 'spacing', 'kerf', 'margin']) {
    if (key in values) result[key] = convert(values[key]);
  }
  return result;
}

function swatchMillimeters(inches) {
  const mm = inches * 25.4;
  // Recover a two-decimal mm input only if it reproduces the form's four-decimal
  // inch value. Otherwise rounding can drop an entire last row or column.
  const rounded = Number(mm.toFixed(2));
  return Number((rounded / 25.4).toFixed(4)) === inches ? rounded : mm;
}

function swatchInches(mm) {
  return mm / 25.4;
}

export function generateSwatchVariants(settings) {
  const inInches = settings.unit === 'in';
  const mm = inInches ? mapSwatchLengths(normalizeSettings(settings), swatchMillimeters) : settings;
  const baseSpacing = finiteNumber(mm.spacing);
  if (!Number.isFinite(baseSpacing)) return [];
  const offsets = [-1.5, -1, -0.5, 0, 0.5, 1];
  return offsets.map((offset, index) => {
    const spacing = Number(Math.max(0.5, baseSpacing + offset).toFixed(2));
    // Generate in mm so pitch, minimum cut lengths and point rounding agree.
    let pattern = generatePattern({ ...mm, spacing });
    if (inInches) {
      pattern = mapSwatchLengths(pattern, swatchInches);
      for (const path of pattern.paths) {
        for (const p of path.points) {
          p.x = swatchInches(p.x);
          p.y = swatchInches(p.y);
        }
      }
    }
    return {
      label: String.fromCharCode(65 + index),
      spacing: inInches ? swatchInches(spacing) : spacing,
      pattern,
    };
  });
}
