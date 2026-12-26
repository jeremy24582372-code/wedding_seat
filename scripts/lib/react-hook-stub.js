/** Stands in for `react` in component tests: hooks go to the harness runtime. */
const call = name => (...args) => globalThis.__hookRuntime[name](...args);

export const useState = call('useState');
export const useRef = call('useRef');
export const useCallback = call('useCallback');
export const useMemo = call('useMemo');
export const useEffect = call('useEffect');
export const useLayoutEffect = call('useLayoutEffect');
export const useId = call('useId');
export const memo = component => component;
