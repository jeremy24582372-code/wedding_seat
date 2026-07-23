import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocusScope } from '../hooks/useDialogFocusScope';
import './OnboardingOverlay.css';

const STORAGE_KEY = 'wedding-seat-onboarding-done';
const SPOTLIGHT_PADDING = 8;
const TARGET_READY_TIMEOUT_MS = 5_000;
const CHAPTER_START_INDEXES = new Set([0, 4, 7, 12]);
const SHORT_LANDSCAPE_QUERY = '(min-width: 761px) and (max-width: 1024px) and (max-height: 500px) and (orientation: landscape) and (pointer: coarse)';
const MOBILE_QUERY = '(max-width: 760px)';

const TOUR_STEPS = [
  {
    id: 'newlywed-setting',
    type: 'form',
    chapter: 1,
    chapterTitle: '建立活動',
    title: '先設定新人名稱',
    body: '這兩個名稱會出現在頁首與輸出內容。填寫後，我們會一起建立第一場活動。',
    actionLabel: '開始建立活動',
  },
  {
    id: 'activity-management',
    target: 'activity-management-expand',
    chapter: 1,
    chapterTitle: '建立活動',
    title: '展開活動管理',
    body: '從這裡查看目前活動，或建立另一場婚宴。',
    actionLabel: '展開活動管理',
  },
  {
    id: 'activity-management-create',
    target: 'activity-management-create',
    chapter: 1,
    chapterTitle: '建立活動',
    title: '建立專屬活動',
    body: '新增一場活動，之後的賓客與座位資料都會保存在其中。',
    actionLabel: '建立活動',
  },
  {
    id: 'activity-management-dialog',
    target: 'activity-management-dialog-name',
    actionTarget: 'activity-management-dialog-submit',
    chapter: 1,
    chapterTitle: '建立活動',
    title: '填寫活動基本資料',
    body: '先確認活動名稱；日期與場地可以現在填，也能稍後再補。',
    actionLabel: '儲存活動',
  },
  {
    id: 'main-menu',
    target: 'main-menu',
    type: 'information',
    chapter: 2,
    chapterTitle: '熟悉工作區',
    title: '認識主要工作區',
    body: '上方分頁串起總覽、賓客、群組與座位圖，是安排婚宴的主要動線。',
    actionLabel: '繼續',
  },
  {
    id: 'seat-map',
    target: 'seat-map',
    chapter: 2,
    chapterTitle: '熟悉工作區',
    title: '進入座位圖',
    body: '接下來用一份匿名範例，快速熟悉桌位與匯出流程。',
    actionLabel: '進入座位圖',
  },
  {
    id: 'import-example',
    target: 'import-example',
    chapter: 2,
    chapterTitle: '熟悉工作區',
    title: '匯入練習範例',
    body: '系統會建立一場範例活動；剛才填寫的新人名稱會保留下來。',
    actionLabel: '匯入範例',
  },
  {
    id: 'export-menu-png',
    target: 'export-menu',
    chapter: 3,
    chapterTitle: '輸出桌次圖',
    title: '開啟匯出選項',
    body: '桌次圖與完整備份都從匯出選項開始。',
    actionLabel: '開啟匯出',
  },
  {
    id: 'floor-design-png',
    target: 'floor-design-png',
    chapter: 3,
    chapterTitle: '輸出桌次圖',
    title: '選擇桌次圖 PNG',
    body: '先產生預覽，確認桌位與文字都清楚後再下載。',
    actionLabel: '選擇桌次圖 PNG',
  },
  {
    id: 'floor-preview-generate',
    target: 'floor-preview-generate',
    chapter: 3,
    chapterTitle: '輸出桌次圖',
    title: '產生桌次圖預覽',
    body: '設定可維持預設值；產生後仍能返回調整。',
    actionLabel: '產生預覽',
  },
  {
    id: 'floor-preview-download',
    target: 'floor-preview-download',
    chapter: 3,
    chapterTitle: '輸出桌次圖',
    title: '下載 PNG',
    body: '確認預覽內容後下載；若下載失敗，可留在這一步重試。',
    actionLabel: '下載 PNG',
  },
  {
    id: 'floor-preview-close',
    target: 'floor-preview-close',
    chapter: 3,
    chapterTitle: '輸出桌次圖',
    title: '關閉桌次圖預覽',
    body: '下載完成後，回到座位圖繼續最後的備份教學。',
    actionLabel: '關閉預覽',
  },
  {
    id: 'backup-warning',
    target: 'backup-warning',
    type: 'information',
    chapter: 4,
    chapterTitle: '保護資料',
    title: '留意備份狀態',
    body: '資料只保存在目前瀏覽器。看到尚未備份，代表最新內容還沒有可攜式副本。',
    actionLabel: '準備備份',
  },
  {
    id: 'export-menu-backup',
    target: 'export-menu',
    chapter: 4,
    chapterTitle: '保護資料',
    title: '再次開啟匯出',
    body: '完整備份可用於換裝置，或在清除瀏覽器資料後還原。',
    actionLabel: '開啟匯出',
  },
  {
    id: 'portable-snapshot-export',
    target: 'portable-snapshot-export',
    type: 'information',
    chapter: 4,
    chapterTitle: '保護資料',
    title: '匯出完整備份',
    body: '隨時可從匯出選單中「匯出備份」，下載完整快照以備不時之需。',
    actionLabel: '完成引導',
  },
];

