/** Product name, sharing tags and icons, checked in real builds for both hosting bases. */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';

const NAME = '排座位幫手';
const publicBase = (await readFile('wrangler.jsonc', 'utf8')).match(/"PUBLIC_BASE_URL":\s*"([^"]+)"/)[1].replace(/\/$/, '');

/** Width and height from a PNG header. */
const pngSize = async file => {
  const data = await readFile(file);
  assert.equal(data.toString('ascii', 1, 4), 'PNG', `${file} is a PNG`);
  return [data.readUInt32BE(16), data.readUInt32BE(20)];
};

const previousBase = process.env.VITE_BASE_PATH;
for (const base of ['/', '/wedding_seat/']) {
  const outDir = await mkdtemp(join(tmpdir(), 'seating-meta-'));
  try {
    process.env.VITE_BASE_PATH = base;
    await build({ base, logLevel: 'silent', build: { outDir, emptyOutDir: true } });
    const html = await readFile(join(outDir, 'index.html'), 'utf8');
    const tag = pattern => {
      const match = html.match(pattern);
      assert.ok(match, `${base}: ${pattern}`);
      return match[1];
    };
    /** A built URL under `base`, as a file in the output folder. */
    const built = url => {
      assert.ok(url.startsWith(base), `${base}: ${url} resolves under the base path`);
      return join(outDir, url.slice(base.length));
    };

    assert.equal(tag(/<title>([^<]*)<\/title>/), NAME);
    assert.equal(tag(/name="apple-mobile-web-app-title" content="([^"]*)"/), NAME);
    assert.equal(tag(/property="og:title" content="([^"]*)"/), NAME);
    assert.equal(tag(/property="og:site_name" content="([^"]*)"/), NAME);
    assert.equal(tag(/name="twitter:title" content="([^"]*)"/), NAME);
    assert.ok(tag(/name="description" content="([^"]*)"/).length > 10);
    assert.equal(tag(/rel="canonical" href="([^"]*)"/), `${publicBase}/`);
    assert.equal(tag(/property="og:url" content="([^"]*)"/), `${publicBase}/`);
    for (const image of [tag(/property="og:image" content="([^"]*)"/), tag(/name="twitter:image" content="([^"]*)"/)]) {
      assert.equal(image, `${publicBase}/og-image.png`);
    }
    assert.deepEqual(await pngSize(join(outDir, 'og-image.png')), [1200, 630]);
    assert.deepEqual(await pngSize(built(tag(/rel="apple-touch-icon" sizes="180x180" href="([^"]*)"/))), [180, 180]);
    assert.deepEqual(await pngSize(built(tag(/rel="icon" type="image\/png" sizes="48x48" href="([^"]*)"/))), [48, 48]);

    const manifestFile = built(tag(/rel="manifest" href="([^"]*)"/));
    const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
    assert.equal(manifest.name, NAME);
    assert.equal(manifest.short_name, NAME);
    assert.deepEqual(manifest.icons.map(icon => `${icon.sizes} ${icon.purpose}`), ['192x192 any', '512x512 any', '512x512 maskable']);
    for (const icon of manifest.icons) {
      // Relative to the manifest, so they follow the base path.
      assert.doesNotMatch(icon.src, /^(\/|https?:)/);
      const size = Number(icon.sizes.split('x')[0]);
      assert.deepEqual(await pngSize(join(outDir, icon.src)), [size, size]);
    }
    assert.doesNotMatch(html + JSON.stringify(manifest), /婚禮作戰室|婚禮排座位/);
    console.log(`✓ name, sharing tags and icons under ${base}`);
  } finally {
    await rm(outDir, { recursive: true, force: true });
    if (previousBase === undefined) delete process.env.VITE_BASE_PATH;
    else process.env.VITE_BASE_PATH = previousBase;
  }
}
