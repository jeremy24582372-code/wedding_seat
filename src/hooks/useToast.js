import { useState, useCallback, useRef } from 'react';

/**
 * useToast — 全域輕量通知系統
 *
 * 使用方式：
 *   const { toasts, toast } = useToast();
 *   toast.success('儲存成功');
 *   toast.error('匯入失敗：' + err.message);
 *   toast.info('正在同步…');
 *   toast.warn('座位已滿');
 *
 * 搭配 GSAP Toast 動畫：
 *   - 超時後 toast 進入 `dismissing: true` 狀態
 *   - ToastItem 偵測到後播退場動畫
 *   - 動畫完成呼叫 onDismissed(id) 真正移除
 *
 * @param {number} defaultDuration  每則通知預設顯示時間 (ms)，預設 3500
 */
export function useToast(defaultDuration = 3500) {
  const [toasts, setToasts] = useState([]);
  const timerMap = useRef({}); // id → timeoutId

  /** 標記 toast 進入退場狀態（觸發退場動畫） */
  const startDismiss = useCallback((id) => {
    clearTimeout(timerMap.current[id]);
    delete timerMap.current[id];
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, dismissing: true } : t))
    );
  }, []);

  /** 真正從 state 移除（退場動畫完成後呼叫） */
  const removeDismissed = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (message, type = 'info', duration = defaultDuration) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      setToasts((prev) => [
        ...prev.slice(-4), // 最多同時顯示 5 則（新增前先限制舊的）
        { id, message, type, dismissing: false },
      ]);

      timerMap.current[id] = setTimeout(() => startDismiss(id), duration);
      return id;
    },
    [defaultDuration, startDismiss]
  );

  // 語意化快捷方法
  const toast = {
    success: (msg, dur) => push(msg, 'success', dur),
    error:   (msg, dur) => push(msg, 'error',   dur ?? 5000), // error 預設留更久
    info:    (msg, dur) => push(msg, 'info',     dur),
    warn:    (msg, dur) => push(msg, 'warn',     dur),
    dismiss: startDismiss,
  };

  return { toasts, toast, removeDismissed };
}
