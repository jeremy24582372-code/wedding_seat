/**
 * Shared setup for the browser checks. They need Chrome and Playwright, which is not
 * a dependency of this project: point PLAYWRIGHT_CORE at its `index.mjs` if
 * `playwright-core` cannot be imported. Nothing here touches a real browser profile.
 */
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { build, preview } from 'vite';

export const projectRoot = fileURLToPath(new URL('../../', import.meta.url));

export async function loadPlaywright() {
  const explicit = process.env.PLAYWRIGHT_CORE;
  const candidates = explicit ? [pathToFileURL(explicit).href] : ['playwright-core', 'playwright'];
  if (!explicit && process.env.LOCALAPPDATA) {
    const npxCacheDir = join(process.env.LOCALAPPDATA, 'npm-cache', '_npx');
    try {
      const entries = await readdir(npxCacheDir);
      for (const entry of entries) {
        const fallback = join(npxCacheDir, entry, 'node_modules', 'playwright-core', 'index.mjs');
        if (existsSync(fallback)) {
          candidates.push(pathToFileURL(fallback).href);
        }
      }
    } catch {
      // ignore missing npx cache directory
    }
  }
  for (const candidate of candidates) {
    try {
      return await import(candidate);
    } catch (error) {
      if (explicit) throw error;
    }
  }
  throw new Error('找不到 Playwright。請設定 PLAYWRIGHT_CORE 指向 playwright-core 的 index.mjs。');
}

/** Builds `root` into a temporary folder and serves it under `base`. */
export async function serveBuild({ root = projectRoot, base = '/', port = 0 } = {}) {
  const outDir = await mkdtemp(join(tmpdir(), 'seating-build-'));
  const common = { root, base, configFile: join(root, 'vite.config.js'), logLevel: 'error' };
  const previousBase = process.env.VITE_BASE_PATH;
  process.env.VITE_BASE_PATH = base;
  try {
    await build({ ...common, build: { outDir, emptyOutDir: true } });
    const server = await preview({
      ...common,
      build: { outDir },
      preview: { port: port || 4600 + Math.floor(Math.random() * 300), strictPort: false, host: '127.0.0.1' },
    });
    let activeServer = server;
    const url = server.resolvedUrls.local[0];
    const resolvedPort = Number(new URL(url).port);
    return {
      url,
      outDir,
      async pause() {
        if (!activeServer) return;
        const closing = activeServer;
        activeServer = null;
        await new Promise(resolve => closing.httpServer.close(resolve));
      },
      async resume() {
        if (activeServer) return;
        activeServer = await preview({
          ...common,
          build: { outDir },
          preview: { port: resolvedPort, strictPort: true, host: '127.0.0.1' },
        });
      },
      async close() {
        if (activeServer) {
          const closing = activeServer;
          activeServer = null;
          await new Promise(resolve => closing.httpServer.close(resolve));
        }
        await rm(outDir, { recursive: true, force: true });
      },
    };
  } finally {
    if (previousBase === undefined) delete process.env.VITE_BASE_PATH;
    else process.env.VITE_BASE_PATH = previousBase;
  }
}

export const VIEWPORTS = {
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 },
  tablet761: { viewport: { width: 761, height: 900 } },
  laptop1024: { viewport: { width: 1024, height: 900 } },
  desktop: { viewport: { width: 1440, height: 900 } },
};

/**
 * A fresh, isolated browser context. Page errors and console errors are collected and
 * checked by `close()`, so a scenario cannot pass while the app is throwing.
 */
export async function openApp(browser, url, { device = 'desktop', skipOnboarding = true, context: given } = {}) {
  const context = given ?? await browser.newContext({
    ...VIEWPORTS[device],
    locale: 'zh-TW',
    acceptDownloads: true,
  });
  if (!given && skipOnboarding) {
    await context.addInitScript(() => localStorage.setItem('wedding-seat-onboarding-done', 'true'));
  }
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  await page.goto(url);
  await page.locator('.app-shell').waitFor();
  return {
    context,
    page,
    errors,
    async close({ keepContext = false, allow = [] } = {}) {
      const unexpected = errors.filter(text => !allow.some(pattern => pattern.test(text)));
      if (keepContext) await page.close();
      else await context.close();
      if (unexpected.length > 0) throw new Error(`頁面錯誤：\n${unexpected.join('\n')}`);
    },
  };
}

export async function openTab(page, label) {
  await page.getByRole('button', { name: new RegExp(`^${label}`) })
    .or(page.getByRole('tab', { name: new RegExp(`^${label}`) }))
    .first()
    .click();
}

/** Reads a whole IndexedDB store of the app. */
export function readStore(page, storeName) {
  return page.evaluate(name => new Promise((resolve, reject) => {
    const request = indexedDB.open('wedding-seating-local-first');
    request.onsuccess = () => {
      const all = request.result.transaction(name).objectStore(name).getAll();
      all.onsuccess = () => {
        request.result.close();
        resolve(all.result);
      };
      all.onerror = () => reject(all.error);
    };
    request.onerror = () => reject(request.error);
  }), storeName);
}

/** Every localStorage entry, as an object. */
export const readLocalStorage = page => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
