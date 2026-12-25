import { useRef, useCallback, useEffect } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import './Toast.css';

gsap.registerPlugin(useGSAP);

/** 對應每種 type 的圖示 */
const ICONS = {
  success: '✓',
  error:   '✕',
  warn:    '⚠',
  info:    'ℹ',
};

/** 檢查使用者是否偏好減少動態效果 */
const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * ToastItem — 單則通知，使用 GSAP 進退場動畫
 *
 * 生命週期：
 *   mount → 進場動畫 → 等待 → dismissing=true → 退場動畫 → onDismissed()
 */
function ToastItem({ id, message, type, dismissing, action, onDismiss, onDismissed, onHold, onRelease }) {
  const actionRef = useRef(null);
  useEffect(() => {
    if (action?.autoFocus) actionRef.current?.focus({ preventScroll: true });
  }, [action]);

  const ref = useRef(null);
  const dismissingRef = useRef(false);

  // ── 進場動畫 ──
  useGSAP(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) {
      if (el) gsap.set(el, { opacity: 1, x: 0, scale: 1 });
      return;
    }
    gsap.fromTo(
      el,
      { opacity: 0, x: 40, scale: 0.92 },
      {
        opacity: 1,
        x: 0,
        scale: 1,
        duration: 0.4,
        ease: 'back.out(1.4)',
      }
    );
  }, { scope: ref });

  // ── 退場動畫（由 dismissing prop 或手動觸發） ──
  const animateOut = useCallback(() => {
    const el = ref.current;
    if (dismissingRef.current) return;
    dismissingRef.current = true;

    if (!el || prefersReducedMotion()) {
      onDismissed(id);
      return;
    }

    gsap.to(el, {
      opacity: 0,
      x: 60,
      scale: 0.88,
      duration: 0.3,
      ease: 'power2.in',
      onComplete: () => onDismissed(id),
    });
  }, [id, onDismissed]);

  // 當 dismissing 變為 true 時自動播退場動畫
  useEffect(() => {
    if (dismissing) animateOut();
  }, [dismissing, animateOut]);

  // 手動點擊關閉：先標記 dismissing，走同樣的退場路徑
  const handleClose = useCallback(() => {
    if (dismissingRef.current) return;
    onDismiss(id); // 標記 dismissing state
  }, [id, onDismiss]);

  return (
    <div
      ref={ref}
      className={`toast toast--${type}`}
      role={type === 'error' ? 'alert' : 'status'}
      aria-live={type === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
      onMouseEnter={action ? () => onHold?.(id) : undefined}
      onMouseLeave={action ? () => onRelease?.(id) : undefined}
      onFocus={action ? () => onHold?.(id) : undefined}
      onBlur={action ? () => onRelease?.(id) : undefined}
    >
      <span className="toast__icon" aria-hidden="true">
        {ICONS[type] ?? ICONS.info}
      </span>
      <span className="toast__message">{message}</span>
      {action ? (
        <button
          ref={actionRef}
          className="toast__action"
          type="button"
          onClick={() => {
            handleClose();
            action.onClick();
          }}
        >
          {action.label}
        </button>
      ) : null}
      <button
        className="toast__close"
        onClick={handleClose}
        aria-label="關閉通知"
      >
        ✕
      </button>
    </div>
  );
}

/**
 * ToastContainer — 渲染通知堆疊
 *
 * @param {{ toasts: Array, onDismiss: Function, onDismissed: Function }} props
 */
export default function ToastContainer({ toasts, onDismiss, onDismissed, onHold, onRelease }) {
  if (toasts.length === 0) return null;

  return (
    <div className="toast-container" aria-label="通知列表">
      {toasts.map((t) => (
        <ToastItem
          key={t.id}
          {...t}
          onDismiss={onDismiss}
          onDismissed={onDismissed}
          onHold={onHold}
          onRelease={onRelease}
        />
      ))}
    </div>
  );
}
