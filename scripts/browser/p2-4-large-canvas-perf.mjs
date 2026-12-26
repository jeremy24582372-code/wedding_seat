/** P2-4: 40-table / 400-guest canvas functional integrity (drag table, drag guest, cross-table move, search locate, seat menu lock) and frame-time benchmark. */
import assert from 'node:assert/strict';
import { openApp, openTab, readStore } from './lib.mjs';

const TABLE_COUNT = 40;
const SEATS_PER_TABLE = 10;
const UNASSIGNED_COUNT = 10;
const TOTAL_GUESTS = 400; // 390 seated + 10 unassigned

async function seedLargeActivity(page) {
  await page.evaluate(({ tableCount, seatsPerTable, unassignedCount, totalGuests }) => new Promise((resolve, reject) => {
    const request = indexedDB.open('wedding-seating-local-first');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['eventSnapshots'], 'readwrite');
      const store = tx.objectStore('eventSnapshots');
      const all = store.getAll();
      all.onsuccess = () => {
        const [snapshot] = all.result;
        const guests = [];
        const tables = [];
        const tablePositions = {};
        const unassignedGuestIds = [];
        const categories = ['新郎親友', '新娘親友', '共同朋友', '長輩貴賓'];
        let guestSeq = 1;

        for (let t = 0; t < tableCount; t += 1) {
          const tableId = `t-${t + 1}`;
          const col = t % 8;
          const row = Math.floor(t / 8);
          tablePositions[tableId] = { x: 100 + col * 340, y: 120 + row * 380 };
          // Keep 1 empty seat on the first 10 tables so 390 are seated and 10 empty seats exist
          const filledForTable = t < unassignedCount ? seatsPerTable - 1 : seatsPerTable;
          const guestIds = Array.from({ length: seatsPerTable }, () => null);
          for (let s = 0; s < filledForTable; s += 1) {
            const gid = `g-${guestSeq}`;
            guests.push({
              id: gid,
              name: `賓客${String(guestSeq).padStart(3, '0')}`,
              category: categories[guestSeq % categories.length],
              diet: guestSeq % 15 === 0 ? '素食' : '',
              tableId,
              source: 'manual',
              partyId: null,
              partyRole: 'primary',
              nameEdited: false,
            });
            guestIds[s] = gid;
            guestSeq += 1;
          }
          tables.push({
            id: tableId,
            label: `${t + 1}桌`,
            type: 'round',
            rotation: 0,
            seats: seatsPerTable,
            guestIds,
          });
        }

        while (guestSeq <= totalGuests) {
          const gid = `g-${guestSeq}`;
          guests.push({
            id: gid,
            name: `未排賓客${String(guestSeq).padStart(3, '0')}`,
            category: categories[guestSeq % categories.length],
            diet: '',
            tableId: null,
            source: 'manual',
            partyId: null,
            partyRole: 'primary',
            nameEdited: false,
          });
          unassignedGuestIds.push(gid);
          guestSeq += 1;
        }

        snapshot.appState = {
          ...snapshot.appState,
          guests,
          tables,
          tablePositions,
          unassignedGuestIds,
          partyRows: [],
          guestGroups: [],
          lockedAssignments: {},
          lastSaved: new Date().toISOString(),
        };
        store.put(snapshot);
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  }), {
    tableCount: TABLE_COUNT,
    seatsPerTable: SEATS_PER_TABLE,
    unassignedCount: UNASSIGNED_COUNT,
    totalGuests: TOTAL_GUESTS,
  });

  // Enlarge canvas settings so all 40 tables fit cleanly inside the floor plan bounds
  await page.evaluate(() => {
    const key = 'wedding-seating-event:default-event:workspace-settings:v1';
    const current = JSON.parse(localStorage.getItem(key) || '{}');
    current.floorPlan = { ...(current.floorPlan || {}), canvasWidth: 3000, canvasHeight: 2200 };
    localStorage.setItem(key, JSON.stringify(current));
  });

  await page.reload();
  await page.locator('.app-shell').waitFor();
}

