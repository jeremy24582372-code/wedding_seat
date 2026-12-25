import { escHtml } from './exportShared.js';
import { DEFAULT_COUPLE_NAMES, formatCoupleNames, formatCoupleNamesForAria } from './workspaceSettings.js';
import {
  buildWeddingFloorFontFaces,
  buildWeddingFloorFontVariables,
} from './weddingFloorTypography.js';
import { scaleVenueCustomShapePoints } from './venueCustomShape.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function formatNumber(value) {
  return Number(value ?? 0).toFixed(3).replace(/\.?0+$/u, '');
}

function ptToSvgUserUnit(value) {
  return Number(value ?? 0) * 0.36;
}

function cssValue(value, fallback = 'currentColor') {
  return escHtml(value || fallback);
}

function attr(value) {
  return escHtml(value ?? '');
}

function displayTableLabel(label) {
  const normalized = String(label ?? '').trim() || '未命名桌次';
  return normalized.length > 6 ? `${normalized.slice(0, 6)}...` : normalized;
}

function isExplicitMainTable(table) {
  const label = String(table?.label ?? '').trim();
  return label === '主桌' || label.includes('主桌');
}

function isMainTable(table, hasExplicitMainTable = false) {
  const label = String(table?.label ?? '').trim();
  return isExplicitMainTable(table) || (hasExplicitMainTable && label === '主桌');
}

function labelCenter(labelBox) {
  return {
    x: labelBox.x + labelBox.width / 2,
    y: labelBox.y + labelBox.height / 2,
  };
}

function textLines(label) {
  const lines = label?.textFit?.lines;
  if (Array.isArray(lines) && lines.length > 0) return lines;
  return [label?.guestName ?? ''];
}

function renderTextLines(lines, center, fontSizePt, lineHeight = 0.34) {
  const lineSpacingMm = fontSizePt * lineHeight;
  const yOffset = -((lines.length - 1) * lineSpacingMm) / 2;

  return lines.map((line, index) => `
    <tspan x="${formatNumber(center.x)}" y="${formatNumber(center.y + yOffset + index * lineSpacingMm)}" dominant-baseline="central">${attr(line)}</tspan>`).join('');
}

const BACKGROUND_IMAGE_ASSET_DIR = 'floor-design-background';
const BACKGROUND_IMAGE_FILE = 'OUTPUT.png';
const REFERENCE_PAGE = { width: 210, height: 297 };

function pageScale(model) {
  const widthScale = Number(model?.page?.width ?? REFERENCE_PAGE.width) / REFERENCE_PAGE.width;
  const heightScale = Number(model?.page?.height ?? REFERENCE_PAGE.height) / REFERENCE_PAGE.height;
  return Math.min(1.08, Math.max(0.58, Math.min(widthScale, heightScale)));
}

