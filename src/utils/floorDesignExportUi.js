const EXPORT_ACTION_LABEL = {
  pdf: '開啟列印畫面',
  png: '下載 PNG',
  svg: '下載 SVG',
};

export function resolveFloorExportActionState({
  mode = 'pdf',
  hasPreview = false,
  isStale = false,
  isExporting = false,
  hasWarnings = false,
  hasError = false,
} = {}) {
  const actionLabel = EXPORT_ACTION_LABEL[mode] ?? EXPORT_ACTION_LABEL.pdf;

  if (isExporting) {
    return {
      disabled: true,
      label: mode === 'png' ? '正在產生 PNG…' : '處理中…',
    };
  }
  if (!hasPreview) return { disabled: true, label: '請先產生預覽' };
  if (isStale) return { disabled: true, label: '請重新產生預覽' };

  return {
    disabled: false,
    label: hasError
      ? `重試${actionLabel}`
      : `${hasWarnings ? '仍要' : ''}${actionLabel}`,
  };
}
