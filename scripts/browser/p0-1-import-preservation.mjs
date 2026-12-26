/** P0-1: re-importing preserves 12-seat/8-seat capacities, locked seats, renamed companions, diets, and unique locations. */
import assert from 'node:assert/strict';
import { openApp, openTab, readStore } from './lib.mjs';

function makeGuest(id, name, { tableId = null, category = '新郎親友', diet = '', partyId = null, partyRole = 'primary', nameEdited = false, source = 'import' } = {}) {
  return { id, name, category, diet, tableId, source, partyId, partyRole, nameEdited };
}

async function seedComplexActivity(page) {
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('wedding-seating-local-first');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['events', 'eventSnapshots'], 'readwrite');
      const snapStore = tx.objectStore('eventSnapshots');
      const all = snapStore.getAll();
      all.onsuccess = () => {
        const [snapshot] = all.result;
        const guests = [];
        const t1GuestIds = [];
        // 12-seat full table:
        // Seat 0: locked guest
        guests.push({
          id: 'g-locked',
          name: '鎖定貴賓',
          category: '新郎親友',
          diet: '蛋奶素',
          tableId: 't1',
          source: 'import',
          partyId: 'p-locked',
          partyRole: 'primary',
          nameEdited: false,
        });
        t1GuestIds.push('g-locked');
        // Seat 1 & 2: party with renamed companion and individual diet
        guests.push({
          id: 'g-chen-1',
          name: '陳大明',
          category: '新郎親友',
          diet: '素食',
          tableId: 't1',
          source: 'import',
          partyId: 'p-chen',
          partyRole: 'primary',
          nameEdited: false,
        });
        guests.push({
          id: 'g-chen-2',
          name: '陳太太',
          category: '新郎親友',
          diet: '不吃牛',
          tableId: 't1',
          source: 'import',
          partyId: 'p-chen',
          partyRole: 'companion',
          nameEdited: true,
        });
        t1GuestIds.push('g-chen-1', 'g-chen-2');
        // Seats 3..11: 9 more guests filling all 12 seats of t1
        const partyRows = [
          { id: 'p-locked', sourceName: '鎖定貴賓', category: '新郎親友', tableLabel: '1桌', headcount: 1, guestIds: ['g-locked'], source: 'import' },
          { id: 'p-chen', sourceName: '陳大明', category: '新郎親友', tableLabel: '1桌', headcount: 2, guestIds: ['g-chen-1', 'g-chen-2'], source: 'import' },
        ];
        for (let i = 1; i <= 9; i += 1) {
          const gid = `g-t1-${i}`;
          const pid = `p-t1-${i}`;
          guests.push({
            id: gid,
            name: `主桌賓客${i}`,
            category: '新郎親友',
            diet: '',
            tableId: 't1',
            source: 'import',
            partyId: pid,
            partyRole: 'primary',
            nameEdited: false,
          });
          t1GuestIds.push(gid);
          partyRows.push({ id: pid, sourceName: `主桌賓客${i}`, category: '新郎親友', tableLabel: '1桌', headcount: 1, guestIds: [gid], source: 'import' });
        }

        // 8-seat table with 6 guests seated + 2 open seats
        const t2GuestIds = [];
        for (let i = 1; i <= 6; i += 1) {
          const gid = `g-t2-${i}`;
          const pid = `p-t2-${i}`;
          guests.push({
            id: gid,
            name: `二桌賓客${i}`,
            category: '新娘親友',
            diet: '',
            tableId: 't2',
            source: 'import',
            partyId: pid,
            partyRole: 'primary',
            nameEdited: false,
          });
          t2GuestIds.push(gid);
          partyRows.push({ id: pid, sourceName: `二桌賓客${i}`, category: '新娘親友', tableLabel: '2桌', headcount: 1, guestIds: [gid], source: 'import' });
        }
        t2GuestIds.push(null, null);

        snapshot.appState = {
          ...snapshot.appState,
          guests,
          tables: [
            { id: 't1', label: '1桌', seats: 12, shape: 'round', guestIds: t1GuestIds },
            { id: 't2', label: '2桌', seats: 8, shape: 'round', guestIds: t2GuestIds },
          ],
          tablePositions: { t1: { x: 260, y: 260 }, t2: { x: 640, y: 260 } },
          unassignedGuestIds: [],
          partyRows,
          lockedAssignments: { 'g-locked': true },
          lastSaved: new Date().toISOString(),
        };
        snapStore.put(snapshot);
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  }));
  await page.reload();
  await page.locator('.app-shell').waitFor();
}

