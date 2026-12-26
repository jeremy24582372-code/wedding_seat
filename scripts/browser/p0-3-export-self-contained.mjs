/** P0-3: exported floor-design SVG and PNG are self-contained with embedded artwork/fonts and real non-blank pixels. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { openApp, openTab } from './lib.mjs';

export default async function run({ browser, current, log }) {
  const server = await current();
  const app = await openApp(browser, server.url);
  const { page } = app;

  // Export SVG via Toolbar Export menu -> 桌次圖 SVG
  await openTab(page, '座位');
  await page.locator('#btn-export').click();
  await page.locator('#btn-export-floor-design-svg').click();
  await page.locator('.floor-export-modal').waitFor();
  await page.locator('[data-tour="floor-preview-generate"]').or(
    page.getByRole('button', { name: '產生預覽' }),
  ).first().click();
  await page.locator('.floor-export-modal__preview-canvas svg').waitFor();

  const svgDownloadPromise = page.waitForEvent('download');
  await page.locator('[data-tour="floor-preview-download"]').click();
  const svgDownload = await svgDownloadPromise;
  const svgText = await readFile(await svgDownload.path(), 'utf8');

  assert.match(svgDownload.suggestedFilename(), /\.svg$/i);
  assert.ok(svgText.includes('<svg'), 'exported SVG must contain root <svg>');
  assert.ok(svgText.includes('data:image/'), 'exported SVG must inline its background artwork as data:image/');
  assert.ok(svgText.includes('@font-face') && svgText.includes('base64,'), 'exported SVG must inline embedded fonts');
  assert.equal(svgText.includes('/floor-design-background/'), false, 'exported SVG must not rely on external background URLs');
  log('匯出桌次圖 SVG：內含 data:image/ 底圖與內嵌字型，無外部底圖路徑依賴');

  await page.getByRole('button', { name: '關閉' }).first().click();
  await page.locator('.floor-export-modal').waitFor({ state: 'detached' });

  // Export PNG via Toolbar Export menu -> 桌次圖 PNG (or Dashboard 匯出設計圖)
  await openTab(page, '總覽');
  await page.getByRole('button', { name: /^匯出設計圖/ }).click();
  await page.locator('.floor-export-modal').waitFor();
  await page.locator('[data-tour="floor-preview-generate"]').or(
    page.getByRole('button', { name: '產生預覽' }),
  ).first().click();
  await page.locator('.floor-export-modal__preview-canvas svg').waitFor();

  const pngDownloadPromise = page.waitForEvent('download');
  await page.locator('[data-tour="floor-preview-download"]').click();
  const pngDownload = await pngDownloadPromise;
  const pngBuffer = await readFile(await pngDownload.path());
  assert.equal(pngBuffer.subarray(1, 4).toString('ascii'), 'PNG', 'downloaded file must be a valid PNG');

  // Decode exported PNG in browser canvas and verify pixels include artwork (not blank white or transparent)
  const pixelStats = await page.evaluate(async base64 => {
    const img = new Image();
    img.src = `data:image/png;base64,${base64}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    // Sample a grid across the entire image and also the top floral border strip
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let opaque = 0;
    let nonWhite = 0;
    let colorful = 0;
    const step = 12;
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const idx = (y * width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];
        if (a > 240) opaque += 1;
        if (a > 240 && (r < 245 || g < 245 || b < 245)) nonWhite += 1;
        if (a > 240 && Math.max(r, g, b) - Math.min(r, g, b) > 15) colorful += 1;
      }
    }
    return { width, height, opaque, nonWhite, colorful };
  }, pngBuffer.toString('base64'));

  assert.ok(pixelStats.width >= 1000 && pixelStats.height >= 1000, `PNG dimensions too small: ${pixelStats.width}x${pixelStats.height}`);
  assert.ok(pixelStats.nonWhite > 500, `PNG appears mostly blank white: nonWhite=${pixelStats.nonWhite}`);
  assert.ok(pixelStats.colorful > 150, `PNG lacks artwork/table color pixels: colorful=${pixelStats.colorful}`);
  log(`匯出桌次圖 PNG：實際像素解碼正常（${pixelStats.width}×${pixelStats.height}，非白取樣 ${pixelStats.nonWhite}、彩色取樣 ${pixelStats.colorful}）`);

  await app.close();
  await server.close();
}
