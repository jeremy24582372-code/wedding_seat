import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const appShellSource = read('src/components/AppShell.jsx');
const appShellCss = read('src/components/AppShell.css');
const donateDialogSource = read('src/components/DonateDialog.jsx');
const donatePanelSource = read('src/components/DonatePanel.jsx');
const donatePanelCss = read('src/components/DonatePanel.css');
const dialogFocusScopeSource = read('src/hooks/useDialogFocusScope.js');

function assertIncludes(source, fragments, message) {
  const missing = fragments.filter(fragment => !source.includes(fragment));
  assert.deepEqual(missing, [], `${message}; missing: ${missing.join(', ')}`);
}

function assertExcludes(source, fragments, message) {
  const present = fragments.filter(fragment => source.includes(fragment));
  assert.deepEqual(present, [], `${message}; unexpected: ${present.join(', ')}`);
}

function extractCssRule(source, selector) {
  const start = source.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `CSS selector not found: ${selector}`);

  const bodyStart = source.indexOf('{', start);
  let depth = 0;
  for (let index = bodyStart; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }

  assert.fail(`CSS selector has no closing brace: ${selector}`);
}

assertIncludes(appShellSource, [
  "import DonateDialog from './DonateDialog'",
  "import { useMobileWorkspaceMode } from '../hooks/useMobileWorkspaceMode'",
  'const isMobileDonate = useMobileWorkspaceMode()',
  'if (!donateOpen || isMobileDonate) return undefined',
  'donateOpen && !isMobileDonate',
  'donateOpen && isMobileDonate',
  "isMobileDonate ? 'app-shell-donate-dialog' : 'app-shell-donate-popover'",
  'aria-modal="false"',
  '<DonatePanel variant="popover" onRequestClose={handleDonateClose} />',
  '<DonateDialog onClose={handleDonateClose} returnFocusRef={donateButtonRef} />',
], 'AppShell must split Donate into a mobile modal and desktop popover at the existing 760px boundary');

assertIncludes(donateDialogSource, [
  "import { createPortal } from 'react-dom'",
  'useDialogFocusScope',
  'returnFocusRef',
  'data-mobile-modal="true"',
  'id="app-shell-donate-dialog"',
  'role="dialog"',
  'aria-modal="true"',
  'aria-labelledby="donate-panel-title"',
  'aria-describedby="donate-panel-intro donate-panel-description"',
  '<DonatePanel variant="mobile" onRequestClose={onClose} />',
  'document.body',
], 'Mobile Donate must render as an app-level accessible portal');
assert.equal(
  (donateDialogSource.match(/<DonatePanel/g) ?? []).length,
  1,
  'Mobile Donate dialog must render exactly one DonatePanel',
);

assertIncludes(donatePanelSource, [
  "variant = 'popover'",
  "const mobile = variant === 'mobile'",
  '{!mobile ? (',
  'QRCODE_66.png',
  'QRCODE_168.png',
  'QRCODE_520.png',
  'QRCODE_1314.png',
  'URL_66.txt?raw',
  'URL_168.txt?raw',
  'URL_520.txt?raw',
  'URL_1314.txt?raw',
  'const DEFAULT_AMOUNT = 168',
  'aria-pressed={active}',
  '已選',
  '選擇贊助金額',
  '以 NT$ {selectedDonateOption.amount} 前往綠界付款',
  'target="_blank"',
  'rel="noreferrer"',
  'mailto:',
  'CONTACT_EMAIL',
  '贊助訂單狀態',
  "return 'success'",
  "return 'danger'",
  "return 'warning'",
  "return 'neutral'",
], 'DonatePanel must keep the fixed ECPay contract while making mobile direct-payment-first');
assertExcludes(donatePanelSource, [
  'Donate 訂單',
  'donate-payment-method',
  'donate-custom-amount',
  "fetch('/api/donate/create'",
], 'DonatePanel must remain Traditional Chinese, fixed-amount, and isolated from checkout creation');

const desktopPopoverRule = extractCssRule(appShellCss, '.app-shell__donate-popover');
assertIncludes(desktopPopoverRule, [
  'position: absolute',
  'background: var(--color-bg-card)',
], 'Desktop Donate popover must stay anchored and fully opaque');
assertExcludes(desktopPopoverRule, [
  'background: var(--color-bg-surface)',
], 'Desktop Donate popover must not reuse the translucent shared surface');

const mobileDialogRule = extractCssRule(donatePanelCss, "html .donate-dialog[data-mobile-modal='true']");
assertIncludes(mobileDialogRule, [
  'top: var(--mobile-visual-viewport-offset-top, 0px)',
  'left: var(--mobile-visual-viewport-offset-left, 0px)',
  'width: var(--mobile-visual-viewport-width, 100vw)',
  'height: var(--mobile-visual-viewport-height, 100dvh)',
  'padding: 0',
  'overscroll-behavior: none',
  'background: var(--color-bg-card)',
], 'Mobile Donate modal must use the visible Safari viewport and an opaque full-screen surface');

assertIncludes(donatePanelCss, [
  '.donate-panel--mobile .donate-panel__head',
  '.donate-panel--mobile .donate-panel__body',
  '.donate-panel--mobile .donate-panel__actions',
  'env(safe-area-inset-top)',
  'env(safe-area-inset-right)',
  'env(safe-area-inset-bottom)',
  'env(safe-area-inset-left)',
  'overflow-y: auto',
  'grid-template-columns: repeat(2, minmax(0, 1fr))',
  'min-width: 44px',
  'min-height: 44px',
  'min-height: 52px',
  'font-size: var(--text-base)',
  '@media (prefers-reduced-motion: reduce)',
], 'Mobile Donate layout must keep safe areas, independent scrolling, touch targets, and readable text');

assertIncludes(dialogFocusScopeSource, [
  'returnFocusRef',
  'const preferredReturnTarget = returnFocusRef?.current',
  'preferredReturnTarget.isConnected',
], 'Shared dialog focus scope must support an explicit stable return target');

console.log('Donate Safari mobile source gate passed.');