async function startFrameRecorder(page) {
  await page.evaluate(() => {
    window.__perfFrames = [];
    window.__perfRecording = true;
    let last = performance.now();
    function tick(now) {
      if (!window.__perfRecording) return;
      window.__perfFrames.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}

async function stopFrameRecorder(page) {
  return page.evaluate(() => {
    window.__perfRecording = false;
    const frames = (window.__perfFrames ?? []).slice(1); // drop initial priming delta
    if (frames.length === 0) return { count: 0, max: 0, avg: 0, p95: 0 };
    const sorted = [...frames].sort((a, b) => a - b);
    const sum = frames.reduce((acc, v) => acc + v, 0);
    return {
      count: frames.length,
      max: Math.round(sorted[sorted.length - 1] * 10) / 10,
      avg: Math.round((sum / frames.length) * 10) / 10,
      p95: Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] * 10) / 10,
    };
  });
}

async function setCpuThrottle(context, page, rate) {
  try {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    return cdp;
  } catch {
    return null; // WebKit has no CDP
  }
}

export default async function run({ browser, current, log }) {
  const server = await current();
  const app = await openApp(browser, server.url);
  const { page, context } = app;

  await seedLargeActivity(page);
  await openTab(page, '座位');
  await page.waitForFunction(expected => document.querySelectorAll('.table-zone').length === expected, TABLE_COUNT);

  // 1. Drag table 1 and measure frame timing (normal, then 4x CPU throttle on Chrome)
  const table1Wrapper = page.locator('.floor-plan__table-wrapper[data-table-id="t-1"]');
  const handle = table1Wrapper.locator('.floor-plan__drag-handle');
  await handle.scrollIntoViewIfNeeded();
  const handleBoxBefore = await handle.boundingBox();
  const posBefore = await table1Wrapper.evaluate(el => ({
    left: Number.parseFloat(el.style.left),
    top: Number.parseFloat(el.style.top),
  }));

  await startFrameRecorder(page);
  await page.mouse.move(handleBoxBefore.x + 12, handleBoxBefore.y + handleBoxBefore.height / 2);
  await page.mouse.down();
  for (let step = 1; step <= 14; step += 1) {
    await page.mouse.move(
      handleBoxBefore.x + 12 + step * 8,
      handleBoxBefore.y + handleBoxBefore.height / 2 + step * 3,
      { steps: 1 },
    );
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  const tableDragNormal = await stopFrameRecorder(page);

  const posAfter = await table1Wrapper.evaluate(el => ({
    left: Number.parseFloat(el.style.left),
    top: Number.parseFloat(el.style.top),
  }));
  assert.ok(posAfter.left > posBefore.left + 30, `table 1 should have moved right (${posBefore.left} -> ${posAfter.left})`);

  // Measure 4x CPU throttled table drag on Chromium
  const cdp = await setCpuThrottle(context, page, 4);
  let tableDrag4x = null;
  if (cdp) {
    const box2 = await handle.boundingBox();
    await startFrameRecorder(page);
    await page.mouse.move(box2.x + 12, box2.y + box2.height / 2);
    await page.mouse.down();
    for (let step = 1; step <= 12; step += 1) {
      await page.mouse.move(box2.x + 12 - step * 6, box2.y + box2.height / 2, { steps: 1 });
      await page.waitForTimeout(20);
    }
    await page.mouse.up();
    tableDrag4x = await stopFrameRecorder(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  log(
    `40桌400人拖曳桌次：一般 max=${tableDragNormal.max}ms avg=${tableDragNormal.avg}ms` +
    (tableDrag4x ? `；4x CPU max=${tableDrag4x.max}ms avg=${tableDrag4x.avg}ms` : '')
  );

  // 2. Drag unassigned guest into empty seat on t-1 (which has 1 open seat at index 9)
  const targetEmptySeat = page.locator('[data-table-id="t-1"][data-seat-index="9"][data-seat-empty="true"]');
  await targetEmptySeat.scrollIntoViewIfNeeded();
  const poolCard = page.locator('.unassigned-pool .guest-card').first();
  const draggedGuestName = (await poolCard.locator('.guest-card__name').innerText()).trim();
  const cardBox = await poolCard.boundingBox();
  const emptySeatBox = await targetEmptySeat.boundingBox();

  if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await startFrameRecorder(page);
  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(cardBox.x + cardBox.width / 2 + 12, cardBox.y + cardBox.height / 2, { steps: 3 });
  await page.mouse.move(emptySeatBox.x + emptySeatBox.width / 2, emptySeatBox.y + emptySeatBox.height / 2, { steps: 12 });
  await page.waitForTimeout(80);
  await page.mouse.up();
  const guestDragMetrics = await stopFrameRecorder(page);
  if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  await page.waitForFunction(({ name }) => {
    const seat = document.querySelector('[data-table-id="t-1"][data-seat-index="9"]');
    return seat && seat.getAttribute('data-seat-empty') === 'false' && seat.textContent.includes(name);
  }, { name: draggedGuestName });
  log(
    `40桌400人拖曳未分配賓客（${draggedGuestName}）入座成功` +
    `（${cdp ? '4x CPU ' : ''}max=${guestDragMetrics.max}ms avg=${guestDragMetrics.avg}ms）`
  );

  // 3. Cross-table move: drag seated guest from t-1 seat 9 to empty seat on t-2 seat 9
  const sourceSeat = page.locator('[data-table-id="t-1"][data-seat-index="9"]');
  const destSeat = page.locator('[data-table-id="t-2"][data-seat-index="9"][data-seat-empty="true"]');
  await destSeat.scrollIntoViewIfNeeded();
  const srcBox = await sourceSeat.boundingBox();
  const dstBox = await destSeat.boundingBox();
  await page.mouse.move(srcBox.x + srcBox.width / 2, srcBox.y + srcBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(srcBox.x + srcBox.width / 2 + 12, srcBox.y + srcBox.height / 2, { steps: 3 });
  await page.mouse.move(dstBox.x + dstBox.width / 2, dstBox.y + dstBox.height / 2, { steps: 10 });
  await page.waitForTimeout(80);
  await page.mouse.up();

  await page.waitForFunction(({ name }) => {
    const src = document.querySelector('[data-table-id="t-1"][data-seat-index="9"]');
    const dst = document.querySelector('[data-table-id="t-2"][data-seat-index="9"]');
    return src?.getAttribute('data-seat-empty') === 'true'
      && dst?.getAttribute('data-seat-empty') === 'false'
      && dst.textContent.includes(name);
  }, { name: draggedGuestName });
  log(`跨桌換位（1桌 -> 2桌）成功，memo 狀態同步無過期`);

  // 4. Search & locate a seated guest on table 35
  const searchInput = page.locator('.unassigned-pool__search');
  await searchInput.fill('賓客340');
  const locateBtn = page.locator('.unassigned-pool__seated button').first();
  await locateBtn.waitFor();
  await locateBtn.click();
  await page.locator('.table-zone--found .table-zone__seat--found').waitFor();
  const foundText = await page.locator('.table-zone--found .table-zone__seat--found').innerText();
  assert.ok(foundText.includes('賓客340'), `expected 賓客340 highlighted, got ${foundText}`);
  await searchInput.fill('');
  log('搜尋並定位第 35 桌已入座賓客（賓客340）即時高亮正常');

  // 5. Open seat menu via keyboard on highlighted seat and toggle lock (verifies memo reacts to lockedAssignments)
  const locatedSeat = page.locator('.table-zone__seat--found').first();
  await locatedSeat.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const seat = document.querySelector('.table-zone__seat--found');
    if (!seat) return false;
    const rect = seat.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= window.innerHeight && rect.left >= 0 && rect.right <= window.innerWidth;
  });
  await locatedSeat.focus();
  await page.keyboard.press('Enter');
  const menu = page.locator('.seat-menu');
  await menu.waitFor();
  await menu.getByRole('menuitem', { name: /鎖定座位/ }).click();
  await page.waitForFunction(() => {
    const seats = Array.from(document.querySelectorAll('.table-zone__seat--locked'));
    return seats.some(el => el.textContent.includes('賓客340'));
  });
  log('座位選單鎖定操作在 React.memo 下即時更新');

  // 6. Verify unique guest location invariant in IndexedDB
  await page.waitForTimeout(900);
  const [snapshot] = await readStore(page, 'eventSnapshots');
  const { guests, tables, unassignedGuestIds } = snapshot.appState;
  assert.equal(guests.length, TOTAL_GUESTS);
  const seatedIds = tables.flatMap(t => t.guestIds.filter(Boolean));
  assert.equal(new Set(seatedIds).size, seatedIds.length, 'no duplicate seated guest');
  assert.equal(seatedIds.length + unassignedGuestIds.length, TOTAL_GUESTS, 'unique guest location invariant holds');
  assert.equal(unassignedGuestIds.length, UNASSIGNED_COUNT - 1, '1 unassigned guest was seated');
  log('40桌 400位賓客操作後座位唯一位置不變量成立');

  await app.close();
  await server.close();
}
