/**
 * P2-3: offline Service Worker across / and /wedding_seat/, Cloudflare Pages 308 redirect safety,
 * static-file direct navigation, offline lazy chunks, /api/donate exclusion, safe multi-tab update,
 * pre-update save-failure guard, and in-flow unobscured banner geometry.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import * as XLSX from 'xlsx';
import { openApp, openTab, readStore } from './lib.mjs';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

function workbookBuffer() {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['姓名', '桌次'], ['離線匯入客', '1桌']]), '名單');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}

async function waitForSwReady(page) {
  await page.waitForFunction(async () => {
    if (!('serviceWorker' in navigator)) return false;
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg.active && navigator.serviceWorker.controller);
  }, { timeout: 15000 });
}

async function bumpSwVersion(outDir, suffix = 'v2') {
  const swPath = join(outDir, 'sw.js');
  const originalSw = await readFile(swPath, 'utf8');
  const bumpedSw = originalSw.replace(
    /const CACHE_VERSION = "([^"]+)";/,
    `const CACHE_VERSION = "$1-${suffix}";`
  );
  assert.notEqual(bumpedSw, originalSw, 'must produce a distinct SW version');
  await writeFile(swPath, bumpedSw, 'utf8');
}

async function deployRenamedXlsxRelease(outDir, suffix = 'v2') {
  const assetsDir = join(outDir, 'assets');
  const names = await readdir(assetsDir);
  const oldXlsx = names.find(name => /^xlsx-.*\.js$/.test(name));
  assert.ok(oldXlsx, 'build must produce a hashed xlsx chunk');
  const nextXlsx = `xlsx-NEWHASH-${suffix}.js`;
  await rename(join(assetsDir, oldXlsx), join(assetsDir, nextXlsx));

  const targets = [
    ...names.filter(name => name.endsWith('.js') && name !== oldXlsx).map(name => join(assetsDir, name)),
    join(outDir, 'sw.js'),
    join(outDir, 'index.html'),
  ];
  for (const filePath of targets) {
    const content = await readFile(filePath, 'utf8');
    if (content.includes(oldXlsx)) {
      await writeFile(filePath, content.replaceAll(oldXlsx, nextXlsx), 'utf8');
    }
  }
  await bumpSwVersion(outDir, suffix);
  return { oldXlsx, nextXlsx };
}

/** Simulates Cloudflare Pages returning 308 Permanent Redirect for `<base>index.html` -> `<base>`. */
async function startCloudflare308Server(outDir, base) {
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const sockets = new Set();
  const server = createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (pathname === `${normalizedBase}index.html`) {
      res.writeHead(308, { Location: normalizedBase });
      res.end();
      return;
    }
    if (!pathname.startsWith(normalizedBase)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const relPath = pathname === normalizedBase ? 'index.html' : pathname.slice(normalizedBase.length);
    try {
      const body = await readFile(join(outDir, relPath));
      res.writeHead(200, { 'Content-Type': MIME_TYPES[extname(relPath)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  server.on('connection', socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}${normalizedBase}`,
    async stop() {
      for (const socket of sockets) socket.destroy();
      await new Promise(resolve => server.close(resolve));
    },
  };
}

async function addQuickGuest(page, name) {
  await page.locator('#btn-add-guest').click();
  await page.locator('#guest-name').waitFor();
  await page.locator('#guest-name').fill(name);
  await page.locator('.modal button[type="submit"]').click();
  await page.locator('#guest-name').waitFor({ state: 'detached' });
}

/** H1 + L1: Cloudflare Pages 308 redirect safety & direct static file navigation. */
async function verifyCloudflare308AndDirectStatic({ browser, outDir, base, log }) {
  const cf = await startCloudflare308Server(outDir, base);
  const app = await openApp(browser, cf.url);
  const { page, context } = app;
  const isWebKit = process.env.BROWSER_ENGINE === 'webkit';

  await waitForSwReady(page);

  // Every cached response (especially App Shell './' and 'index.html') must have redirected === false.
  const cacheAudit = await page.evaluate(async () => {
    const names = await caches.keys();
    const redirectedUrls = [];
    for (const name of names) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        const res = await cache.match(req, { ignoreVary: true });
        if (res?.redirected) redirectedUrls.push(req.url);
      }
    }
    const rootRes = await caches.match(new URL('./', location.href).href, { ignoreVary: true });
    const indexRes = await caches.match(new URL('index.html', location.href).href, { ignoreVary: true });
    return {
      redirectedUrls,
      hasRoot: Boolean(rootRes),
      rootRedirected: rootRes?.redirected ?? null,
      hasIndex: Boolean(indexRes),
      indexRedirected: indexRes?.redirected ?? null,
    };
  });
  assert.deepEqual(cacheAudit.redirectedUrls, [], `${base}: Cache Storage must not retain redirected responses`);
  assert.equal(cacheAudit.hasRoot, true, `${base}: scope root './' must be cached`);
  assert.equal(cacheAudit.rootRedirected, false, `${base}: cached root must have redirected=false`);
  assert.equal(cacheAudit.hasIndex, true, `${base}: index.html must be cached`);
  assert.equal(cacheAudit.indexRedirected, false, `${base}: cached index.html must have redirected=false`);

  // Online reload, query-param visit, and new tab must all succeed under 308 host
  await page.reload();
  await page.locator('.app-shell').waitFor();

  await page.goto(`${cf.url}?utm_source=line`);
  await page.locator('.app-shell').waitFor();

  const tab2 = await context.newPage();
  await tab2.goto(cf.url);
  await tab2.locator('.app-shell').waitFor();
  await tab2.close();

  // L1: Direct navigation to static precached files must serve their real MIME type, NOT index.html
  const manifestNav = await page.goto(`${cf.url}site.webmanifest`);
  assert.ok(manifestNav && manifestNav.ok(), `${base}: direct navigation to site.webmanifest must succeed`);
  const manifestCt = manifestNav.headers()['content-type'] ?? '';
  assert.doesNotMatch(manifestCt, /text\/html/i, `${base}: site.webmanifest must not fall back to HTML`);
  const manifestJson = JSON.parse(await manifestNav.text());
  assert.ok(manifestJson.name, `${base}: site.webmanifest body must be valid JSON manifest`);

  const pngNav = await page.goto(`${cf.url}floor-design-background/OUTPUT.png`);
  assert.ok(pngNav && pngNav.ok(), `${base}: direct navigation to OUTPUT.png must succeed`);
  assert.match(pngNav.headers()['content-type'] ?? '', /image\/png/i, `${base}: OUTPUT.png must serve image/png, not HTML`);

  // Return to App Shell, then go completely offline and verify reload still succeeds
  await page.goto(cf.url);
  await page.locator('.app-shell').waitFor();
  if (isWebKit) await cf.stop();
  else await context.setOffline(true);

  await page.reload();
  await page.locator('.app-shell').waitFor();

  if (!isWebKit) {
    await context.setOffline(false);
    await cf.stop();
  }
  await app.close({ allow: [/Failed to load resource|net::ERR_INTERNET_DISCONNECTED|Load failed|cancelled|offline/i] });
  log(`${base} Cloudflare 308 轉址（線上重整／?utm_source／新分頁／離線重整）與靜態檔直接瀏覽全部通過`);
}

async function verifyBase({ browser, current, base, log }) {
  const server = await current({ base });

  // Run H1 + L1 against the exact same production build for this base
  await verifyCloudflare308AndDirectStatic({ browser, outDir: server.outDir, base, log });

  const app = await openApp(browser, server.url);
  const { page, context } = app;

  await waitForSwReady(page);

  // Verify /api/donate/* is never intercepted/cached by SW while online
  const donateDir = join(server.outDir, 'api', 'donate');
  const donateFile = join(donateDir, 'ping.json');
  const donateUrl = `${base}api/donate/ping.json`;
  await mkdir(donateDir, { recursive: true });
  await writeFile(donateFile, JSON.stringify({ ok: true, seq: 1 }), 'utf8');
  const firstDonate = await page.evaluate(async url => (await fetch(url, { cache: 'no-store' })).json(), donateUrl);
  assert.equal(firstDonate.seq, 1, `${base}: /api/donate first fetch must reach live server`);

  await writeFile(donateFile, JSON.stringify({ ok: true, seq: 2 }), 'utf8');
  const secondDonate = await page.evaluate(async url => (await fetch(url, { cache: 'no-store' })).json(), donateUrl);
  assert.equal(secondDonate.seq, 2, `${base}: /api/donate second fetch must bypass SW cache and see updated response`);

  const cachedApiKeys = await page.evaluate(async () => {
    const names = await caches.keys();
    const hits = [];
    for (const name of names) {
      const cache = await caches.open(name);
      const reqs = await cache.keys();
      for (const req of reqs) {
        if (req.url.includes('/api/')) hits.push(req.url);
      }
    }
    return hits;
  });
  assert.deepEqual(cachedApiKeys, [], `${base}: Cache Storage must never store /api/ responses`);

  // ── Go offline! ───────────────────────────────────────────────────────────
  const isWebKit = process.env.BROWSER_ENGINE === 'webkit';
  const goOffline = async () => {
    if (isWebKit) await server.pause();
    else await context.setOffline(true);
  };
  const goOnline = async () => {
    if (isWebKit) await server.resume();
    else await context.setOffline(false);
  };

  await goOffline();

  // While offline, /api/donate/* must fail (never served from SW cache)
  const offlineDonateFailed = await page.evaluate(async url => {
    try {
      await fetch(url, { cache: 'no-store' });
      return false;
    } catch {
      return true;
    }
  }, donateUrl);
  assert.equal(offlineDonateFailed, true, `${base}: /api/donate must fail offline instead of serving cached data`);

  // Reload while completely offline
  await page.reload();
  await page.locator('.app-shell').waitFor();

  // Edit data offline (add a guest + add a table) and verify persistence across a second offline reload
  await openTab(page, '座位');
  const tablesBefore = await page.locator('.table-zone').count();
  await page.locator('#btn-add-table').click();
  await page.waitForFunction(expected => document.querySelectorAll('.table-zone').length === expected, tablesBefore + 1);
  await addQuickGuest(page, '離線手動賓客');
  await page.waitForTimeout(900);

  await page.reload();
  await page.locator('.app-shell').waitFor();
  const [snapOffline] = await readStore(page, 'eventSnapshots');
  assert.equal(snapOffline.appState.tables.length, tablesBefore + 1, `${base}: offline added table must persist in IndexedDB`);
  assert.ok(snapOffline.appState.guests.some(g => g.name === '離線手動賓客'), `${base}: offline added guest must persist in IndexedDB`);

  // Open previously lazy-loaded feature 1: Excel import (.xlsx -> xlsx lazy chunk) while offline!
  await openTab(page, '賓客');
  await page.getByRole('button', { name: '匯入賓客', exact: true }).first().click();
  await page.locator('.import-guests-modal__panel').waitFor();
  await page.locator('.import-guests-modal input[type="file"]').setInputFiles({
    name: '離線名單.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: workbookBuffer(),
  });
  await page.getByText('已載入 1 筆可匯入資料').waitFor();
  await page.getByRole('button', { name: '匯入全部表格資料' }).click();
  await page.locator('.import-preview').waitFor();
  await page.getByRole('button', { name: '確認匯入' }).click();
  await page.locator('.import-guests-modal__panel').waitFor({ state: 'detached' });

  // Open previously lazy-loaded feature 2: Floor design export modal while offline!
  await openTab(page, '總覽');
  await page.getByRole('button', { name: /^匯出設計圖/ }).click();
  await page.locator('.floor-export-modal').waitFor();
  await page.locator('[data-tour="floor-preview-close"]').first().click();
  await page.locator('.floor-export-modal').waitFor({ state: 'detached' });

  // Open previously lazy-loaded feature 3: Onboarding overlay while offline!
  await page.getByRole('button', { name: /新手引導|重看引導|開始引導/ }).first().click();
  await page.locator('[aria-labelledby="onboarding-step-title"]').first().waitFor();
  await page.keyboard.press('Escape');
  await page.locator('[aria-labelledby="onboarding-step-title"]').waitFor({ state: 'detached' });
  log(`${base} 離線重整、編輯寫入 IndexedDB 與三大延後載入功能（Excel／桌次圖匯出／新手引導）全數正常`);

  // ── Back online: deploy a bumped SW version and verify safe update prompt ─
  await goOnline();
  await bumpSwVersion(server.outDir, 'v2');

  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg?.update();
  });

  const banner = page.locator('[data-sw-update-banner="true"]');
  await banner.waitFor({ timeout: 15000 });
  assert.match(await banner.innerText(), /有新版本可用/);

  // Make one quick edit before clicking "立即更新" to ensure data flushes before reload
  await openTab(page, '座位');
  await addQuickGuest(page, '更新前待存賓客');

  const navPromise = page.waitForNavigation({ waitUntil: 'load', timeout: 15000 });
  await banner.getByRole('button', { name: '立即更新' }).click();
  await navPromise;
  await page.locator('.app-shell').waitFor();
  await waitForSwReady(page);
  assert.equal(await page.locator('[data-sw-update-banner="true"]').count(), 0, 'update banner must disappear after reload');

  const [snapAfterUpdate] = await readStore(page, 'eventSnapshots');
  assert.ok(snapAfterUpdate.appState.guests.some(g => g.name === '更新前待存賓客'), `${base}: edits made before clicking 立即更新 must survive update reload`);
  log(`${base} 新版 SW 顯示「有新版本可用」不強制重整，點擊「立即更新」先存檔再平滑切換新版本`);

  await app.close({ allow: [/Failed to load resource|net::ERR_INTERNET_DISCONNECTED|Load failed|cancelled|offline/i] });
  await server.close();
}

/** M1: Two-tab update with renamed lazy xlsx chunk — Tab B must not freeze and must load new chunk after reload. */
async function verifyMultiTabUpdate({ browser, current, log }) {
  const server = await current({ base: '/' });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-TW' });
  await context.addInitScript(() => localStorage.setItem('wedding-seat-onboarding-done', 'true'));
  const tabA = await openApp(browser, server.url, { context });
  await waitForSwReady(tabA.page);
  const tabB = await openApp(browser, server.url, { context });
  await waitForSwReady(tabB.page);
  await openTab(tabB.page, '座位');

  await deployRenamedXlsxRelease(server.outDir, 'multitab');
  await tabA.page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r?.update()));

  const bannerA = tabA.page.locator('[data-sw-update-banner="true"]');
  const bannerB = tabB.page.locator('[data-sw-update-banner="true"]');
  await bannerA.waitFor({ timeout: 15000 });
  await bannerB.waitFor({ timeout: 15000 });

  let bNavs = 0;
  tabB.page.on('framenavigated', frame => {
    if (frame === tabB.page.mainFrame()) bNavs += 1;
  });

  // Tab A applies update first
  const navA = tabA.page.waitForNavigation({ waitUntil: 'load', timeout: 15000 });
  await bannerA.getByRole('button', { name: '立即更新' }).click();
  await navA;
  await tabA.page.locator('.app-shell').waitFor();

  // Tab B must NOT auto-reload, and its banner must switch to external-activation state
  await tabB.page.waitForFunction(
    () => document.querySelector('[data-sw-update-banner="true"]')?.getAttribute('data-sw-update-source') === 'external',
    null,
    { timeout: 10000 }
  );
  assert.equal(bNavs, 0, 'Tab B must not auto-reload when Tab A applies update');

  // Edit in Tab B, then click 立即更新 in Tab B -> must flush & reload cleanly (never stuck in 更新中…)
  await addQuickGuest(tabB.page, '分頁B更新前賓客');
  const navB = tabB.page.waitForNavigation({ waitUntil: 'load', timeout: 15000 });
  await bannerB.getByRole('button', { name: '立即更新' }).click();
  await navB;
  await tabB.page.locator('.app-shell').waitFor();
  await waitForSwReady(tabB.page);
  assert.equal(await bannerB.count(), 0, 'Tab B update banner must clear after reload');

  const [snap] = await readStore(tabB.page, 'eventSnapshots');
  assert.ok(snap.appState.guests.some(g => g.name === '分頁B更新前賓客'), 'Tab B pending edit must survive update reload');

  // Verify lazy Excel export works cleanly on the newly hashed xlsx chunk after reload
  await openTab(tabB.page, '座位');
  const dlPromise = tabB.page.waitForEvent('download', { timeout: 15000 });
  await tabB.page.locator('#btn-export').click();
  await tabB.page.locator('#btn-export-csv').click();
  const dl = await dlPromise;
  assert.match(dl.suggestedFilename(), /\.xlsx$/i, 'Tab B lazy Excel export must succeed after reload');
  log('雙分頁更新：分頁 A 更新後，分頁 B 標示外部啟用、點「立即更新」先存檔並重載成功且延後載入 Excel 匯出正常');

  await context.close();
  await server.close();
}

/** L3: Pre-update save failure (version conflict & IndexedDB QuotaExceededError) must abort reload and unlock buttons. */
async function verifyUpdateAbortsOnSaveFailure({ browser, current, log }) {
  for (const mode of ['conflict', 'idb-quota']) {
    const server = await current({ base: '/' });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-TW' });
    await context.addInitScript(() => localStorage.setItem('wedding-seat-onboarding-done', 'true'));
    const tabA = await openApp(browser, server.url, { context });
    await waitForSwReady(tabA.page);
    await openTab(tabA.page, '座位');

    const dialogs = [];
    tabA.page.on('dialog', async dialog => {
      dialogs.push(dialog.type());
      await dialog.dismiss();
    });

    await bumpSwVersion(server.outDir, `fail-${mode}`);
    await tabA.page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r?.update()));
    const bannerA = tabA.page.locator('[data-sw-update-banner="true"]');
    await bannerA.waitFor({ timeout: 15000 });

    if (mode === 'conflict') {
      const tabB = await openApp(browser, server.url, { context });
      await openTab(tabB.page, '座位');
      await tabB.page.locator('#btn-add-table').click();
      await tabB.page.waitForTimeout(1000);
      await addQuickGuest(tabA.page, '衝突未存草稿');
      await tabA.page.getByRole('button', { name: '載入最新版' }).waitFor({ timeout: 10000 });
    } else {
      await tabA.page.evaluate(() => {
        IDBObjectStore.prototype.put = () => {
          throw new DOMException('quota', 'QuotaExceededError');
        };
      });
      await addQuickGuest(tabA.page, '配額未存草稿');
      await tabA.page.waitForTimeout(900);
    }

    let reloads = 0;
    tabA.page.on('framenavigated', frame => {
      if (frame === tabA.page.mainFrame()) reloads += 1;
    });

    await bannerA.getByRole('button', { name: '立即更新' }).click();
    await tabA.page.waitForTimeout(1200);

    assert.equal(reloads, 0, `${mode}: must NOT reload when save fails or conflict is active`);
    assert.deepEqual(dialogs, [], `${mode}: must NOT trigger beforeunload dialog`);
    assert.equal(await bannerA.count(), 1, `${mode}: banner must stay visible after aborted update`);
    const buttonState = await bannerA.locator('button').evaluateAll(els => els.map(el => [el.textContent.trim(), el.disabled]));
    assert.deepEqual(buttonState, [['立即更新', false], ['稍後再說', false]], `${mode}: update buttons must re-enable after abort`);

    const toastText = (await tabA.page.locator('[class*="toast"]').allInnerTexts()).join(' ');
    assert.match(toastText, /儲存衝突|儲存錯誤|儲存失敗|已取消更新/, `${mode}: must show clear Traditional Chinese error toast`);

    const bodyText = await tabA.page.locator('body').innerText();
    assert.ok(bodyText.includes(mode === 'conflict' ? '衝突未存草稿' : '配額未存草稿'), `${mode}: unsaved draft must remain on screen`);

    await context.close();
    await server.close();
  }
  log('儲存衝突與 IndexedDB 配額失敗時點擊「立即更新」會中止重載、顯示錯誤提示、保留草稿且按鈕不鎖死');
}

/** M2: In-flow SwUpdateBanner never obstructs mobile sheets, overview buttons, or desktop inputs, and meets size/contrast rules. */
async function verifyBannerUnobscuredGeometry({ browser, current, log }) {
  for (const [width, height] of [[375, 667], [390, 844], [1440, 900]]) {
    const viewServer = await current({ base: '/' });
    const isMobile = width <= 760;
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: isMobile,
      isMobile,
      locale: 'zh-TW',
    });
    await context.addInitScript(() => localStorage.setItem('wedding-seat-onboarding-done', 'true'));
    const app = await openApp(browser, viewServer.url, { context });
    const { page } = app;
    await waitForSwReady(page);

    // Seed an event with a guest via GuestDashboard (works identically on desktop and mobile)
    await openTab(page, '賓客');
    await page.getByRole('button', { name: /新增賓客|手動新增/ }).first().click();
    await page.locator('#guest-name').waitFor();
    await page.locator('#guest-name').fill('橫幅檢查賓客');
    await page.locator('.modal button[type="submit"]').click();
    await page.locator('#guest-name').waitFor({ state: 'detached' });
    await page.waitForTimeout(800);

    await bumpSwVersion(viewServer.outDir, `geom-${width}`);
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r?.update()));
    const banner = page.locator('[data-sw-update-banner="true"]');
    await banner.waitFor({ timeout: 15000 });

    // Check button touch target >= 44x44, gap >= 8px, zero horizontal overflow, and WCAG AA contrast >= 4.5
    const metrics = await page.evaluate(() => {
      const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const toRgb = color => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 1, 1);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
      };
      const luminance = color => {
        const [r, g, b] = toRgb(color).map(v => {
          const n = v / 255;
          return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const bgOf = el => {
        for (let cur = el; cur; cur = cur.parentElement) {
          const bg = getComputedStyle(cur).backgroundColor;
          if (bg && !/rgba\(.*, 0\)$|transparent/.test(bg)) return bg;
        }
        return 'rgb(255, 255, 255)';
      };
      const contrastOf = el => {
        const l1 = luminance(getComputedStyle(el).color);
        const l2 = luminance(bgOf(el));
        return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
      };
      const b = document.querySelector('[data-sw-update-banner="true"]');
      const buttons = [...b.querySelectorAll('button')].map(btn => {
        const r = btn.getBoundingClientRect();
        return { text: btn.textContent.trim(), left: r.left, right: r.right, width: r.width, height: r.height, contrast: contrastOf(btn) };
      });
      const textContrasts = [...b.querySelectorAll('strong, span')].map(contrastOf);
      const gap = buttons.length >= 2 ? Number((buttons[1].left - buttons[0].right).toFixed(1)) : 0;
      return {
        position: getComputedStyle(b).position,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        buttons,
        gap,
        textContrasts,
      };
    });

    assert.notEqual(metrics.position, 'fixed', `${width}x${height}: banner must be in-flow, not position: fixed`);
    assert.ok(metrics.overflow <= 0, `${width}x${height}: zero horizontal overflow (got ${metrics.overflow})`);
    for (const btn of metrics.buttons) {
      assert.ok(btn.width >= 44 && btn.height >= 44, `${width}x${height}: button "${btn.text}" must be >=44x44 (got ${btn.width}x${btn.height})`);
      assert.ok(btn.contrast >= 4.5, `${width}x${height}: button "${btn.text}" contrast must be >=4.5 (got ${btn.contrast})`);
    }
    assert.ok(metrics.gap >= 8, `${width}x${height}: adjacent banner button gap must be >=8px (got ${metrics.gap})`);
    for (const c of metrics.textContrasts) {
      assert.ok(c >= 4.5, `${width}x${height}: banner text contrast must be >=4.5 (got ${c})`);
    }

    const findCoveredControls = () => page.evaluate(() => {
      const b = document.querySelector('[data-sw-update-banner="true"]');
      const hits = [];
      for (const el of document.querySelectorAll('button, input, select, a[href]')) {
        if (b.contains(el) || el.closest('[inert]')) continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0 || getComputedStyle(el).visibility === 'hidden') continue;
        const x = r.x + r.width / 2;
        const y = r.y + r.height / 2;
        if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) continue;
        const topEl = document.elementFromPoint(x, y);
        if (topEl && b.contains(topEl)) {
          hits.push((el.getAttribute('aria-label') || el.textContent || el.id || el.tagName).trim().slice(0, 32));
        }
      }
      return hits;
    });

    for (const tab of ['總覽', '賓客', '座位']) {
      await openTab(page, tab);
      await page.waitForTimeout(250);
      assert.deepEqual(await findCoveredControls(), [], `${width}x${height} ${tab}: banner must not cover any interactive control`);
    }

    if (isMobile) {
      for (const sheetLabel of [/賓客/, /更多/]) {
        const navBtn = page.locator('.mobile-workspace__nav-item').filter({ hasText: sheetLabel }).first();
        await navBtn.click();
        await page.waitForTimeout(350);
        assert.deepEqual(await findCoveredControls(), [], `${width}x${height} sheet ${sheetLabel}: banner must not cover sheet buttons`);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(250);
      }
    } else {
      await openTab(page, '總覽');
      await page.locator('#dashboard-groom-name').waitFor();
      await page.locator('#dashboard-bride-name').waitFor();
      assert.deepEqual(await findCoveredControls(), [], `${width}x${height} overview couple inputs must not be covered`);
    }

    await context.close();
    await viewServer.close();
  }
  log('更新橫幅於 375×667、390×844、1440×900 採版面流內配置，全分頁與手機底部面板零遮擋、觸控尺寸與對比皆達標');
}

export default async function run({ browser, current, log }) {
  for (const base of ['/', '/wedding_seat/']) {
    await verifyBase({ browser, current, base, log });
  }
  await verifyMultiTabUpdate({ browser, current, log });
  await verifyUpdateAbortsOnSaveFailure({ browser, current, log });
  await verifyBannerUnobscuredGeometry({ browser, current, log });
}
