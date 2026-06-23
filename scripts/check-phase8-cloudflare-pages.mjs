import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const projectRoot = process.cwd();

function read(path) {
  return readFileSync(resolve(projectRoot, path), 'utf8');
}

function fail(message) {
  console.error(`Phase 8 Cloudflare Pages check failed: ${message}`);
  process.exit(1);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

const viteConfig = read('vite.config.js');
const wranglerConfig = read('wrangler.jsonc');
const workflow = read('.github/workflows/deploy.yml');
const context = read('.agents/context.md');

assert(
  viteConfig.includes('env.VITE_BASE_PATH') &&
    viteConfig.includes('env.CF_PAGES') &&
    viteConfig.includes("'/wedding_seat/'"),
  'Vite must auto-use root base on Cloudflare Pages while preserving GitHub Pages compatibility default.',
);

for (const required of [
  '"name": "wedding-seat"',
  '"pages_build_output_dir": "dist"',
  '"compatibility_date": "2026-06-22"',
  '"nodejs_compat"',
  '"VITE_BASE_PATH": "/"',
  '"PUBLIC_BASE_URL": "https://wedding-seat.pages.dev"',
]) {
  assert(wranglerConfig.includes(required), `wrangler.jsonc is missing ${required}.`);
}

assert(
  !/VITE_FIREBASE_|VITE_PASSWORD_HASH|VITE_SHEETS_URL/.test(workflow),
  'GitHub Pages compatibility workflow must not inject legacy Firebase, password, or shared Sheets env vars into public builds.',
);
assert(
  workflow.includes('VITE_BASE_PATH: /wedding_seat/'),
  'GitHub Pages compatibility workflow must pin the legacy subpath base explicitly.',
);
assert(
  context.includes('Canonical public URL: `https://wedding-seat.pages.dev/`.') &&
    context.includes('Production branch: `localstorage`.') &&
    context.includes('Build command: `npm run build`.') &&
    context.includes('Output directory: `dist`.'),
  '.agents/context.md must retain Cloudflare Pages production facts for release agents.',
);
assert(
  context.includes('Do not set `VITE_SHEETS_URL` for public builds.'),
  '.agents/context.md must document that public builds do not inject a shared Sheets URL.',
);

console.log('Phase 8 Cloudflare Pages check passed.');
