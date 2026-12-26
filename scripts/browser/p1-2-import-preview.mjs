/** P1-2: every import source is previewed, and nothing is written until confirmed. */
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { openApp, openTab, readStore } from './lib.mjs';

const SHEETS_MOCK = 'https://sheets.example.test/exec';

/** Guests of the only activity, as saved in IndexedDB. */
async function savedGuests(page) {
  // Saves are debounced.
  await page.waitForTimeout(900);
  const [snapshot] = await readStore(page, 'eventSnapshots');
  const state = snapshot?.appState;
  if (!state) return [];
  return state.guests
    .map(guest => `${guest.name}|${guest.diet ?? ''}|${state.tables.find(table => table.guestIds.includes(guest.id))?.label ?? '-'}`)
    .sort();
}

const openImport = async page => {
  await openTab(page, '賓客');
  await page.getByRole('button', { name: '匯入賓客', exact: true }).first().click();
  await page.locator('.import-guests-modal__panel').waitFor();
  await page.waitForFunction(() => document.activeElement?.closest('.import-guests-modal'));
};

async function fillRow(page, row, values) {
  for (const [label, value] of Object.entries(values)) {
    await page.getByRole('textbox', { name: `第 ${row} 列${label}` }).fill(value);
  }
}

const previewCount = (page, kind) => page.locator(`.import-preview__counts li[data-kind="${kind}"] strong`).textContent();
const submit = page => page.getByRole('button', { name: '匯入全部表格資料' }).click();
const confirm = async page => {
  await page.getByRole('button', { name: '確認匯入' }).click();
  await page.locator('.import-guests-modal__panel').waitFor({ state: 'detached' });
};
const cancel = async page => {
  await page.locator('.import-guests-modal__footer').getByRole('button', { name: '取消' }).click();
  await page.locator('.import-guests-modal__panel').waitFor({ state: 'detached' });
};

function workbookFile() {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['封面說明']]), '說明');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['姓名', '關係分類', '桌次', '人數', '飲食'],
    ['測試甲', '同事', '2桌', 1, ''],
  ]), '名單');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['姓名'], ['備用丙']]), '備用');
  return {
    name: 'guests.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }),
  };
}

// "姓名,飲食\n王小明,素食\n" as Excel in Taiwan saves it (Big5).
const BIG5_CSV = Buffer.from('a96da6572cb6bcadb90aa4fda470a9fa2cafc0adb90a', 'hex');

