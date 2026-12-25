/** P1-3: find anyone on the canvas, follow conflicts, and assign several guests at once. */
import assert from 'node:assert/strict';
import { openApp, openTab, readStore } from './lib.mjs';

async function importGuests(page, lines) {
  await openTab(page, '賓客');
  await page.getByRole('button', { name: '匯入賓客', exact: true }).first().click();
  await page.locator('.import-guests-modal__spreadsheet').evaluate((node, text) => {
    const data = new DataTransfer();
    data.setData('text', text);
    node.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, lines.join('\n'));
  await page.getByRole('button', { name: '匯入全部表格資料' }).click();
  await page.getByRole('button', { name: '確認匯入' }).click();
  await page.locator('.import-guests-modal__panel').waitFor({ state: 'detached' });
}

const LIST = [
  '姓名\t桌次\t飲食',
  '近桌客\t1桌\t素食',
  '遠桌客\t10桌\t',
  ...Array.from({ length: 12 }, (_, index) => `待排${index + 1}\t\t`),
];

/** Name -> table label, from what is saved. */
async function seating(page) {
  await page.waitForTimeout(900);
  const [snapshot] = await readStore(page, 'eventSnapshots');
  const { guests, tables } = snapshot.appState;
  return Object.fromEntries(guests.map(item => [
    item.name,
    tables.find(table => table.guestIds.includes(item.id))?.label ?? '-',
  ]));
}

/** The found seat must be on screen and not covered by anything. */
async function assertSeatShown(page, name) {
  const seat = page.locator('.table-zone__seat--found');
  await seat.waitFor();
  // Scrolling happens on an animation frame, which headless WebKit can deliver late.
  await page.waitForFunction(() => {
    const node = document.querySelector('.table-zone__seat--found');
    const box = node?.getBoundingClientRect();
    if (!box) return false;
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    return x > 0 && x < window.innerWidth && y > 0 && y < window.innerHeight && node.contains(document.elementFromPoint(x, y));
  }, null, { timeout: 5000 }).catch(() => {});
  const report = await seat.evaluate(node => {
    const box = node.getBoundingClientRect();
    const view = node.closest('.floor-plan__viewport').getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const top = document.elementFromPoint(x, y);
    return {
      text: node.textContent,
      uncovered: Boolean(top && node.contains(top)),
      insideViewport: x > view.left && x < view.right && y > view.top && y < view.bottom,
      insideWindow: x > 0 && x < window.innerWidth && y > 0 && y < window.innerHeight,
      offCentre: [Math.round(x - (view.left + view.width / 2)), Math.round(y - (view.top + view.height / 2))],
      covering: top?.className ?? null,
      size: Math.round(box.width),
      fromWindowCentre: Math.round(y - window.innerHeight / 2),
      toolbarTop: Math.round(document.querySelector('.app-shell__header')?.getBoundingClientRect().top ?? 0),
    };
  });
  assert.ok(report.text.includes(name), JSON.stringify(report));
  assert.ok(report.uncovered && report.insideViewport && report.insideWindow, JSON.stringify(report));
  return report;
}

export default async function run({ browser, current, log }) {
  const server = await current();

  for (const device of ['desktop', 'phone']) {
    const app = await openApp(browser, server.url, { device });
    const { page } = app;
    await importGuests(page, LIST);

    // ── Search finds seated guests ─────────────────────────────────────────
    // Toasts are transient and may sit over the canvas; wait them out before looking.
    await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 15000 });
    await openTab(page, '座位');
    const openPool = async () => {
      if (device === 'phone') await page.locator('[aria-controls="mobile-guests-sheet"]').click();
    };
    for (const name of ['遠桌客', '近桌客']) {
      await openPool();
      await page.getByRole('textbox', { name: '搜尋姓名或群組' }).fill(name);
      await page.locator('.unassigned-pool__seated button', { hasText: name }).click();
      const shown = await assertSeatShown(page, name);
      log(`${device}：搜尋「${name}」後座位在畫面中且未被遮住（距畫面中線 ${shown.fromWindowCentre}px，座位 ${shown.size}px，頁首 top=${shown.toolbarTop}）`);
    }
    assert.match(await page.locator('.floor-plan__locate-status').textContent(), /已定位：近桌客，1桌 第 1 座/);

    // ── Conflicts lead somewhere ───────────────────────────────────────────
    await openTab(page, '總覽');
    const conflict = page.locator('.dashboard-home__conflict', { hasText: '仍有賓客未安排座位' });
    await conflict.locator('.dashboard-home__conflict-head').click();
    await conflict.locator('.dashboard-home__conflict-targets button', { hasText: '待排12' }).click();
    const found = page.locator('.unassigned-pool__item--found');
    await found.waitFor();
    await page.waitForTimeout(500);
    assert.ok((await found.textContent()).includes('待排12'));
    const box = await found.boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= page.viewportSize().height, 'the guest card is on screen');

    await openTab(page, '總覽');
    const empty = page.locator('.dashboard-home__conflict', { hasText: '仍有空桌' });
    await empty.locator('.dashboard-home__conflict-head').click();
    await empty.locator('.dashboard-home__conflict-targets button', { hasText: '9桌' }).first().click();
    await page.locator('.table-zone--found').waitFor();
    assert.match(await page.locator('.floor-plan__locate-status').textContent(), /9桌/);
    log(`${device}：衝突項目可跳到未分配賓客與指定桌次`);

    // ── Filters and batch assignment ───────────────────────────────────────
    await openTab(page, '賓客');
    const filters = page.getByLabel('座位與飲食篩選');
    const count = () => page.locator('.guest-table__unit').count();
    await filters.getByLabel('飲食').selectOption('special');
    assert.equal(await count(), 1);
    await filters.getByLabel('飲食').selectOption('');
    await filters.getByLabel('桌次').selectOption({ label: '10桌' });
    assert.equal(await count(), 1);
    await filters.getByLabel('桌次').selectOption('');
    await filters.getByLabel('安排狀態').selectOption('unassigned');
    assert.equal(await count(), 12);

    const batch = page.getByLabel('批次安排', { exact: true });
    await batch.getByRole('button', { name: '全選目前顯示的 12 位' }).click();
    const target = batch.getByLabel('批次安排的目標桌次');
    const before = await seating(page);
    await target.selectOption({ label: '2桌（空 10 位）' });
    const apply = batch.locator('.btn-primary');
    assert.equal(await apply.isDisabled(), true);
    assert.match(await batch.getByRole('status').textContent(), /只剩 10 個空位.*12 位/);
    assert.deepEqual(await seating(page), before, 'nothing is applied partly');

    await page.getByRole('checkbox', { name: '選取 待排11', exact: true }).click();
    await page.getByRole('checkbox', { name: '選取 待排12', exact: true }).click();
    assert.match(await batch.getByRole('status').textContent(), /剩 10 個空位，可安排全部 10 位/);
    await apply.click();
    const after = await seating(page);
    assert.equal(Object.values(after).filter(label => label === '2桌').length, 10);

    await openTab(page, '座位');
    await page.keyboard.press('Control+z');
    await page.getByText('已撤銷').first().waitFor();
    assert.deepEqual(await seating(page), before, 'one undo restores the whole batch');
    log(`${device}：篩選正確；超量時停用且不寫入；批次安排一次撤銷即全部還原`);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.equal(overflow, 0);
    await app.close();
  }
  await server.close();
}
