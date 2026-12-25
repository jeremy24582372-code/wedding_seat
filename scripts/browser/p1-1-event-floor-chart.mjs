/** P1-1: the floor chart of an event that is not a wedding carries no wedding wording. */
import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openApp, openTab } from './lib.mjs';

const NAME = '晴光科技 <尾牙> & 歲末感恩聯歡晚會';
// Set to keep the chart pictures for a person to look at.
const SHOTS = process.env.SCREENSHOT_DIR;

/**
 * Draws the preview without its heading text and measures the paper where the artwork
 * has its wedding line and heart. Plain paper varies by about one level.
 */
function measureCover(page) {
  return page.evaluate(async () => {
    const svg = document.querySelector('.floor-export-modal__preview-canvas svg').cloneNode(true);
    svg.querySelectorAll('text').forEach(node => node.remove());
    const source = svg.querySelector('image').getAttribute('href');
    const blob = await (await fetch(source)).blob();
    const dataUrl = await new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
    svg.querySelector('image').setAttribute('href', dataUrl);
    const [, , width, height] = svg.getAttribute('viewBox').split(' ').map(Number);
    svg.setAttribute('width', '1055');
    svg.setAttribute('height', '1491');
    svg.setAttribute('preserveAspectRatio', 'none');
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await image.decode();
    // WebKit can still be decoding the embedded picture.
    await new Promise(resolve => setTimeout(resolve, 500));
    const canvas = document.createElement('canvas');
    canvas.width = 1055;
    canvas.height = 1491;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, 1055, 1491);
    const { data } = context.getImageData(225, 328, 605, 96);
    let darkest = 255;
    for (let index = 0; index < data.length; index += 4) darkest = Math.min(darkest, data[index + 2]);
    return { darkest, viewBox: [width, height] };
  });
}

export default async function run({ browser, current, log }) {
  const server = await current();
  const app = await openApp(browser, server.url);
  const { page } = app;

  const expand = page.locator('[data-tour="activity-management-expand"]');
  if (await expand.count()) await expand.click();
  await page.locator('[data-tour="activity-management-create"]').click();
  await page.locator('#event-details-name').fill(NAME);
  await page.locator('input[name="eventDate"]').fill('2027-01-15');
  await page.locator('input[name="venueName"]').fill('晴光會館 "三樓"');
  await page.locator('#event-details-type').selectOption('company-banquet');
  await page.locator('[data-tour="activity-management-dialog-submit"]').click();
  await page.getByText(`已建立活動「${NAME}」`).first().waitFor();

  await openTab(page, '總覽');
  await page.getByRole('button', { name: /^匯出設計圖/ }).click();
  await page.locator('.floor-export-modal').waitFor();
  await page.locator('[data-tour="floor-preview-generate"]').or(
    page.getByRole('button', { name: '產生預覽' }),
  ).first().click();
  const chart = page.locator('.floor-export-modal__preview-canvas svg');
  await chart.waitFor();

  const text = await chart.evaluate(node => Array.from(node.querySelectorAll('text'), item => item.textContent).join('\n'));
  assert.ok(text.replaceAll('\n', '').includes(NAME.replace(/\s/g, '')) || text.includes(NAME), text);
  assert.ok(text.includes('2027年1月15日　晴光會館 "三樓"'), text);
  assert.doesNotMatch(text, /新郎|新娘|婚禮/);
  assert.equal(await page.locator('.floor-export-modal__feedback--notice').count(), 0, 'no couple-name warning');
  assert.ok((await measureCover(page)).darkest > 228, 'the wedding line and heart are covered');

  if (SHOTS) {
    await mkdir(SHOTS, { recursive: true });
    await chart.screenshot({ path: join(SHOTS, 'event-chart-preview.png') });
  }
  const downloading = page.waitForEvent('download');
  await page.locator('[data-tour="floor-preview-download"]').click();
  const download = await downloading;
  const file = await download.path();
  assert.equal((await readFile(file)).subarray(1, 4).toString(), 'PNG');
  assert.match(download.suggestedFilename(), /^桌次設計圖_/);
  if (SHOTS) await copyFile(file, join(SHOTS, 'event-chart-download.png'));
  log('公司尾牙：預覽與 PNG 以活動名稱、日期、場地為標題，底圖婚禮字樣與愛心已蓋住，無新人名稱提醒');
  await page.getByRole('button', { name: '關閉' }).first().click();

  // The print window, from the export menu.
  await openTab(page, '座位');
  await page.locator('#btn-export').click();
  const opened = page.waitForEvent('popup').catch(() => null);
  await page.locator('#btn-export-floor-pdf, [data-tour="export-floor-pdf"]').or(
    page.getByRole('button', { name: /桌次圖.*PDF|PDF.*桌次圖/ }),
  ).first().click();
  await page.locator('.floor-export-modal').waitFor();
  await page.locator('[data-tour="floor-preview-generate"]').or(
    page.getByRole('button', { name: '產生預覽' }),
  ).first().click();
  await chart.waitFor();
  await page.locator('[data-tour="floor-preview-download"]').click();
  const popup = await opened;
  assert.ok(popup, 'the print window opened');
  await popup.locator('svg.wfp-design-svg').waitFor();
  assert.match(await popup.title(), /^晴光科技 <尾牙> & 歲末感恩聯歡晚會\s+桌次位置圖/);
  const printed = await popup.locator('body').evaluate(node => node.textContent);
  assert.doesNotMatch(printed, /新郎|新娘|婚禮|♥/);
  assert.equal(await popup.locator('.wfp-design-heading-cover').count(), 1);
  if (SHOTS) await popup.locator('.wfp-page').first().screenshot({ path: join(SHOTS, 'event-chart-print.png') });
  await popup.close();
  log('公司尾牙：列印視窗的標題與圖面一致');

  await app.close();
  await server.close();
}
