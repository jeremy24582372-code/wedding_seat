/**
 * Runs real modules from `src/` (JSX included) without a DOM. Vite transforms them,
 * `react` is replaced by a minimal hook runtime, and tests call the handlers found
 * in the returned element tree. Child components are not rendered.
 *
 * The project under test is the current working directory.
 */
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const reactStub = fileURLToPath(new URL('./react-hook-stub.js', import.meta.url));

export async function createHarness() {
  const server = await createServer({
    root: process.cwd(),
    configFile: false,
    envDir: false,
    logLevel: 'error',
    appType: 'custom',
    // Only `react` itself: the JSX runtime stays real.
    resolve: { alias: [{ find: /^react$/, replacement: reactStub }] },
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  return {
    load: path => server.ssrLoadModule(path),
    close: () => server.close(),
  };
}

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Mounts a hook or a function component. `runEffects: false` only renders. */
export function renderHook(hook, { runEffects = true } = {}) {
  const slots = [];
  let cursor = 0;
  let effects = [];
  let value;
  let queued = false;
  let mounted = true;

  const changed = (slot, deps) => !slot || !deps || deps.some((dep, i) => !Object.is(dep, slot.deps[i]));
  const memo = (factory, deps) => {
    const index = cursor++;
    if (changed(slots[index], deps)) slots[index] = { value: factory(), deps };
    return slots[index].value;
  };
  const effect = (run, deps) => {
    const index = cursor++;
    if (runEffects && changed(slots[index], deps)) effects.push({ index, run, deps });
  };
  const runtime = {
    useState(initial) {
      const index = cursor++;
      if (!slots[index]) {
        const slot = { value: typeof initial === 'function' ? initial() : initial };
        slot.set = next => {
          const resolved = typeof next === 'function' ? next(slot.value) : next;
          if (Object.is(resolved, slot.value)) return;
          slot.value = resolved;
          schedule();
        };
        slots[index] = slot;
      }
      return [slots[index].value, slots[index].set];
    },
    useRef: initial => memo(() => ({ current: initial }), []),
    useId: () => memo(() => `id-${cursor}`, []),
    useMemo: memo,
    useCallback: (callback, deps) => memo(() => callback, deps),
    useEffect: effect,
    useLayoutEffect: effect,
  };

  function render() {
    queued = false;
    if (!mounted) return;
    cursor = 0;
    effects = [];
    globalThis.__hookRuntime = runtime;
    value = hook();
    for (const { index, run, deps } of effects) {
      slots[index]?.cleanup?.();
      slots[index] = { deps, cleanup: run() };
    }
  }

  function schedule() {
    if (queued) return;
    queued = true;
    queueMicrotask(render);
  }

  render();
  return {
    get current() { return value; },
    rerender: render,
    unmount() {
      slots.forEach(slot => slot?.cleanup?.());
      mounted = false;
    },
  };
}

/** Every element in the tree that matches, depth first. */
export function findAll(node, matches, found = []) {
  if (Array.isArray(node)) node.forEach(child => findAll(child, matches, found));
  else if (node?.props) {
    if (matches(node)) found.push(node);
    findAll(node.props.children, matches, found);
  }
  return found;
}

export function textOf(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return node?.props ? textOf(node.props.children) : '';
}

/** Just enough of `window` for the hooks that subscribe to it. */
export function installBrowserGlobals({ mobile = false } = {}) {
  const listeners = { addEventListener() {}, removeEventListener() {} };
  globalThis.window = {
    ...listeners,
    innerHeight: 900,
    location: { search: '' },
    matchMedia: () => ({ ...listeners, matches: mobile }),
  };
  globalThis.document = { ...listeners, visibilityState: 'visible' };
  globalThis.requestAnimationFrame = callback => setTimeout(callback, 0);
  globalThis.cancelAnimationFrame = id => clearTimeout(id);
}
