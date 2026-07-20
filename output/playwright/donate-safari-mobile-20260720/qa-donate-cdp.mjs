import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [chromePath, appUrl, artifactDir] = process.argv.slice(2);
if (!chromePath || !appUrl || !artifactDir) {
  throw new Error('Usage: node qa-donate-cdp.mjs <chromePath> <appUrl> <artifactDir>');
}

const debugPort = 9348;
const userDataDir = path.join(artifactDir, 'chrome-profile');
await rm(userDataDir, { recursive: true, force: true });
await mkdir(userDataDir, { recursive: true });

const chrome = spawn(chromePath, [
  '--headless=new',
  '--disable-gpu',
  '--disable-dev-shm-usage',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-networking',
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${userDataDir}`,
  'about:blank',
], { stdio: 'ignore' });

let chromeClosed = false;
chrome.on('exit', () => {
  chromeClosed = true;
});

async function stopChrome() {
  if (!chromeClosed) {
    chrome.kill('SIGTERM');
    await delay(300);
    if (!chromeClosed) chrome.kill('SIGKILL');
  }
}

async function main() {
try {
  await waitForChrome();
  const target = await fetchJson(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' });
  const cdp = await CdpClient.connect(target.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  const results = [];
  const mobileViewports = [
    { name: 'iphone-se', width: 375, height: 667 },
    { name: 'iphone-13', width: 390, height: 844 },
    { name: 'iphone-plus', width: 430, height: 932 },
    { name: 'breakpoint-mobile', width: 760, height: 900 },
  ];

  for (const viewport of mobileViewports) {
    results.push(await verifyMobile(cdp, viewport));
  }

  results.push(await verifyDesktop(cdp, { name: 'breakpoint-desktop', width: 761, height: 900 }));
  results.push(await verifyDesktop(cdp, { name: 'desktop-popover', width: 1024, height: 768 }));

  await cdp.close();
  await writeFile(path.join(artifactDir, 'qa-donate-cdp-results.json'), JSON.stringify(results, null, 2), 'utf8');
  console.log(JSON.stringify({ passed: true, results }, null, 2));
} finally {
  await stopChrome();
}
}

async function waitForChrome() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (chromeClosed) throw new Error('Chrome exited before CDP became ready.');
    try {
      await fetchJson(`http://127.0.0.1:${debugPort}/json/version`);
      return;
    } catch {
      await delay(250);
    }
  }
  throw new Error('Timed out waiting for Chrome CDP.');
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

async function preparePage(cdp, viewport, mobile) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: mobile ? 3 : 1,
    mobile,
    screenWidth: viewport.width,
    screenHeight: viewport.height,
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
  await cdp.send('Emulation.setUserAgentOverride', {
    userAgent: mobile
      ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
      : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
  });
  await cdp.send('Page.navigate', { url: `${appUrl}?qa=${Date.now()}-${viewport.name}` });
  await waitForExpression(cdp, `Boolean(document.querySelector('.app-shell__donate-button'))`);
  await waitForExpression(cdp, `Array.from(document.scripts).some(script => script.src.includes('/@vite/client'))`);
}