function appBaseUrl() {
  const baseUrl = import.meta.env?.BASE_URL ?? '/';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

function backgroundImageUrl(options = {}) {
  if (options.backgroundImageUrl) return options.backgroundImageUrl;

  const baseUrl = options.backgroundImageBaseUrl ?? `${appBaseUrl()}${BACKGROUND_IMAGE_ASSET_DIR}/`;
  const normalizedBaseUrl = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBaseUrl}${BACKGROUND_IMAGE_FILE}`;
}

function renderBackgroundImage(model, options = {}) {
  const href = backgroundImageUrl(options);
  const pageWidth = Number(model?.page?.width ?? REFERENCE_PAGE.width);
  const pageHeight = Number(model?.page?.height ?? REFERENCE_PAGE.height);

  return `
    <image class="wfp-design-background-image"
      data-background-image="${attr(BACKGROUND_IMAGE_FILE)}"
      href="${attr(href)}"
      x="0"
      y="0"
      width="${formatNumber(pageWidth)}"
      height="${formatNumber(pageHeight)}"
      preserveAspectRatio="none"
      aria-hidden="true"/>`;
}

// Where OUTPUT.png (1055x1491) reads "WELCOME TO THE WEDDING OF" above a heart, and the
// plain paper colour around it. Everything here is relative to the stretched artwork.
const ARTWORK_SIZE = { width: 1055, height: 1491 };
const ARTWORK_WEDDING_TEXT = { x: 205, y: 320, width: 645, height: 112 };
const ARTWORK_PAPER = 'rgb(251, 246, 239)';

// Rough advance widths in em, erring wide so that a long name shrinks rather than overflows.
function emWidth(character) {
  const code = character.codePointAt(0);
  if (code >= 0x1f000) return 1.3;
  if (code >= 0x2000 || /[MW@%]/.test(character)) return 1;
  if (/[\s.,;:!'|ijl]/.test(character)) return 0.35;
  return /[A-Z]/.test(character) ? 0.75 : 0.62;
}

const textWidth = characters => characters.reduce((sum, character) => sum + emWidth(character), 0);

function truncateToWidth(characters, maxEm) {
  if (textWidth(characters) <= maxEm) return characters.join('').trim();
  const kept = [...characters];
  while (kept.length > 0 && textWidth(kept) > maxEm - 1) kept.pop();
  return `${kept.join('').trim()}…`;
}

/** At most `maxLines` lines and a font size at which they fit into `maxWidth`. */
function fitHeading(text, maxWidth, baseSize, maxLines) {
  // Characters XML cannot hold would break the file.
  const characters = Array.from(String(text).replace(/[\p{Cc}\ufffe\uffff]/gu, ' ').trim());
  const oneLineSize = Math.min(baseSize, maxWidth / textWidth(characters));
  if (oneLineSize >= baseSize * 0.65) return { lines: [characters.join('')], fontSize: oneLineSize };
  if (maxLines === 1) {
    const fontSize = baseSize * 0.65;
    return { lines: [truncateToWidth(characters, maxWidth / fontSize)], fontSize };
  }

  // Two lines, broken at the space nearest the middle if there is a reasonable one.
  const half = textWidth(characters) / 2;
  let split = characters.findIndex((_, index) => textWidth(characters.slice(0, index + 1)) >= half) + 1;
  const spaces = characters
    .map((character, index) => (character === ' ' ? index : -1))
    .filter(index => index > 0 && Math.abs(textWidth(characters.slice(0, index)) - half) < half * 0.4);
  if (spaces.length > 0) {
    split = spaces.sort((a, b) => Math.abs(a - split) - Math.abs(b - split))[0];
  }
  const widest = Math.max(textWidth(characters.slice(0, split)), textWidth(characters.slice(split)));
  const fontSize = Math.max(baseSize * 0.5, Math.min(baseSize * 0.75, maxWidth / widest));
  // Too long even so: fill the first line and cut the second.
  if (widest * fontSize > maxWidth) {
    split = characters.findIndex((_, index) => textWidth(characters.slice(0, index + 1)) > maxWidth / fontSize);
  }
  return {
    lines: [characters.slice(0, split).join('').trim(), truncateToWidth(characters.slice(split), maxWidth / fontSize)],
    fontSize,
  };
}

/** The heading of an event that is not a wedding: its name, date and venue. */
function renderActivityHeading(heading, model) {
  const pageWidth = Number(model?.page?.width ?? REFERENCE_PAGE.width);
  const pageHeight = Number(model?.page?.height ?? REFERENCE_PAGE.height);
  const onPageX = value => formatNumber(value / ARTWORK_SIZE.width * pageWidth);
  const onPageY = value => formatNumber(value / ARTWORK_SIZE.height * pageHeight);

  const maxWidth = pageWidth * 0.68;
  const baseSize = Math.min(7.6 * pageScale(model), pageHeight * 0.03);
  const details = [heading?.date, heading?.venue].filter(Boolean).join('　');
  const name = fitHeading(heading?.name || '未命名活動', maxWidth, baseSize, 2);
  const detail = details ? fitHeading(details, maxWidth, baseSize * 0.58, 1) : null;
  // Rows of the artwork.
  const nameRows = name.lines.length > 1
    ? (detail ? [338, 372] : [358, 394])
    : (detail ? [352] : [376]);

  const line = (className, text, row, fontSize, style) => `
    <text class="${className}" x="${formatNumber(pageWidth / 2)}" y="${onPageY(row)}"
      style="${style};font-family:var(--wfp-font-zh);font-size:${formatNumber(fontSize)}px;text-anchor:middle;dominant-baseline:central">${attr(text)}</text>`;

  return `
    <rect class="wfp-design-heading-cover"
      x="${onPageX(ARTWORK_WEDDING_TEXT.x)}" y="${onPageY(ARTWORK_WEDDING_TEXT.y)}"
      width="${onPageX(ARTWORK_WEDDING_TEXT.width)}" height="${onPageY(ARTWORK_WEDDING_TEXT.height)}"
      style="fill:${ARTWORK_PAPER}"/>
    ${name.lines.map((text, index) => line(
      'wfp-design-activity-name', text, nameRows[index], name.fontSize, 'fill:var(--wfp-brown-ink);font-weight:700'
    )).join('')}
    ${detail ? line('wfp-design-activity-detail', detail.lines[0], 406, detail.fontSize, 'fill:var(--wfp-muted-ink)') : ''}`;
}

function renderHeader(meta, model, coupleNames) {
  if (!meta.isWedding) return renderActivityHeading(meta.heading, model);

  const names = coupleNames && typeof coupleNames === 'object' ? coupleNames : {};
  const groomName = String(names.groomName ?? '').trim() || DEFAULT_COUPLE_NAMES.groomName;
  const brideName = String(names.brideName ?? '').trim() || DEFAULT_COUPLE_NAMES.brideName;

  const pageWidth = Number(model?.page?.width ?? REFERENCE_PAGE.width);
  const centerX = pageWidth / 2;
  const nameYEn = model?.headerMetrics?.coupleNameY ?? 77.5;
  const heartGap = 7.0;

  function splitName(name) {
    const match = name.match(/[\u4e00-\u9fa5]/);
    if (match) {
      return {
        en: name.substring(0, match.index).trim(),
        zh: name.substring(match.index).trim(),
      };
    }
    return { en: name.trim(), zh: '' };
  }

  const groom = splitName(groomName);
  const bride = splitName(brideName);

  return `
    <text class="wfp-design-couple-name wfp-design-couple-name--groom"
      x="${formatNumber(centerX - heartGap)}"
      y="${formatNumber(nameYEn)}">${attr(groom.en)}${groom.zh ? `<tspan dy="0.5" dominant-baseline="central"> ${attr(groom.zh)}</tspan>` : ''}</text>
    <text class="wfp-design-couple-name wfp-design-couple-name--bride"
      x="${formatNumber(centerX + heartGap)}"
      y="${formatNumber(nameYEn)}">${attr(bride.en)}${bride.zh ? `<tspan dy="0.5" dominant-baseline="central"> ${attr(bride.zh)}</tspan>` : ''}</text>`;
}


function shapePoints(points = []) {
  return points.map(point => formatNumber(point.x) + ',' + formatNumber(point.y)).join(' ');
}

function shapeRotationTransform(shape) {
  const rotation = Number(shape?.rotation ?? 0);
  if (!Number.isFinite(rotation) || Math.abs(rotation) <= 0.001) return '';

  const centerX = shape.kind === 'rect'
    ? shape.cx ?? shape.x + shape.width / 2
    : shape.cx;
  const centerY = shape.kind === 'rect'
    ? shape.cy ?? shape.y + shape.height / 2
    : shape.cy;
  if (!Number.isFinite(centerX) || !Number.isFinite(centerY)) return '';

  return 'transform="rotate(' + formatNumber(rotation) + ' ' + formatNumber(centerX) + ' ' + formatNumber(centerY) + ')"';
}

function renderShape(shape, className, extraAttrs = '') {
  if (!shape) return '';
  const attrs = [shapeRotationTransform(shape), extraAttrs].filter(Boolean).join(' ');
  const attrText = attrs ? ' ' + attrs : '';

  if (shape.kind === 'circle') {
    return '<circle class="' + className + '" cx="' + formatNumber(shape.cx) + '" cy="' + formatNumber(shape.cy) + '" r="' + formatNumber(shape.r) + '"' + attrText + '/>';
  }

  if (shape.kind === 'ellipse') {
    return '<ellipse class="' + className + '" cx="' + formatNumber(shape.cx) + '" cy="' + formatNumber(shape.cy) + '" rx="' + formatNumber(shape.rx) + '" ry="' + formatNumber(shape.ry) + '"' + attrText + '/>';
  }

  if (shape.kind === 'rect') {
    return '<rect class="' + className + '" x="' + formatNumber(shape.x) + '" y="' + formatNumber(shape.y) + '" width="' + formatNumber(shape.width) + '" height="' + formatNumber(shape.height) + '" rx="' + formatNumber(shape.rx ?? 0) + '" ry="' + formatNumber(shape.rx ?? 0) + '"' + attrText + '/>';
  }

  return '<polygon class="' + className + '" points="' + attr(shapePoints(shape.points)) + '"' + attrText + '/>';
}

function displayVenueLabel(label) {
  const normalized = String(label ?? '').trim();
  return normalized.length > 8 ? normalized.slice(0, 8) + '...' : normalized;
}

function renderVenueElement(element) {
  const box = element.printBox;
  if (!box) return '';

  const isPillar = element.type === 'pillar';
  const isCustomShape = element.type === 'custom-shape';
  const rotation = Number(element.rotation ?? 0);
  const transform = rotation
    ? ' transform="rotate(' + formatNumber(rotation) + ' ' + formatNumber(box.centerX) + ' ' + formatNumber(box.centerY) + ')"'
    : '';
  const labelFontSize = Math.max(1.1, Number(element.printLabelFontSize ?? 2.8));
  const labelText = displayVenueLabel(element.label);
  const shape = isPillar
    ? {
      kind: 'ellipse',
      cx: box.centerX,
      cy: box.centerY,
      rx: box.width / 2,
      ry: box.height / 2,
    }
    : isCustomShape
      ? {
        kind: 'polygon',
        points: scaleVenueCustomShapePoints(element.customShape, box),
      }
      : {
        kind: 'rect',
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        rx: Math.min(3.4, Math.max(1.1, Math.min(box.width, box.height) * 0.16)),
      };

  return [
    '',
    '    <g class="wfp-design-venue-element wfp-design-venue-element--' + attr(element.type) + '"',
    '      data-venue-id="' + attr(element.id) + '"',
    '      data-venue-type="' + attr(element.type) + '"',
    '      data-source-x="' + formatNumber(element.sourceBox?.x) + '"',
    '      data-source-y="' + formatNumber(element.sourceBox?.y) + '"',
    '      data-source-width="' + formatNumber(element.sourceBox?.width) + '"',
    '      data-source-height="' + formatNumber(element.sourceBox?.height) + '"',
    '      data-label-font-size="' + formatNumber(element.labelFontSize) + '"',
    '      data-print-label-font-size="' + formatNumber(labelFontSize) + '"' + transform + '>',
    '      ' + renderShape(shape, 'wfp-design-venue-shape'),
    labelText
      ? '      <text class="wfp-design-venue-label" x="' + formatNumber(box.centerX) + '" y="' + formatNumber(box.centerY) + '" style="--wfp-venue-label-font-size:' + formatNumber(labelFontSize) + 'px">' + attr(labelText) + '</text>'
      : '',
    '    </g>',
  ].join('\n');
}

function renderSeatDot(dot) {
  const visual = dot.categoryVisual ?? {};
  const className = dot.isEmpty
    ? 'wfp-seat-dot wfp-seat-dot--empty'
    : 'wfp-seat-dot wfp-seat-dot--occupied';
  const style = dot.isEmpty
    ? ''
    : `style="--wfp-seat-fill:${cssValue(visual.printColor || visual.floorBorder)};--wfp-seat-stroke:${cssValue(visual.floorBorder || visual.printColor)}"`;

  if (dot.isEmpty) {
    return `
      <circle class="${className}"
        cx="${formatNumber(dot.printPoint.x)}"
        cy="${formatNumber(dot.printPoint.y)}"
        r="${formatNumber(Math.max(0.9, dot.dotRadius))}"
        data-seat-index="${dot.seatIndex}"/>`;
  }

  return `
    <g class="${className}"
      ${style}
      data-seat-index="${dot.seatIndex}">
      <circle class="wfp-seat-dot__outer"
        cx="${formatNumber(dot.printPoint.x)}"
        cy="${formatNumber(dot.printPoint.y)}"
        r="${formatNumber(Math.max(0.9, dot.dotRadius))}"/>
      <circle class="wfp-seat-dot__inner"
        cx="${formatNumber(dot.printPoint.x)}"
        cy="${formatNumber(dot.printPoint.y)}"
        r="${formatNumber(Math.max(0.52, dot.dotRadius * 0.58))}"/>
    </g>`;
}

function buildConnectorGeometry(connector) {
  const from = {
    x: Number(connector?.fromX ?? 0),
    y: Number(connector?.fromY ?? 0),
  };
  const to = {
    x: Number(connector?.toX ?? 0),
    y: Number(connector?.toY ?? 0),
  };
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);

  if (length <= 0.01) return null;

  const ux = dx / length;
  const uy = dy / length;
  const arrowLength = Math.min(
    1.08,
    Math.max(0.42, length * 0.48),
    Math.max(0.18, length * 0.82)
  );
  const arrowWidth = Math.min(0.98, Math.max(0.64, arrowLength * 0.84));
  const perpX = -uy;
  const perpY = ux;
  const arrowBase = {
    x: to.x - ux * arrowLength,
    y: to.y - uy * arrowLength,
  };
  const arrowTip = {
    x: to.x,
    y: to.y,
  };

  return {
    lineStart: {
      x: from.x,
      y: from.y,
    },
    lineEnd: arrowBase,
    arrowTip,
    arrowBaseA: {
      x: arrowBase.x + perpX * arrowWidth / 2,
      y: arrowBase.y + perpY * arrowWidth / 2,
    },
    arrowBaseB: {
      x: arrowBase.x - perpX * arrowWidth / 2,
      y: arrowBase.y - perpY * arrowWidth / 2,
    },
  };
}

function renderSeatConnector(label, variant) {
  if (!label?.connector || label.connector.length <= 0.01) return '';

  const geometry = buildConnectorGeometry(label.connector);
  if (!geometry) return '';

  const visual = label.categoryVisual ?? {};
  return `
    <g class="wfp-seat-leader wfp-seat-leader--${variant}"
      style="--wfp-seat-stroke:${cssValue(visual.floorBorder || visual.printColor || 'var(--wfp-gold-line)')}">
      <path class="wfp-seat-connector wfp-seat-connector--${variant}"
        data-guest-id="${attr(label.guestId)}"
        d="M ${formatNumber(geometry.lineStart.x)} ${formatNumber(geometry.lineStart.y)} L ${formatNumber(geometry.lineEnd.x)} ${formatNumber(geometry.lineEnd.y)}"/>
      <path class="wfp-seat-arrow wfp-seat-arrow--${variant}"
        data-guest-id="${attr(label.guestId)}"
        d="M ${formatNumber(geometry.arrowBaseA.x)} ${formatNumber(geometry.arrowBaseA.y)} L ${formatNumber(geometry.arrowTip.x)} ${formatNumber(geometry.arrowTip.y)} L ${formatNumber(geometry.arrowBaseB.x)} ${formatNumber(geometry.arrowBaseB.y)} Z"/>
    </g>`;
}

function renderSeatLabel(label, variant) {
  const visual = label.categoryVisual ?? {};
  const center = labelCenter(label.labelBox);
  const lines = textLines(label);
  const fontSize = label.textFit?.fontSizePt ?? (variant === 'main' ? 6.6 : 5.8);
  const fontSizeUnit = formatNumber(ptToSvgUserUnit(fontSize));
  const cornerRadius = Number(label.cornerRadius ?? Math.max(2.1, label.labelBox.height / 2));

  return `
    <g class="wfp-seat-label wfp-seat-label--${variant} wfp-seat-label--${label.localSector}"
      data-guest-id="${attr(label.guestId)}"
      data-seat-index="${label.seatIndex}"
      style="--wfp-seat-stroke:${cssValue(visual.floorBorder || visual.printColor || 'var(--wfp-gold-line)')};--wfp-label-fill:${cssValue(visual.floorBackground || 'oklch(99% 0.008 82 / 0.96)')};--wfp-label-font-size:${fontSizeUnit}px">
      <rect class="wfp-design-label-box"
        x="${formatNumber(label.labelBox.x)}"
        y="${formatNumber(label.labelBox.y)}"
        width="${formatNumber(label.labelBox.width)}"
        height="${formatNumber(label.labelBox.height)}"
        rx="${formatNumber(cornerRadius)}"
        ry="${formatNumber(cornerRadius)}"/>
      <text class="wfp-design-label-text" x="${formatNumber(center.x)}" y="${formatNumber(center.y)}" font-size="${fontSizeUnit}">${renderTextLines(lines, center, fontSize)}</text>
    </g>`;
}

function renderMainMedallion(table, variant) {
  if (variant !== 'main') return '';

  const { centerX, centerY, radius } = table.printPosition;
  const medallionRadius = Math.max(6, radius * 0.42);

  return `
    <g class="wfp-design-main-medallion" aria-hidden="true">
      <circle class="wfp-main-medallion-halo" cx="${formatNumber(centerX)}" cy="${formatNumber(centerY)}" r="${formatNumber(medallionRadius + 3)}"/>
      <path class="wfp-main-medallion-leaf" d="M ${formatNumber(centerX - medallionRadius * 0.72)} ${formatNumber(centerY + medallionRadius * 0.35)}
        C ${formatNumber(centerX - medallionRadius * 0.48)} ${formatNumber(centerY - medallionRadius * 0.48)}
          ${formatNumber(centerX + medallionRadius * 0.18)} ${formatNumber(centerY - medallionRadius * 0.56)}
          ${formatNumber(centerX + medallionRadius * 0.68)} ${formatNumber(centerY + medallionRadius * 0.24)}"/>
      <ellipse class="wfp-main-medallion-petal" cx="${formatNumber(centerX - medallionRadius * 0.2)}" cy="${formatNumber(centerY - medallionRadius * 0.13)}" rx="${formatNumber(medallionRadius * 0.36)}" ry="${formatNumber(medallionRadius * 0.2)}" transform="rotate(-28 ${formatNumber(centerX - medallionRadius * 0.2)} ${formatNumber(centerY - medallionRadius * 0.13)})"/>
      <ellipse class="wfp-main-medallion-petal wfp-main-medallion-petal--soft" cx="${formatNumber(centerX + medallionRadius * 0.18)}" cy="${formatNumber(centerY - medallionRadius * 0.04)}" rx="${formatNumber(medallionRadius * 0.32)}" ry="${formatNumber(medallionRadius * 0.19)}" transform="rotate(32 ${formatNumber(centerX + medallionRadius * 0.18)} ${formatNumber(centerY - medallionRadius * 0.04)})"/>
      <circle class="wfp-main-medallion-bloom" cx="${formatNumber(centerX - medallionRadius * 0.08)}" cy="${formatNumber(centerY - medallionRadius * 0.02)}" r="${formatNumber(Math.max(1.7, medallionRadius * 0.17))}"/>
      <circle class="wfp-main-medallion-bloom wfp-main-medallion-bloom--soft" cx="${formatNumber(centerX + medallionRadius * 0.25)}" cy="${formatNumber(centerY + medallionRadius * 0.18)}" r="${formatNumber(Math.max(1.5, medallionRadius * 0.14))}"/>
    </g>`;
}

function renderTableCore(table, variant, showTableOccupancy) {
  const { centerX, centerY, radius } = table.printPosition;
  const coreRadius = Math.max(3.2, radius * 0.48);
  const labelY = showTableOccupancy ? centerY - coreRadius * 0.33 : centerY;
  const geometry = table.printGeometry ?? {};
  const orbitShape = geometry.orbit ?? { kind: 'circle', cx: centerX, cy: centerY, r: radius * 0.72 };
  const surfaceShape = geometry.surface ?? { kind: 'circle', cx: centerX, cy: centerY, r: coreRadius };
  const accents = (geometry.accents ?? [])
    .map(shape => renderShape(shape, 'wfp-design-table-accent', 'aria-hidden="true"'))
    .join('');
  const medallion = renderMainMedallion(table, variant);
  const count = showTableOccupancy
    ? '<text class="wfp-design-table-count" x="' + formatNumber(centerX) + '" y="' + formatNumber(centerY + coreRadius * 0.44) + '">' + table.occupancy + ' / ' + table.capacity + '</text>'
    : '';

  return [
    '',
    '    <g class="wfp-design-table-core wfp-design-table-core--' + variant + '">',
    '      ' + renderShape(orbitShape, 'wfp-design-table-orbit', 'aria-hidden="true"'),
    '      ' + renderShape(surfaceShape, 'wfp-design-table-center'),
    '      ' + accents,
    '      ' + medallion,
    '      <text class="wfp-design-table-label" x="' + formatNumber(centerX) + '" y="' + formatNumber(labelY) + '">' + attr(displayTableLabel(table.label)) + '</text>',
    '      ' + count,
    '    </g>',
  ].join('\n');
}

function renderTable(table, hasExplicitMainTable, showTableOccupancy) {
  const variant = isMainTable(table, hasExplicitMainTable) ? 'main' : 'regular';
  const connectors = table.seatLabels.map(label => renderSeatConnector(label, variant)).join('');
  const dots = table.seatDots.map(renderSeatDot).join('');
  const labels = table.seatLabels.map(label => renderSeatLabel(label, variant)).join('');
  return `
    <g class="wfp-design-table wfp-design-table--${variant} wfp-design-table--type-${attr(table.type)}"
      data-table-id="${attr(table.id)}"
      data-table-label="${attr(table.label)}"
      data-table-type="${attr(table.type)}"
      data-table-rotation="${formatNumber(table.rotation ?? table.printGeometry?.rotation ?? 0)}"
      data-table-custom-shape="${attr(table.customShapeSignature ?? 'none')}"
      data-position-source="${attr(table.positionSource)}">
      ${dots}
      ${connectors}
      ${renderTableCore(table, variant, showTableOccupancy)}
      ${labels}
    </g>`;
}

function renderLegend(legendItems = [], model) {
  const pageWidth = Number(model?.page?.width ?? REFERENCE_PAGE.width);
  const pageHeight = Number(model?.page?.height ?? REFERENCE_PAGE.height);
  const scale = pageScale(model);
  const centerX = pageWidth / 2;
  const frameBottom = Number(model?.contentFrame?.y ?? 68) + Number(model?.contentFrame?.height ?? 198);
  const titleY = Math.min(pageHeight - 14 * scale, Math.max(frameBottom + 9 * scale, pageHeight - 22 * scale));
  const ruleY = titleY - 2 * scale;
  const listY = Math.min(pageHeight - 8 * scale, titleY + 8 * scale);
  const listX = Math.max(8 * scale, pageWidth * 0.12);
  const listWidth = Math.max(1, pageWidth - listX * 2);
  const itemStep = legendItems.length > 0 ? listWidth / legendItems.length : 0;
  const ruleGap = 15 * scale;
  const ruleLength = Math.max(22 * scale, Math.min(56 * scale, (pageWidth - listX * 2) / 2 - ruleGap));
  const dotRadius = 1.25 * scale;
  const items = legendItems.map((item, index) => {
    const visual = item.visual ?? {};
    return `
      <g class="wfp-design-legend-item${item.used ? '' : ' wfp-design-legend-item--unused'}" transform="translate(${formatNumber(index * itemStep)} 0)">
        <circle class="wfp-design-legend-dot" r="${formatNumber(dotRadius)}"
          style="--wfp-seat-fill:${cssValue(visual.printColor)};--wfp-seat-stroke:${cssValue(visual.floorBorder || visual.printColor)}"/>
        <text class="wfp-design-legend-text" x="${formatNumber(3.2 * scale)}" y="${formatNumber(0.9 * scale)}">${attr(item.label)}</text>
      </g>`;
  }).join('');

  return `
    <g class="wfp-design-legend">
      <line class="wfp-design-legend-rule" x1="${formatNumber(centerX - ruleGap - ruleLength)}" y1="${formatNumber(ruleY)}" x2="${formatNumber(centerX - ruleGap)}" y2="${formatNumber(ruleY)}"/>
      <text class="wfp-design-legend-title" x="${formatNumber(centerX)}" y="${formatNumber(titleY)}">座位圖例</text>
      <line class="wfp-design-legend-rule" x1="${formatNumber(centerX + ruleGap)}" y1="${formatNumber(ruleY)}" x2="${formatNumber(centerX + ruleGap + ruleLength)}" y2="${formatNumber(ruleY)}"/>
      <g class="wfp-design-legend-list" data-layout="single-row" transform="translate(${formatNumber(listX)} ${formatNumber(listY)})">
        ${items}
      </g>
    </g>`;
}

function renderStyles() {
  return `
    <style>
      ${buildWeddingFloorFontFaces()}
      .wfp-design-svg {
        ${buildWeddingFloorFontVariables()};
        --wfp-paper: oklch(98.4% 0.014 82);
        --wfp-paper-warm: oklch(96.8% 0.022 78);
        --wfp-gold-line: oklch(68% 0.086 78);
        --wfp-gold-hairline: oklch(74% 0.07 78 / 0.72);
        --wfp-gold-soft: oklch(89% 0.052 78 / 0.46);
        --wfp-gold-ink: oklch(47% 0.095 74);
        --wfp-brown-ink: oklch(30% 0.045 58);
        --wfp-muted-ink: oklch(52% 0.035 58);
        --wfp-rose-petal: oklch(83% 0.075 20);
        --wfp-rose-soft: oklch(94% 0.035 18);
        --wfp-rose-deep: oklch(68% 0.105 22);
        --wfp-leaf: oklch(58% 0.064 145);
        --wfp-leaf-soft: oklch(82% 0.042 145);
        --wfp-empty-seat-fill: oklch(98% 0.01 78 / 0.72);
        color: var(--wfp-brown-ink);
        background: var(--wfp-paper);
        font-family: var(--wfp-font-zh);
        text-rendering: geometricPrecision;
      }
      .wfp-design-paper { fill: var(--wfp-paper); }
      .wfp-design-paper-wash { fill: url(#wfp-design-paper-wash); opacity: 0.84; }
      .wfp-design-background-image {
        pointer-events: none;
      }
      .wfp-design-rose { opacity: 0.82; }
      .wfp-design-rose--secondary { opacity: 0.68; }
      .wfp-design-couple {
        fill: var(--wfp-gold-ink);
        font-family: var(--wfp-font-en-script);
        font-size: calc(15.6px * var(--wfp-page-scale, 1));
        text-anchor: middle;
      }
      .wfp-design-title {
        fill: var(--wfp-brown-ink);
        font-family: var(--wfp-font-zh);
        font-size: calc(7.52px * var(--wfp-page-scale, 1));
        font-weight: 500;
        letter-spacing: 2.4px;
        text-anchor: middle;
      }
      .wfp-design-meta {
        fill: var(--wfp-muted-ink);
        font-size: calc(4.6px * var(--wfp-page-scale, 1));
        text-anchor: middle;
      }
      .wfp-design-gold-rule,
      .wfp-design-legend-rule {
        stroke: var(--wfp-gold-hairline);
        stroke-width: 0.35;
      }
      .wfp-design-heart {
        fill: var(--wfp-gold-ink);
        font-family: var(--wfp-font-en-text);
        font-size: calc(5.2px * var(--wfp-page-scale, 1));
        text-anchor: middle;
      }
      .wfp-design-couple-name {
        fill: var(--wfp-brown-ink);
        font-family: 'Cormorant Garamond', 'Noto Serif TC', 'Songti TC', 'BiauKai', 'PMingLiU', serif;
        font-size: calc(8.5px * var(--wfp-page-scale, 1));
        font-weight: 700;
        dominant-baseline: central;
      }
      .wfp-design-couple-name--groom {
        text-anchor: end;
      }
      .wfp-design-couple-name--bride {
        text-anchor: start;
      }
      .wfp-design-content-frame {
        fill: none;
        stroke: var(--wfp-gold-hairline);
        stroke-width: 0.25;
        stroke-dasharray: 1.2 2.4;
        opacity: 0.08;
      }
      .wfp-design-venue-element {
        opacity: 0.86;
      }
      .wfp-design-venue-shape {
        fill: oklch(96.5% 0.018 82 / 0.64);
        stroke: var(--wfp-gold-hairline);
        stroke-width: 0.38;
        filter: url(#wfp-design-soft-shadow);
      }
      .wfp-design-venue-element--pillar .wfp-design-venue-shape {
        fill: oklch(94.5% 0.006 82 / 0.72);
        stroke-dasharray: 0.9 0.75;
      }
      .wfp-design-venue-label {
        fill: var(--wfp-brown-ink);
        font-family: var(--wfp-font-zh);
        font-size: var(--wfp-venue-label-font-size, 2.8px);
        font-weight: 700;
        text-anchor: middle;
        dominant-baseline: central;
      }
      .wfp-design-table-orbit {
        fill: none;
        stroke: var(--wfp-gold-hairline);
        stroke-width: 0.32;
        stroke-dasharray: 1.2 1.8;
        opacity: 0;
      }
      .wfp-design-table-center {
        fill: oklch(99% 0.01 82 / 0.94);
        stroke: var(--wfp-gold-line);
        stroke-width: 0.45;
        filter: url(#wfp-design-soft-shadow);
      }
      .wfp-design-table--regular .wfp-design-table-center {
        fill: oklch(99% 0.008 82 / 0.86);
        stroke-width: 0.48;
      }
      .wfp-design-table-accent {
        fill: none;
        stroke: var(--wfp-gold-hairline);
        stroke-width: 0.28;
        opacity: 0.58;
      }
      .wfp-design-table--type-long .wfp-design-table-center,
      .wfp-design-table--type-square .wfp-design-table-center,
      .wfp-design-table--type-oval .wfp-design-table-center,
      .wfp-design-table--type-custom .wfp-design-table-center {
        fill: oklch(99% 0.01 82 / 0.9);
      }
      .wfp-design-table-label {
        fill: var(--wfp-brown-ink);
        font-family: var(--wfp-font-zh);
        font-size: 3.2px;
        font-weight: 700;
        text-anchor: middle;
        dominant-baseline: central;
      }
      .wfp-design-table-count {
        fill: var(--wfp-gold-ink);
        font-size: 2.8px;
        font-weight: 600;
        text-anchor: middle;
        dominant-baseline: central;
      }
      .wfp-main-medallion-halo {
        fill: oklch(99% 0.012 82 / 0.9);
        stroke: var(--wfp-gold-hairline);
        stroke-width: 0.35;
        opacity: 0.72;
      }
      .wfp-main-medallion-leaf {
        fill: none;
        stroke: var(--wfp-leaf);
        stroke-width: 0.45;
        opacity: 0.5;
      }
      .wfp-main-medallion-bloom {
        fill: var(--wfp-rose-petal);
        opacity: 0.68;
      }
      .wfp-main-medallion-bloom--soft {
        fill: var(--wfp-rose-soft);
        opacity: 0.72;
      }
      .wfp-main-medallion-petal {
        fill: url(#wfp-design-rose-petal);
        opacity: 0.76;
      }
      .wfp-main-medallion-petal--soft {
        fill: url(#wfp-design-rose-wash);
        opacity: 0.72;
      }
      .wfp-seat-dot {
        filter: url(#wfp-design-dot-paper);
      }
      .wfp-seat-dot__outer {
        fill: oklch(99.4% 0.006 82 / 0.96);
        stroke: var(--wfp-gold-line);
        stroke-width: 0.36;
      }
      .wfp-seat-dot__inner {
        fill: var(--wfp-seat-fill);
        stroke: none;
        opacity: 0.86;
      }
      .wfp-seat-dot--empty {
        --wfp-seat-fill: var(--wfp-empty-seat-fill);
        --wfp-seat-stroke: var(--wfp-gold-line);
        fill: var(--wfp-seat-fill);
        stroke: var(--wfp-seat-stroke);
        stroke-width: 0.45;
        opacity: 0.82;
      }
      .wfp-seat-connector {
        fill: none;
        stroke: var(--wfp-seat-stroke);
        stroke-width: 0.32;
        stroke-linecap: round;
        opacity: 0.86;
      }
      .wfp-seat-arrow {
        fill: var(--wfp-seat-stroke);
        stroke: none;
        opacity: 0.92;
      }
      .wfp-design-label-box {
        fill: var(--wfp-label-fill);
        fill-opacity: 0.8;
        stroke: var(--wfp-seat-stroke);
        stroke-width: 0.26;
        filter: url(#wfp-design-label-shadow);
      }
      .wfp-seat-label--regular .wfp-design-label-box {
        stroke-width: 0.24;
      }
      .wfp-design-label-text {
        fill: var(--wfp-brown-ink);
        font-size: var(--wfp-label-font-size);
        font-weight: 560;
        line-height: 1;
        text-anchor: middle;
        dominant-baseline: central;
      }
      .wfp-design-legend-title {
        fill: var(--wfp-gold-ink);
        font-family: var(--wfp-font-zh);
        font-size: calc(5px * var(--wfp-page-scale, 1));
        font-weight: 600;
        letter-spacing: 0.6px;
        text-anchor: middle;
      }
      .wfp-design-legend-dot {
        fill: var(--wfp-seat-fill);
        stroke: var(--wfp-seat-stroke);
        stroke-width: 0.45;
      }
      .wfp-design-legend-text {
        fill: var(--wfp-brown-ink);
        font-size: calc(3.8px * var(--wfp-page-scale, 1));
      }
      .wfp-design-legend-item--unused { opacity: 0.46; }
    </style>`;
}

function normalizeMeta(model, options) {
  const meta = options.meta ?? {};
  return {
    exportDate: meta.exportDate ?? '',
    tableCount: meta.tableCount ?? model.tables.length,
    partyRowCount: meta.partyRowCount ?? 0,
    guestCount: meta.guestCount ?? model.tables.reduce((sum, table) => sum + table.occupancy, 0),
    coupleDisplayName: meta.coupleDisplayName ?? formatCoupleNames(options.coupleNames),
    coupleAriaName: meta.coupleAriaName ?? formatCoupleNamesForAria(options.coupleNames),
    isWedding: meta.isWedding ?? true,
    heading: meta.heading ?? null,
  };
}

export function buildWeddingFloorDesignSvg(model, options = {}) {
  const legendItems = options.legendItems ?? [];
  const meta = normalizeMeta(model, options);
  const contentFrame = model.contentFrame;
  const hasExplicitMainTable = model.tables.some(isExplicitMainTable);
  const showTableOccupancy = model.showTableOccupancy !== false;
  const scale = pageScale(model);

  return `<svg class="wfp-design-svg"
    xmlns="${SVG_NS}"
    viewBox="0 0 ${model.page.width} ${model.page.height}"
    width="${model.page.width}mm"
    height="${model.page.height}mm"
    role="img"
    aria-label="${attr(`${meta.coupleAriaName} ${meta.isWedding ? '婚禮' : ''}桌次位置圖`)}"
    style="--wfp-page-scale:${formatNumber(scale)}"
    data-layout-signature="${attr(model.layoutSignature)}"
    data-source-canvas="${formatNumber(model.sourceCanvas?.width)}x${formatNumber(model.sourceCanvas?.height)}"
    data-page-size="${formatNumber(model.page.width)}x${formatNumber(model.page.height)}"
    data-page-orientation="${attr(model.page.orientation)}">
    <defs>
      <radialGradient id="wfp-design-paper-wash" cx="24%" cy="24%" r="72%">
        <stop offset="0%" stop-color="oklch(99% 0.012 38 / 0.8)"/>
        <stop offset="58%" stop-color="oklch(98.4% 0.014 82 / 0.82)"/>
        <stop offset="100%" stop-color="oklch(96.8% 0.02 96 / 0.72)"/>
      </radialGradient>
      <radialGradient id="wfp-design-rose-wash" cx="38%" cy="34%" r="72%">
        <stop offset="0%" stop-color="oklch(98% 0.018 18 / 0.72)"/>
        <stop offset="52%" stop-color="oklch(91% 0.055 18 / 0.62)"/>
        <stop offset="100%" stop-color="oklch(82% 0.09 22 / 0.28)"/>
      </radialGradient>
      <radialGradient id="wfp-design-rose-petal" cx="42%" cy="38%" r="68%">
        <stop offset="0%" stop-color="oklch(96% 0.035 18 / 0.78)"/>
        <stop offset="62%" stop-color="oklch(84% 0.085 20 / 0.58)"/>
        <stop offset="100%" stop-color="oklch(70% 0.11 24 / 0.22)"/>
      </radialGradient>
      <linearGradient id="wfp-design-leaf-wash" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="oklch(88% 0.035 145 / 0.42)"/>
        <stop offset="100%" stop-color="oklch(62% 0.065 145 / 0.56)"/>
      </linearGradient>
      <filter id="wfp-design-soft-shadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="0.55" stdDeviation="0.55" flood-color="oklch(44% 0.035 58 / 0.12)"/>
      </filter>
      <filter id="wfp-design-label-shadow" x="-20%" y="-30%" width="140%" height="160%">
        <feDropShadow dx="0" dy="0.14" stdDeviation="0.22" flood-color="oklch(45% 0.025 62 / 0.1)"/>
      </filter>
      <filter id="wfp-design-dot-paper" x="-40%" y="-40%" width="180%" height="180%">
        <feDropShadow dx="0" dy="0" stdDeviation="0.2" flood-color="oklch(99% 0.008 82 / 0.82)"/>
      </filter>
    </defs>
    ${renderStyles()}
    <rect class="wfp-design-paper" width="${model.page.width}" height="${model.page.height}"/>
    <rect class="wfp-design-paper-wash" width="${model.page.width}" height="${model.page.height}"/>
    ${renderBackgroundImage(model, options)}
    ${renderHeader(meta, model, options.coupleNames)}
    <rect class="wfp-design-content-frame"
      x="${formatNumber(contentFrame.x)}"
      y="${formatNumber(contentFrame.y)}"
      width="${formatNumber(contentFrame.width)}"
      height="${formatNumber(contentFrame.height)}"/>
    <g class="wfp-design-floor" data-layout-signature="${attr(model.layoutSignature)}">
      ${(model.venueElements ?? []).map(renderVenueElement).join('')}
      ${model.tables.map(table => renderTable(table, hasExplicitMainTable, showTableOccupancy)).join('')}
    </g>
    ${renderLegend(legendItems, model)}
  </svg>`;
}