export default async function run({ browser, current, log }) {
  const server = await current();
  const app = await openApp(browser, server.url);
  const { page } = app;

  await seedComplexActivity(page);
  await openTab(page, '賓客');
  await page.getByRole('button', { name: '匯入賓客', exact: true }).first().click();
  await page.waitForFunction(() => document.activeElement?.closest('.import-guests-modal'));

  // Row 1: re-import 陳大明 (update category, keep renamed companion 陳太太 & her diet)
  await page.getByRole('textbox', { name: '第 1 列姓名' }).fill('陳大明');
  await page.getByRole('textbox', { name: '第 1 列關係分類' }).fill('共同朋友');
  await page.getByRole('textbox', { name: '第 1 列桌次' }).fill('1桌');
  await page.getByRole('textbox', { name: '第 1 列人數' }).fill('2');
  await page.getByRole('textbox', { name: '第 1 列飲食' }).fill('素食');

  // Row 2: attempt to move locked guest 鎖定貴賓 to 2桌 (must stay locked on 1桌)
  await page.getByRole('textbox', { name: '第 2 列姓名' }).fill('鎖定貴賓');
  await page.getByRole('textbox', { name: '第 2 列關係分類' }).fill('新郎親友');
  await page.getByRole('textbox', { name: '第 2 列桌次' }).fill('2桌');
  await page.getByRole('textbox', { name: '第 2 列人數' }).fill('1');
  await page.getByRole('textbox', { name: '第 2 列飲食' }).fill('蛋奶素');

  // Row 3: attempt to seat 3 new guests into already-full 12-seat 1桌 (must overflow safely to unassigned, never drop or exceed 12)
  await page.getByRole('textbox', { name: '第 3 列姓名' }).fill('滿桌溢出客');
  await page.getByRole('textbox', { name: '第 3 列關係分類' }).fill('新郎親友');
  await page.getByRole('textbox', { name: '第 3 列桌次' }).fill('1桌');
  await page.getByRole('textbox', { name: '第 3 列人數' }).fill('3');

  // Row 4: add 3 new guests to 8-seat 2桌 (only 2 open seats -> 2 seated, 1 overflows to unassigned, capacity stays 8)
  await page.getByRole('textbox', { name: '第 4 列姓名' }).fill('八人桌新客');
  await page.getByRole('textbox', { name: '第 4 列關係分類' }).fill('新娘親友');
  await page.getByRole('textbox', { name: '第 4 列桌次' }).fill('2桌');
  await page.getByRole('textbox', { name: '第 4 列人數' }).fill('3');

  await page.getByRole('button', { name: '匯入全部表格資料' }).click();
  await page.locator('.import-preview').waitFor();
  await page.getByRole('button', { name: '確認匯入' }).click();
  await page.locator('.import-guests-modal__panel').waitFor({ state: 'detached' });
  await page.waitForTimeout(900);

  const [snapshot] = await readStore(page, 'eventSnapshots');
  const { guests, tables, unassignedGuestIds, lockedAssignments } = snapshot.appState;

  // 18 original + 3 (滿桌溢出客) + 3 (八人桌新客) = 24 guests, zero dropped
  assert.equal(guests.length, 24, `expected 24 guests, got ${guests.length}`);

  const t1 = tables.find(t => t.id === 't1');
  const t2 = tables.find(t => t.id === 't2');
  assert.equal(t1.seats, 12, '12-seat table capacity must be preserved');
  assert.equal(t1.guestIds.length, 12, '12-seat table guestIds length must stay 12');
  assert.equal(t1.guestIds.filter(Boolean).length, 12, '12-seat table must not exceed 12 occupied seats');

  assert.equal(t2.seats, 8, '8-seat table capacity must be preserved');
  assert.equal(t2.guestIds.length, 8, '8-seat table guestIds length must stay 8');
  assert.equal(t2.guestIds.filter(Boolean).length, 8, '8-seat table must fill to 8 without exceeding');

  // Locked guest stayed on t1
  const lockedGuest = guests.find(g => g.id === 'g-locked');
  assert.equal(lockedGuest.tableId, 't1', 'locked guest must remain on 1桌');
  assert.ok(t1.guestIds.includes('g-locked'), 'locked guest must stay in t1.guestIds');
  assert.equal(lockedAssignments['g-locked'], true);

  // Renamed companion preserved name and individual diet; primary updated category & kept diet
  const chenPrimary = guests.find(g => g.id === 'g-chen-1');
  const chenCompanion = guests.find(g => g.id === 'g-chen-2');
  assert.equal(chenPrimary.category, '共同朋友');
  assert.equal(chenPrimary.diet, '素食');
  assert.equal(chenCompanion.name, '陳太太', 'renamed companion name must be preserved');
  assert.equal(chenCompanion.diet, '不吃牛', 'existing companion diet must be preserved');

  // Unique guest location invariant across tables + unassigned
  const seatedIds = tables.flatMap(t => t.guestIds.filter(Boolean));
  assert.equal(new Set(seatedIds).size, seatedIds.length, 'no guest may appear in two seats');
  for (const id of unassignedGuestIds) {
    assert.equal(seatedIds.includes(id), false, `unassigned guest ${id} must not also be seated`);
  }
  assert.equal(seatedIds.length + unassignedGuestIds.length, guests.length, 'every guest must be accounted for in exactly one location');
  assert.equal(unassignedGuestIds.length, 4, '3 overflow from 12-seat table + 1 overflow from 8-seat table = 4 unassigned');

  log('12席滿桌、8席桌、鎖定座位、已改名同行與飲食在重新匯入後全數保全且符合唯一位置不變量');
  await app.close();
  await server.close();
}
