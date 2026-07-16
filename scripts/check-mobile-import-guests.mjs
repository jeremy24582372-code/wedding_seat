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
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const bodies = [...source.matchAll(new RegExp(`${escapedSelector}\\s*\\{([^{}]*)\\}`, 'g'))]
    .map(match => match[1]);
  assert.equal(
    bodies.some(body => fragments.every(fragment => body.includes(fragment))),
    true,
    message
  );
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

assertCssRuleIncludes(modalCss, '.import-guests-modal__header', [
  'display: grid',
  'grid-template-columns: minmax(0, 1fr) auto',
  'padding: var(--space-4)',
], 'Mobile import header must stay compact with a dedicated close target');

assertCssRuleIncludes(modalCss, '.import-guests-modal__header .btn', [
  'min-width: 44px',
  'min-height: 44px',
], 'Mobile import close control must be touch sized');

assertCssRuleIncludes(modalCss, '.import-guests-modal__body', [
  'grid-template-columns: 1fr',
  'gap: var(--space-3)',
  'padding: var(--space-3)',
], 'Mobile import body must use one ordered compact column');

assertCssRuleIncludes(modalCss, '.import-guests-modal__url-field input', [
  'min-height: 44px',
  'font-size: 16px',
], 'Mobile import URL fields must avoid Safari input zoom and undersized targets');

assertCssRuleIncludes(modalCss, '.import-guests-modal__paste', [
  'min-height: auto',
], 'Mobile paste section must not keep the desktop 560px minimum');

assertCssRuleIncludes(modalCss, '.import-guests-modal__spreadsheet', [
  'min-height: clamp(280px, 42dvh, 420px)',
  'max-height: min(48dvh, 520px)',
  'overscroll-behavior: contain',
  '-webkit-overflow-scrolling: touch',
], 'Mobile spreadsheet must own contained two-axis scrolling');

assertCssRuleIncludes(modalCss, '.import-guests-modal__spreadsheet input', [
  'height: 44px',
  'margin: 4px',
  'width: calc(100% - 8px)',
  'font-size: 16px',
], 'Mobile spreadsheet inputs must expose 44px targets with visible separation');

assertCssRuleIncludes(modalCss, '.import-guests-modal__checkbox-cell input[type="checkbox"]', [
  'width: 44px',
  'height: 44px',
], 'Mobile spreadsheet checkboxes must expose a 44px hit area');

assertCssRuleIncludes(modalCss, '.import-guests-modal__row-toolbar .btn', [
  'min-height: 44px',
], 'Mobile row tools must be touch sized');

assertCssRuleIncludes(modalCss, '.import-guests-modal__footer', [
  'display: grid',
  'grid-template-columns: repeat(2, minmax(0, 1fr))',
  'padding-bottom: max(var(--space-3), env(safe-area-inset-bottom))',
], 'Mobile footer must keep cancel then import actions visible in one row');

console.log('Mobile import guests presentation smoke passed.');