async function verifyMobile(cdp, viewport) {
  await preparePage(cdp, viewport, true);
  await evalOnPage(cdp, `document.querySelector('.app-shell__donate-button').click()`);
  await waitForExpression(cdp, `Boolean(document.querySelector('.donate-dialog[data-mobile-modal="true"] .donate-panel--mobile'))`);
  await evalOnPage(cdp, `Array.from(document.querySelectorAll('.donate-panel__preset')).find(button => button.textContent.includes('66'))?.click()`);
  const data = await evalOnPage(cdp, `(() => {
    const dialog = document.querySelector('.donate-dialog[data-mobile-modal="true"]');
    const panel = dialog?.querySelector('.donate-panel--mobile');
    const body = panel?.querySelector('.donate-panel__body');
    const actions = panel?.querySelector('.donate-panel__actions');
    const close = panel?.querySelector('.donate-panel__close');
    const cta = panel?.querySelector('.donate-panel__checkout-link');
    const presets = Array.from(panel?.querySelectorAll('.donate-panel__preset') ?? []);
    const rect = dialog?.getBoundingClientRect();
    const closeRect = close?.getBoundingClientRect();
    const ctaRect = cta?.getBoundingClientRect();
    const firstPresetRect = presets[0]?.getBoundingClientRect();
    const secondPresetRect = presets[1]?.getBoundingClientRect();
    const panelStyle = getComputedStyle(panel);
    const dialogStyle = getComputedStyle(dialog);
    const bodyStyle = getComputedStyle(body);
    const actionsStyle = getComputedStyle(actions);
    const isOpaque = color => {
      const normalized = String(color || '').trim().toLowerCase();
      if (!normalized || normalized === 'transparent') return false;
      if (normalized.startsWith('rgba(')) {
        const alpha = Number(normalized.slice(5, -1).split(',').pop().trim());
        return Number.isNaN(alpha) || alpha >= 1;
      }
      if (normalized.includes('/')) {
        const alphaText = normalized.split('/').pop().replace(')', '').trim();
        const alpha = alphaText.endsWith('%') ? Number(alphaText.slice(0, -1)) / 100 : Number(alphaText);
        return Number.isNaN(alpha) || alpha >= 1;
      }
      return true;
    };
    return {
      mode: 'mobile',
      viewport: { width: innerWidth, height: innerHeight, visualWidth: visualViewport?.width ?? null, visualHeight: visualViewport?.height ?? null },
      hasDialog: Boolean(dialog),
      hasPopover: Boolean(document.querySelector('.app-shell__donate-popover')),
      hasQrDom: Boolean(dialog?.querySelector('.donate-panel__qr, .donate-panel__qr-note, img[alt*="QR"], [aria-label*="QR"]')),
      dialogRect: rect ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height } : null,
      htmlScrollWidth: document.documentElement.scrollWidth,
      bodyOverflowY: bodyStyle.overflowY,
      bodyWebkitScroll: bodyStyle.webkitOverflowScrolling || bodyStyle.getPropertyValue('-webkit-overflow-scrolling'),
      actionsPosition: actionsStyle.position,
      panelBackground: panelStyle.backgroundColor,
      dialogBackground: dialogStyle.backgroundColor,
      panelOpaque: isOpaque(panelStyle.backgroundColor),
      dialogOpaque: isOpaque(dialogStyle.backgroundColor),
      closeSize: closeRect ? { width: closeRect.width, height: closeRect.height } : null,
      ctaSize: ctaRect ? { width: ctaRect.width, height: ctaRect.height } : null,
      ctaText: cta?.textContent.trim() ?? '',
      ctaTarget: cta?.target ?? '',
      ctaRel: cta?.rel ?? '',
      amountButtonCount: presets.length,
      amountGridTwoColumns: Boolean(firstPresetRect && secondPresetRect && Math.abs(firstPresetRect.top - secondPresetRect.top) < 2 && secondPresetRect.left > firstPresetRect.left),
      activeAmount: panel?.querySelector('.donate-panel__preset--active')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
    };
  })()`);

  assert(data.hasDialog, `${viewport.name}: mobile dialog missing`);
  assert(!data.hasPopover, `${viewport.name}: desktop popover rendered in mobile mode`);
  assert(!data.hasQrDom, `${viewport.name}: QR DOM should be absent on mobile`);
  assert(data.panelOpaque && data.dialogOpaque, `${viewport.name}: mobile backgrounds must be opaque`);
  assert(Math.abs(data.dialogRect.width - data.viewport.width) <= 2, `${viewport.name}: dialog width is not viewport width`);
  assert(Math.abs(data.dialogRect.height - data.viewport.height) <= 2, `${viewport.name}: dialog height is not viewport height`);
  assert(data.dialogRect.top <= 1 && data.dialogRect.left <= 1, `${viewport.name}: dialog is offset from viewport`);
  assert(data.htmlScrollWidth <= data.viewport.width + 1, `${viewport.name}: horizontal overflow detected`);
  assert(data.closeSize.width >= 44 && data.closeSize.height >= 44, `${viewport.name}: close button touch target too small`);
  assert(data.ctaSize.height >= 52, `${viewport.name}: CTA touch target too small`);
  assert(data.amountButtonCount === 4 && data.amountGridTwoColumns, `${viewport.name}: amount presets are not two-column mobile grid`);
  assert(data.ctaText.includes('NT$ 66'), `${viewport.name}: selected amount did not update CTA`);
  assert(data.ctaTarget === '_blank' && data.ctaRel.includes('noreferrer'), `${viewport.name}: payment link must open separately`);
  assert(data.bodyOverflowY === 'auto' || data.bodyOverflowY === 'scroll', `${viewport.name}: mobile body must be scrollable`);

  if (viewport.name === 'iphone-13') {
    const screenshot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(artifactDir, 'mobile-390x844-donate.png'), screenshot.data, 'base64');
  }

  await evalOnPage(cdp, `document.querySelector('.donate-panel__close').click()`);
  await waitForExpression(cdp, `!document.querySelector('.donate-dialog[data-mobile-modal="true"]')`);
  const focusReturned = await evalOnPage(cdp, `document.activeElement === document.querySelector('.app-shell__donate-button')`);
  assert(focusReturned, `${viewport.name}: focus did not return to donate button after close`);
  return data;
}

