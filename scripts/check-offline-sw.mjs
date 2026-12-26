/** P2-3: build-time Service Worker precache manifest, dual base path, /api/donate exclusion, and safe update UI. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';

const projectRoot = process.cwd();
const read = path => readFileSync(resolve(projectRoot, path), 'utf8');

// ── 1. Client hook and banner boundary checks ──────────────────────────────
const swHookSource = read('src/hooks/useServiceWorkerUpdate.js');
const swBannerSource = read('src/components/SwUpdateBanner.jsx');
const swBannerCss = read('src/components/SwUpdateBanner.css');
const appSource = read('src/App.jsx');
const appShellSource = read('src/components/AppShell.jsx');

assert.ok(swHookSource.includes('import.meta.env.PROD'), 'SW registration must only run in production builds');
assert.ok(swHookSource.includes("'serviceWorker' in navigator"), 'SW registration must feature-detect navigator.serviceWorker');
assert.ok(swHookSource.includes('import.meta.env.BASE_URL'), 'SW registration must respect Vite BASE_URL');
assert.ok(swHookSource.includes("type: 'SKIP_WAITING'"), 'SW update flow must send SKIP_WAITING only when user confirms');
assert.ok(swHookSource.includes('controllerchange'), 'SW update flow must listen for controllerchange');
assert.ok(swHookSource.includes('controllerChangedByOtherTabRef'), 'SW update flow must detect when another tab already activated the new SW');
assert.ok(swHookSource.includes('SKIP_WAITING_TIMEOUT_MS'), 'SW update flow must have a safety timeout so update buttons never lock permanently');
assert.ok(swHookSource.includes('beforeReload') && swHookSource.includes('preflight.ok === false'), 'SW update flow must abort reload cleanly when preflight save fails');

assert.ok(appSource.includes('conflict || loadFailed || saveFailure'), 'App SW update handler must block reload during active conflict or storage failure');
assert.ok(appShellSource.includes('{updateBanner}'), 'AppShell must render SwUpdateBanner in-flow');

assert.ok(swBannerSource.includes('有新版本可用') && swBannerSource.includes('立即更新'), 'SW update banner must expose Traditional Chinese update prompt');
assert.ok(swBannerSource.includes('data-sw-update-source={source}'), 'SW update banner must expose update source attribute');
assert.equal(/position\s*:\s*fixed/i.test(swBannerCss), false, 'SW update banner must be in-flow (not position: fixed) so it never covers buttons or mobile sheets');
assert.ok(swBannerCss.includes('min-width: 44px') && swBannerCss.includes('min-height: 44px') && swBannerCss.includes('gap: 8px'), 'SW update banner buttons must satisfy mobile 44x44px target & 8px gap rules');

// ── 2. Real Vite builds for both hosting bases (/ and /wedding_seat/) ─────
const previousBase = process.env.VITE_BASE_PATH;
for (const base of ['/', '/wedding_seat/']) {
  const outDir = await mkdtemp(join(tmpdir(), 'seating-sw-'));
  try {
    process.env.VITE_BASE_PATH = base;
    await build({ base, logLevel: 'silent', build: { outDir, emptyOutDir: true } });

    const swPath = join(outDir, 'sw.js');
    assert.equal(existsSync(swPath), true, `${base}: dist/sw.js must be generated on build`);
    const swSource = await readFile(swPath, 'utf8');

    const manifestMatch = swSource.match(/const PRECACHE_ASSETS = (\[[\s\S]*?\]);/);
    assert.ok(manifestMatch, `${base}: sw.js must embed PRECACHE_ASSETS manifest`);
    const assets = JSON.parse(manifestMatch[1]);
    assert.ok(assets.length >= 10, `${base}: precache manifest should include full app shell & assets`);

    // Must include index.html, main JS/CSS, all lazy chunks, manifest, icons, floor artwork, fonts
    assert.ok(assets.includes('index.html'), `${base}: must precache index.html`);
    assert.ok(assets.includes('site.webmanifest'), `${base}: must precache site.webmanifest`);
    assert.ok(assets.includes('floor-design-background/OUTPUT.png'), `${base}: must precache floor-design background`);
    assert.ok(assets.some(item => /^assets\/index-[\w-]+\.js$/.test(item)), `${base}: must precache main JS bundle`);
    assert.ok(assets.some(item => /^assets\/index-[\w-]+\.css$/.test(item)), `${base}: must precache main CSS`);
    assert.ok(assets.some(item => /^assets\/xlsx-[\w-]+\.js$/.test(item)), `${base}: must precache lazy xlsx chunk`);
    assert.ok(assets.some(item => /^assets\/FloorDesignExportModal-[\w-]+\.js$/.test(item)), `${base}: must precache lazy FloorDesignExportModal chunk`);
    assert.ok(assets.some(item => /^assets\/OnboardingOverlay-[\w-]+\.js$/.test(item)), `${base}: must precache lazy OnboardingOverlay chunk`);
    assert.ok(assets.some(item => item.startsWith('icons/') && item.endsWith('.png')), `${base}: must precache app icons`);
    assert.ok(assets.some(item => item.startsWith('fonts/')), `${base}: must precache embedded fonts`);

    // Must NOT include sw.js itself, source maps, or any /api/ path
    assert.equal(assets.includes('sw.js'), false, `${base}: sw.js must not precache itself`);
    assert.equal(assets.some(item => item.endsWith('.map')), false, `${base}: sw.js must not precache source maps`);
    assert.equal(assets.some(item => item.includes('api/')), false, `${base}: sw.js must not precache API routes`);
    assert.equal(assets.every(item => !item.startsWith('/')), true, `${base}: precache paths must stay relative to self.registration.scope`);

    // Every precached file must physically exist in outDir
    for (const rel of assets) {
      assert.equal(existsSync(join(outDir, rel)), true, `${base}: precached asset missing in build output: ${rel}`);
    }

    // Exclusion, redirect sanitization, navigate scoping, & safe update rules in sw.js
    assert.ok(swSource.includes('self.registration.scope'), `${base}: sw.js must resolve URLs from self.registration.scope`);
    assert.ok(swSource.includes('/api/donate') && swSource.includes("startsWith('/api/')"), `${base}: sw.js must exclude /api/ and /api/donate/*`);
    assert.ok(swSource.includes('url.origin !== self.location.origin'), `${base}: sw.js must exclude cross-origin requests`);
    assert.ok(swSource.includes("request.method !== 'GET'"), `${base}: sw.js must only handle GET requests`);
    assert.ok(swSource.includes('toCleanResponse') && swSource.includes('response.redirected'), `${base}: sw.js must strip redirected flag before caching or serving responses (Cloudflare 308 safety)`);
    assert.ok(swSource.includes("toScopedUrl('./')"), `${base}: sw.js must precache App Shell via scope root './'`);
    assert.ok(swSource.includes('isAppShellPath(url)'), `${base}: sw.js must only return App Shell HTML for actual App Shell navigation paths`);

    // Install handler must NOT auto-call skipWaiting (must wait for explicit SKIP_WAITING message)
    const installBlock = swSource.match(/self\.addEventListener\('install'[\s\S]*?\n\}\);/)?.[0] ?? '';
    assert.ok(installBlock.length > 0, `${base}: install listener must exist`);
    assert.equal(installBlock.includes('skipWaiting'), false, `${base}: install handler must NOT force skipWaiting automatically`);
    assert.ok(swSource.includes("event.data.type === 'SKIP_WAITING'"), `${base}: message listener must support explicit SKIP_WAITING`);

    console.log(`✓ offline Service Worker verified under ${base} (${assets.length} precached assets)`);
  } finally {
    await rm(outDir, { recursive: true, force: true });
    if (previousBase === undefined) delete process.env.VITE_BASE_PATH;
    else process.env.VITE_BASE_PATH = previousBase;
  }
}

console.log('Offline Service Worker checks passed.');
