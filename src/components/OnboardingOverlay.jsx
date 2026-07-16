import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { useDialogFocusScope } from '../hooks/useDialogFocusScope';
import './OnboardingOverlay.css';

gsap.registerPlugin(useGSAP);

const STORAGE_KEY = 'wedding-seat-onboarding-done';
const MEASURE_EVENTS = ['resize', 'scroll'];
const SPOTLIGHT_PADDING = 10;
const TARGET_MISSING_SKIP_MS = 1400;

const TOUR_STEPS = [
  {
    id: 'newlywed-setting',
    type: 'form',
    title: '先設定新人名稱',
    body: '這兩個名稱會出現在頁首與部分輸出內容。請先填入新郎與新娘名稱，再繼續新手引導。',
  },
  {
    id: 'activity-management',
    target: 'activity-management-expand',
    tab: 'overview',
    title: '活動管理',
    body: '這裡會顯示目前使用中的活動。請點選「展開」來查看更多選項或新增活動。',
    preventDefault: false,
    simulateClickOnNext: true,
  },
  {
    id: 'activity-management-create',
    target: 'activity-management-create',
    tab: 'overview',
    title: '建立活動',
    body: '展開後，請點選「建立活動」來新增專屬於你的排座位活動。',
    preventDefault: false,
    advanceDelay: 220,
    simulateClickOnNext: true,
    simulateClickOnPrev: 'activity-management-collapse',
    preferredPosition: 'bottom',
  },
  {
    id: 'activity-management-dialog',
    target: 'activity-management-dialog',
    tab: 'overview',
    title: '活動基本資料',
    body: '在這裡填寫活動名稱、日期與場地等資訊。',
    preventDefault: false,
    disableClickAdvance: true,
    simulateClickOnPrev: 'activity-management-dialog-close',
    simulateClickOnNext: 'activity-management-dialog-submit',
  },
  {
    id: 'main-menu',
    target: 'main-menu',
    tab: 'overview',
    title: '上方選單',
    body: '上方分頁是主要工作流程入口。依序從總覽、賓客、群組到座位圖完成排座。',
    preventDefault: true,
    hidePrev: true,
  },
  {
    id: 'seat-map',
    target: 'seat-map',
    tab: 'overview',
    title: '進入座位圖',
    body: '請點選「座位圖」進入排座工作區。後續步驟會帶你匯入範例並產生桌次圖。',
    advanceDelay: 220,
  },
  {
    id: 'import-example',
    target: 'import-example',
    tab: 'seating',
    title: '匯入範例',
    body: '請點選「匯入範例」。系統會建立匿名範例活動，方便你先熟悉座位圖與匯出流程。',
    advanceDelay: 520,
    simulateClickOnNext: true,
    preferredPosition: 'bottom',
  },
  {
    id: 'export-menu-png',
    target: 'export-menu',
    tab: 'seating',
    title: '開啟匯出選單',
    body: '請點選「匯出」打開輸出選單。桌次圖與完整快照都會從這裡操作。',
    advanceDelay: 160,
    hidePrev: true,
    simulateClickOnNext: true,
    preferredPosition: 'bottom',
  },
  {
    id: 'floor-design-png',
    target: 'floor-design-png',
    tab: 'seating',
    title: '選擇桌次圖 PNG',
    body: '請選擇「桌次圖 PNG」。這會開啟桌次圖預覽，讓你先檢查版面再下載。',
    advanceDelay: 300,
    simulateClickOnNext: true,
    simulateClickOnPrev: 'export-menu',
  },
  {
    id: 'floor-preview-generate',
    target: 'floor-preview-generate',
    tab: 'seating',
    title: '產生預覽',
    body: '請往下查看設定區，點選「產生預覽」。預覽完成後才會開放下載。',
    scrollBlock: 'center',
    advanceDelay: 360,
    simulateClickOnNext: true,
    simulateClickOnPrev: ['floor-preview-close', 'export-menu'],
  },
  {
    id: 'floor-preview-download',
    target: 'floor-preview-download',
    tab: 'seating',
    title: '確認下載 PNG',
    body: '如果預覽出現版面提醒，按「仍要下載 PNG」即可確認下載。',
    scrollBlock: 'nearest',
    advanceDelay: 260,
    preferredPosition: 'top',
  },
  {
    id: 'floor-preview-close',
    target: 'floor-preview-close',
    tab: 'seating',
    title: '關閉預覽',
    body: '下載流程完成後，點選「關閉」回到座位圖工作區。',
    advanceDelay: 240,
    simulateClickOnNext: true,
  },
  {
    id: 'backup-warning',
    target: 'backup-warning',
    tab: 'overview',
    title: '注意尚未備份',
    body: '資料只保存在此裝置的瀏覽器。看到「尚未備份」時，代表這份活動還沒有匯出備份。',
    preventDefault: true,
    preferredPosition: 'bottom',
  },
  {
    id: 'export-menu-backup',
    target: 'export-menu',
    tab: 'seating',
    title: '再次開啟匯出',
    body: '請再次點選「匯出」。接下來會示範如何保存完整快照。',
    advanceDelay: 160,
    simulateClickOnNext: true,
    preferredPosition: 'bottom',
  },
  {
    id: 'portable-snapshot-export',
    target: 'portable-snapshot-export',
    tab: 'seating',
    title: '匯出備份',
    body: '請點選「匯出備份」。完成後可把資料搬到其他電腦，或在清除瀏覽器資料後還原。',
    advanceDelay: 180,
  },
];

