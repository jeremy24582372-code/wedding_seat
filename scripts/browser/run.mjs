/**
 * Browser checks in real Chrome, against production builds.
 *
 *   node scripts/browser/run.mjs            every scenario
 *   node scripts/browser/run.mjs p1-4       scenarios whose name contains "p1-4"
 *
 * BROWSER_ENGINE=webkit runs them in Playwright's WebKit; WEBKIT_EXECUTABLE can point
 * at a build other than the one this Playwright version expects.
 *
 * The upgrade scenarios also build the previous release from git (BASELINE_REF).
 */
import { execFileSync } from 'node:child_process';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { loadPlaywright, projectRoot, serveBuild } from './lib.mjs';

const BASELINE_REF = process.env.BASELINE_REF ?? '3d1f0fa';
// Inside the project so the old sources resolve the same node_modules.
const baselineRoot = join(projectRoot, '.tmp', `baseline-${BASELINE_REF}`);
// Runs the scenarios against another copy of the app, to see them fail on older code.
const APP_ROOT = process.env.APP_ROOT;

async function extractBaseline() {
  await rm(baselineRoot, { recursive: true, force: true });
  await mkdir(baselineRoot, { recursive: true });
  const archive = execFileSync('git', ['archive', '--format=tar', BASELINE_REF, 'index.html', 'vite.config.js', 'src', 'public', 'image/logo.png', 'ecpay'], {
    cwd: projectRoot,
    maxBuffer: 256 * 1024 * 1024,
  });
  execFileSync('tar', ['-xf', '-'], { cwd: baselineRoot, input: archive });
}

const filter = process.argv[2] ?? '';
const scenarios = (await readdir(new URL('.', import.meta.url)))
  .filter(name => /^p[012]-\d.*\.mjs$/.test(name) && name.includes(filter))
  .sort();

const { chromium, webkit } = await loadPlaywright();
const browser = process.env.BROWSER_ENGINE === 'webkit'
  ? await webkit.launch({ headless: true, executablePath: process.env.WEBKIT_EXECUTABLE })
  : await chromium.launch({ channel: 'chrome', headless: true });
const open = new Set();
const serve = async options => {
  const server = await serveBuild(options);
  open.add(server);
  const close = server.close;
  server.close = async () => {
    if (!open.delete(server)) return;
    await close();
  };
  return server;
};

let baselineReady = false;
const context = {
  browser,
  current: options => serve(APP_ROOT ? { ...options, root: APP_ROOT } : options),
  baseline: async options => {
    if (!baselineReady) await extractBaseline();
    baselineReady = true;
    return serve({ ...options, root: baselineRoot });
  },
  log: message => console.log(`  ✓ ${message}`),
};

const failures = [];
try {
  for (const name of scenarios) {
    console.log(`\n=== ${name} ===`);
    try {
      const { default: run } = await import(`./${name}`);
      await run(context);
    } catch (error) {
      console.error(error);
      failures.push(name);
    }
  }
} finally {
  await browser.close();
  for (const server of [...open]) await server.close();
  await rm(baselineRoot, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`\n瀏覽器檢查失敗：${failures.join(', ')}`);
  process.exitCode = 1;
} else {
  console.log(`\n瀏覽器檢查通過（${scenarios.length} 組）`);
}
