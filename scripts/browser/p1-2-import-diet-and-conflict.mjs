/** P1-2: diets stay with their guests, and an import that cannot be saved does not succeed. */
import assert from 'node:assert/strict';
import { openApp, openTab, readStore } from './lib.mjs';

const openImport = async page => {
  await openTab(page, '賓客');
  await page.getByRole('button', { name: '匯入賓客', exact: true }).first().click();
  // The dialog moves focus to itself on an animation frame; typing before that is lost.
  await page.waitForFunction(() => document.activeElement?.closest('.import-guests-modal'));
};

async function fillAndPreview(page, values) {
  await openImport(page);
  for (const [label, value] of Object.entries(values)) {
    await page.getByRole('textbox', { name: `第 1 列${label}` }).fill(value);
  }
  await page.getByRole('button', { name: '匯入全部表格資料' }).click();
  await page.locator('.import-preview').waitFor();
}

const confirm = async page => {
  await page.getByRole('button', { name: '確認匯入' }).click();
  await page.locator('.import-guests-modal__panel').waitFor({ state: 'detached' });
};

async function diets(page) {
  await page.waitForTimeout(900);
  const [snapshot] = await readStore(page, 'eventSnapshots');
  return Object.fromEntries(snapshot.appState.guests.map(guest => [guest.name, guest.diet]));
}

/** Gives one saved guest a diet, as editing their card would. */
async function setSavedDiet(page, name, diet) {
  await page.evaluate(({ name, diet }) => new Promise((resolve, reject) => {
    const request = indexedDB.open('wedding-seating-local-first');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const transaction = request.result.transaction('eventSnapshots', 'readwrite');
      const store = transaction.objectStore('eventSnapshots');
      const all = store.getAll();
      all.onsuccess = () => {
        const [snapshot] = all.result;
        snapshot.appState.guests.find(guest => guest.name === name).diet = diet;
        store.put(snapshot);
      };
      transaction.oncomplete = () => {
        request.result.close();
        resolve();
      };
    };
  }), { name, diet });
  await page.reload();
  await page.locator('.app-shell').waitFor();
}

export default async function run({ browser, current, log }) {
  const server = await current();
  const app = await openApp(browser, server.url);
  const { page } = app;

  // ── Diets ─────────────────────────────────────────────────────────────────
  await fillAndPreview(page, { 姓名: '王一', 人數: '3', 飲食: '素食' });
  assert.match(await page.locator('[data-kind="diet-primary-only"]').innerText(), /王一\s*「素食」僅套用到主賓，2 位新增同行者未套用/);
  await confirm(page);
  assert.deepEqual(await diets(page), { 王一: '素食', '王一 同行1': '', '王一 同行2': '' });
  await setSavedDiet(page, '王一 同行1', '海鮮過敏');
  await setSavedDiet(page, '王一 同行2', '全素');
  const before = await diets(page);
  assert.deepEqual(before, { 王一: '素食', '王一 同行1': '海鮮過敏', '王一 同行2': '全素' });

  await openTab(page, '座位');
  await page.locator('#btn-export').click();
  const downloading = page.waitForEvent('download');
  await page.locator('#btn-export-csv').click();
  const download = await downloading;
  await openImport(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /選擇檔案/ }).click();
  await (await chooser).setFiles({
    name: download.suggestedFilename(),
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: await (await import('node:fs/promises')).readFile(await download.path()),
  });
  await page.getByText(/已讀取|已載入/).first().waitFor();
  await page.getByRole('button', { name: '匯入全部表格資料' }).click();
  await page.locator('.import-preview').waitFor();
  await confirm(page);
  assert.deepEqual(await diets(page), before);
  log('匯出的 Excel 匯回同一活動：飲食僅套用主賓、既有同行者保留各自飲食');
  await app.close();

  // ── Another tab changed the data while the preview was open ──────────────
  for (const channel of [true, false]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-TW' });
    await context.addInitScript(() => localStorage.setItem('wedding-seat-onboarding-done', 'true'));
    // Without BroadcastChannel nothing warns this tab until it checks for itself.
    if (!channel) await context.addInitScript(() => { window.BroadcastChannel = undefined; });
    const first = await openApp(browser, server.url, { context });
    await fillAndPreview(first.page, { 姓名: '分頁一客' });

    const second = await openApp(browser, server.url, { context });
    await fillAndPreview(second.page, { 姓名: '分頁二客' });
    await confirm(second.page);
    await second.page.waitForTimeout(1200);

    await first.page.getByRole('button', { name: '確認匯入' }).click();
    await first.page.getByText(/這次匯入沒有執行/).first().waitFor();
    await first.page.waitForTimeout(1200);
    const toasts = await first.page.locator('.toast-container, .toast').allInnerTexts();
    assert.doesNotMatch(toasts.join('\n'), /已匯入|已更新|新增 \d+ 位/);
    assert.equal(await first.page.locator('.import-guests-modal__panel').count(), 1, 'the rows are not lost');
    assert.deepEqual(Object.keys(await diets(first.page)), ['分頁二客']);
    await context.close();
    log(`另一分頁改過資料（${channel ? '有' : '沒有'} BroadcastChannel）：不顯示匯入成功，資料不被蓋掉`);
  }
  await server.close();
}