export {
  STORAGE_KEY as ONBOARDING_STORAGE_KEY,
  TARGET_READY_TIMEOUT_MS,
  TOUR_STEPS,
};

export default function OnboardingOverlay({
  active = false,
  runId = 0,
  coupleNames,
  onCoupleNamesChange,
  onPrepareStep,
  onExecuteStep,
  onReverseStep,
  onFinish,
  result = null,
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetElement, setTargetElement] = useState(null);
  const [targetRect, setTargetRect] = useState(null);
  const [targetState, setTargetState] = useState('ready');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [draftNames, setDraftNames] = useState(() => normalizeNames(coupleNames));
  const [coachHeight, setCoachHeight] = useState(0);
  const [viewport, setViewport] = useState(getVisibleViewportBounds);
  const [retryKey, setRetryKey] = useState(0);
  const coachRef = useRef(null);
  const titleRef = useRef(null);
  const pendingCommandRef = useRef(null);
  const handledResultsRef = useRef(new Set());
  const previousStepIdRef = useRef(null);
  const mobileCoachMode = useCoachLayout();
  const activeStep = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const stepCount = TOUR_STEPS.length;
  const compactCoach = mobileCoachMode === 'compact';

  useEffect(() => {
    if (!active) return;
    pendingCommandRef.current = null;
    onPrepareStep?.(activeStep.id, previousStepIdRef.current);
    previousStepIdRef.current = activeStep.id;
  }, [active, activeStep, onPrepareStep, retryKey]);

  const finish = useCallback((reason = 'exit') => {
    pendingCommandRef.current = null;
    onFinish?.({ reason, stepId: activeStep.id });
  }, [activeStep.id, onFinish]);

  useEffect(() => {
    if (!active) return undefined;
    const handleEscape = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      finish('escape');
    };
    window.addEventListener('keydown', handleEscape, true);
    return () => window.removeEventListener('keydown', handleEscape, true);
  }, [active, finish]);

  const advance = useCallback(() => {
    setBusy(false);
    setActionError('');
    setTargetElement(null);
    setTargetRect(null);
    setTargetState('finding');
    setStepIndex(current => Math.min(stepCount - 1, current + 1));
  }, [stepCount]);

  const requestAction = useCallback((source = 'coach') => {
    if (pendingCommandRef.current !== null || targetState !== 'ready') return;
    if (
      activeStep.type !== 'form'
      && activeStep.target
      && !resolveVisibleTourElement(activeStep.target, getVisibleViewportBounds())
    ) {
      setTargetElement(null);
      setTargetRect(null);
      setTargetState('finding');
      setRetryKey(current => current + 1);
      return;
    }
    if (activeStep.type === 'form') {
      const names = normalizeNames(draftNames);
      if (!names.groomName || !names.brideName) return;
      onCoupleNamesChange?.(names);
    }
    setActionError('');
    const intent = onExecuteStep?.(activeStep.id, { source });
    if (!intent) {
      if (stepIndex === stepCount - 1) finish('complete');
      else advance();
      return;
    }
    pendingCommandRef.current = intent.commandId;
    setBusy(true);
  }, [
    activeStep,
    advance,
    draftNames,
    finish,
    onCoupleNamesChange,
    onExecuteStep,
    stepCount,
    stepIndex,
    targetState,
  ]);

  useEffect(() => {
    if (!active || !result || result.runId !== runId || result.stepId !== activeStep.id) return undefined;
    const resultKey = `${result.runId}:${result.commandId}:${result.status}`;
    if (handledResultsRef.current.has(resultKey)) return undefined;
    if (pendingCommandRef.current !== result.commandId) return undefined;

    const frameId = window.requestAnimationFrame(() => {
      handledResultsRef.current.add(resultKey);
      if (result.status === 'ready') return;
      pendingCommandRef.current = null;
      setBusy(false);
      if (result.status === 'success') {
        if (stepIndex === stepCount - 1) finish('complete');
        else advance();
        return;
      }
      setActionError(
        result.error
          || (result.status === 'cancelled' ? '操作已取消，你可以留在這一步重新嘗試。' : '操作未完成，請再試一次。')
      );
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [active, activeStep.id, advance, finish, result, runId, stepCount, stepIndex]);

  const goBack = useCallback(() => {
    if (CHAPTER_START_INDEXES.has(stepIndex) || pendingCommandRef.current !== null) return;
    const previousStep = TOUR_STEPS[stepIndex - 1];
    onReverseStep?.(activeStep.id, previousStep.id);
    pendingCommandRef.current = null;
    setBusy(false);
    setActionError('');
    setTargetElement(null);
    setTargetRect(null);
    setTargetState(previousStep.type === 'form' ? 'ready' : 'finding');
    setStepIndex(current => Math.max(0, current - 1));
  }, [activeStep.id, onReverseStep, stepIndex]);

  const retry = useCallback(() => {
    pendingCommandRef.current = null;
    setBusy(false);
    setActionError('');
    setTargetElement(null);
    setTargetRect(null);
    setTargetState(activeStep.type === 'form' ? 'ready' : 'finding');
    setRetryKey(current => current + 1);
  }, [activeStep.type]);

  useEffect(() => {
    if (!active || activeStep.type === 'form' || !activeStep.target) return undefined;
    let frameId = 0;
    let missingTimerId = 0;
    let resolvedElement = null;
    let scrolledForStep = false;
    const visualViewport = window.visualViewport;

    const startMissingTimer = () => {
      window.clearTimeout(missingTimerId);
      missingTimerId = window.setTimeout(() => {
        if (!resolvedElement) setTargetState('missing');
      }, TARGET_READY_TIMEOUT_MS);
    };

    const measure = () => {
      const nextViewport = getVisibleViewportBounds();
      setViewport(nextViewport);
      let element = resolveVisibleTourElement(activeStep.target, nextViewport);
      if (!element && !scrolledForStep) {
        const clipped = document.querySelector(`[data-tour="${activeStep.target}"]`);
        if (clipped && clipped.isConnected) {
          scrolledForStep = true;
          clipped.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
          scheduleMeasure();
          return;
        }
      }
      if (!element) {
        const targetWasResolved = Boolean(resolvedElement);
        resolvedElement = null;
        setTargetElement(null);
        setTargetRect(null);
        if (targetWasResolved) {
          setTargetState('finding');
          startMissingTimer();
        }
        return;
      }

      resolvedElement = element;
      if (!scrolledForStep) {
        scrolledForStep = true;
        element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
      }
      const rect = element.getBoundingClientRect();
      if (mobileCoachMode && !findCoachHost(element)) {
        nudgeTargetAboveCoach(element, rect, nextViewport, coachHeight);
      }
      setTargetElement(element);
      setTargetRect(buildSpotlightRect(rect, nextViewport));
      setTargetState('ready');
      window.clearTimeout(missingTimerId);
    };

    const scheduleMeasure = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(measure);
    };

    const mutationObserver = new MutationObserver(scheduleMeasure);
    mutationObserver.observe(document.body, {
      attributes: true,
      childList: true,
      subtree: true,
      attributeFilter: ['aria-hidden', 'class', 'hidden', 'inert', 'style'],
    });
    const resizeObserver = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(scheduleMeasure);
    resizeObserver?.observe(document.documentElement);
    const appMain = document.querySelector('.app-shell__main');
    if (appMain) resizeObserver?.observe(appMain);

    window.addEventListener('resize', scheduleMeasure, true);
    window.addEventListener('scroll', scheduleMeasure, true);
    visualViewport?.addEventListener('resize', scheduleMeasure);
    visualViewport?.addEventListener('scroll', scheduleMeasure);
    startMissingTimer();
    scheduleMeasure();

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(missingTimerId);
      mutationObserver.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', scheduleMeasure, true);
      window.removeEventListener('scroll', scheduleMeasure, true);
      visualViewport?.removeEventListener('resize', scheduleMeasure);
      visualViewport?.removeEventListener('scroll', scheduleMeasure);
    };
  }, [active, activeStep, coachHeight, mobileCoachMode, retryKey]);

  useEffect(() => {
    if (!active || activeStep.type === 'form' || !targetElement) return undefined;
    const actionTour = activeStep.actionTarget ?? activeStep.target;
    const handleClick = event => {
      const actionElement = event.target instanceof Element
        ? event.target.closest(`[data-tour="${actionTour}"]`)
        : null;
      if (!actionElement || !isVisibleTourCandidate(actionElement, getVisibleViewportBounds())) return;
      event.preventDefault();
      event.stopPropagation();
      requestAction('target');
    };
    const handleSubmit = event => {
      const form = event.target instanceof Element
        ? event.target.closest(`[data-tour-action="${actionTour}"]`)
        : null;
      if (!form) return;
      event.preventDefault();
      event.stopPropagation();
      requestAction('target');
    };
    document.addEventListener('click', handleClick, true);
    document.addEventListener('submit', handleSubmit, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('submit', handleSubmit, true);
    };
  }, [active, activeStep, requestAction, targetElement]);

  useLayoutEffect(() => {
    if (!active) return undefined;
    const coach = coachRef.current;
    const root = document.documentElement;
    if (!coach) return undefined;
    const updateCoachMetrics = () => {
      const nextViewport = getVisibleViewportBounds();
      const heightLimit = Math.min(
        nextViewport.height * (compactCoach ? 0.46 : 0.42),
        compactCoach ? 240 : 360
      );
      const nextHeight = Math.ceil(coach.getBoundingClientRect().height);
      setCoachHeight(nextHeight);
      root.style.setProperty('--onboarding-coach-height', `${nextHeight}px`);
      root.style.setProperty('--onboarding-coach-max-height', `${Math.floor(heightLimit)}px`);
    };
    updateCoachMetrics();
    const observer = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(updateCoachMetrics);
    observer?.observe(coach);
    window.visualViewport?.addEventListener('resize', updateCoachMetrics);
    return () => {
      observer?.disconnect();
      window.visualViewport?.removeEventListener('resize', updateCoachMetrics);
      root.style.removeProperty('--onboarding-coach-height');
      root.style.removeProperty('--onboarding-coach-max-height');
    };
  }, [active, compactCoach, activeStep.id, targetElement]);

  useEffect(() => {
    if (!active || activeStep.type === 'form' || !targetElement) return undefined;
    const frameId = window.requestAnimationFrame(() => {
      const focusTarget = activeStep.id === 'activity-management-dialog'
        ? targetElement.querySelector('input, select, textarea, button, [tabindex]:not([tabindex="-1"])')
        : titleRef.current;
      focusTarget?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [active, activeStep, targetElement]);

  const updateDraftName = useCallback((field, value) => {
    setDraftNames(current => {
      const next = { ...current, [field]: value };
      onCoupleNamesChange?.(next);
      return next;
    });
  }, [onCoupleNamesChange]);

  const portalHost = useMemo(() => findCoachHost(targetElement), [targetElement]);
  const viewportStyle = {
    '--onboarding-viewport-left': `${viewport.left}px`,
    '--onboarding-viewport-top': `${viewport.top}px`,
    '--onboarding-viewport-width': `${viewport.width}px`,
    '--onboarding-viewport-height': `${viewport.height}px`,
  };

  const coach = activeStep.type === 'form' ? (
    <OnboardingNameDialog
      coachRef={coachRef}
      stepIndex={stepIndex}
      stepCount={stepCount}
      step={activeStep}
      draftNames={draftNames}
      busy={busy}
      onNameChange={updateDraftName}
      onExit={() => finish('exit')}
      onContinue={() => requestAction('coach')}
    />
  ) : (
    <CoachCard
      coachRef={coachRef}
      titleRef={titleRef}
      stepIndex={stepIndex}
      stepCount={stepCount}
      step={activeStep}
      targetState={targetState}
      actionError={actionError}
      busy={busy}
      docked={Boolean(portalHost)}
      mobileCoachMode={Boolean(mobileCoachMode)}
      compact={compactCoach}
      cardPosition={mobileCoachMode || portalHost ? null : getCardPosition(targetRect, viewport)}
      onBack={goBack}
      onRetry={retry}
      onExit={() => finish('exit')}
      onAction={() => requestAction('coach')}
    />
  );

  if (!active) return null;

  if (activeStep.type === 'form') {
    return (
      <div
        className="onboarding-overlay onboarding-overlay--dialog"
        style={viewportStyle}
        data-onboarding-coach-root="true"
      >
        {coach}
      </div>
    );
  }

  return (
    <>
      <div
        className="onboarding-overlay onboarding-overlay--spotlight"
        style={viewportStyle}
        data-onboarding-coach-root="true"
        data-coach-layout={mobileCoachMode ? 'bottom' : 'floating'}
        data-coach-density={compactCoach ? 'compact' : 'regular'}
      >
        {targetRect ? (
          <div
            className="onboarding-overlay__spotlight"
            style={spotlightStyle(targetRect, viewport)}
            aria-hidden="true"
          />
        ) : null}
        {!portalHost ? coach : null}
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {`第 ${stepIndex + 1} 步，共 ${stepCount} 步。`}
        </p>
      </div>
      {portalHost ? createPortal(coach, portalHost) : null}
    </>
  );
}

function CoachCard({
  coachRef,
  titleRef,
  stepIndex,
  stepCount,
  step,
  targetState,
  actionError,
  busy,
  docked,
  mobileCoachMode,
  compact,
  cardPosition,
  onBack,
  onRetry,
  onExit,
  onAction,
}) {
  const isChapterStart = CHAPTER_START_INDEXES.has(stepIndex);
  const unavailable = targetState === 'missing';
  const finding = targetState === 'finding';
  const describedBy = actionError ? 'onboarding-step-body onboarding-step-error' : 'onboarding-step-body';

  return (
    <section
      ref={coachRef}
      className={`onboarding-overlay__tour-card${docked ? ' onboarding-overlay__tour-card--docked' : ''}`}
      style={cardPosition ?? undefined}
      role="region"
      aria-labelledby="onboarding-step-title"
      aria-describedby={describedBy}
      aria-busy={busy || finding}
      data-coach-layout={mobileCoachMode ? 'bottom' : 'floating'}
      data-coach-density={compact ? 'compact' : 'regular'}
    >
      <CoachHeader
        stepIndex={stepIndex}
        stepCount={stepCount}
        step={step}
        onExit={onExit}
      />
      <div className="onboarding-overlay__scroll-body">
        <h2 ref={titleRef} id="onboarding-step-title" className="onboarding-overlay__title" tabIndex={-1}>
          {step.title}
        </h2>
        <p id="onboarding-step-body" className="onboarding-overlay__body">{step.body}</p>
        {finding ? <p className="onboarding-overlay__status">正在準備這個步驟…</p> : null}
        {unavailable ? (
          <div className="onboarding-overlay__missing" role="alert">
            <p>這個步驟目前無法顯示。請確認畫面狀態後重試。</p>
            <button className="btn btn-secondary" type="button" onClick={onRetry}>重試</button>
          </div>
        ) : null}
        {actionError ? <p id="onboarding-step-error" className="onboarding-overlay__error" role="alert">{actionError}</p> : null}
      </div>
      <footer className="onboarding-overlay__tour-actions">
        {!isChapterStart ? (
          <button className="btn btn-ghost" type="button" onClick={onBack} disabled={busy}>
            上一步
          </button>
        ) : <span aria-hidden="true" />}
        <button
          className="btn btn-primary"
          type="button"
          onClick={onAction}
          disabled={busy || finding || unavailable}
        >
          {busy ? '處理中…' : step.actionLabel}
        </button>
      </footer>
    </section>
  );
}

function OnboardingNameDialog({
  coachRef,
  stepIndex,
  stepCount,
  step,
  draftNames,
  busy,
  onNameChange,
  onExit,
  onContinue,
}) {
  const dialogRef = useRef(null);
  const nameInputRef = useRef(null);
  const canContinue = Boolean(draftNames.groomName.trim() && draftNames.brideName.trim());

  useDialogFocusScope({
    containerRef: dialogRef,
    initialFocusRef: nameInputRef,
    onClose: onExit,
  });

  return (
    <div
      ref={dialogRef}
      className="onboarding-overlay__dialog-surface"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-step-title"
      aria-describedby="onboarding-step-body"
      data-mobile-modal="true"
      tabIndex={-1}
    >
      <div className="onboarding-overlay__dialog-backdrop" aria-hidden="true" />
      <form
        ref={coachRef}
        className="onboarding-overlay__dialog-card"
        onSubmit={event => {
          event.preventDefault();
          onContinue();
        }}
      >
        <CoachHeader
          stepIndex={stepIndex}
          stepCount={stepCount}
          step={step}
          onExit={onExit}
        />
        <div className="onboarding-overlay__scroll-body">
          <h2 id="onboarding-step-title" className="onboarding-overlay__title">{step.title}</h2>
          <p id="onboarding-step-body" className="onboarding-overlay__body">{step.body}</p>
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
                enterKeyHint="next"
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
                enterKeyHint="done"
              />
            </label>
          </div>
        </div>
        <footer className="onboarding-overlay__dialog-actions">
          <button className="btn btn-primary" type="submit" disabled={!canContinue || busy}>
            {busy ? '儲存中…' : step.actionLabel}
          </button>
        </footer>
      </form>
    </div>
  );
}

function CoachHeader({ stepIndex, stepCount, step, onExit }) {
  return (
    <header className="onboarding-overlay__header">
      <div className="onboarding-overlay__progress-copy">
        <span className="onboarding-overlay__chapter">第 {step.chapter} 章・{step.chapterTitle}</span>
        <span className="onboarding-overlay__count" aria-hidden="true">{stepIndex + 1}/{stepCount}</span>
      </div>
      <button className="onboarding-overlay__exit" type="button" onClick={onExit}>
        結束引導
      </button>
      <progress className="onboarding-overlay__progress" value={stepIndex + 1} max={stepCount} aria-label={`引導進度 ${stepIndex + 1} / ${stepCount}`} />
    </header>
  );
}

function useCoachLayout() {
  const getMode = useCallback(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    if (window.matchMedia(MOBILE_QUERY).matches) return 'regular';
    if (window.matchMedia(SHORT_LANDSCAPE_QUERY).matches) return 'compact';
    return false;
  }, []);
  const [mode, setMode] = useState(getMode);

  useEffect(() => {
    const mobile = window.matchMedia(MOBILE_QUERY);
    const compact = window.matchMedia(SHORT_LANDSCAPE_QUERY);
    const update = () => setMode(getMode());
    mobile.addEventListener?.('change', update);
    compact.addEventListener?.('change', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      mobile.removeEventListener?.('change', update);
      compact.removeEventListener?.('change', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, [getMode]);

  return mode;
}

function resolveVisibleTourElement(targetName, viewport = getVisibleViewportBounds()) {
  if (!targetName || typeof document === 'undefined') return null;
  const candidates = [...document.querySelectorAll(`[data-tour="${targetName}"]`)]
    .filter(element => isVisibleTourCandidate(element, viewport))
    .map(element => ({ element, area: intersectionArea(element.getBoundingClientRect(), viewport) }))
    .sort((left, right) => right.area - left.area);
  return candidates[0]?.element ?? null;
}

function isVisibleTourCandidate(element, viewport) {
  if (!(element instanceof Element) || !element.isConnected) return false;
  for (let current = element; current; current = current.parentElement) {
    if (current.hidden || current.matches('[inert]') || current.getAttribute('aria-hidden') === 'true') return false;
    const style = window.getComputedStyle(current);
    if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
  }
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  return intersectionArea(rect, viewport) > 0;
}

function intersectionArea(rect, viewport) {
  const width = Math.max(0, Math.min(rect.right, viewport.right) - Math.max(rect.left, viewport.left));
  const height = Math.max(0, Math.min(rect.bottom, viewport.bottom) - Math.max(rect.top, viewport.top));
  return width * height;
}

function findCoachHost(element) {
  if (!(element instanceof Element)) return null;
  const modal = element.closest('[role="dialog"], [data-mobile-modal="true"]');
  const host = modal?.querySelector('[data-onboarding-coach-host]') ?? null;
  return host instanceof HTMLElement ? host : null;
}

function nudgeTargetAboveCoach(element, rect, viewport, coachHeight) {
  if (!coachHeight) return;
  const availableBottom = viewport.bottom - coachHeight - 28;
  const overlap = rect.bottom - availableBottom;
  if (overlap <= 0) return;
  const scrollParent = findScrollableAncestor(element);
  if (scrollParent === document.scrollingElement || !scrollParent) {
    window.scrollBy({ top: overlap + 8, behavior: 'auto' });
  } else {
    scrollParent.scrollBy({ top: overlap + 8, behavior: 'auto' });
  }
}

function findScrollableAncestor(element) {
  for (let current = element.parentElement; current; current = current.parentElement) {
    const style = window.getComputedStyle(current);
    if (/(auto|scroll)/.test(`${style.overflowY} ${style.overflow}`) && current.scrollHeight > current.clientHeight) {
      return current;
    }
  }
  return document.scrollingElement;
}

function buildSpotlightRect(rect, viewport) {
  const left = clamp(rect.left - SPOTLIGHT_PADDING, viewport.left + 4, viewport.right - 8);
  const top = clamp(rect.top - SPOTLIGHT_PADDING, viewport.top + 4, viewport.bottom - 8);
  const right = clamp(rect.right + SPOTLIGHT_PADDING, left + 1, viewport.right - 4);
  const bottom = clamp(rect.bottom + SPOTLIGHT_PADDING, top + 1, viewport.bottom - 4);
  return { left, top, width: right - left, height: bottom - top };
}

function spotlightStyle(rect, viewport) {
  return {
    left: `${rect.left - viewport.left}px`,
    top: `${rect.top - viewport.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  };
}

function getCardPosition(rect, viewport) {
  if (!rect) return { left: '16px', bottom: '16px', width: 'min(360px, calc(100% - 32px))' };
  const width = Math.min(360, viewport.width - 32);
  const estimatedHeight = Math.min(300, viewport.height - 32);
  const gap = 14;
  const localLeft = rect.left - viewport.left;
  const localTop = rect.top - viewport.top;
  const canUseRight = localLeft + rect.width + gap + width <= viewport.width - 16;
  const canUseLeft = localLeft - gap - width >= 16;
  const top = clamp(localTop, 16, Math.max(16, viewport.height - estimatedHeight - 16));
  if (canUseRight) return { left: `${localLeft + rect.width + gap}px`, top: `${top}px`, width: `${width}px` };
  if (canUseLeft) return { left: `${localLeft - gap - width}px`, top: `${top}px`, width: `${width}px` };
  const above = localTop - gap - estimatedHeight;
  if (above >= 16) return { left: `${clamp(localLeft, 16, viewport.width - width - 16)}px`, top: `${above}px`, width: `${width}px` };
  return {
    left: `${clamp(localLeft, 16, viewport.width - width - 16)}px`,
    top: `${clamp(localTop + rect.height + gap, 16, viewport.height - estimatedHeight - 16)}px`,
    width: `${width}px`,
  };
}

function getVisibleViewportBounds() {
  if (typeof window === 'undefined') return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
  const visualViewport = window.visualViewport;
  const left = visualViewport?.offsetLeft ?? 0;
  const top = visualViewport?.offsetTop ?? 0;
  const width = visualViewport?.width ?? window.innerWidth;
  const height = visualViewport?.height ?? window.innerHeight;
  return { left, top, width, height, right: left + width, bottom: top + height };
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
