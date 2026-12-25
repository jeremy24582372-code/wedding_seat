/** P1-4: settings belong to an activity, in the real UI. */
import assert from 'node:assert/strict';
import { openApp, openTab, readLocalStorage } from './lib.mjs';

const names = async page => [
  await page.locator('#dashboard-groom-name').inputValue(),
  await page.locator('#dashboard-bride-name').inputValue(),
];

async function setNames(page, groom, bride) {
  await page.locator('#dashboard-groom-name').fill(groom);
  await page.locator('#dashboard-bride-name').fill(bride);
}

async function expandActivities(page) {
  const expand = page.locator('[data-tour="activity-management-expand"]');
  if (await expand.count()) await expand.click();
}

async function createActivity(page, name) {
  await expandActivities(page);
  await page.locator('[data-tour="activity-management-create"]').click();
  await page.locator('#event-details-name').fill(name);
  await page.locator('[data-tour="activity-management-dialog-submit"]').click();
  await page.getByText(`已建立活動「${name}」`).first().waitFor();
}

async function switchTo(page, name) {
  await expandActivities(page);
  const select = page.locator('#event-manager-select');
  const value = await select.locator('option', { hasText: name }).first().getAttribute('value');
  await select.selectOption(value);
  // Not the toast: one from an earlier switch may still be on screen.
  await page.locator('.event-manager__current strong').getByText(name, { exact: true }).waitFor();
}

async function downloadBackup(page) {
  await page.getByRole('button', { name: '立即備份' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '不加密匯出' }).click();
  return (await download).path();
}

export default async function run({ browser, current, baseline, log }) {
  // ── Upgrade from the previous version, on the same origin ────────────────
  const old = await baseline();
  const first = await openApp(browser, old.url);
  await setNames(first.page, '大華', '小玲');
  await createActivity(first.page, '第二場');
  await first.page.waitForTimeout(600);
  const legacy = (await readLocalStorage(first.page))['wedding-seating-workspace-settings:v1'];
  assert.match(legacy, /大華/);
  const { port } = new URL(old.url);
  await first.close({ keepContext: true });
  await old.close();

  const next = await current({ port: Number(port) });
  const upgraded = await openApp(browser, next.url, { context: first.context });
  const page = upgraded.page;
  assert.deepEqual(await names(page), ['大華', '小玲'], 'the open activity keeps what was shown');
  await setNames(page, '阿寶', '阿珍');
  await switchTo(page, '預設婚禮排座');
  assert.deepEqual(await names(page), ['大華', '小玲'], 'changing one activity never affects another');
  await page.reload();
  await page.locator('#dashboard-groom-name').waitFor();
  assert.deepEqual(await names(page), ['大華', '小玲']);
  await switchTo(page, '第二場');
  assert.deepEqual(await names(page), ['阿寶', '阿珍']);
  assert.equal((await readLocalStorage(page))['wedding-seating-workspace-settings:v1'], legacy, 'legacy key kept');
  log('舊版資料升級：兩場活動都沿用舊名稱，之後互不影響');

  // New activities start neutral.
  await createActivity(page, '第三場');
  assert.deepEqual(await names(page), ['新郎', '新娘']);

  // Restore a backup as a new activity: the others stay.
  await switchTo(page, '第二場');
  const backup = await downloadBackup(page);
  await switchTo(page, '第三場');
  await setNames(page, '丙郎', '丙娘');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^匯入備份/ }).click();
  await (await chooser).setFiles(backup);
  await page.getByRole('button', { name: '建立新活動' }).click();
  await page.getByText(/已建立新活動/).first().waitFor();
  assert.deepEqual(await names(page), ['阿寶', '阿珍']);
  await switchTo(page, '第三場');
  assert.deepEqual(await names(page), ['丙郎', '丙娘']);
  await switchTo(page, '預設婚禮排座');
  assert.deepEqual(await names(page), ['大華', '小玲']);
  log('備份還原為新活動：其他活動的名稱不變');

  // Overwriting the current activity applies to it alone.
  const overwrite = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^匯入備份/ }).click();
  await (await overwrite).setFiles(backup);
  await page.getByRole('button', { name: '覆蓋目前活動' }).click();
  await page.getByText(/已覆蓋目前活動/).first().waitFor();
  assert.deepEqual(await names(page), ['阿寶', '阿珍']);
  await switchTo(page, '第三場');
  assert.deepEqual(await names(page), ['丙郎', '丙娘']);
  await upgraded.close();
  await next.close();

  // ── New user ──────────────────────────────────────────────────────────────
  const fresh = await current();
  const newUser = await openApp(browser, fresh.url);
  assert.deepEqual(await names(newUser.page), ['新郎', '新娘']);

  const openFloorExport = async () => {
    await openTab(newUser.page, '總覽');
    await newUser.page.getByRole('button', { name: /^匯出設計圖/ }).click();
    await newUser.page.locator('.floor-export-modal').waitFor();
    await newUser.page.locator('[data-tour="floor-preview-generate"]').or(
      newUser.page.getByRole('button', { name: '產生預覽' }),
    ).first().click();
  };
  const notice = newUser.page.locator('.floor-export-modal__feedback--notice');
  await openFloorExport();
  assert.match(await notice.textContent(), /預設的「新郎 & 新娘」/);
  const download = newUser.page.waitForEvent('download');
  await newUser.page.locator('[data-tour="floor-preview-download"]').click();
  assert.ok(await (await download).path(), 'the warning does not block the export');
  await newUser.page.getByRole('button', { name: '關閉' }).first().click();
  await setNames(newUser.page, '王小明', '陳美美');
  await openFloorExport();
  await newUser.page.locator('.floor-export-modal__preview-canvas svg').waitFor();
  assert.equal(await notice.count(), 0);
  log('新使用者顯示「新郎／新娘」，匯出前提醒且仍可繼續');
  await newUser.close();
  await fresh.close();
}
