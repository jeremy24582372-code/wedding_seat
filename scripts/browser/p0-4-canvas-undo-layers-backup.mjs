/** P0-4: canvas fit-all, Ctrl+Z/Ctrl+Shift+Z/Ctrl+Y undo-redo without zoom consuming steps, layer DnD order, and backup counter + clear restore point. */
import assert from 'node:assert/strict';
import { openApp, openTab, readStore } from './lib.mjs';

export default async function run({ browser, current, log }) {
  const server = await current();
  const app = await openApp(browser, server.url);
  const { page } = app;

  await openTab(page, '座位');
  const initialTableCount = await page.locator('.table-zone').count();

  // 1. Fit-all ("全景") on a fresh activity
  await page.getByRole('button', { name: '放大' }).click();
  await page.getByRole('button', { name: '放大' }).click();
  const zoomBeforeFit = await page.locator('.floor-plan__zoom-label').innerText();
  await page.getByRole('button', { name: '全景適應' }).click();
  await page.waitForTimeout(200);
  const zoomAfterFit = await page.locator('.floor-plan__zoom-label').innerText();
  const fitValue = Number.parseInt(zoomAfterFit, 10);
  assert.ok(Number.isFinite(fitValue) && fitValue >= 20 && fitValue <= 200, `unexpected fit zoom: ${zoomAfterFit}`);
  assert.notEqual(zoomAfterFit, zoomBeforeFit, '全景 button must adjust zoom from zoomed-in state');
  const firstTableBox = await page.locator('.table-zone').first().boundingBox();
  const floorBox = await page.locator('.floor-plan').boundingBox();
  assert.ok(firstTableBox && floorBox && firstTableBox.x >= floorBox.x - 20 && firstTableBox.y >= floorBox.y - 20, 'tables must stay visible after 全景');
  log(`全景適應有效（${zoomBeforeFit} -> ${zoomAfterFit}）`);

  // 2. Undo / Redo (Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y) and zoom must NOT consume undo steps
  await page.locator('#btn-add-table').click();
  await page.waitForFunction(expected => document.querySelectorAll('.table-zone').length === expected, initialTableCount + 1);

  // Zoom in and out multiple times after adding a table
  await page.getByRole('button', { name: '放大' }).click();
  await page.getByRole('button', { name: '縮小' }).click();
  await page.getByRole('button', { name: '全景適應' }).click();

  // Click empty canvas focus area (not an input) then press Ctrl+Z once
  await page.locator('.floor-plan').click({ position: { x: 20, y: 20 } });
  await page.keyboard.press('Control+z');
  await page.waitForFunction(expected => document.querySelectorAll('.table-zone').length === expected, initialTableCount);

  // Redo with Ctrl+Shift+Z
  await page.keyboard.press('Control+Shift+Z');
  await page.waitForFunction(expected => document.querySelectorAll('.table-zone').length === expected, initialTableCount + 1);

  // Undo again, then redo with Ctrl+Y
  await page.keyboard.press('Control+z');
  await page.waitForFunction(expected => document.querySelectorAll('.table-zone').length === expected, initialTableCount);
  await page.keyboard.press('Control+y');
  await page.waitForFunction(expected => document.querySelectorAll('.table-zone').length === expected, initialTableCount + 1);
  log('Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y 復原重做正常，縮放不消耗復原步數');

  // 3. Layer panel drag-and-drop reorder
  await page.getByRole('button', { name: '圖層', exact: true }).click();
  await page.locator('#floor-plan-layer-panel').waitFor();
  const layerNamesBefore = await page.locator('.floor-plan__layer-item .floor-plan__layer-name').allInnerTexts();
  assert.ok(layerNamesBefore.length >= 2, 'layer panel needs at least 2 items to reorder');
  const bottomLabel = layerNamesBefore[layerNamesBefore.length - 1];

  // Dispatch HTML5 drag-and-drop across frames so React commits draggedLayerIndex before drop
  await page.evaluate(async () => {
    const waitFrame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 20)));
    const items = Array.from(document.querySelectorAll('.floor-plan__layer-item'));
    const source = items[items.length - 1];
    const target = items[0];
    const dt = new DataTransfer();
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    await waitFrame();
    target.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
    target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    await waitFrame();
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    source.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dt }));
  });

  await page.waitForFunction(expectedTop => {
    const first = document.querySelector('.floor-plan__layer-item .floor-plan__layer-name');
    return first?.textContent?.trim() === expectedTop;
  }, bottomLabel);
  const layerNamesAfter = await page.locator('.floor-plan__layer-item .floor-plan__layer-name').allInnerTexts();
  assert.equal(layerNamesAfter[0], bottomLabel, 'dragged bottom layer must move to top position');
  log(`圖層面板拖放排序正常（${bottomLabel} 移至最上層）`);

  // 4. Backup change counter + clear activity + restore point recovery
  await page.locator('#btn-add-guest').click();
  await page.locator('#guest-name').waitFor();
  await page.locator('#guest-name').fill('備份保護賓客');
  await page.locator('.modal button[type="submit"]').click();
  await page.locator('#guest-name').waitFor({ state: 'detached' });
  await page.waitForTimeout(900);

  await openTab(page, '總覽');
  const dashboardText = await page.locator('.dashboard-home').innerText();
  assert.match(dashboardText, /已變更\s*[1-9]\d*\s*次|尚未匯出|備份提醒/, 'backup reminder must reflect unsaved/unbacked-up changes');

  // Clear current activity
  await page.getByRole('button', { name: /清除目前活動資料/ }).click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: '清除目前活動資料' }).click();
  await page.getByText(/已清除目前活動資料/).first().waitFor();
  await page.waitForTimeout(900);

  const [clearedSnap] = await readStore(page, 'eventSnapshots');
  assert.equal(clearedSnap.appState.guests.length, 0, 'cleared activity must have 0 guests');

  // Restore from clear restore point
  const restoreBtn = page.locator('[data-restore-point="clear"]');
  await restoreBtn.waitFor();
  await restoreBtn.click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: '還原資料', exact: true }).click();
  await page.getByText(/已還原/).first().waitFor();
  await page.waitForTimeout(900);

  const [restoredSnap] = await readStore(page, 'eventSnapshots');
  assert.ok(restoredSnap.appState.guests.some(g => g.name === '備份保護賓客'), 'restore point must recover cleared guest');
  log('備份異動計數顯示正常，清除目前活動後可透過還原點完整恢復');

  await app.close();
  await server.close();
}
