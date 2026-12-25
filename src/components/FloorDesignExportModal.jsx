import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  buildFloorDesignSvgExport,
  createFloorDesignDownloadBlob,
  downloadFloorDesignBlob,
} from '../utils/floorDesignImageExport';
import {
  buildFloorDesignLabelOverrideStorageKey,
  normalizeFloorDesignLabelOverrides,
  persistFloorDesignLabelOverrides,
  readFloorDesignLabelOverrides,
} from '../utils/floorDesignLabelOverrides';
import {
  buildFloorDesignVenueOverrideStorageKey,
  normalizeFloorDesignVenueOverrides,
  persistFloorDesignVenueOverrides,
  readFloorDesignVenueOverrides,
} from '../utils/floorDesignVenueOverrides';
import {
  buildFloorDesignTableOverrideStorageKey,
  normalizeFloorDesignTableOverrides,
  persistFloorDesignTableOverrides,
  readFloorDesignTableOverrides,
} from '../utils/floorDesignTableOverrides';
import {
  getManualAdjustmentFrame,
  toStoredOverridePoint,
} from '../utils/floorDesignLayoutModel';
import { buildWeddingFloorPrintHTML } from '../utils/floorPrintHTMLBuilder';
import { isWeddingEvent } from '../utils/venueReports';
import { openPrintDocument } from '../utils/printWindow';
import {
  DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS,
  normalizeFloorDesignExportSettings,
  formatCoupleNames,
  usesDefaultCoupleNames,
} from '../utils/workspaceSettings';
import {
  resolveFloorExportActionState,
} from '../utils/floorDesignExportUi';
import {
  findFloorDesignPreviewTarget,
  getFloorDesignPreviewFitSize,
  resolveFloorDesignPreviewDragCommit,
} from '../utils/floorDesignPreviewGestures';
import { useDialogFocusScope } from '../hooks/useDialogFocusScope';
import { useFloorDesignPreviewGestures } from '../hooks/useFloorDesignPreviewGestures';
import { claimOnboardingIntent, createOnboardingResult } from '../utils/onboardingCoordinator';

const EXPORT_MODE = {
  pdf: {
    title: '桌次圖 PDF 預覽',
    description: '先調整桌間距並產生預覽，確認後再列印或另存 PDF。',
    actionLabel: '開啟列印畫面',
  },
  png: {
    title: '桌次圖 PNG 預覽',
    description: '先調整桌間距並產生預覽，確認後下載 PNG。',
    actionLabel: '下載 PNG',
  },
  svg: {
    title: '桌次圖 SVG 預覽',
    description: '先調整桌間距並產生預覽，確認後下載 SVG。',
    actionLabel: '下載 SVG',
  },
};

const LAYOUT_MODE_SOURCE_POSITION = 'source-position';
const LAYOUT_MODE_ALIGNED_GRID = 'aligned-grid';
const PREVIEW_ZOOM_MIN = 0.75;
const PREVIEW_ZOOM_MAX = 2.5;
const PREVIEW_ZOOM_STEP = 0.25;
const SHORT_COARSE_LANDSCAPE_QUERY = '(min-width: 761px) and (max-width: 1024px) and (max-height: 500px) and (orientation: landscape) and (pointer: coarse)';

