/**
 * P1-6: what a returning visitor downloads, and that the parts fetched on demand work,
 * fail visibly and can be retried, under both hosting bases.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import * as XLSX from 'xlsx';
import { openApp, openTab } from './lib.mjs';

const LAZY = /\/(xlsx|FloorDesignExportModal|OnboardingOverlay)-[\w-]+\.js/;

function workbookBuffer() {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['姓名', '桌次'], ['試算表客', '1桌']]), '名單');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}

/** Fails every download of one chunk until `restore` is called. */
async function breakChunk(page, name) {
  const pattern = new RegExp(`/${name}-[\\w-]+\\.js`);
  await page.route(pattern, route => route.abort());
  return () => page.unroute(pattern);
}

const spreadsheetInput = page => page.locator('.import-guests-modal input[type="file"]');

async function openImport(page) {
  await openTab(page, '賓客');
  await page.getByRole('button', { name: '匯入賓客', exact: true }).first().click();
  await page.locator('.import-guests-modal__panel').waitFor();
}

async function openExportItem(page, id) {
  await openTab(page, '座位');
  await page.locator('#btn-export').click();
  await page.locator(`#${id}`).click();
}

async function disableServiceWorker(context) {
  // Prevent SW registration in this context so uncached lazy-chunk network failures
  // can be intercepted reliably on both Chromium and WebKit.
  await context.addInitScript(() => {
    if (navigator.serviceWorker) {
      navigator.serviceWorker.register = () => new Promise(() => {});
    }
  });
}

async function returningVisitor({ browser, server, base, log }) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-TW', acceptDownloads: true });
  await context.addInitScript(() => localStorage.setItem('wedding-seat-onboarding-done', 'true'));
  await disableServiceWorker(context);
  const app = await openApp(browser, server.url, { context });
  const { page } = app;
  const scripts = [];
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname;
    if (/\.js($|\?)/.test(request.url()) && !pathname.endsWith('/sw.js')) scripts.push(pathname);
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.app-shell').waitFor();

  assert.ok(scripts.length > 0 && scripts.every(path => path.startsWith(`${base}assets/`)), scripts.join());
  assert.equal(scripts.filter(path => LAZY.test(path)).length, 0, scripts.join());
  let gzip = 0;
  for (const path of scripts) gzip += gzipSync(await readFile(join(server.outDir, path.slice(base.length)))).length;
  assert.ok(gzip < 300_000, `${gzip}`);
  const images = await page.evaluate(() => performance.getEntriesByType('resource').filter(entry => /logo.*\.png|app-icon\.png/.test(entry.name)).length);
  assert.equal(images, 0);
  log(`${base} 首次載入 JS ${scripts.length} 個檔案，gzip ${(gzip / 1000).toFixed(1)} kB；未下載 xlsx／匯出／引導與大型 logo`);

  // ── Excel reader: failure, then retry with the same file ──────────────────
  let restore = await breakChunk(page, 'xlsx');
  await openImport(page);
  const file = { name: '名單.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: workbookBuffer() };
  await spreadsheetInput(page).setInputFiles(file);
  await page.getByText('Excel 讀取元件載入失敗').waitFor();
  await restore();
  await page.getByRole('button', { name: '重試讀取 名單.xlsx' }).click();
  const loaded = page.getByText('已載入 1 筆可匯入資料');
  await loaded.or(page.getByText('Excel 讀取元件仍無法載入')).waitFor();
  const needsReload = !await loaded.isVisible();
  if (needsReload) {
    // Safari keeps the failure until the page is reloaded.
    await page.getByRole('button', { name: '重新整理頁面' }).click();
    await page.locator('.app-shell').waitFor();
    await openImport(page);
    await spreadsheetInput(page).setInputFiles(file);
    await loaded.waitFor();
  }
  await page.getByRole('button', { name: '匯入全部表格資料' }).click();
  await page.getByRole('button', { name: '確認匯入' }).click();
  await page.locator('.import-guests-modal__panel').waitFor({ state: 'detached' });
  log(`${base} Excel 匯入：元件下載失敗時顯示中文訊息，重試同一檔案成功`);

  // ── Excel export: failure toast with retry ────────────────────────────────
  await page.reload({ waitUntil: 'networkidle' });
  restore = await breakChunk(page, 'xlsx');
  await openExportItem(page, 'btn-export-csv');
  const retry = page.locator('.toast', { hasText: 'Excel 匯出元件載入失敗' }).getByRole('button', { name: '重試' });
  await retry.waitFor();
  await restore();
  if (needsReload) {
    await retry.click();
    await page.locator('.toast').getByRole('button', { name: '重新整理' }).click();
    await page.waitForLoadState('networkidle');
    await openTab(page, '座位');
    await page.locator('#btn-export').click();
  }
  let [download] = await Promise.all([
    page.waitForEvent('download'),
    needsReload ? page.locator('#btn-export-csv').click() : retry.click(),
  ]);
  assert.match(download.suggestedFilename(), /\.xlsx$/);
  log(`${base} Excel 匯出：失敗可重試，重試後下載 ${download.suggestedFilename()}`);

  // ── Floor design export: failure card, retry, then download ───────────────
  await page.reload({ waitUntil: 'networkidle' });
  restore = await breakChunk(page, 'FloorDesignExportModal');
  await openExportItem(page, 'btn-export-floor-design-png');
  const failed = page.getByRole('alertdialog', { name: '桌次圖匯出載入失敗' });
  await failed.waitFor();
  await restore();
  await failed.getByRole('button', { name: '重試' }).click();
  const modal = page.locator('.floor-export-modal');
  if (needsReload) {
    await failed.getByText('仍無法載入').waitFor();
    await failed.getByRole('button', { name: '重新整理頁面' }).click();
    await page.locator('.app-shell').waitFor();
    await openExportItem(page, 'btn-export-floor-design-png');
  }
  await modal.waitFor();
  const style = await modal.evaluate(node => getComputedStyle(node).position);
  assert.equal(style, 'fixed', 'the dialog is styled');
  await page.locator('[data-tour="floor-preview-close"]').first().click();
  await modal.waitFor({ state: 'detached' });
  log(`${base} 桌次圖匯出：下載失敗顯示重試，重試後開啟且樣式正常`);

  // ── Print windows still open inside the click ─────────────────────────────
  for (const id of ['btn-export-pdf', 'btn-export-reception', 'btn-export-catering']) {
    const [popup] = await Promise.all([page.waitForEvent('popup', { timeout: 5000 }), openExportItem(page, id)]);
    await popup.close();
  }
  log(`${base} 三種列印清單都在點擊當下開啟視窗`);

  await app.close({ allow: [/Failed to load resource|net::ERR_FAILED|load failed|Excel export failed|Spreadsheet file import failed/] });
}

