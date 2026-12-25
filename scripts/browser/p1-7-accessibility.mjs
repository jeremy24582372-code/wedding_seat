/** P1-7: keyboard, mouse and touch on seated guests, Chinese announcements, contrast. */
import assert from 'node:assert/strict';
import { openApp, openTab, readStore } from './lib.mjs';

const LIST = [
  '姓名\t桌次',
  '甲客\t1桌',
  '乙客\t1桌',
  ...Array.from({ length: 8 }, (_, index) => `同桌${index + 1}\t1桌`),
  ...Array.from({ length: 6 }, (_, index) => `二桌${index + 1}\t2桌`),
  '待排客\t',
];

async function importGuests(page) {
  await openTab(page, '賓客');
  await page.getByRole('button', { name: '匯入賓客', exact: true }).first().click();
  await page.locator('.import-guests-modal__spreadsheet').evaluate((node, text) => {
    const data = new DataTransfer();
    data.setData('text', text);
    node.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, LIST.join('\n'));
  await page.getByRole('button', { name: '匯入全部表格資料' }).click();
  await page.getByRole('button', { name: '確認匯入' }).click();
  await page.locator('.import-guests-modal__panel').waitFor({ state: 'detached' });
  await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 15000 });
  await openTab(page, '座位');
}

/** Name -> "table#seat", from what is saved. */
async function places(page) {
  await page.waitForTimeout(900);
  const [snapshot] = await readStore(page, 'eventSnapshots');
  const { guests, tables } = snapshot.appState;
  return Object.fromEntries(guests.map(guest => {
    const table = tables.find(item => item.guestIds.includes(guest.id));
    return [guest.name, table ? `${table.label}#${table.guestIds.indexOf(guest.id) + 1}` : '-'];
  }));
}

const seatOf = (page, name) => page.locator(`.table-zone__seat--filled[aria-label^="${name}，"]`);
const focused = page => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '');
const undoButton = page => page.locator('.toast__action', { hasText: '復原' });

