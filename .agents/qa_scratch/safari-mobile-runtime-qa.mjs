import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/jerem/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const baseUrl = 'http://127.0.0.1:5175/wedding_seat/';
const chromePath = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const outputDir = resolve('.agents/qa_scratch');
const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--disable-gpu'],
});

const errors = [];
const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  screen: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  hasTouch: true,
  isMobile: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
});

await mobileContext.addInitScript(() => {
  localStorage.setItem('wedding-seat-onboarding-done', 'true');

  const listeners = new Map();
  const viewport = {
    width: window.innerWidth,
    height: window.innerHeight,
    offsetTop: 0,
    offsetLeft: 0,
    scale: 1,
    addEventListener(type, callback) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(callback);
    },
    removeEventListener(type, callback) {
      listeners.get(type)?.delete(callback);
    },
  };

  try {
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: viewport,
    });
  } catch {
    return;
  }

  window.__setTestVisualViewport = next => {
    Object.assign(viewport, next);
    listeners.get('resize')?.forEach(callback => callback());
    listeners.get('scroll')?.forEach(callback => callback());
  };
});

const page = await mobileContext.newPage();
page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
page.on('console', message => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`);
});

await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: /座位圖/ }).click();
await page.locator('.floor-plan').waitFor();

const collapsedControls = await page.evaluate(() => {
  const toggle = document.querySelector('.floor-plan__controls-toggle');
  const advanced = document.querySelector('.floor-plan__advanced-controls');
  const rect = toggle.getBoundingClientRect();
  return {
    toggleWidth: rect.width,
    toggleHeight: rect.height,
    advancedHidden: advanced.hidden,
    focusableAdvanced: advanced.querySelectorAll('button:not(:disabled), input:not(:disabled)').length,
  };
});
assert.equal(collapsedControls.advancedHidden, true);
assert.ok(collapsedControls.toggleWidth >= 44 && collapsedControls.toggleHeight >= 44);

await page.locator('.floor-plan__controls-toggle').click();
await page.getByRole('button', { name: '縮小' }).click();
await page.locator('.floor-plan__edit-zoom-notice').waitFor();

const overviewMode = await page.evaluate(() => {
  const seat = document.querySelector('.table-zone__seat');
  const noticeButton = document.querySelector('.floor-plan__edit-zoom-notice button');
  const noticeRect = noticeButton.getBoundingClientRect();
  return {
    zoom: document.querySelector('.floor-plan__zoom-label')?.textContent,
    seatDisabled: seat?.getAttribute('aria-disabled'),
    seatPointerEvents: getComputedStyle(seat).pointerEvents,
    noticeWidth: noticeRect.width,
    noticeHeight: noticeRect.height,
  };
});
assert.equal(overviewMode.zoom, '75%');
assert.equal(overviewMode.seatDisabled, 'true');
assert.equal(overviewMode.seatPointerEvents, 'none');
assert.ok(overviewMode.noticeWidth >= 44 && overviewMode.noticeHeight >= 44);

await page.locator('.floor-plan__edit-zoom-notice button').click();
await page.waitForFunction(() => document.querySelector('.floor-plan__zoom-label')?.textContent === '85%');
const editMode = await page.evaluate(() => {
  const seat = document.querySelector('.table-zone__seat');
  const rect = seat.getBoundingClientRect();
  return {
    width: rect.width,
    height: rect.height,
    disabled: seat.getAttribute('aria-disabled'),
    settingsDisplay: getComputedStyle(document.querySelector('.table-zone__settings')).display,
  };
});
assert.ok(editMode.width >= 44 && editMode.height >= 44);
assert.notEqual(editMode.disabled, 'true');
assert.equal(editMode.settingsDisplay, 'none');

await page.locator('.floor-plan__controls-toggle').click();
await page.screenshot({ path: resolve(outputDir, 'wedding-seat-safari-mobile-390-final.png'), fullPage: false });

await page.getByRole('button', { name: '更多', exact: true }).click();
await page.locator('#mobile-more-sheet.seating-workspace__mobile-sheet--active').waitFor();
await page.locator('#btn-canvas-settings').click();
await page.locator('[data-mobile-modal="true"] [role="dialog"]').waitFor();
await page.evaluate(() => window.__setTestVisualViewport?.({ width: 390, height: 480, offsetTop: 80, offsetLeft: 0, scale: 1 }));
await page.waitForFunction(() => document.documentElement.dataset.mobileKeyboardOpen === 'true');

const keyboardModal = await page.evaluate(() => {
  const surface = document.querySelector('[data-mobile-modal="true"]');
  const rect = surface.getBoundingClientRect();
  const focused = document.activeElement;
  return {
    top: rect.top,
    height: rect.height,
    width: rect.width,
    focusedInside: surface.contains(focused),
    rootHeight: getComputedStyle(document.documentElement).getPropertyValue('--mobile-visual-viewport-height').trim(),
    rootTop: getComputedStyle(document.documentElement).getPropertyValue('--mobile-visual-viewport-offset-top').trim(),
  };
});
assert.ok(Math.abs(keyboardModal.top - 80) < 1);
assert.ok(Math.abs(keyboardModal.height - 480) < 1);
assert.equal(keyboardModal.rootHeight, '480px');
assert.equal(keyboardModal.rootTop, '80px');
assert.equal(keyboardModal.focusedInside, true);

await page.evaluate(() => {
  const nestedDialog = document.createElement('div');
  nestedDialog.id = 'qa-nested-dialog';
  nestedDialog.setAttribute('role', 'dialog');
  nestedDialog.setAttribute('aria-modal', 'true');
  nestedDialog.innerHTML = '<button id="qa-nested-first">第一個</button><button id="qa-nested-second">第二個</button>';
  document.body.append(nestedDialog);
  nestedDialog.querySelector('#qa-nested-first').focus();
});
await page.keyboard.press('Tab');
assert.equal(
  await page.evaluate(() => document.activeElement?.id),
  'qa-nested-second',
  'The parent focus scope must yield Tab to a nested aria-modal dialog'
);
await page.evaluate(() => {
  document.querySelector('#qa-nested-dialog')?.remove();
  document.querySelector('[data-mobile-modal="true"] button')?.focus({ preventScroll: true });
});

await page.keyboard.press('Shift+Tab');
assert.equal(await page.evaluate(() => document.querySelector('[data-mobile-modal="true"]').contains(document.activeElement)), true);
await page.keyboard.press('Escape');
await page.locator('[data-mobile-modal="true"]').waitFor({ state: 'detached' });
assert.equal(await page.locator('#mobile-more-sheet').getAttribute('role'), 'region');
assert.equal(await page.evaluate(() => document.activeElement?.id), 'btn-canvas-settings');

await page.evaluate(() => window.__setTestVisualViewport?.({ width: 390, height: 844, offsetTop: 0, offsetLeft: 0, scale: 1 }));
await page.waitForFunction(() => !document.documentElement.dataset.mobileKeyboardOpen);

await page.locator('#btn-add-guest').click();
await page.locator('#guest-name').waitFor();
assert.equal(await page.locator('#guest-name').evaluate(element => getComputedStyle(element).fontSize), '16px');
assert.equal(await page.evaluate(() => document.activeElement?.id), 'guest-name');
await page.keyboard.press('Escape');
await page.locator('#guest-name').waitFor({ state: 'detached' });
assert.equal(await page.evaluate(() => document.activeElement?.id), 'btn-add-guest');

await page.locator('#btn-import-sheets').click();
await page.locator('.import-guests-modal__panel').waitFor();
const importFonts = await page.locator('.import-guests-modal__panel').evaluate(panel => (
  Array.from(panel.querySelectorAll('input:not([type="checkbox"]), select')).slice(0, 8).map(element => getComputedStyle(element).fontSize)
));
assert.equal(importFonts.every(fontSize => fontSize === '16px'), true);
await page.keyboard.press('Escape');
await page.locator('.import-guests-modal__panel').waitFor({ state: 'detached' });
assert.equal(await page.evaluate(() => document.activeElement?.id), 'btn-import-sheets');

await page.locator('#btn-auto-seat').click();
await page.locator('.auto-seat-modal__panel').waitFor();
const autoSeatFonts = await page.locator('.auto-seat-modal__panel').evaluate(panel => (
  Array.from(panel.querySelectorAll('input, select')).map(element => getComputedStyle(element).fontSize)
));
assert.equal(autoSeatFonts.every(fontSize => fontSize === '16px'), true);
await page.keyboard.press('Escape');
await page.locator('.auto-seat-modal__panel').waitFor({ state: 'detached' });
assert.equal(await page.evaluate(() => document.activeElement?.id), 'btn-auto-seat');

await page.screenshot({ path: resolve(outputDir, 'wedding-seat-safari-mobile-more-390-final.png'), fullPage: false });
await page.keyboard.press('Escape');
await page.waitForFunction(() => !document.querySelector('#mobile-more-sheet')?.classList.contains('seating-workspace__mobile-sheet--active'));

const matrix = [];
for (const [width, height] of [[375, 667], [390, 844], [430, 932], [760, 900], [761, 900], [844, 390], [932, 430]]) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(80);
  matrix.push(await page.evaluate(({ width, height }) => {
    const nav = document.querySelector('.mobile-workspace__nav');
    const toggle = document.querySelector('.floor-plan__controls-toggle');
    const advancedControls = document.querySelector('.floor-plan__advanced-controls');
    const shell = document.querySelector('.app-shell');
    const floorRect = document.querySelector('.floor-plan').getBoundingClientRect();
    const statusRect = document.querySelector('.seating-workspace__statusbar').getBoundingClientRect();
    const sidebarRect = document.querySelector('.seating-workspace .app-sidebar').getBoundingClientRect();
    const headerRect = shell.querySelector('.app-shell__header').getBoundingClientRect();
    const tabsRect = shell.querySelector('.planner-tabs').getBoundingClientRect();
    const shellMainRect = shell.querySelector('.app-shell__main').getBoundingClientRect();
    const contentRect = shell.querySelector('.app-shell__content').getBoundingClientRect();
    const workspaceRect = document.querySelector('.seating-workspace').getBoundingClientRect();
    const toolbarRect = document.querySelector('.seating-workspace__toolbar-surface').getBoundingClientRect();
    const layoutRect = document.querySelector('.seating-workspace__layout').getBoundingClientRect();
    const objectsRect = document.querySelector('.seating-workspace__objects-surface').getBoundingClientRect();
    return {
      width,
      height,
      navDisplay: getComputedStyle(nav).display,
      toggleDisplay: getComputedStyle(toggle).display,
      advancedControlsDisplay: getComputedStyle(advancedControls).display,
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      shellPaddingLeft: parseFloat(getComputedStyle(shell.querySelector('.app-shell__header')).paddingLeft),
      activeSheetCount: document.querySelectorAll('.seating-workspace__mobile-sheet--active').length,
      floorTop: floorRect.top,
      floorHeight: floorRect.height,
      floorVisibleHeight: Math.max(0, Math.min(floorRect.bottom, height) - Math.max(floorRect.top, 0)),
      statusTop: statusRect.top,
      statusHeight: statusRect.height,
      sidebarTop: sidebarRect.top,
      sidebarHeight: sidebarRect.height,
      headerHeight: headerRect.height,
      tabsHeight: tabsRect.height,
      shellMainTop: shellMainRect.top,
      shellMainHeight: shellMainRect.height,
      contentHeight: contentRect.height,
      workspaceTop: workspaceRect.top,
      workspaceHeight: workspaceRect.height,
      toolbarHeight: toolbarRect.height,
      layoutTop: layoutRect.top,
      layoutHeight: layoutRect.height,
      objectsSurfaceHeight: objectsRect.height,
    };
  }, { width, height }));
  if (width === 844 && height === 390) {
    await page.screenshot({ path: resolve(outputDir, 'wedding-seat-safari-landscape-844-final.png'), fullPage: false });
  }
}

for (const entry of matrix) {
  assert.equal(entry.overflowX, 0);
  assert.equal(entry.activeSheetCount, 0);
  if (entry.width <= 760) {
    assert.notEqual(entry.navDisplay, 'none');
    assert.notEqual(entry.toggleDisplay, 'none');
  } else {
    assert.equal(entry.navDisplay, 'none');
    const shortLandscape = entry.width <= 1024 && entry.height <= 500;
    if (shortLandscape) {
      assert.notEqual(entry.toggleDisplay, 'none');
      assert.equal(entry.advancedControlsDisplay, 'none');
    } else {
      assert.equal(entry.toggleDisplay, 'none');
    }
    assert.ok(entry.shellPaddingLeft >= (entry.width >= 844 ? 24 : 16));
    assert.ok(
      entry.floorVisibleHeight >= 120,
      `${entry.width}x${entry.height} must keep at least 120px of the seating canvas visible; got ${entry.floorVisibleHeight}`
    );
  }
}

const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await desktopContext.addInitScript(() => localStorage.setItem('wedding-seat-onboarding-done', 'true'));
const desktopPage = await desktopContext.newPage();
desktopPage.on('pageerror', error => errors.push(`desktop pageerror: ${error.message}`));
await desktopPage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
await desktopPage.getByRole('button', { name: /座位圖/ }).click();
await desktopPage.locator('.floor-plan').waitFor();
assert.equal(await desktopPage.locator('.floor-plan__advanced-controls').getAttribute('hidden'), null);
await desktopPage.screenshot({ path: resolve(outputDir, 'wedding-seat-desktop-1440-final.png'), fullPage: false });
await desktopContext.close();

assert.deepEqual(errors, []);
console.log(JSON.stringify({ collapsedControls, overviewMode, editMode, keyboardModal, matrix }, null, 2));

await mobileContext.close();
await browser.close();
