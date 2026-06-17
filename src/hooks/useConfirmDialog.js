import { useCallback, useRef, useState } from 'react';

export function useConfirmDialog() {
  const [config, setConfig] = useState(null);
  const resolverRef = useRef(null);

  const resolveCurrent = useCallback((confirmed) => {
    resolverRef.current?.(confirmed);
    resolverRef.current = null;
    setConfig(null);
  }, []);

  const requestConfirm = useCallback((nextConfig) => new Promise(resolve => {
    resolverRef.current?.(false);
    resolverRef.current = resolve;
    setConfig(nextConfig);
  }), []);

  return {
    requestConfirm,
    confirmConfig: config,
    resolveConfirm: resolveCurrent,
  };
}
