/** P1-5: the canvas starts near the top between 761px and 1180px, with nothing overflowing. */
import assert from 'node:assert/strict';
import { openApp, openTab } from './lib.mjs';

const SIZES = [[761, 900], [820, 900], [1024, 900], [1180, 900], [1181, 900], [1440, 900]];

export default async function run({ browser, current, log }) {
  const server = await current();
  const context = await browser.newContext({ viewport: { width: 1024, height: 900 }, locale: 'zh-TW' });
  await context.addInitScript(() => localStorage.setItem('wedding-seat-onboarding-done', 'true'));
  const app = await openApp(browser, server.url, { context });
  const { page } = app;
  await openTab(page, '座位');

  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    const measured = await page.evaluate(() => {
      const toolbar = document.querySelector('.toolbar');
      const groups = toolbar.querySelector('.toolbar__groups');
      const rows = new Set([...toolbar.querySelectorAll('.toolbar__btn')].map(node => Math.round(node.getBoundingClientRect().top)));
      const rightmost = Math.max(...[...toolbar.querySelectorAll('.toolbar__btn')].map(node => node.getBoundingClientRect().right));
      return {
        floorTop: Math.round(document.querySelector('.floor-plan').getBoundingClientRect().top),
        toolbarHeight: Math.round(toolbar.getBoundingClientRect().height),
        rows: rows.size,
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
        toolbarOverflow: Math.max(groups.scrollWidth - groups.clientWidth, Math.ceil(rightmost - window.innerWidth), 0),
        compact: toolbar.classList.contains('toolbar--compact'),
      };
    });
    log(`${width}x${height}：畫布 top=${measured.floorTop}px、工具列高 ${measured.toolbarHeight}px（${measured.rows} 列）、頁面溢出 ${measured.pageOverflow}px、工具列溢出 ${measured.toolbarOverflow}px`);
    assert.equal(measured.compact, width <= 1180);
    assert.equal(measured.pageOverflow, 0);
    for (const name of ['匯入', '匯出']) {
      assert.equal(await page.locator('.toolbar').getByRole('button', { name, exact: true }).isVisible(), true);
    }
    if (width > 1180) continue;
    assert.ok(measured.floorTop < 260, `floor top ${measured.floorTop}`);
    assert.equal(measured.rows, 1);
    assert.equal(measured.toolbarOverflow, 0);

    // Every menu opens fully inside the window and is not clipped by the toolbar.
    for (const [button, menu] of [['匯入', '#toolbar-import-menu'], ['匯出', '#toolbar-export-menu'], ['更多', '#toolbar-more-menu']]) {
      const trigger = page.locator('.toolbar').getByRole('button', { name: button, exact: true });
      await trigger.click();
      const last = page.locator(`${menu} [role="menuitem"]`).last();
      await last.waitFor();
      const shown = await last.evaluate(node => {
        const box = node.getBoundingClientRect();
        const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return box.left >= 0 && box.right <= window.innerWidth && node.contains(top);
      });
      assert.ok(shown, `${button} menu at ${width}`);
      await trigger.click();
    }
  }

  await page.setViewportSize({ width: 1024, height: 900 });
  const more = page.getByRole('button', { name: '更多', exact: true });
  await more.click();
  await page.getByRole('menuitem', { name: '畫布大小設定' }).click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await more.click();
  const objects = () => page.locator('.floor-plan__venue-element, [data-venue-element-id]').count();
  const before = await objects();
  await page.getByRole('menuitem', { name: /^新增/ }).first().click();
  await page.waitForTimeout(300);
  assert.equal(await objects(), before + 1);
  await more.click();
  await page.keyboard.press('Escape');
  await page.locator('#toolbar-more-menu').waitFor({ state: 'detached' });
  log('「更多」內的畫布設定與新增物件可用，Escape 可關閉');

  await app.close();
  await server.close();
}
