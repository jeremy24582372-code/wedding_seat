import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const modalSource = read('src/components/ImportGuestsModal.jsx');
const modalCss = read('src/components/ImportGuestsModal.css');

function assertIncludes(source, fragments, message) {
  for (const fragment of fragments) {
    assert.equal(source.includes(fragment), true, `${message}: missing ${fragment}`);
  }
}

function assertCssRuleIncludes(source, selector, fragments, message) {
  const bodies = [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, rawSelectors]) =>
      rawSelectors
        .split(',')
        .map(item => item.trim().replace(/\s+/g, ' '))
        .includes(selector.trim().replace(/\s+/g, ' '))
    )
    .map(([, , body]) => body);
  assert.equal(
    bodies.some(body => fragments.every(fragment => body.includes(fragment))),
    true,
    message
  );
}

function extractCssBlock(source, marker) {
  const markerIndex = source.indexOf(marker);
  assert.notEqual(markerIndex, -1, `Missing CSS block: ${marker}`);
  const openBraceIndex = source.indexOf('{', markerIndex);
  assert.notEqual(openBraceIndex, -1, `Missing opening brace for CSS block: ${marker}`);

  let depth = 0;
  for (let index = openBraceIndex; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] !== '}') continue;
    depth -= 1;
    if (depth === 0) return source.slice(openBraceIndex + 1, index);
  }

  assert.fail(`Missing closing brace for CSS block: ${marker}`);
}

assertIncludes(modalSource, [
  'const closeButtonRef = useRef(null)',
  'useDialogFocusScope({ containerRef: panelRef, initialFocusRef: closeButtonRef, onClose })',
  'ref={closeButtonRef}',
], 'ImportGuestsModal must initially focus its close button');

assert.equal(
  modalSource.includes('firstCellRef'),
  false,
  'ImportGuestsModal must not retain a first-cell autofocus ref'
);

assert.equal(
  modalSource.split('className="import-guests-modal__checkbox-target"').length - 1,
  2,
  'ImportGuestsModal must wrap header and row checkboxes in touch-sized labels'
);

const requirementsIndex = modalSource.indexOf('className="import-guests-modal__requirements"');
const sheetsIndex = modalSource.indexOf('className="import-guests-modal__sheets"');
const pasteIndex = modalSource.indexOf('className="import-guests-modal__paste"');
assert.equal(
  requirementsIndex >= 0 && requirementsIndex < sheetsIndex && sheetsIndex < pasteIndex,
  true,
  'ImportGuestsModal must preserve requirements -> sheets -> paste DOM order'
);

for (const className of [
  'import-guests-modal__requirements',
  'import-guests-modal__sheets',
  'import-guests-modal__paste',
]) {
  assert.equal(
    modalSource.split(`className="${className}"`).length - 1,
    1,
    `${className} must render exactly once`
  );
}

assertIncludes(modalCss, [
  '@media (width <= 760px)',
  '@media (560px <= width <= 760px)',
], 'ImportGuestsModal must define strict mobile presentation breakpoints');

const mobileCss = extractCssBlock(modalCss, '@media (width <= 760px)');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__header', [
  'display: grid',
  'grid-template-columns: minmax(0, 1fr) auto',
  'padding: var(--space-4)',
], 'Mobile import header must stay compact with a dedicated close target');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__header .btn', [
  'min-width: 44px',
  'min-height: 44px',
], 'Mobile import close control must be touch sized');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__body', [
  'grid-template-columns: 1fr',
  'gap: var(--space-3)',
  'padding: var(--space-3)',
], 'Mobile import body must use one ordered compact column');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__url-field input', [
  'min-height: 44px',
  'font-size: 16px',
], 'Mobile import URL fields must avoid Safari input zoom and undersized targets');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__url-field select', [
  'min-height: 44px',
  'font-size: 16px',
], 'Mobile import sheet selector must avoid Safari input zoom and undersized targets');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__paste', [
  'min-height: auto',
], 'Mobile paste section must not keep the desktop 560px minimum');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__spreadsheet', [
  'height: clamp(260px, 38dvh, 360px)',
  'min-height: 0',
  'max-height: none',
  'overscroll-behavior: contain',
  '-webkit-overflow-scrolling: touch',
], 'Mobile spreadsheet must own contained two-axis scrolling');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__spreadsheet table', [
  'width: 100%',
  'min-width: 668px',
], 'Mobile spreadsheet must use a compact readable minimum width covering all 5 columns');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__checkbox-col', [
  'width: 52px',
], 'Mobile spreadsheet checkbox column must fit its touch target without growing');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__row-number-col', [
  'width: 40px',
], 'Mobile spreadsheet row numbers must stay compact');

for (const [selector, width] of [
  ['.import-guests-modal__column-name', '144px'],
  ['.import-guests-modal__column-category', '136px'],
  ['.import-guests-modal__column-tableLabel', '96px'],
  ['.import-guests-modal__column-headcount', '80px'],
  ['.import-guests-modal__column-diet', '120px'],
]) {
  assertCssRuleIncludes(mobileCss, selector, [
    `width: ${width}`,
  ], `${selector} must use the approved mobile width`);
}

assertCssRuleIncludes(mobileCss, '.import-guests-modal__spreadsheet th', [
  'height: 52px',
], 'Mobile spreadsheet headers must stay compact and fit the select-all target');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__spreadsheet td', [
  'height: 52px',
], 'Mobile spreadsheet rows must preserve 44px inputs with 8px separation');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__spreadsheet input', [
  'height: 44px',
  'margin: 4px',
  'width: calc(100% - 8px)',
  'padding-inline: var(--space-2)',
  'font-size: 16px',
], 'Mobile spreadsheet inputs must expose 44px targets with visible separation');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__spreadsheet tbody tr', [
  'contain-intrinsic-size: 0 52px',
], 'Mobile virtualized spreadsheet rows must reserve their rendered height');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__checkbox-target', [
  'width: 44px',
  'height: 44px',
  'margin: 4px',
  'touch-action: manipulation',
], 'Mobile checkbox labels must provide a 44px touch target');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__checkbox-cell input[type="checkbox"]', [
  'width: 20px',
  'height: 20px',
  'margin: 0',
  'padding: 0',
], 'Mobile spreadsheet checkboxes must stay visually compact inside the touch target');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__spreadsheet .import-guests-modal__checkbox-cell', [
  'padding: 0',
], 'Checkbox cells must not inherit header padding that widens the column');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__row-toolbar .btn', [
  'min-height: 44px',
], 'Mobile row tools must be touch sized');

assertCssRuleIncludes(mobileCss, '.import-guests-modal__footer', [
  'display: grid',
  'grid-template-columns: repeat(2, minmax(0, 1fr))',
  'padding-bottom: max(var(--space-3), env(safe-area-inset-bottom))',
], 'Mobile footer must keep cancel then import actions visible in one row');

console.log('Mobile import guests presentation smoke passed.');