const FloorDesignExportModal = forwardRef(function FloorDesignExportModal({
  state,
  mode = 'pdf',
  settings = DEFAULT_FLOOR_DESIGN_EXPORT_SETTINGS,
  coupleNames,
  canvasWidth,
  canvasHeight,
  eventType,
  event = null,
  overrideStorage = null,
  mobileWorkspace = false,
  onSettingsChange = () => { },
  onClose,
  onOnboardingResult,
}, ref) {
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const settingsStepButtonRef = useRef(null);
  const previewStepButtonRef = useRef(null);
  const pendingStepFocusRef = useRef(false);
  const exportConfig = EXPORT_MODE[mode] ?? EXPORT_MODE.pdf;
  const settingsRef = useRef(null);
  const previewViewportRef = useRef(null);
  const previewPaperRef = useRef(null);
  const resetMenuRef = useRef(null);
  const resetMenuTriggerRef = useRef(null);
  const boundaryFeedbackTimerRef = useRef(null);
  const handledOnboardingCommandsRef = useRef(new Set());
  const [draftSettings, setDraftSettings] = useState(() => normalizeFloorDesignExportSettings(settings));
  const [preview, setPreview] = useState(null);
  const [labelOverrides, setLabelOverrides] = useState({});
  const [venueOverrides, setVenueOverrides] = useState({});
  const [tableOverrides, setTableOverrides] = useState({});
  const [activeDrag, setActiveDrag] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [previewFitSize, setPreviewFitSize] = useState({ width: 0, height: 0 });
  const [mobileStep, setMobileStep] = useState('settings');
  const [boundaryFeedback, setBoundaryFeedback] = useState('');
  const [resetMenuOpen, setResetMenuOpen] = useState(false);
  const [resetAnnouncement, setResetAnnouncement] = useState({ id: 0, message: '' });
  const [exportFeedback, setExportFeedback] = useState('');
  const [exportError, setExportError] = useState('');
  const shortCoarseLandscape = useShortCoarseLandscape();
  const compactFlow = mobileWorkspace || shortCoarseLandscape;
  const exportLocked = mode !== 'pdf' && isExporting;

  const handleRequestClose = () => {
    if (exportLocked) return;
    setResetMenuOpen(false);
    onClose?.();
  };

  const handleDialogKeyDownCapture = event => {
    if (!resetMenuOpen || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    setResetMenuOpen(false);
    resetMenuTriggerRef.current?.focus({ preventScroll: true });
  };

  const handleDialogPointerDownCapture = event => {
    if (!resetMenuOpen) return;
    if (event.target instanceof Node && resetMenuRef.current?.contains(event.target)) return;
    setResetMenuOpen(false);
  };

  useDialogFocusScope({
    containerRef: dialogRef,
    initialFocusRef: closeButtonRef,
    onClose: handleRequestClose,
  });
  const labelOverrideCount = Object.keys(labelOverrides).length;
  const venueOverrideCount = Object.keys(venueOverrides).length;
  const tableOverrideCount = Object.keys(tableOverrides).length;
  const isStale = preview && (
    preview.settings.layoutMode !== draftSettings.layoutMode ||
    preview.settings.horizontal !== draftSettings.horizontal ||
    preview.settings.vertical !== draftSettings.vertical ||
    preview.settings.guestNameFontScale !== draftSettings.guestNameFontScale ||
    preview.settings.showTableOccupancy !== draftSettings.showTableOccupancy ||
    preview.settings.contentOffsetY !== draftSettings.contentOffsetY ||
    preview.settings.centerAisleGap !== draftSettings.centerAisleGap
  );
  const canExport = Boolean(preview && !isStale && !isExporting);
  const tableDragEnabled = Boolean(preview) && !isStale;
  const model = preview?.artifact.layoutModel ?? null;
  const previewPageWidth = model?.page?.width;
  const previewPageHeight = model?.page?.height;
  const hasWarnings = (model?.warnings?.length ?? 0) > 0;
  const spacingMetrics = model?.spacingMetrics ?? null;
  const tableDiameter = model?.tables?.[0]?.printPosition?.seatOrbitRadius != null
    ? Math.round(model.tables[0].printPosition.seatOrbitRadius * 2 * 100) / 100
    : (model?.tables?.[0]?.printPosition?.diameter ?? null);
  const actionState = resolveFloorExportActionState({
    mode,
    hasPreview: Boolean(preview),
    isStale: Boolean(isStale),
    isExporting,
    hasWarnings: !compactFlow && hasWarnings,
    hasError: Boolean(exportError),
  });

  useEffect(() => {
    if (!pendingStepFocusRef.current || !compactFlow) return;
    pendingStepFocusRef.current = false;
    const target = mobileStep === 'preview'
      ? previewStepButtonRef.current
      : settingsStepButtonRef.current;
    target?.focus({ preventScroll: true });
  }, [compactFlow, mobileStep]);

  const helperText = useMemo(() => {
    if (!preview) {
      return draftSettings.layoutMode === LAYOUT_MODE_ALIGNED_GRID
        ? '依據設定調整會重新整理輸出桌距；姓名與場地物件可拖到列印日期下方約 2mm，桌子可在內容區內調整。'
        : '保留原有桌距會依互動畫布比例輸出；姓名與場地物件可拖到列印日期下方約 2mm，桌子可在內容區內調整。';
    }
    if (isStale) return '預覽設定已變更，請重新產生預覽；下載與列印會等到預覽更新後才開放。';
    return preview.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID
      ? '目前預覽已依據設定調整桌距；姓名與場地物件可上移到列印日期下方約 2mm，桌子可在內容區內調整。'
      : '目前預覽已保留原有桌距；姓名與場地物件可上移到列印日期下方約 2mm，桌子可在內容區內調整；間距設定作為警示門檻。';
  }, [draftSettings.layoutMode, isStale, preview]);

  const buildFloorDesignOptions = (settings, overrides = {}) => ({
    layoutMode: settings.layoutMode,
    minHorizontalTableGapMm: settings.horizontal,
    minVerticalTableGapMm: settings.vertical,
    guestNameFontScale: settings.guestNameFontScale,
    showTableOccupancy: settings.showTableOccupancy,
    contentOffsetY: settings.contentOffsetY,
    centerAisleGap: settings.centerAisleGap,
    labelOverrides: overrides.label ?? {},
    venueElementOverrides: overrides.venue ?? {},
    tableOverrides: overrides.table ?? {},
    canvasWidth,
    canvasHeight,
  });

  const buildArtifact = (date, settings, overrides = {}) => buildFloorDesignSvgExport(state, {
    date,
    floorDesign: buildFloorDesignOptions(settings, overrides),
    coupleNames,
    eventType,
    event,
  });

  const goToMobileStep = (nextStep, { allowPendingPreview = false } = {}) => {
    if (!compactFlow) return;
    if (nextStep === 'preview' && !preview && !allowPendingPreview) return;
    setResetMenuOpen(false);
    pendingStepFocusRef.current = true;
    setMobileStep(nextStep);
  };

  const applyLabelOverrides = overrides => {
    const normalized = normalizeFloorDesignLabelOverrides(overrides);
    setLabelOverrides(normalized);
    setPreview(current => {
      if (!current) return current;

      persistFloorDesignLabelOverrides(current.storageKeys.label, normalized, overrideStorage);
      return {
        ...current,
        artifact: buildArtifact(current.date, current.settings, { label: normalized, venue: venueOverrides, table: tableOverrides }),
      };
    });
  };

  const applyVenueOverrides = overrides => {
    const normalized = normalizeFloorDesignVenueOverrides(overrides);
    setVenueOverrides(normalized);
    setPreview(current => {
      if (!current) return current;

      persistFloorDesignVenueOverrides(current.storageKeys.venue, normalized, overrideStorage);
      return {
        ...current,
        artifact: buildArtifact(current.date, current.settings, { label: labelOverrides, venue: normalized, table: tableOverrides }),
      };
    });
  };

  const applyTableOverrides = overrides => {
    const normalized = normalizeFloorDesignTableOverrides(overrides);
    setTableOverrides(normalized);
    setPreview(current => {
      if (!current) return current;

      persistFloorDesignTableOverrides(current.storageKeys.table, normalized, overrideStorage);
      return {
        ...current,
        artifact: buildArtifact(current.date, current.settings, { label: labelOverrides, venue: venueOverrides, table: normalized }),
      };
    });
  };

  const handleMobileGestureCommit = ({ type, id, overridePoint }) => {
    const storedPoint = toStoredOverridePoint(model, type, id, overridePoint);
    if (type === 'label') {
      applyLabelOverrides({
        ...labelOverrides,
        [id]: storedPoint,
      });
    } else if (type === 'venue') {
      applyVenueOverrides({
        ...venueOverrides,
        [id]: storedPoint,
      });
    } else if (type === 'table') {
      applyTableOverrides({
        ...tableOverrides,
        [id]: storedPoint,
      });
    }
  };

  const handlePreviewBoundary = resolution => {
    if (resolution?.type !== 'table') return;
    setBoundaryFeedback('此桌已到版面邊界');
    if (boundaryFeedbackTimerRef.current !== null) {
      window.clearTimeout(boundaryFeedbackTimerRef.current);
    }
    boundaryFeedbackTimerRef.current = window.setTimeout(() => {
      boundaryFeedbackTimerRef.current = null;
      setBoundaryFeedback('');
    }, 1_800);
  };

  const {
    selectedTarget: selectedPreviewIdentity,
    gestureStatus,
    bind: previewGestureBind,
    cancelGesture: cancelPreviewGesture,
    resetViewport: resetPreviewViewport,
    clearSelection: clearPreviewSelection,
  } = useFloorDesignPreviewGestures({
    enabled: compactFlow
      && mobileStep === 'preview'
      && Boolean(preview)
      && !isStale
      && !isExporting,
    viewportRef: previewViewportRef,
    paperRef: previewPaperRef,
    layoutModel: model,
    zoom: previewZoom,
    setZoom: setPreviewZoom,
    requestedContentOffsetY: preview?.settings.contentOffsetY,
    onCommit: handleMobileGestureCommit,
    onBoundary: handlePreviewBoundary,
  });

  const selectedPreviewTarget = useMemo(() => findFloorDesignPreviewTarget(
    model,
    selectedPreviewIdentity?.type,
    selectedPreviewIdentity?.id
  ), [model, selectedPreviewIdentity]);

  useEffect(() => {
    if (!compactFlow || mobileStep !== 'preview' || !previewPageWidth || !previewPageHeight) return undefined;
    const viewport = previewViewportRef.current;
    if (!viewport) return undefined;

    const updateFitSize = () => {
      const rect = viewport.getBoundingClientRect();
      const next = getFloorDesignPreviewFitSize({
        // Keep the 100% fit baseline stable when desktop-style scrollbars appear
        // at higher zoom levels. clientWidth/clientHeight shrink with the scrollbar
        // gutter, which would otherwise make 150% slightly smaller than 1.5x.
        viewportWidth: rect.width || viewport.clientWidth,
        viewportHeight: rect.height || viewport.clientHeight,
        pageWidth: previewPageWidth,
        pageHeight: previewPageHeight,
        maxWidth: 560,
        padding: 8,
      });
      setPreviewFitSize(current => (
        Math.abs(current.width - next.width) < 0.5
          && Math.abs(current.height - next.height) < 0.5
          ? current
          : { width: next.width, height: next.height }
      ));
    };

    updateFitSize();
    let fitFrame = null;
    const scheduleFitSize = () => {
      if (fitFrame !== null) window.cancelAnimationFrame(fitFrame);
      fitFrame = window.requestAnimationFrame(() => {
        fitFrame = null;
        updateFitSize();
      });
    };
    const observer = typeof ResizeObserver === 'function'
      ? new ResizeObserver(scheduleFitSize)
      : null;
    observer?.observe(viewport);
    window.addEventListener('resize', scheduleFitSize);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', scheduleFitSize);
      if (fitFrame !== null) window.cancelAnimationFrame(fitFrame);
    };
  }, [compactFlow, mobileStep, previewPageHeight, previewPageWidth]);

  useEffect(() => {
    if (!compactFlow || mobileStep !== 'preview' || !preview?.date) return;
    resetPreviewViewport();
  }, [compactFlow, mobileStep, preview?.date, resetPreviewViewport]);

  useEffect(() => () => {
    if (boundaryFeedbackTimerRef.current !== null) {
      window.clearTimeout(boundaryFeedbackTimerRef.current);
    }
  }, []);

  const handleGeneratePreview = () => {
    setResetMenuOpen(false);
    cancelPreviewGesture({ restoreZoom: false });
    clearPreviewSelection();
    setExportFeedback('');
    setExportError('');
    try {
      const date = new Date();
      const baseArtifact = buildArtifact(date, draftSettings);
      const layoutSignature = baseArtifact.layoutModel.baseLayoutSignature ?? baseArtifact.layoutModel.layoutSignature;
      const storageKeys = {
        label: buildFloorDesignLabelOverrideStorageKey(layoutSignature),
        venue: buildFloorDesignVenueOverrideStorageKey(layoutSignature),
        table: buildFloorDesignTableOverrideStorageKey(layoutSignature),
      };
      
      const storedLabelOverrides = readFloorDesignLabelOverrides(storageKeys.label, overrideStorage);
      const storedVenueOverrides = readFloorDesignVenueOverrides(storageKeys.venue, overrideStorage);
      const storedTableOverrides = readFloorDesignTableOverrides(storageKeys.table, overrideStorage);
      
      const hasStoredOverrides = Object.keys(storedLabelOverrides).length > 0 || Object.keys(storedVenueOverrides).length > 0 || Object.keys(storedTableOverrides).length > 0;
      const artifact = hasStoredOverrides
        ? buildArtifact(date, draftSettings, { label: storedLabelOverrides, venue: storedVenueOverrides, table: storedTableOverrides })
        : baseArtifact;

      setLabelOverrides(storedLabelOverrides);
      setVenueOverrides(storedVenueOverrides);
      setTableOverrides(storedTableOverrides);
      const nextPreview = {
        artifact,
        date,
        settings: { ...draftSettings },
        storageKeys,
      };
      setPreview(nextPreview);
      setPreviewZoom(1);
      goToMobileStep('preview', { allowPendingPreview: true });
      return { status: 'success', preview: nextPreview };
    } catch (err) {
      console.error('[FloorDesignExportModal] preview failed:', err);
      setExportError('桌次圖預覽產生失敗，請重試。');
      return { status: 'error', error: err };
    }
  };

  const handleSettingsContinue = () => {
    if (!preview || isStale) {
      return handleGeneratePreview();
    }
    goToMobileStep('preview');
    return { status: 'success', preview };
  };

  const handleSettingChange = (setting, value) => {
    const nextSettings = normalizeFloorDesignExportSettings({
      ...draftSettings,
      [setting]: value,
    });
    setDraftSettings(nextSettings);
    setExportFeedback('');
    setExportError('');
    onSettingsChange(nextSettings);
  };

  const buildCurrentPrintOptions = () => ({
    date: preview.date,
    floorDesignLayoutModel: preview.artifact.layoutModel,
    coupleNames,
    eventType,
    event,
    floorDesign: {
      layoutMode: preview.settings.layoutMode,
      minHorizontalTableGapMm: preview.settings.horizontal,
      minVerticalTableGapMm: preview.settings.vertical,
      guestNameFontScale: preview.settings.guestNameFontScale,
      showTableOccupancy: preview.settings.showTableOccupancy,
      contentOffsetY: preview.settings.contentOffsetY,
      centerAisleGap: preview.settings.centerAisleGap,
      labelOverrides,
      venueElementOverrides: venueOverrides,
      tableOverrides,
      canvasWidth,
      canvasHeight,
    },
  });

  const handleDownloadExport = async () => {
    setIsExporting(true);
    try {
      const blob = await createFloorDesignDownloadBlob(preview.artifact, mode);
      downloadFloorDesignBlob(blob, preview.artifact.fileNames[mode]);
      setExportFeedback('檔案已交由瀏覽器處理，請至下載項目確認。');
      return { status: 'success' };
    } catch (err) {
      console.error('[FloorDesignExportModal] export failed:', err);
      setExportError(err.userMessage ?? `${exportConfig.actionLabel}失敗，請重試。`);
      return { status: 'error', error: err };
    } finally {
      setIsExporting(false);
    }
  };

  const handleExport = () => {
    if (!canExport) return { status: 'error', error: new Error('預覽尚未完成') };

    setResetMenuOpen(false);
    cancelPreviewGesture({ restoreZoom: false });
    setExportFeedback('');
    setExportError('');

    if (mode === 'pdf') {
      try {
        const result = openPrintDocument({
          html: buildWeddingFloorPrintHTML(state, buildCurrentPrintOptions()),
          popupMessage: '請先允許瀏覽器開啟彈出視窗，再點選「開啟列印畫面」。\n（網址列右方通常有封鎖提示）',
          failureMessage: '桌次圖 PDF 匯出失敗，請稍後再試',
          logLabel: 'Floor PDF preview export',
          onBlocked: () => {
            setExportFeedback('');
            setExportError('瀏覽器阻擋了列印畫面。請允許彈出視窗後重試。');
          },
          onFailure: () => {
            setExportFeedback('');
            setExportError('列印畫面無法啟動列印。請關閉該分頁後重試。');
          },
        });
        if (!result.blocked) {
          setExportFeedback('列印畫面已開啟；請在瀏覽器中選擇列印或儲存 PDF。');
        }
      } catch (err) {
        console.error('[FloorDesignExportModal] PDF export failed:', err);
        setExportError('列印畫面開啟失敗，請重試。');
      }
      return;
    }

    return handleDownloadExport();
  };

  const handleReturnToAdjust = () => {
    if (compactFlow) {
      setResetMenuOpen(false);
      cancelPreviewGesture({ restoreZoom: false });
      goToMobileStep('settings');
      return;
    }
    const firstControl = settingsRef.current?.querySelector('input, button');
    if (firstControl instanceof HTMLElement) {
      firstControl.focus();
    }
  };

  const handlePreviewPointerDown = event => {
    if ((compactFlow && event.pointerType === 'touch') || !preview || isStale || event.button > 0) return;

    if (event.target instanceof Element) {
      const labelNode = event.target.closest('.wfp-seat-label');
      if (labelNode) {
        const guestId = labelNode.getAttribute('data-guest-id');
        const label = findSeatLabel(preview.artifact.layoutModel, guestId);
        const point = getSvgPointFromEvent(event, previewPaperRef.current);
        if (!guestId || !label || !point) return;

        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setActiveDrag({
          type: 'label',
          id: guestId,
          pointerId: event.pointerId,
          offsetX: point.x - label.labelBox.x,
          offsetY: point.y - label.labelBox.y,
        });
        return;
      }
      
      const venueNode = event.target.closest('.wfp-design-venue-element');
      if (venueNode) {
        const venueId = venueNode.getAttribute('data-venue-id');
        const venueBox = findVenueElementBox(preview.artifact.layoutModel, venueId);
        const point = getSvgPointFromEvent(event, previewPaperRef.current);
        if (!venueId || !venueBox || !point) return;

        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setActiveDrag({
          type: 'venue',
          id: venueId,
          pointerId: event.pointerId,
          offsetX: point.x - venueBox.x,
          offsetY: point.y - venueBox.y,
        });
        return;
      }

      const tableNode = event.target.closest('.wfp-design-table');
      if (tableNode) {
        const tableId = tableNode.getAttribute('data-table-id');
        const tableBox = findTableBox(preview.artifact.layoutModel, tableId);
        const point = getSvgPointFromEvent(event, previewPaperRef.current);
        if (!tableId || !tableBox || !point) return;

        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setActiveDrag({
          type: 'table',
          id: tableId,
          pointerId: event.pointerId,
          offsetX: point.x - tableBox.x,
          offsetY: point.y - tableBox.y,
        });
      }
    }
  };

  const handlePreviewPointerMove = event => {
    if (!activeDrag || activeDrag.pointerId !== event.pointerId || !preview || isStale) return;

    const point = getSvgPointFromEvent(event, previewPaperRef.current);
    if (!point) return;

    event.preventDefault();

    if (activeDrag.type === 'label') {
      const label = findSeatLabel(preview.artifact.layoutModel, activeDrag.id);
      const nextPoint = clampOverridePoint(
        {
          x: point.x - activeDrag.offsetX,
          y: point.y - activeDrag.offsetY,
        },
        label?.labelBox,
        getManualAdjustmentFrame(preview.artifact.layoutModel)
      );
      applyLabelOverrides({
        ...labelOverrides,
        [activeDrag.id]: toStoredOverridePoint(preview.artifact.layoutModel, 'label', activeDrag.id, nextPoint),
      });
    } else if (activeDrag.type === 'venue') {
      const venueBox = findVenueElementBox(preview.artifact.layoutModel, activeDrag.id);
      const nextPoint = clampOverridePoint(
        {
          x: point.x - activeDrag.offsetX,
          y: point.y - activeDrag.offsetY,
        },
        venueBox,
        getManualAdjustmentFrame(preview.artifact.layoutModel)
      );
      applyVenueOverrides({
        ...venueOverrides,
        [activeDrag.id]: toStoredOverridePoint(preview.artifact.layoutModel, 'venue', activeDrag.id, nextPoint),
      });
    } else if (activeDrag.type === 'table') {
      const tableBox = findTableBox(preview.artifact.layoutModel, activeDrag.id);
      if (!tableBox) return;

      const desiredTopLeft = {
        x: point.x - activeDrag.offsetX,
        y: point.y - activeDrag.offsetY,
      };
      const resolution = resolveFloorDesignPreviewDragCommit({
        layoutModel: preview.artifact.layoutModel,
        selection: { type: 'table', id: activeDrag.id },
        delta: {
          x: desiredTopLeft.x - tableBox.x,
          y: desiredTopLeft.y - tableBox.y,
        },
        requestedContentOffsetY: preview.settings.contentOffsetY,
      });
      if (!resolution?.didMove) return;

      applyTableOverrides({
        ...tableOverrides,
        [activeDrag.id]: toStoredOverridePoint(preview.artifact.layoutModel, 'table', activeDrag.id, resolution.overridePoint),
      });
    }
  };

  const handlePreviewPointerEnd = event => {
    if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;

    event.currentTarget.releasePointerCapture?.(event.pointerId);
    setActiveDrag(null);
  };

  const handleResetOverrideCategory = type => {
    if (!preview || isStale || isExporting) return;

    let count = 0;
    let categoryLabel = '';
    let unit = '個';
    if (type === 'label') {
      count = labelOverrideCount;
      categoryLabel = '姓名';
    } else if (type === 'table') {
      count = tableOverrideCount;
      categoryLabel = '桌子';
      unit = '張';
    } else if (type === 'venue') {
      count = venueOverrideCount;
      categoryLabel = '物件';
    }
    if (count === 0) return;

    cancelPreviewGesture({ restoreZoom: false });
    if (activeDrag?.type === type) setActiveDrag(null);
    if (selectedPreviewIdentity?.type === type) clearPreviewSelection();
    if (boundaryFeedbackTimerRef.current !== null) {
      window.clearTimeout(boundaryFeedbackTimerRef.current);
      boundaryFeedbackTimerRef.current = null;
    }
    setBoundaryFeedback('');

    if (type === 'label') {
      applyLabelOverrides({});
    } else if (type === 'table') {
      applyTableOverrides({});
    } else if (type === 'venue') {
      applyVenueOverrides({});
    }

    setResetMenuOpen(false);
    setResetAnnouncement(current => ({
      id: current.id + 1,
      message: '已重設' + categoryLabel + '位置（' + count + ' ' + unit + '）',
    }));
    resetMenuTriggerRef.current?.focus({ preventScroll: true });
  };

  const handleResetLabelOverrides = () => handleResetOverrideCategory('label');
  const handleResetTableOverrides = () => handleResetOverrideCategory('table');
  const handleResetVenueOverrides = () => handleResetOverrideCategory('venue');

  const changePreviewZoom = delta => {
    setPreviewZoom(current => clampPreviewZoom(
      current + delta,
      compactFlow ? 1 : PREVIEW_ZOOM_MIN
    ));
  };

  const compactPaperWidth = previewFitSize.width * previewZoom;
  const compactPaperHeight = previewFitSize.height * previewZoom;
  const previewCanvasStyle = compactFlow ? {
    '--floor-preview-paper-width': `${compactPaperWidth}px`,
    '--floor-preview-paper-height': `${compactPaperHeight}px`,
  } : undefined;
  const previewPaperStyle = compactFlow ? {
    ...(selectedPreviewTarget ? buildSelectionStyle(selectedPreviewTarget, model?.page) : {}),
  } : {
    '--floor-preview-zoom': previewZoom,
  };

  useImperativeHandle(ref, () => ({
    handleOnboardingIntent(intent) {
      if (!claimOnboardingIntent(intent, handledOnboardingCommandsRef.current)) return null;
      const report = (status, error) => {
        const result = createOnboardingResult(intent, status, {
          ...(error ? { error: error.message ?? String(error) } : {}),
        });
        onOnboardingResult?.(result);
        return result;
      };

      if (intent.kind === 'cancel') {
        setResetMenuOpen(false);
        onClose?.();
        return report('cancelled');
      }

      if (intent.kind === 'reverse') {
        if (intent.stepId === 'floor-preview-generate') {
          onClose?.();
        } else if (intent.stepId === 'floor-preview-download') {
          goToMobileStep('settings');
        } else if (intent.stepId === 'floor-preview-close') {
          goToMobileStep('preview');
        }
        return report('success');
      }

      if (intent.stepId === 'floor-preview-generate') {
        if (intent.kind === 'prepare') {
          goToMobileStep('settings');
          return report('ready');
        }
        const outcome = handleSettingsContinue();
        void Promise.resolve(outcome).then(value => {
          report(value?.status === 'success' ? 'success' : 'error', value?.error);
        });
        return null;
      }

      if (intent.stepId === 'floor-preview-download') {
        if (intent.kind === 'prepare') {
          if (preview && !isStale) goToMobileStep('preview');
          return report(
            preview && !isStale ? 'ready' : 'error',
            preview && !isStale ? null : new Error('請先完成預覽')
          );
        }
        const outcome = handleExport();
        void Promise.resolve(outcome).then(value => {
          report(value?.status === 'success' ? 'success' : 'error', value?.error);
        });
        return null;
      }

      if (intent.stepId === 'floor-preview-close') {
        if (intent.kind === 'prepare') {
          if (compactFlow) goToMobileStep('preview');
          return report('ready');
        }
        handleRequestClose();
        return report('success');
      }

      return report('error', new Error('不支援的桌次圖引導操作'));
    },
  }));

  return (
    <div
      className={`floor-export-modal${compactFlow ? ' floor-export-modal--mobile-flow' : ''}`}
      role="presentation"
      data-mobile-modal="true"
      data-floor-export-step={compactFlow ? mobileStep : 'desktop'}
    >
      <div
        ref={dialogRef}
        className="floor-export-modal__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="floor-export-title"
        aria-describedby="floor-export-description"
        onKeyDownCapture={handleDialogKeyDownCapture}
        onPointerDownCapture={handleDialogPointerDownCapture}
        aria-busy={isExporting}
        tabIndex={-1}
      >
        <header className="floor-export-modal__header">
          <div>
            <p className="floor-export-modal__kicker">桌次圖匯出預覽</p>
            <h2 id="floor-export-title">{exportConfig.title}</h2>
            <p id="floor-export-description">{exportConfig.description}</p>
          </div>
          <button
            ref={closeButtonRef}
            className="btn btn-ghost"
            type="button"
            onClick={handleRequestClose}
            disabled={exportLocked}
            aria-label="關閉桌次圖預覽"
            data-tour="floor-preview-close"
          >
            關閉
          </button>
        </header>

        {compactFlow && (
          <nav className="floor-export-modal__steps" aria-label="桌次圖匯出步驟">
            <ol>
              <li className={mobileStep === 'settings' ? 'is-current' : 'is-complete'}>
                <button
                  ref={settingsStepButtonRef}
                  type="button"
                  onClick={handleReturnToAdjust}
                  disabled={exportLocked}
                  aria-current={mobileStep === 'settings' ? 'step' : undefined}
                >
                  <span>1</span>
                  設定匯出版面
                </button>
              </li>
              <li className={mobileStep === 'preview' ? 'is-current' : ''}>
                <button
                  ref={previewStepButtonRef}
                  type="button"
                  onClick={() => goToMobileStep('preview')}
                  disabled={!preview || isStale || exportLocked}
                  aria-current={mobileStep === 'preview' ? 'step' : undefined}
                >
                  <span>2</span>
                  預覽與匯出
                </button>
              </li>
            </ol>
          </nav>
        )}

        <div className="floor-export-modal__body">
          <aside
            ref={settingsRef}
            className="floor-export-modal__settings"
            aria-label="桌次圖匯出設定"
            hidden={compactFlow && mobileStep !== 'settings'}
          >
            <fieldset className="floor-export-modal__mode" aria-label="匯出排列模式">
              <legend>排列模式</legend>
              <label className={draftSettings.layoutMode === LAYOUT_MODE_SOURCE_POSITION ? 'floor-export-modal__mode-option is-selected' : 'floor-export-modal__mode-option'}>
                <input
                  type="radio"
                  name="floor-preview-layout-mode"
                  value={LAYOUT_MODE_SOURCE_POSITION}
                  checked={draftSettings.layoutMode === LAYOUT_MODE_SOURCE_POSITION}
                  onChange={event => handleSettingChange('layoutMode', event.target.value)}
                />
                <span>
                  <strong>保留原有桌距</strong>
                </span>
              </label>
              <label className={draftSettings.layoutMode === LAYOUT_MODE_ALIGNED_GRID ? 'floor-export-modal__mode-option is-selected' : 'floor-export-modal__mode-option'}>
                <input
                  type="radio"
                  name="floor-preview-layout-mode"
                  value={LAYOUT_MODE_ALIGNED_GRID}
                  checked={draftSettings.layoutMode === LAYOUT_MODE_ALIGNED_GRID}
                  onChange={event => handleSettingChange('layoutMode', event.target.value)}
                />
                <span>
                  <strong>依據設定調整</strong>
                </span>
              </label>
            </fieldset>

            {draftSettings.layoutMode === LAYOUT_MODE_ALIGNED_GRID && (
              <details className="floor-export-modal__advanced" open={compactFlow ? undefined : true}>
                <summary>進階排版</summary>
                <div className="floor-export-modal__spacing-controls" aria-label="桌距設定">
                <label className="floor-export-modal__field" htmlFor="floor-preview-min-gap-x">
                  <span>左右最小間距</span>
                  <strong>{draftSettings.horizontal} mm</strong>
                  <input
                    id="floor-preview-min-gap-x"
                    type="range"
                    min="0"
                    max="40"
                    step="1"
                    value={draftSettings.horizontal}
                    onInput={event => handleSettingChange('horizontal', Number(event.target.value))}
                    onChange={event => handleSettingChange('horizontal', Number(event.target.value))}
                  />
                </label>

                <label className="floor-export-modal__field" htmlFor="floor-preview-min-gap-y">
                  <span>上下最小間距</span>
                  <strong>{draftSettings.vertical} mm</strong>
                  <input
                    id="floor-preview-min-gap-y"
                    type="range"
                    min="0"
                    max="16"
                    step="1"
                    value={draftSettings.vertical}
                    onInput={event => handleSettingChange('vertical', Number(event.target.value))}
                    onChange={event => handleSettingChange('vertical', Number(event.target.value))}
                  />
                </label>

                <label className="floor-export-modal__field" htmlFor="floor-preview-center-aisle-gap">
                  <span>中間特別間隔(增加走道區域)</span>
                  <strong>{draftSettings.centerAisleGap} mm</strong>
                  <input
                    id="floor-preview-center-aisle-gap"
                    type="range"
                    min="0"
                    max="30"
                    step="1"
                    value={draftSettings.centerAisleGap}
                    onInput={event => handleSettingChange('centerAisleGap', Number(event.target.value))}
                    onChange={event => handleSettingChange('centerAisleGap', Number(event.target.value))}
                  />
                </label>
                </div>
              </details>
            )}

            <label className="floor-export-modal__field" htmlFor="floor-preview-name-font-scale">
              <span>姓名字體大小</span>
              <strong>{Math.round(draftSettings.guestNameFontScale * 100)}%</strong>
              <input
                id="floor-preview-name-font-scale"
                type="range"
                min="0.7"
                max="1.8"
                step="0.1"
                value={draftSettings.guestNameFontScale}
                onInput={event => handleSettingChange('guestNameFontScale', Number(event.target.value))}
                onChange={event => handleSettingChange('guestNameFontScale', Number(event.target.value))}
              />
            </label>

            <label className="floor-export-modal__field" htmlFor="floor-preview-content-offset-y">
              <span>桌子垂直偏移(整體往下移動)</span>
              <strong>{draftSettings.contentOffsetY} mm</strong>
              <input
                id="floor-preview-content-offset-y"
                type="range"
                min="0"
                max="40"
                step="1"
                value={draftSettings.contentOffsetY}
                onInput={event => handleSettingChange('contentOffsetY', Number(event.target.value))}
                onChange={event => handleSettingChange('contentOffsetY', Number(event.target.value))}
              />
            </label>

            <label className="floor-export-modal__toggle" htmlFor="floor-preview-show-table-occupancy">
              <input
                id="floor-preview-show-table-occupancy"
                type="checkbox"
                checked={draftSettings.showTableOccupancy}
                onChange={event => handleSettingChange('showTableOccupancy', event.target.checked)}
              />
              <span>
                <strong>顯示各桌人數</strong>
                <small>取消勾選後，桌次名稱會置中。</small>
              </span>
            </label>
            {!compactFlow && (
              <p className={isStale ? 'floor-export-modal__hint floor-export-modal__hint--stale' : 'floor-export-modal__hint'}>
                {helperText}
              </p>
            )}

            {!compactFlow ? (
              <button
                className="btn btn-secondary"
                type="button"
                onClick={handleGeneratePreview}
                data-tour="floor-preview-generate"
              >
                產生預覽
              </button>
            ) : null}

            {!compactFlow && preview && (
              <div className="floor-export-modal__manual-adjust" aria-label="版面位置微調">
                <div className="floor-export-modal__manual-adjust-section">
                  <strong>姓名位置微調</strong>
                  <span>直接拖曳預覽圖上的姓名框，可移到列印日期下方約 2mm；匯出會使用調整後的位置。</span>
                  <small>已手動調整 {labelOverrideCount} 個姓名</small>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={handleResetLabelOverrides}
                    disabled={labelOverrideCount === 0 || isStale || isExporting}
                  >
                    重設姓名位置
                  </button>
                </div>

                <div className="floor-export-modal__manual-adjust-section">
                  <strong>桌子位置微調</strong>
                  <span>直接拖曳預覽圖上的桌子；桌子仍限制在內容區內，匯出會使用調整後的位置。</span>
                  <small>已手動調整 {tableOverrideCount} 張桌子</small>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={handleResetTableOverrides}
                    disabled={tableOverrideCount === 0 || isStale || isExporting}
                  >
                    重設桌子位置
                  </button>
                </div>

                <div className="floor-export-modal__manual-adjust-section">
                  <strong>場地物件位置微調</strong>
                  <span>直接拖曳預覽圖上的場地物件（灰色區塊），可移到列印日期下方約 2mm；匯出會使用調整後的位置。</span>
                  <small>已手動調整 {venueOverrideCount} 個物件</small>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={handleResetVenueOverrides}
                    disabled={venueOverrideCount === 0 || isStale || isExporting}
                  >
                    重設物件位置
                  </button>
                </div>
              </div>
            )}

            {!compactFlow && model && (
              <div className="floor-export-modal__metrics" aria-label="預覽解析結果">
                <span>
                  <small>排列模式</small>
                  <strong>{formatLayoutMode(model.layoutMode)}</strong>
                </span>
                <span>
                  <small>設定左右間距</small>
                  <strong>{preview.settings.horizontal} mm</strong>
                </span>
                <span>
                  <small>實際左右間距</small>
                  <strong>{spacingMetrics?.minimumHorizontalTableGapMm ?? '-'} mm</strong>
                </span>
                <span>
                  <small>設定上下間距</small>
                  <strong>{preview.settings.vertical} mm</strong>
                </span>
                <span>
                  <small>實際上下間距</small>
                  <strong>{spacingMetrics?.minimumVerticalTableGapMm ?? '-'} mm</strong>
                </span>
                <span>
                  <small>桌子直徑</small>
                  <strong>{tableDiameter ?? '-'} mm</strong>
                </span>
                <span>
                  <small>姓名碰撞</small>
                  <strong>{spacingMetrics?.collisionCount ?? 0}</strong>
                </span>
                <span>
                  <small>姓名字體大小</small>
                  <strong>{Math.round(preview.settings.guestNameFontScale * 100)}%</strong>
                </span>
                <span>
                  <small>桌次人數</small>
                  <strong>{preview.settings.showTableOccupancy ? '顯示' : '隱藏'}</strong>
                </span>
                <span>
                  <small>桌子垂直偏移(整體往下移動)</small>
                  <strong>{model?.effectiveContentOffsetY ?? preview.settings.contentOffsetY} mm</strong>
                </span>
                {preview.settings.layoutMode === LAYOUT_MODE_ALIGNED_GRID && (
                  <span>
                    <small>中間特別間隔(增加走道區域)</small>
                    <strong>{preview.settings.centerAisleGap} mm</strong>
                  </span>
                )}
              </div>
            )}

            {!compactFlow && hasWarnings && (
              <div className="floor-export-modal__risk" role="status" aria-label="匯出版面風險">
                <div className="floor-export-modal__risk-head">
                  <strong>匯出前請確認</strong>
                  <span>
                    {model.layoutMode === LAYOUT_MODE_ALIGNED_GRID
                      ? '目前已依據設定調整，仍有距離或姓名標註風險。'
                      : '目前保留原有桌距，系統不會自動改成依據設定調整。'}
                  </span>
                </div>
                <dl className="floor-export-modal__risk-metrics" aria-label="風險數據">
                  <div>
                    <dt>模式</dt>
                    <dd>{formatLayoutMode(model.layoutMode)}</dd>
                  </div>
                  <div>
                    <dt>姓名碰撞</dt>
                    <dd>{spacingMetrics?.collisionCount ?? 0}</dd>
                  </div>
                  <div>
                    <dt>最小桌距</dt>
                    <dd>{formatMm(spacingMetrics?.minimumTableGapMm)}</dd>
                  </div>
                </dl>
                <ul className="floor-export-modal__risk-list">
                  {model.warnings.map(warning => (
                    <li key={warning.code}>{warning.message}</li>
                  ))}
                </ul>
                <p>
                  保留原有桌距會維持互動畫布比例；依據設定調整會重新整理桌距與欄列，必須由你明確選擇。
                </p>
              </div>
            )}
          </aside>

          <section
            className="floor-export-modal__preview"
            aria-label="桌次圖預覽"
            hidden={compactFlow && mobileStep !== 'preview'}
          >
            {preview ? (
              <>
                <div className="floor-export-modal__preview-toolbar">
                  {compactFlow ? (
                    <p id="floor-export-mobile-preview-help" className="floor-export-modal__mobile-preview-hint">
                      可拖移：姓名、桌子、物件
                    </p>
                  ) : (
                    <p className="floor-export-modal__preview-hint">
                      姓名與場地物件可拖到列印日期下方約 2mm；桌子可在內容區內移動，匯出會套用調整結果。
                    </p>
                  )}
                  <div className="floor-export-modal__zoom-controls" aria-label="預覽圖縮放與位置重設控制">
                    <button
                      type="button"
                      onClick={() => changePreviewZoom(-PREVIEW_ZOOM_STEP)}
                      disabled={previewZoom <= (compactFlow ? 1 : PREVIEW_ZOOM_MIN)}
                      aria-label="縮小預覽圖"
                    >
                      －
                    </button>
                    <output aria-label="目前預覽圖縮放比例">{Math.round(previewZoom * 100)}%</output>
                    <button
                      type="button"
                      onClick={() => changePreviewZoom(PREVIEW_ZOOM_STEP)}
                      disabled={previewZoom >= PREVIEW_ZOOM_MAX}
                      aria-label="放大預覽圖"
                    >
                      ＋
                    </button>
                    <button
                      type="button"
                      onClick={compactFlow ? resetPreviewViewport : () => setPreviewZoom(1)}
                      disabled={previewZoom === 1}
                    >
                      {compactFlow ? '完整' : '重置'}
                    </button>
                    {compactFlow && (
                      <div ref={resetMenuRef} className="floor-export-modal__reset-menu">
                        <button
                          ref={resetMenuTriggerRef}
                          type="button"
                          aria-expanded={resetMenuOpen}
                          aria-controls="floor-export-mobile-reset-menu"
                          disabled={isStale || isExporting}
                          onClick={() => setResetMenuOpen(open => !open)}
                        >
                          重設
                        </button>
                        <div
                          id="floor-export-mobile-reset-menu"
                          className="floor-export-modal__reset-panel"
                          role="group"
                          aria-label="位置重設"
                          hidden={!resetMenuOpen}
                        >
                          <button
                            type="button"
                            aria-label={'重設姓名位置，已調整 ' + labelOverrideCount + ' 個'}
                            disabled={!resetMenuOpen || labelOverrideCount === 0 || isStale || isExporting}
                            onClick={handleResetLabelOverrides}
                          >
                            重設姓名
                          </button>
                          <button
                            type="button"
                            aria-label={'重設桌子位置，已調整 ' + tableOverrideCount + ' 張'}
                            disabled={!resetMenuOpen || tableOverrideCount === 0 || isStale || isExporting}
                            onClick={handleResetTableOverrides}
                          >
                            重設桌子
                          </button>
                          <button
                            type="button"
                            aria-label={'重設物件位置，已調整 ' + venueOverrideCount + ' 個'}
                            disabled={!resetMenuOpen || venueOverrideCount === 0 || isStale || isExporting}
                            onClick={handleResetVenueOverrides}
                          >
                            重設物件
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  {compactFlow && (
                    <span key={resetAnnouncement.id} className="visually-hidden" role="status" aria-live="polite">
                      {resetAnnouncement.message}
                    </span>
                  )}
                </div>
                <div
                  ref={previewViewportRef}
                  className={`floor-export-modal__preview-scroll${gestureStatus === 'panning' ? ' is-panning' : ''}${gestureStatus === 'dragging' ? ' is-dragging-object' : ''}`}
                  aria-label={compactFlow ? '桌次圖預覽，可直接選取與拖移姓名、桌子和物件、單指平移、雙指縮放' : '可水平捲動的桌次圖預覽'}
                  aria-describedby={compactFlow ? 'floor-export-mobile-preview-help' : undefined}
                  {...previewGestureBind}
                >
                  <div className="floor-export-modal__preview-canvas" style={previewCanvasStyle}>
                    <div
                      ref={previewPaperRef}
                      className={buildPreviewPaperClassName(
                        activeDrag,
                        tableDragEnabled,
                        compactFlow && Boolean(selectedPreviewTarget)
                      )}
                      style={previewPaperStyle}
                      onPointerDown={handlePreviewPointerDown}
                      onPointerMove={handlePreviewPointerMove}
                      onPointerUp={handlePreviewPointerEnd}
                      onPointerCancel={handlePreviewPointerEnd}
                      dangerouslySetInnerHTML={{ __html: preview.artifact.svg }}
                    />
                  </div>
                  {compactFlow && boundaryFeedback && (
                    <p className="floor-export-modal__gesture-status" role="status" aria-live="polite">
                      {boundaryFeedback}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="floor-export-modal__empty">
                <strong>尚未產生預覽</strong>
                <span>設定預覽選項後按「產生預覽」，這裡才會顯示實際輸出。</span>
              </div>
            )}
          </section>
        </div>

        <footer className="floor-export-modal__footer">
          {isWeddingEvent(eventType) && usesDefaultCoupleNames(coupleNames) && !(compactFlow && mobileStep === 'settings') && (
            <p className="floor-export-modal__feedback floor-export-modal__feedback--notice" role="note">
              新人名稱仍是預設的「{formatCoupleNames(coupleNames)}」，輸出內容會照此顯示。可到總覽的「新人設定」修改，或直接繼續匯出。
            </p>
          )}
          {(isExporting || exportError || exportFeedback) && (
            <p
              className={`floor-export-modal__feedback${exportError ? ' floor-export-modal__feedback--error' : ''}`}
              role={exportError ? 'alert' : 'status'}
              aria-live={exportError ? 'assertive' : 'polite'}
            >
              {isExporting ? actionState.label : exportError || exportFeedback}
            </p>
          )}

          {compactFlow && mobileStep === 'settings' ? (
            <>
              <button className="btn btn-secondary" type="button" onClick={handleRequestClose} disabled={exportLocked}>
                關閉
              </button>
              <button className="btn btn-primary" type="button" onClick={handleSettingsContinue} data-tour="floor-preview-generate">
                {!preview ? '產生預覽' : isStale ? '更新預覽' : '前往預覽'}
              </button>
            </>
          ) : compactFlow ? (
            <>
              <button className="btn btn-secondary" type="button" onClick={handleReturnToAdjust} disabled={exportLocked}>
                返回設定
              </button>
              <button
                className="btn btn-primary"
                type="button"
                onClick={handleExport}
                disabled={actionState.disabled}
                data-tour="floor-preview-download"
              >
                {actionState.label}
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-secondary" type="button" onClick={hasWarnings ? handleReturnToAdjust : handleRequestClose} disabled={exportLocked}>
                {hasWarnings ? '返回調整' : '取消'}
              </button>
              <button
                className="btn btn-primary"
                type="button"
                onClick={handleExport}
                disabled={actionState.disabled}
                data-tour="floor-preview-download"
              >
                {actionState.label}
              </button>
            </>
          )}
        </footer>
        {compactFlow && <div data-onboarding-coach-host />}
      </div>
    </div>
  );
});

export default FloorDesignExportModal;

function findSeatLabel(layoutModel, guestId) {
  if (!guestId) return null;

  return (layoutModel?.tables ?? [])
    .flatMap(table => table.seatLabels ?? [])
    .find(label => label.guestId === guestId) ?? null;
}

function findVenueElementBox(layoutModel, venueId) {
  if (!venueId) return null;

  const element = (layoutModel?.venueElements ?? []).find(el => el.id === venueId);
  return element?.printBox ?? null;
}

function findTableBox(layoutModel, tableId) {
  if (!tableId) return null;

  const table = (layoutModel?.tables ?? []).find(item => item.id === tableId);
  const position = table?.printPosition;
  if (!position) return null;

  const radius = Number.isFinite(position.seatOrbitRadius)
    ? position.seatOrbitRadius
    : position.radius;
  const diameter = radius * 2;

  return {
    x: position.centerX - radius,
    y: position.centerY - radius,
    width: diameter,
    height: diameter,
  };
}

function buildPreviewPaperClassName(activeDrag, tableDragEnabled, hasTouchSelection = false) {
  return [
    'floor-export-modal__paper',
    tableDragEnabled ? 'floor-export-modal__paper--table-draggable' : '',
    hasTouchSelection ? 'has-touch-selection' : '',
    activeDrag ? 'is-dragging-preview' : '',
    activeDrag ? `is-dragging-${activeDrag.type}` : '',
  ].filter(Boolean).join(' ');
}

function buildSelectionStyle(target, page) {
  const pageWidth = Number(page?.width ?? 210);
  const pageHeight = Number(page?.height ?? 297);
  const box = target?.box;
  if (!box || pageWidth <= 0 || pageHeight <= 0) return {};

  return {
    '--floor-preview-selection-x': `${box.x / pageWidth * 100}%`,
    '--floor-preview-selection-y': `${box.y / pageHeight * 100}%`,
    '--floor-preview-selection-width': `${box.width / pageWidth * 100}%`,
    '--floor-preview-selection-height': `${box.height / pageHeight * 100}%`,
  };
}

function getSvgPointFromEvent(event, container) {
  const svg = container?.querySelector('svg');
  if (!svg) return null;

  const rect = svg.getBoundingClientRect();
  const viewBox = svg.viewBox?.baseVal;
  if (!rect.width || !rect.height || !viewBox?.width || !viewBox?.height) return null;

  return {
    x: roundPreviewPoint(viewBox.x + (event.clientX - rect.left) * (viewBox.width / rect.width)),
    y: roundPreviewPoint(viewBox.y + (event.clientY - rect.top) * (viewBox.height / rect.height)),
  };
}

function clampOverridePoint(point, sourceBox, frame) {
  const safeFrame = frame ?? { x: 0, y: 0, width: 210, height: 297 };
  const width = Number.isFinite(sourceBox?.width) ? sourceBox.width : 0;
  const height = Number.isFinite(sourceBox?.height) ? sourceBox.height : 0;

  return {
    x: roundPreviewPoint(clamp(
      point.x,
      safeFrame.x,
      safeFrame.x + safeFrame.width - width
    )),
    y: roundPreviewPoint(clamp(
      point.y,
      safeFrame.y,
      safeFrame.y + safeFrame.height - height
    )),
  };
}

function clamp(value, min, max) {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

function clampPreviewZoom(value, minimum = PREVIEW_ZOOM_MIN) {
  return Math.min(PREVIEW_ZOOM_MAX, Math.max(minimum, value));
}

function roundPreviewPoint(value) {
  return Math.round(Number(value ?? 0) * 1000) / 1000;
}

function formatLayoutMode(layoutMode) {
  if (layoutMode === LAYOUT_MODE_ALIGNED_GRID) return '依據設定調整';
  return '保留原有桌距';
}

function formatMm(value) {
  return Number.isFinite(value) ? `${Math.round(value * 10) / 10} mm` : '-';
}

function useShortCoarseLandscape() {
  const [matches, setMatches] = useState(() => (
    typeof window !== 'undefined'
      ? window.matchMedia(SHORT_COARSE_LANDSCAPE_QUERY).matches
      : false
  ));

  useEffect(() => {
    const media = window.matchMedia(SHORT_COARSE_LANDSCAPE_QUERY);
    const handleChange = event => setMatches(event.matches);

    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', handleChange);
      return () => media.removeEventListener('change', handleChange);
    }

    media.addListener(handleChange);
    return () => media.removeListener(handleChange);
  }, []);

  return matches;
}