async function keyboardAndMouse({ browser, server, log }) {
  const app = await openApp(browser, server.url, { device: 'desktop' });
  const { page } = app;
  await importGuests(page);
  const start = await places(page);
  const menu = page.getByRole('menu', { name: '甲客 的座位選單' });

  for (const key of ['Enter', 'Space']) {
    await seatOf(page, '甲客').focus();
    await page.keyboard.press(key);
    await menu.waitFor();
    assert.equal(await focused(page), '移動到其他座位…');
    await page.keyboard.press('ArrowDown');
    assert.equal(await focused(page), '移回未分配');
    await page.keyboard.press('End');
    assert.equal(await focused(page), '刪除賓客');
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached' });
    assert.match(await focused(page), /^甲客，.*第 1 座/);
  }
  assert.deepEqual(await places(page), start, 'opening the menu changes nothing');
  log('鍵盤：Enter／空白鍵開啟座位選單，方向鍵移動，Escape 關閉後焦點回到原座位，資料未變');

  // Move to an empty seat of another table, keyboard only.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: '移動甲客' });
  await dialog.waitFor();
  await dialog.getByLabel('目標桌次').selectOption({ label: '3桌（0/10）' });
  await dialog.getByRole('button', { name: '移動', exact: true }).focus();
  await page.keyboard.press('Enter');
  await dialog.waitFor({ state: 'detached' });
  assert.equal((await places(page))['甲客'], '3桌#1');
  assert.match(await focused(page), /^甲客，.*第 1 座/);

  // Swap back with whoever sits in 1桌 seat 2.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await dialog.getByLabel('目標桌次').selectOption({ label: '1桌（9/10）' });
  await dialog.getByLabel('目標座位').selectOption({ label: '第 2 座（與乙客交換）' });
  await dialog.getByRole('button', { name: '移動', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  const swapped = await places(page);
  assert.equal(swapped['甲客'], '1桌#2');
  assert.equal(swapped['乙客'], '3桌#1');
  log('鍵盤：可移到其他桌的空位，也可與指定座位交換；完成後焦點停在新座位');

  // Cancel in the dialog.
  await seatOf(page, '甲客').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.match(await focused(page), /^甲客，/);
  assert.deepEqual(await places(page), swapped);

  // Remove from the menu; the undo button has focus and restores that seat.
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await undoButton(page).waitFor();
  assert.equal(await focused(page), '復原');
  assert.equal((await places(page))['甲客'], '-');
  await page.waitForTimeout(8500);
  assert.equal(await undoButton(page).count(), 1, 'the offer stays while it has focus');
  await page.keyboard.press('Enter');
  assert.deepEqual(await places(page), swapped, 'exactly the removed assignment is back');
  assert.match(await focused(page), /^甲客，.*第 2 座/);
  log('鍵盤：移回未分配後焦點在「復原」，停留期間不消失；復原回原座位，焦點回到該座位');

  // Mouse click on a seat, then undo.
  await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 20000 });
  await seatOf(page, '同桌3').click();
  await undoButton(page).click();
  assert.deepEqual(await places(page), swapped);

  // Mouse drag to the pool, then undo.
  await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 20000 });
  const from = await seatOf(page, '同桌4').boundingBox();
  const pool = await page.locator('.unassigned-pool').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 60, { steps: 4 });
  await page.mouse.move(pool.x + pool.width / 2, pool.y + Math.min(pool.height / 2, 300), { steps: 12 });
  // dnd-kit works out the drop target a frame after the pointer moves.
  await page.waitForTimeout(200);
  await page.mouse.up();
  await undoButton(page).waitFor();
  assert.equal((await places(page))['同桌4'], '-');
  await undoButton(page).click();
  assert.deepEqual(await places(page), swapped);
  log('滑鼠：點座位與拖到未分配名單都有「復原」，復原後與移除前完全相同');

  // Locking from the menu.
  await seatOf(page, '甲客').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: '鎖定座位' }).click();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: '解除鎖定' }).click();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: '鎖定座位' }).waitFor();
  await page.getByRole('menuitem', { name: '編輯賓客資料' }).click();
  await page.locator('[role="dialog"] input').first().waitFor();
  await page.keyboard.press('Escape');

  // dnd-kit's own announcements, via the keyboard sensor on an unassigned card.
  const card = page.locator('.unassigned-pool [aria-roledescription="可拖曳賓客"]').first();
  const instructions = await card.evaluate(node => document.getElementById(node.getAttribute('aria-describedby'))?.textContent);
  assert.match(instructions, /按空白鍵或 Enter 拿起賓客/);
  await card.focus();
  await page.keyboard.press('Space');
  const live = page.locator('[id^="DndLiveRegion"]');
  await page.waitForFunction(() => /待排客/.test(document.querySelector('[id^="DndLiveRegion"]')?.textContent ?? ''));
  const picked = await live.textContent();
  // dnd-kit starts listening for the next key one tick after picking up.
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => /已取消移動待排客/.test(document.querySelector('[id^="DndLiveRegion"]')?.textContent ?? ''));
  assert.doesNotMatch(picked, /[A-Za-z]{4,}/);
  log(`拖曳說明與播報為中文（拿起時：「${picked}」）`);

  // Contrast as the browser resolves the colours.
  const ratios = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const paint = canvas.getContext('2d', { willReadFrequently: true });
    const pixel = (...names) => {
      paint.clearRect(0, 0, 1, 1);
      for (const name of names) {
        paint.fillStyle = root.getPropertyValue(name).trim();
        paint.fillRect(0, 0, 1, 1);
      }
      return [...paint.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const luminance = rgb => {
      const [r, g, b] = rgb.map(value => {
        const c = value / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const muted = luminance(pixel('--color-text-muted'));
    return Object.fromEntries(['base', 'card', 'card-hover', 'surface'].map(name => {
      const surface = luminance(pixel('--color-bg-base', `--color-bg-${name}`));
      const [high, low] = [muted, surface].sort((a, b) => b - a);
      return [name, Number(((high + 0.05) / (low + 0.05)).toFixed(2))];
    }));
  });
  for (const [name, ratio] of Object.entries(ratios)) assert.ok(ratio >= 4.5, `${name} ${ratio}`);
  log(`淡色文字對比（瀏覽器實測）：${JSON.stringify(ratios)}`);
  await app.close();
}

/** Real tappable size: the hit circle of each filled seat, in screen pixels. */
function measureSeats(page) {
  return page.evaluate(() => [...document.querySelectorAll('.table-zone__seat--filled')].map(node => {
    node.scrollIntoView({ block: 'center', inline: 'center' });
    const box = node.getBoundingClientRect();
    const scale = box.width / node.offsetWidth;
    const size = parseFloat(getComputedStyle(node, '::after').width) * scale;
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const ownerAt = (dx, dy) => document.elementFromPoint(x + dx, y + dy)?.closest('.table-zone__seat');
    const reach = size / 2 - 1.5;
    const sides = [[reach, 0], [-reach, 0], [0, reach], [0, -reach]].map(([dx, dy]) => ownerAt(dx, dy));
    return {
      name: node.getAttribute('aria-label').split('，')[0],
      table: node.closest('.table-zone')?.getAttribute('aria-label')?.split('，')[0],
      visible: Math.round(box.width * 10) / 10,
      size: Math.round(size * 10) / 10,
      ownsCentre: ownerAt(0, 0) === node,
      sidesOwned: sides.filter(owner => owner === node).length,
      sidesStolen: sides.filter(owner => owner && owner !== node).length,
    };
  }));
}

async function touch({ browser, server, log }) {
  const app = await openApp(browser, server.url, { device: 'phone' });
  const { page } = app;
  await importGuests(page);

  const sizes = {};
  const measure = async label => {
    const seats = await measureSeats(page);
    assert.equal(seats.length, 16);
    for (const seat of seats) {
      assert.ok(seat.ownsCentre, `${seat.name} owns its centre`);
      assert.equal(seat.sidesStolen, 0, JSON.stringify(seat));
      assert.equal(seat.sidesOwned, 4, JSON.stringify(seat));
    }
    const first = seats.find(seat => seat.table === '2桌');
    sizes[label] = { visible: first.visible, hit: first.size };
    return first;
  };
  // Ten round seats are too close together for 44px at 65% zoom; eight are not.
  const ten = await measure('10 人圓桌');
  assert.ok(ten.size >= 42.5 && ten.size < 44, JSON.stringify(ten));
  // The capacity field belongs to the wide layout.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('spinbutton', { name: '2桌 容量' }).fill('8');
  await page.setViewportSize({ width: 390, height: 844 });
  await openTab(page, '座位');
  const eight = await measure('8 人圓桌');
  assert.ok(eight.size >= 43.9, JSON.stringify(eight));
  log(`手機 65% 縮放實測座位（px）：${JSON.stringify(sizes)}`);
  const start = await places(page);
  // Headless WebKit on Windows sometimes drops to about one frame a second, which leaves the
  // toast's entrance animation "moving" until it expires. Skip the animation for the taps.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.locator('.app-shell').waitFor();
  await openTab(page, '座位');

  const seat = seatOf(page, '甲客');
  await seat.evaluate(node => node.scrollIntoView({ block: 'center', inline: 'center' }));
  await seat.tap();
  const moveOut = page.getByRole('button', { name: '將 甲客 移回未分配' });
  await moveOut.waitFor();
  assert.deepEqual(await places(page), start, 'a tap only shows the actions');
  await moveOut.tap();
  await undoButton(page).waitFor();
  assert.equal((await places(page))['甲客'], '-');
  await undoButton(page).tap();
  assert.deepEqual(await places(page), start);
  log('觸控：點一下只顯示操作鈕；移回後按「復原」回到原座位');

  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
  await app.close();
}

export default async function run({ browser, current, log }) {
  const server = await current();
  await keyboardAndMouse({ browser, server, log });
  await touch({ browser, server, log });
  await server.close();
}