/** Follows the whole tour with its own buttons, including the example event. */
async function walkTour({ browser, server, base, log, device }) {
  const app = await openApp(browser, server.url, { device, skipOnboarding: false });
  const { page } = app;
  const card = page.locator('[aria-labelledby="onboarding-step-title"]').first();
  await card.waitFor();

  await page.locator('#onboarding-groom-name').fill('阿明');
  await page.locator('#onboarding-bride-name').fill('小華');
  await page.getByRole('button', { name: '開始建立活動' }).click();

  const downloads = [];
  page.on('download', download => downloads.push(download.suggestedFilename()));
  const step = () => page.locator('.onboarding-overlay__count').first().textContent({ timeout: 2000 }).catch(() => null);
  const seen = [];
  for (let turn = 0; turn < 30; turn += 1) {
    await page.waitForTimeout(700);
    const current = await step();
    if (current === null) break;
    seen.push(current);
    const action = page.locator('.onboarding-overlay__tour-actions .btn-primary').first();
    await action.click({ timeout: 20000 });
    await page.waitForFunction(
      previous => document.querySelector('.onboarding-overlay__count')?.textContent !== previous,
      current,
      { timeout: 30000 }
    ).catch(async error => {
      const text = await page.locator('.onboarding-overlay__tour-card').textContent();
      throw new Error(`引導停在 ${current}：${text}\n${error.message}`);
    });
  }
  assert.equal(await step(), null, `tour finished (${seen.join(' ')})`);
  assert.equal(await page.evaluate(() => localStorage.getItem('wedding-seat-onboarding-done')), 'true');
  assert.ok(downloads.some(name => name.endsWith('.png')), downloads.join());
  await page.getByText('阿明 & 小華').first().waitFor({ state: 'attached' }); // the phone hides the header eyebrow
  // The last step only points at the backup; take one the way the card describes.
  if (device === 'phone') {
    await openTab(page, '座位');
    await page.locator('[aria-controls="mobile-more-sheet"]').click();
    await page.locator('#btn-export').click();
    await page.locator('#btn-export-portable-snapshot').click();
  } else {
    await openExportItem(page, 'btn-export-portable-snapshot');
  }
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '不加密匯出' }).click()]);
  assert.ok(downloads.some(name => name.endsWith('.json')), downloads.join());
  log(`${base} ${device} 新手引導走完（含匯入範例、桌次圖 PNG、完整備份），下載：${downloads.join('、')}`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
  await app.close();
}

async function newVisitor({ browser, server, base, log }) {
  await walkTour({ browser, server, base, log, device: 'desktop' });
  // Every layout the tour has to point at: phone, both compact-toolbar widths, desktop.
  if (base === '/') {
    for (const device of ['phone', 'tablet761', 'laptop1024']) await walkTour({ browser, server, base, log, device });
  }

  // The tour itself could not be downloaded.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-TW' });
  await disableServiceWorker(context);
  const page2 = await context.newPage();
  const restore = await breakChunk(page2, 'OnboardingOverlay');
  await page2.goto(server.url);
  const failed = page2.getByRole('alertdialog', { name: '新手引導載入失敗' });
  await failed.waitFor();
  await restore();
  await failed.getByRole('button', { name: '重試' }).click();
  const names = page2.locator('#onboarding-groom-name');
  await names.or(failed.getByText('仍無法載入')).waitFor();
  if (!await names.isVisible()) await failed.getByRole('button', { name: '重新整理頁面' }).click();
  await names.waitFor();
  log(`${base} 引導下載失敗時顯示重試，重試後正常顯示`);
  await context.close();
}

export default async function run({ browser, current, log }) {
  for (const base of ['/', '/wedding_seat/']) {
    const server = await current({ base });
    await returningVisitor({ browser, server, base, log });
    await newVisitor({ browser, server, base, log });
    await server.close();
  }
}
