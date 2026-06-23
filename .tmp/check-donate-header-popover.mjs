import { readFileSync } from 'node:fs';

function read(path) {
  return readFileSync(path, 'utf8');
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const appShell = read('src/components/AppShell.jsx');
const dashboard = read('src/components/DashboardHome.jsx');
const dashboardCss = read('src/components/DashboardHome.css');
const donate = read('src/components/DonatePanel.jsx');
const donateCss = read('src/components/DonatePanel.css');

assert(!/DonatePanel|dashboard-home__panel--donate/.test(dashboard), 'DashboardHome must not render Donate.');
assert(!/dashboard-home__donate/.test(dashboardCss), 'DashboardHome CSS must not contain Donate classes.');

const donateIndex = appShell.indexOf('app-shell__donate-menu');
const statusIndex = appShell.indexOf('app-shell__status-pill');
assert(donateIndex >= 0, 'AppShell must render Donate menu.');
assert(statusIndex >= 0, 'AppShell must render local status pill.');
assert(donateIndex < statusIndex, 'Donate menu must appear before local status pill.');

for (const needle of [
  'aria-haspopup="dialog"',
  'role="dialog"',
  "document.addEventListener('pointerdown'",
  "event.key !== 'Escape'",
  'hasDonateReturnParams',
]) {
  assert(appShell.includes(needle), `Missing AppShell contract: ${needle}`);
}

for (const needle of [
  'donate-panel',
  'data-autofocus',
  '關閉自願贊助',
  'Donate 只建立金流訂單',
  '前往綠界付款',
]) {
  assert(donate.includes(needle), `Missing DonatePanel contract: ${needle}`);
}

for (const needle of [
  '.donate-panel__presets',
  'var(--color-accent)',
  'var(--focus-ring)',
]) {
  assert(donateCss.includes(needle), `Missing DonatePanel CSS contract: ${needle}`);
}

console.log('Donate header popover static check passed.');