export default async function run({ browser, current, log }) {
  const server = await current();
  // Playwright WebKit skips context.route() once a Service Worker controls the page;
  // disable SW registration in this network-mock scenario so Apps Script route mocking works.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-TW', acceptDownloads: true });
  await context.addInitScript(() => {
    localStorage.setItem('wedding-seat-onboarding-done', 'true');
    if (navigator.serviceWorker) {
      navigator.serviceWorker.register = () => new Promise(() => {});
    }
  });
  const app = await openApp(browser, server.url, { context });
  const { page } = app;

  // ── Pasted table ──────────────────────────────────────────────────────────
  const before = await savedGuests(page);
  await openImport(page);
  await fillRow(page, 1, { 姓名: '測試甲', '桌次(可留空白)': '1桌', 人數: '2', 飲食: '素食' });
  await submit(page);
  assert.equal(await previewCount(page, 'added'), '2');
  await page.getByRole('button', { name: '返回修改' }).click();
  assert.equal(await page.getByRole('textbox', { name: '第 1 列姓名' }).inputValue(), '測試甲', 'the table is kept');
  await submit(page);
  await cancel(page);
  assert.deepEqual(await savedGuests(page), before, 'cancelling writes nothing');

  await openImport(page);
  await fillRow(page, 1, { 姓名: '測試甲', '桌次(可留空白)': '1桌', 人數: '2', 飲食: '素食' });
  await submit(page);
  await confirm(page);
  const imported = ['測試甲|素食|1桌', '測試甲 同行1||1桌'];
  assert.deepEqual((await savedGuests(page)).filter(line => line.startsWith('測試')), imported.sort());
  log('貼上表格：返回修改保留內容、取消不寫入、確認後寫入');

  // ── Excel with several sheets ─────────────────────────────────────────────
  await openImport(page);
  await page.locator('.import-guests-modal input[type="file"]').setInputFiles(workbookFile());
  const sheetSelect = page.locator('#manual-import-worksheet');
  await sheetSelect.waitFor();
  assert.equal(await sheetSelect.inputValue(), '名單', 'the sheet with a header is preselected');
  await sheetSelect.selectOption('備用');
  assert.equal(await page.getByRole('textbox', { name: '第 1 列姓名' }).inputValue(), '備用丙');
  await sheetSelect.selectOption('名單');
  await submit(page);
  assert.equal(await previewCount(page, 'moved'), '1');
  assert.equal(await previewCount(page, 'removed'), '1');
  assert.equal(await previewCount(page, 'added'), '0');
  await confirm(page);
  assert.deepEqual((await savedGuests(page)).filter(line => line.startsWith('測試')), ['測試甲|素食|2桌'], 'a blank diet keeps the old one');
  log('多工作表 Excel：可切換工作表，換桌與移除數量與結果一致');

  // ── Big5 CSV ──────────────────────────────────────────────────────────────
  await openImport(page);
  await page.locator('.import-guests-modal input[type="file"]').setInputFiles({ name: 'big5.csv', mimeType: 'text/csv', buffer: BIG5_CSV });
  await page.getByText(/已載入 1 筆/).waitFor();
  assert.equal(await page.getByRole('textbox', { name: '第 1 列姓名' }).inputValue(), '王小明');
  assert.equal(await page.getByRole('textbox', { name: '第 1 列飲食' }).inputValue(), '素食');
  log('Big5 CSV 正確解碼');

  // ── Apps Script (answered locally, nothing leaves the machine) ────────────
  await app.context.route(SHEETS_MOCK, route => route.fulfill({
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify([{ name: '遠端乙', category: '同事', tableLabel: '3桌', headcount: 1, diet: '' }]),
  }));
  const beforeRemote = await savedGuests(page);
  await page.locator('#manual-import-sheets-url').fill(SHEETS_MOCK);
  await page.getByRole('button', { name: '從此網址匯入' }).first().click();
  await page.locator('.import-preview').waitFor();
  assert.equal(await previewCount(page, 'added'), '1');
  assert.deepEqual(await savedGuests(page), beforeRemote, 'fetching does not import');
  await page.keyboard.press('Escape');
  await page.locator('.import-guests-modal__panel').waitFor({ state: 'detached' });
  assert.deepEqual(await savedGuests(page), beforeRemote);
  await openImport(page);
  await page.getByRole('button', { name: '從此網址匯入' }).first().click();
  await confirm(page);
  assert.equal((await savedGuests(page)).includes('遠端乙||3桌'), true);
  log('Apps Script 匯入先預覽，確認後才寫入');

  // ── Ordinary share link ───────────────────────────────────────────────────
  await openImport(page);
  const share = 'https://docs.google.com/spreadsheets/d/made-up-id/edit?usp=sharing';
  for (const [field, button] of [['#manual-import-sheets-url', 0], ['#manual-import-public-google-sheets-url', 1]]) {
    await page.locator(field).fill(share);
    await page.getByRole('button', { name: '從此網址匯入' }).nth(button).click();
    await page.getByText(/這是 Google 試算表的一般分享網址/).nth(button).waitFor();
  }
  log('一般分享網址顯示中文指引，不發出請求');
  await cancel(page);
  await app.close();

  // ── Phone ─────────────────────────────────────────────────────────────────
  const phone = await openApp(browser, server.url, { device: 'phone' });
  await openImport(phone.page);
  await fillRow(phone.page, 1, { 姓名: '手機丁', 飲食: '素食' });
  await submit(phone.page);
  const overflow = await phone.page.evaluate(() => {
    const preview = document.querySelector('.import-guests-modal__preview');
    return {
      page: document.documentElement.scrollWidth - window.innerWidth,
      preview: preview.scrollWidth - preview.clientWidth,
    };
  });
  assert.deepEqual(overflow, { page: 0, preview: 0 });
  const confirmBox = await phone.page.getByRole('button', { name: '確認匯入' }).boundingBox();
  assert.ok(confirmBox.height >= 44 && confirmBox.y + confirmBox.height <= 844, 'confirm is reachable');
  await confirm(phone.page);
  assert.equal((await savedGuests(phone.page)).includes('手機丁|素食|-'), true);
  log('手機：預覽無水平溢出，確認鈕可點');
  await phone.close();
  await server.close();
}
