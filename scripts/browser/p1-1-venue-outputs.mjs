/** P1-1: the venue lists are reachable on desktop and phone and print what they should. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as XLSX from 'xlsx';
import { openApp, openTab } from './lib.mjs';

async function addGuest(page, row, values) {
  for (const [label, value] of Object.entries(values)) {
    await page.getByRole('textbox', { name: `第 ${row} 列${label}` }).fill(value);
  }
}

async function importGuests(page, rows) {
  await openTab(page, '賓客');
  await page.getByRole('button', { name: '匯入賓客', exact: true }).first().click();
  // The dialog moves focus to itself on an animation frame; typing before that is lost.
  await page.waitForFunction(() => document.activeElement?.closest('.import-guests-modal'));
  for (const [index, values] of rows.entries()) await addGuest(page, index + 1, values);
  await page.getByRole('button', { name: '匯入全部表格資料' }).click();
  await page.getByRole('button', { name: '確認匯入' }).click();
  await page.locator('.import-guests-modal__panel').waitFor({ state: 'detached' });
}

async function readPopup(page, click) {
  const opened = page.waitForEvent('popup');
  await click();
  const popup = await opened;
  await popup.locator('.report-head').waitFor();
  await popup.emulateMedia({ media: 'print' });
  const result = {
    text: await popup.locator('body').innerText(),
    title: await popup.title(),
    dietStyles: await popup.locator('.diet, .guest-note').evaluateAll(nodes => nodes.map(node => {
      const style = getComputedStyle(node);
      return { pt: parseFloat(style.fontSize) * 0.75, color: style.color, italic: style.fontStyle };
    })),
  };
  await popup.close();
  return result;
}

const assertLegible = styles => {
  assert.ok(styles.length > 0);
  styles.forEach(style => {
    assert.ok(style.pt >= 9, `diet note is ${style.pt}pt`);
    assert.equal(style.color, 'rgb(17, 17, 17)');
    assert.equal(style.italic, 'normal');
  });
};

export default async function run({ browser, current, log }) {
  const server = await current();
  const app = await openApp(browser, server.url);
  const { page } = app;

  // A company banquet with a date and a venue.
  const expand = page.locator('[data-tour="activity-management-expand"]');
  if (await expand.count()) await expand.click();
  await page.locator('[data-tour="activity-management-create"]').click();
  await page.locator('#event-details-name').fill('歲末聚餐');
  await page.locator('input[name="eventDate"]').fill('2027-01-15');
  await page.locator('input[name="venueName"]').fill('晴光會館');
  await page.locator('#event-details-type').selectOption('company-banquet');
  await page.locator('[data-tour="activity-management-dialog-submit"]').click();
  await page.getByText('已建立活動「歲末聚餐」').first().waitFor();
  await importGuests(page, [
    { 姓名: '王小明', '桌次(可留空白)': '1桌', 人數: '2', 飲食: '素食' },
    { 姓名: '陳美麗', '桌次(可留空白)': '2桌', 飲食: '不吃牛' },
    { 姓名: '張未定' },
  ]);

  await openTab(page, '總覽');
  const reception = await readPopup(page, () => page.getByRole('button', { name: /^招待版名單/ }).click());
  for (const expected of ['歲末聚餐', '招待版', '2027年1月15日　晴光會館', '共 4 位', '張未定\t未分配', '王小明\t1桌']) {
    assert.ok(reception.text.includes(expected), `招待版缺少 ${expected}\n${reception.text}`);
  }
  const catering = await readPopup(page, () => page.getByRole('button', { name: /^餐廳版統計/ }).click());
  for (const expected of ['歲末聚餐', '總人數 4 位', '已排座 3 位', '特殊飲食 3 位', '素食 2 位', '不吃牛 1 位', '未分配', '合計']) {
    assert.ok(catering.text.includes(expected), `餐廳版缺少 ${expected}\n${catering.text}`);
  }
  assertLegible(catering.dietStyles);
  const seatingList = await readPopup(page, () => page.getByRole('button', { name: /^匯出座位表/ }).click());
  assertLegible(seatingList.dietStyles);
  for (const output of [reception, catering, seatingList]) {
    assert.equal(`${output.title}\n${output.text}`.includes('婚禮'), false, '公司尾牙不應出現婚禮');
  }
  log('桌機總覽：招待版、餐廳版、座位表皆可開啟，表頭與合計正確，飲食註記 ≥9pt 深色');

  await openTab(page, '座位');
  await page.locator('#btn-export').click();
  const fromMenu = await readPopup(page, () => page.locator('#btn-export-catering').click());
  assert.ok(fromMenu.text.includes('歲末聚餐'));
  await page.locator('#btn-export').click();
  const download = page.waitForEvent('download');
  await page.locator('#btn-export-csv').click();
  const book = XLSX.read(await readFile(await (await download).path()));
  assert.deepEqual(book.SheetNames, ['賓客座位表', '招待版', '餐廳版']);
  const first = XLSX.utils.sheet_to_json(book.Sheets['賓客座位表'], { header: 1 })[0];
  assert.deepEqual(first, ['姓名', '來源姓名', '人數', '同行角色', '關係分類', '飲食', '桌次', '群組名稱', '群組偏好', '鎖定狀態']);
  const total = XLSX.utils.sheet_to_json(book.Sheets['餐廳版'], { header: 1 }).find(row => row[0] === '合計');
  assert.deepEqual(total.slice(1, 3), [4, 3]);
  log('Excel：原工作表在第一個且欄位不變，另有招待版與餐廳版');
  await app.close();

  const phone = await openApp(browser, server.url, { device: 'phone' });
  await importGuests(phone.page, [{ 姓名: '手機客', 飲食: '素食' }]);
  await openTab(phone.page, '總覽');
  const fromPhone = await readPopup(phone.page, () => phone.page.getByRole('button', { name: /^招待版名單/ }).click());
  assert.ok(fromPhone.text.includes('手機客\t未分配'));
  await openTab(phone.page, '座位');
  await phone.page.getByRole('button', { name: /^更多/ }).first().click();
  await phone.page.locator('#btn-export').click();
  const fromDialog = await readPopup(phone.page, () => phone.page.locator('#mobile-export-options-dialog #btn-export-catering').click());
  assert.ok(fromDialog.text.includes('總人數 1 位'));
  log('手機：總覽與匯出選單都能開啟兩種名單');
  await phone.close();
  await server.close();
}