export { STORAGE_KEY as ONBOARDING_STORAGE_KEY };

// ── GSAP 動畫 helpers ──

/** 檢查使用者是否偏好減少動態效果 */
function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * 為 dialog-card 播放進場 Timeline：
 *   backdrop fade → card scale+slide → 內容 stagger 淡入
 */
function animateDialogIn(containerRef) {
  const container = containerRef.current;
  if (!container || prefersReducedMotion()) return null;

  const backdrop = container.querySelector('.onboarding-overlay__dialog-backdrop');
  const card = container.querySelector('.onboarding-overlay__dialog-card');
  if (!card) return null;

  const copyChildren = card.querySelectorAll(
    '.onboarding-overlay__step-mark, .onboarding-overlay__title, .onboarding-overlay__body, .onboarding-overlay__field, .onboarding-overlay__dialog-actions'
  );

  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

  if (backdrop) {
    tl.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.35 }, 0);
  }

  tl.fromTo(
    card,
    { opacity: 0, scale: 0.92, y: 24 },
    { opacity: 1, scale: 1, y: 0, duration: 0.45 },
    0.08
  );

  if (copyChildren.length > 0) {
    tl.fromTo(
      copyChildren,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.35, stagger: 0.06 },
      0.2
    );
  }

  return tl;
}

/**
 * 為 tour-card 播放步驟切換 Timeline：
 *   整張卡片 fade + slide
 */
function animateTourCardIn(cardRef, direction = 1) {
  const card = cardRef.current;
  if (!card || prefersReducedMotion()) return null;

  const copyChildren = card.querySelectorAll(
    '.onboarding-overlay__step-mark, .onboarding-overlay__title, .onboarding-overlay__body, .onboarding-overlay__missing, .onboarding-overlay__tour-actions'
  );

  const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });

  // Card slides in from direction (1 = forward/right, -1 = backward/left)
  tl.fromTo(
    card,
    { opacity: 0, x: 20 * direction, scale: 0.96 },
    { opacity: 1, x: 0, scale: 1, duration: 0.35 },
    0
  );

  // Content elements stagger in
  if (copyChildren.length > 0) {
    tl.fromTo(
      copyChildren,
      { opacity: 0, y: 8 },
      { opacity: 1, y: 0, duration: 0.28, stagger: 0.04 },
      0.1
    );
  }

  return tl;
}

/**
 * Spotlight 出現 / 移動動畫
 */
function animateSpotlight(spotlightRef, rect) {
  const el = spotlightRef.current;
  if (!el || !rect || prefersReducedMotion()) return;

  // 如果 spotlight 還沒顯示過（opacity 接近 0），用 fromTo 入場
  const currentOpacity = parseFloat(gsap.getProperty(el, 'opacity'));
  if (currentOpacity < 0.1) {
    gsap.fromTo(
      el,
      { opacity: 0, scale: 1.15 },
      { opacity: 1, scale: 1, duration: 0.4, ease: 'power2.out' }
    );
  }

  // 平滑移動到新位置
  gsap.to(el, {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    duration: 0.4,
    ease: 'power2.inOut',
  });
}