async function verifyDesktop(cdp, viewport) {
  await preparePage(cdp, viewport, false);
  await evalOnPage(cdp, `document.querySelector('.app-shell__donate-button').click()`);
  await waitForExpression(cdp, `Boolean(document.querySelector('.app-shell__donate-popover .donate-panel--popover'))`);
  const data = await evalOnPage(cdp, `(() => {
    const popover = document.querySelector('.app-shell__donate-popover');
    const panel = popover?.querySelector('.donate-panel--popover');
    const qr = popover?.querySelector('.donate-panel__qr img[alt*="QR"]');
    const style = getComputedStyle(popover);
    const rect = popover?.getBoundingClientRect();
    const isOpaque = color => {
      const normalized = String(color || '').trim().toLowerCase();
      if (!normalized || normalized === 'transparent') return false;
      if (normalized.startsWith('rgba(')) {
        const alpha = Number(normalized.slice(5, -1).split(',').pop().trim());
        return Number.isNaN(alpha) || alpha >= 1;
      }
      if (normalized.includes('/')) {
        const alphaText = normalized.split('/').pop().replace(')', '').trim();
        const alpha = alphaText.endsWith('%') ? Number(alphaText.slice(0, -1)) / 100 : Number(alphaText);
        return Number.isNaN(alpha) || alpha >= 1;
      }
      return true;
    };
    return {
      mode: 'desktop',
      viewport: { width: innerWidth, height: innerHeight },
      hasPopover: Boolean(popover),
      hasDialog: Boolean(document.querySelector('.donate-dialog[data-mobile-modal="true"]')),
      hasQr: Boolean(qr),
      popoverBackground: style.backgroundColor,
      popoverOpaque: isOpaque(style.backgroundColor),
      popoverRect: rect ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height } : null,
      htmlScrollWidth: document.documentElement.scrollWidth,
      ctaText: panel?.querySelector('.donate-panel__checkout-link')?.textContent.trim() ?? '',
    };
  })()`);

  assert(data.hasPopover, `${viewport.name}: desktop popover missing`);
  assert(!data.hasDialog, `${viewport.name}: mobile dialog rendered in desktop mode`);
  assert(data.hasQr, `${viewport.name}: desktop QR should remain visible`);
  assert(data.popoverOpaque, `${viewport.name}: desktop popover background must be opaque`);
  assert(data.htmlScrollWidth <= data.viewport.width + 1, `${viewport.name}: horizontal overflow detected`);

  if (viewport.name === 'breakpoint-desktop') {
    const screenshot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(artifactDir, 'desktop-761x900-donate.png'), screenshot.data, 'base64');
  }

  return data;
}

async function waitForExpression(cdp, expression, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const value = await evalOnPage(cdp, expression);
      if (value) return value;
    } catch {
      // Page may still be navigating.
    }
    await delay(100);
  }
  throw new Error(`Timed out waiting for expression: ${expression}`);
}

async function evalOnPage(cdp, expression) {
  const response = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (response.exceptionDetails) {
    const text = response.exceptionDetails.exception?.description || response.exceptionDetails.text;
    throw new Error(text);
  }
  return response.result.value;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

class CdpClient {
  static connect(url) {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      const client = new CdpClient(socket);
      socket.addEventListener('open', () => resolve(client), { once: true });
      socket.addEventListener('error', error => reject(error), { once: true });
    });
  }

  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (!message.id) return;
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result ?? {});
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    const payload = JSON.stringify({ id, method, params });
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(payload);
    });
  }

  close() {
    this.socket.close();
  }
}
await main();