export default function OnboardingOverlay({
  active = false,

  coupleNames,
  onCoupleNamesChange,
  onGoToTab,
  onFinish,
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const [missingTarget, setMissingTarget] = useState(false);
  const [draftNames, setDraftNames] = useState(() => normalizeNames(coupleNames));
  const activeStep = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const stepCount = TOUR_STEPS.length;
  const scrollDoneRef = useRef('');
  const advancingRef = useRef(false);

  // GSAP animation refs
  const tourCardRef = useRef(null);
  const spotlightRef = useRef(null);
  const stepDirectionRef = useRef(1); // 1 = forward, -1 = backward


  useEffect(() => {
    if (!active || !activeStep?.tab) return;
    onGoToTab?.(activeStep.tab);
  }, [active, activeStep, onGoToTab]);

  const finish = useCallback(() => {
    onFinish?.();
  }, [onFinish]);

  const goNext = useCallback(() => {
    stepDirectionRef.current = 1;
    setTargetRect(null);
    setMissingTarget(false);
    setStepIndex(current => {
      if (current >= TOUR_STEPS.length - 1) {
        window.setTimeout(finish, 0);
        return current;
      }
      return current + 1;
    });
  }, [finish]);

  const goPrev = useCallback(() => {
    if (activeStep.simulateClickOnPrev) {
      const targets = Array.isArray(activeStep.simulateClickOnPrev)
        ? activeStep.simulateClickOnPrev
        : [activeStep.simulateClickOnPrev];
      
      targets.forEach(targetName => {
        const element = findTourElement(
          typeof targetName === 'string' ? targetName : activeStep.target
        );
        if (element && typeof element.click === 'function') {
          element.click();
        }
      });
    }
    stepDirectionRef.current = -1;
    setTargetRect(null);
    setMissingTarget(false);
    setStepIndex(current => Math.max(0, current - 1));
  }, [activeStep]);

  const handleNextClick = useCallback(() => {
    if (activeStep.simulateClickOnNext) {
      const targetName = typeof activeStep.simulateClickOnNext === 'string'
        ? activeStep.simulateClickOnNext
        : activeStep.target;
      const element = findTourElement(targetName);
      if (element && typeof element.click === 'function') {
        element.click();
      }
    }
    goNext();
  }, [activeStep, goNext]);

  const advanceAfterAction = useCallback((delay = 160) => {
    if (advancingRef.current) return;
    advancingRef.current = true;
    window.setTimeout(() => {
      advancingRef.current = false;
      goNext();
    }, delay);
  }, [goNext]);

  const measureTarget = useCallback(() => {
    if (!active || activeStep.type === 'form' || !activeStep.target) {
      setTargetRect(null);
      setMissingTarget(false);
      return null;
    }

    const element = findTourElement(activeStep.target);
    if (!element) {
      setTargetRect(null);
      setMissingTarget(true);
      return null;
    }

    if (scrollDoneRef.current !== activeStep.id) {
      element.scrollIntoView({
        block: activeStep.scrollBlock ?? 'nearest',
        inline: 'nearest',
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
      scrollDoneRef.current = activeStep.id;
    }

    const rect = element.getBoundingClientRect();
    const nextRect = buildSpotlightRect(rect);
    setTargetRect(nextRect);
    setMissingTarget(false);
    return nextRect;
  }, [active, activeStep]);

  useEffect(() => {
    if (!active || activeStep.type === 'form') return undefined;

    let frameId = 0;
    const scheduleMeasure = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(measureTarget);
    };

    scheduleMeasure();
    const timerId = window.setInterval(scheduleMeasure, 360);
    MEASURE_EVENTS.forEach(eventName => window.addEventListener(eventName, scheduleMeasure, true));
    const visualViewport = window.visualViewport;
    visualViewport?.addEventListener('resize', scheduleMeasure);
    visualViewport?.addEventListener('scroll', scheduleMeasure);

    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(scheduleMeasure)
      : null;
    if (observer) {
      observer.observe(document.documentElement);
      const appMain = document.querySelector('.app-shell__main');
      if (appMain) observer.observe(appMain);
    }

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearInterval(timerId);
      MEASURE_EVENTS.forEach(eventName => window.removeEventListener(eventName, scheduleMeasure, true));
      visualViewport?.removeEventListener('resize', scheduleMeasure);
      visualViewport?.removeEventListener('scroll', scheduleMeasure);
      observer?.disconnect();
    };
  }, [active, activeStep, measureTarget]);

  useEffect(() => {
    if (!active || activeStep.type === 'form' || !activeStep.target) return undefined;
    const timerId = window.setTimeout(() => {
      if (!findTourElement(activeStep.target)) {
        goNext();
      }
    }, TARGET_MISSING_SKIP_MS);
    return () => window.clearTimeout(timerId);
  }, [active, activeStep, goNext]);

  useEffect(() => {
    if (!active || activeStep.type === 'form' || !activeStep.target) return undefined;

    const handlePointerDown = (event) => {
      const target = event.target;
      const tourElement = target?.closest?.(`[data-tour="${activeStep.target}"]`);
      if (!tourElement) return;

      if (activeStep.preventDefault) {
        event.preventDefault();
        event.stopPropagation();
      }

      if (activeStep.disableClickAdvance) return;

      advanceAfterAction(activeStep.advanceDelay);
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [active, activeStep, advanceAfterAction]);

  // ── GSAP: Tour card 步驟切換動畫 ──
  useGSAP(() => {
    if (!active || activeStep.type === 'form') return;
    animateTourCardIn(tourCardRef, stepDirectionRef.current);
  }, { scope: tourCardRef, dependencies: [active, stepIndex], revertOnUpdate: true });

  // ── GSAP: Spotlight 移動動畫 ──
  useEffect(() => {
    if (!active || !targetRect) return;
    animateSpotlight(spotlightRef, targetRect);
  }, [active, targetRect]);

  const cardPosition = useMemo(() => {
    if (!targetRect) return null;
    return getCardPosition(targetRect, activeStep.preferredPosition);
  }, [targetRect, activeStep.preferredPosition]);

  const updateDraftName = (field, value) => {
    setDraftNames(current => ({ ...current, [field]: value }));
    onCoupleNamesChange?.(current => ({ ...current, [field]: value }));
  };

  if (!active) return null;

  if (activeStep.type === 'form') {
    const canContinue = Boolean(draftNames.groomName.trim() && draftNames.brideName.trim());

    return (
      <OnboardingNameDialog
        stepIndex={stepIndex}
        stepCount={stepCount}
        step={activeStep}
        draftNames={draftNames}
        canContinue={canContinue}
        onNameChange={updateDraftName}
        onSkip={finish}
        onContinue={goNext}
      />
    );
  }

  return (
    <div className="onboarding-overlay onboarding-overlay--spotlight" aria-live="polite">
      {targetRect ? (
        <div
          ref={spotlightRef}
          className="onboarding-overlay__spotlight"
          style={spotlightInitialStyle(targetRect)}
          aria-hidden="true"
        />
      ) : null}
      <section
        ref={tourCardRef}
        className="onboarding-overlay__tour-card"
        style={cardPosition ?? undefined}
        role="status"
        aria-label={`新手引導第 ${stepIndex + 1} 步，共 ${stepCount} 步`}
      >
        <StepHeader stepIndex={stepIndex} stepCount={stepCount} title={activeStep.title} body={activeStep.body} />
        {missingTarget ? <p className="onboarding-overlay__missing">找不到目標時會自動前往下一步。</p> : null}
        <footer className="onboarding-overlay__tour-actions">
          {!activeStep.hidePrev ? (
            <button className="btn btn-ghost" type="button" onClick={goPrev}>
              上一步
            </button>
          ) : (
            <div aria-hidden="true" />
          )}
          <button className="btn btn-primary" type="button" onClick={handleNextClick}>
            {stepIndex >= stepCount - 1 ? '完成' : '下一步'}
          </button>
        </footer>
      </section>
    </div>
  );
}

function OnboardingNameDialog({
  stepIndex,
  stepCount,
  step,
  draftNames,
  canContinue,
  onNameChange,
  onSkip,
  onContinue,
}) {
  const dialogRef = useRef(null);
  const nameInputRef = useRef(null);

  useDialogFocusScope({
    containerRef: dialogRef,
    initialFocusRef: nameInputRef,
    onClose: onSkip,
  });

  useGSAP(() => {
    animateDialogIn(dialogRef);
  }, { scope: dialogRef, dependencies: [step.id] });

  return (
    <div
      ref={dialogRef}
      className="onboarding-overlay onboarding-overlay--dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-step-title"
      data-mobile-modal="true"
      tabIndex={-1}
    >
      <div className="onboarding-overlay__dialog-backdrop" />
      <section className="onboarding-overlay__dialog-card">
        <StepHeader stepIndex={stepIndex} stepCount={stepCount} title={step.title} body={step.body} />
        <div className="onboarding-overlay__form-grid" data-tour="newlywed-setting">
          <label className="onboarding-overlay__field" htmlFor="onboarding-groom-name">
            <span>新郎名稱</span>
            <input
              ref={nameInputRef}
              id="onboarding-groom-name"
              type="text"
              value={draftNames.groomName}
              onChange={event => onNameChange('groomName', event.target.value)}
              autoComplete="off"
            />
          </label>
          <label className="onboarding-overlay__field" htmlFor="onboarding-bride-name">
            <span>新娘名稱</span>
            <input
              id="onboarding-bride-name"
              type="text"
              value={draftNames.brideName}
              onChange={event => onNameChange('brideName', event.target.value)}
              autoComplete="off"
            />
          </label>
        </div>
        <footer className="onboarding-overlay__dialog-actions">
          <button className="btn btn-ghost" type="button" onClick={onSkip}>
            跳過新手引導
          </button>
          <button className="btn btn-primary" type="button" onClick={onContinue} disabled={!canContinue}>
            下一步
          </button>
        </footer>
      </section>
    </div>
  );
}

function StepHeader({ stepIndex, stepCount, title, body }) {
  return (
    <div className="onboarding-overlay__copy">
      <span className="onboarding-overlay__step-mark" aria-label={`步驟 ${stepIndex + 1} / ${stepCount}`}>
        {String(stepIndex + 1).padStart(2, '0')} / {String(stepCount).padStart(2, '0')}
      </span>
      <h2 id="onboarding-step-title" className="onboarding-overlay__title">{title}</h2>
      <p className="onboarding-overlay__body">{body}</p>
    </div>
  );
}

function findTourElement(targetName) {
  if (!targetName || typeof document === 'undefined') return null;
  return document.querySelector(`[data-tour="${targetName}"]`);
}

function buildSpotlightRect(rect) {
  const viewport = getVisibleViewportBounds();
  const left = clamp(rect.left - SPOTLIGHT_PADDING, viewport.left + 8, Math.max(viewport.left + 8, viewport.right - 16));
  const top = clamp(rect.top - SPOTLIGHT_PADDING, viewport.top + 8, Math.max(viewport.top + 8, viewport.bottom - 16));
  const right = clamp(rect.right + SPOTLIGHT_PADDING, left + 1, viewport.right - 8);
  const bottom = clamp(rect.bottom + SPOTLIGHT_PADDING, top + 1, viewport.bottom - 8);

  return {
    left,
    top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
  };
}

/** Initial inline style for spotlight — GSAP animates from here */
function spotlightInitialStyle(rect) {
  return {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  };
}

function getCardPosition(rect, preferredPosition) {
  const viewport = getVisibleViewportBounds();
  const cardWidth = Math.max(1, Math.min(360, viewport.width - 32));
  const cardHeightEstimate = Math.max(1, Math.min(260, viewport.height - 32));
  const gap = 14;
  const canUseRight = rect.left + rect.width + gap + cardWidth <= viewport.right - 16;
  const canUseLeft = rect.left - gap - cardWidth >= viewport.left + 16;
  const top = clamp(rect.top, viewport.top + 16, viewport.bottom - cardHeightEstimate);

  if (preferredPosition === 'bottom') {
    const belowTop = rect.top + rect.height + gap;
    if (belowTop + cardHeightEstimate <= viewport.bottom) {
      return {
        left: `${clamp(rect.left, viewport.left + 16, viewport.right - cardWidth - 16)}px`,
        top: `${belowTop}px`,
        width: `${cardWidth}px`,
      };
    }
  }

  if (preferredPosition === 'top') {
    const aboveTop = rect.top - gap - cardHeightEstimate;
    if (aboveTop >= viewport.top + 16) {
      return {
        left: `${clamp(rect.left, viewport.left + 16, viewport.right - cardWidth - 16)}px`,
        top: `${aboveTop}px`,
        width: `${cardWidth}px`,
      };
    }
  }

  if (canUseRight) {
    return { left: `${rect.left + rect.width + gap}px`, top: `${top}px`, width: `${cardWidth}px` };
  }

  if (canUseLeft) {
    return { left: `${rect.left - gap - cardWidth}px`, top: `${top}px`, width: `${cardWidth}px` };
  }

  const aboveTopFallback = rect.top - gap - cardHeightEstimate;
  if (aboveTopFallback >= viewport.top + 16) {
    return { left: `${clamp(rect.left, viewport.left + 16, viewport.right - cardWidth - 16)}px`, top: `${aboveTopFallback}px`, width: `${cardWidth}px` };
  }

  return {
    left: `${clamp(rect.left, viewport.left + 16, viewport.right - cardWidth - 16)}px`,
    top: `${Math.max(viewport.top + 16, Math.min(viewport.bottom - cardHeightEstimate, rect.top + rect.height + gap))}px`,
    width: `${cardWidth}px`,
  };
}

function getVisibleViewportBounds() {
  const visualViewport = window.visualViewport;
  const left = visualViewport?.offsetLeft ?? 0;
  const top = visualViewport?.offsetTop ?? 0;
  const width = visualViewport?.width ?? window.innerWidth;
  const height = visualViewport?.height ?? window.innerHeight;

  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  };
}

function normalizeNames(coupleNames) {
  return {
    groomName: String(coupleNames?.groomName ?? '').trim(),
    brideName: String(coupleNames?.brideName ?? '').trim(),
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
