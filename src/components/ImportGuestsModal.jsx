import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  PASTE_IMPORT_COLUMNS,
  createBlankDraftGuestRow,
  normalizePastedGuestDraftRows,
  parsePastedGuestRows,
} from '../utils/pastedGuestRows.js';
import {
  PUBLIC_GOOGLE_SHEETS_URL_STORAGE_KEY,
  SHEETS_URL_STORAGE_KEY,
} from '../utils/importUrlStorage.js';
import { buildImportPreview } from '../utils/importPreview.js';
import { sameSeatingContent } from '../utils/backupState.js';
import {
  decodeDelimitedBytes,
  describeSheetUrlProblem,
  looksLikeWebPage,
  NOT_A_LIST_MESSAGE,
  readWorkbookSheets,
  toFetchErrorMessage,
} from '../utils/importSources.js';
import ImportPreview from './ImportPreview.jsx';
import { xlsxModule } from '../utils/lazyModule';
import './ImportGuestsModal.css';
import { useDialogFocusScope } from '../hooks/useDialogFocusScope';

const REQUIRED_FIELD_SUMMARY = '姓名 / 關係分類 / 桌次(可留空白) / 人數 / 飲食';
const MIN_GRID_ROWS = 50;
const BLANK_ROWS_TO_APPEND = 10;
const REMOVE_ROWS_COUNT = 10;
const SAMPLE_DRAFT_ROWS = [
  { name: '王小明', category: '新郎親友', tableLabel: '', headcount: '1' },
  { name: '陳美華', category: '新娘親友', tableLabel: '3桌', headcount: '2' },
  { name: '林家代表', category: '共同朋友', tableLabel: '', headcount: '4' },
];

function getInitialSheetsUrl() {
  try {
    return localStorage.getItem(SHEETS_URL_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function persistSheetsUrl(url) {
  try {
    if (url) {
      localStorage.setItem(SHEETS_URL_STORAGE_KEY, url);
    } else {
      localStorage.removeItem(SHEETS_URL_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}
function getInitialPublicGoogleSheetsUrl() {
  try {
    return localStorage.getItem(PUBLIC_GOOGLE_SHEETS_URL_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function persistPublicGoogleSheetsUrl(url) {
  try {
    if (url) {
      localStorage.setItem(PUBLIC_GOOGLE_SHEETS_URL_STORAGE_KEY, url);
    } else {
      localStorage.removeItem(PUBLIC_GOOGLE_SHEETS_URL_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}
function validateSheetsUrl(url) {
  const value = String(url ?? '').trim();
  if (!value) return '請填入 Google Apps Script Web App URL。';

  try {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return '網址必須以 http:// 或 https:// 開頭。';
    }
    return '';
  } catch {
    return '網址格式不正確，請貼上完整的 Google Apps Script Web App URL。';
  }
}
function validatePublicGoogleSheetsUrl(url) {
  const message = validateSheetsUrl(url);
  if (!message) return '';
  if (message === '請填入 Google Apps Script Web App URL。') {
    return '請填入公開 Google Sheets URL。';
  }
  return message.replace('Google Apps Script Web App URL', '公開 Google Sheets URL');
}

function createBlankDraftRows(count) {
  return Array.from({ length: count }, () => createBlankDraftGuestRow());
}

function hasDraftRowContent(row) {
  return PASTE_IMPORT_COLUMNS.some(column => String(row?.[column.key] ?? '').trim());
}

function getFilledDraftRows(draftRows) {
  return (draftRows ?? []).filter(hasDraftRowContent);
}

function toGridDraftRow(row) {
  return {
    name: String(row?.name ?? ''),
    category: String(row?.category ?? ''),
    tableLabel: String(row?.tableLabel ?? ''),
    headcount: String(row?.headcount ?? ''),
    diet: String(row?.diet ?? ''),
  };
}

function ensureMinimumDraftRows(rows, minimumRows = MIN_GRID_ROWS) {
  const nextRows = (rows ?? []).map(toGridDraftRow);
  while (nextRows.length < minimumRows) {
    nextRows.push(createBlankDraftGuestRow());
  }
  return nextRows;
}

function overlayDraftRows(baseRows, incomingRows, startRowIndex) {
  const safeStartIndex = Math.max(0, startRowIndex);
  const nextRows = ensureMinimumDraftRows(baseRows, safeStartIndex + incomingRows.length);

  incomingRows.forEach((row, index) => {
    nextRows[safeStartIndex + index] = toGridDraftRow(row);
  });

  return ensureMinimumDraftRows(
    nextRows,
    Math.max(MIN_GRID_ROWS, safeStartIndex + incomingRows.length + BLANK_ROWS_TO_APPEND)
  );
}

function shouldHandleStructuredPaste(text) {
  const value = String(text ?? '');
  return value.includes('\t') || value.includes('\n') || value.includes('\r') || value.includes(',');
}

function summarizeDraftRows(draftRows, normalizedRows) {
  const filledRows = getFilledDraftRows(draftRows);
  const blankNameRows = filledRows.filter(row => !String(row.name ?? '').trim()).length;
  const headcountWarningRows = normalizedRows.filter(row =>
    row._sourceHeadcountStatus && row._sourceHeadcountStatus !== 'ok'
  ).length;

  return {
    totalRows: draftRows.length,
    filledRows: filledRows.length,
    validRows: normalizedRows.length,
    blankNameRows,
    headcountWarningRows,
  };
}

export default function ImportGuestsModal({
  state,
  importLoading = false,
  onImportPaste,
  onFetchSheets,
  onClose,
}) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef(null);
  const closeButtonRef = useRef(null);
  const fileInputRef = useRef(null);
  const activeRowIndexRef = useRef(0);
  const [draftRows, setDraftRows] = useState(() => createBlankDraftRows(MIN_GRID_ROWS));
  const [pasteHasHeader, setPasteHasHeader] = useState(false);
  const [sheetUrl, setSheetUrl] = useState(getInitialSheetsUrl);
  const [csvUrl, setCsvUrl] = useState(getInitialPublicGoogleSheetsUrl);
  const [error, setError] = useState('');
  const [sheetsMessage, setSheetsMessage] = useState('');
  const [fileMessage, setFileMessage] = useState('');
  const [draftSource, setDraftSource] = useState(null);
  const [externalImportBusy, setExternalImportBusy] = useState(false);
  // Set when the Excel reader could not be downloaded, so the same file can be retried.
  const [unreadFile, setUnreadFile] = useState(null);
  useEffect(() => { xlsxModule.preload(); }, []);
  const [selectedRows, setSelectedRows] = useState(() => new Set());
  const [workbook, setWorkbook] = useState(null);
  // The list awaiting confirmation. Its preview is derived from the current state,
  // so it is recomputed whenever the state changes.
  const [pending, setPending] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const latestStateRef = useRef(state);

  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  const preview = useMemo(
    () => (pending ? buildImportPreview(state, pending.rows, pending.options) : null),
    [pending, state]
  );
  const recalculated = Boolean(pending) && !sameSeatingContent(pending.baseState, state);

  useDialogFocusScope({ containerRef: panelRef, initialFocusRef: closeButtonRef, onClose });

  const openPreview = (rows, options) => {
    setPending({ rows, options, baseState: state });
  };

  const deferredDraftRows = useDeferredValue(draftRows);
  const normalizedRows = useMemo(
    () => normalizePastedGuestDraftRows(deferredDraftRows),
    [deferredDraftRows]
  );
  const stats = useMemo(
    () => summarizeDraftRows(deferredDraftRows, normalizedRows),
    [deferredDraftRows, normalizedRows]
  );

  const updateDraftCell = (rowIndex, field, value) => {
    setDraftRows(rows => rows.map((row, index) => (
      index === rowIndex ? { ...row, [field]: value } : row
    )));
    setError('');
  };

  const appendBlankRows = () => {
    setDraftRows(rows => [...rows, ...createBlankDraftRows(BLANK_ROWS_TO_APPEND)]);
    setError('');
  };

  const removeBlankRows = () => {
    setDraftRows(rows => {
      if (rows.length <= MIN_GRID_ROWS) return rows;
      // Remove trailing blank rows up to REMOVE_ROWS_COUNT, but keep at least MIN_GRID_ROWS
      let removeCount = 0;
      for (let i = rows.length - 1; i >= MIN_GRID_ROWS && removeCount < REMOVE_ROWS_COUNT; i--) {
        if (!hasDraftRowContent(rows[i])) {
          removeCount++;
        } else {
          break;
        }
      }
      if (removeCount === 0) return rows;
      const nextRows = rows.slice(0, rows.length - removeCount);
      // Clear selected rows that are beyond the new length
      setSelectedRows(prev => {
        const next = new Set(prev);
        for (const idx of prev) {
          if (idx >= nextRows.length) next.delete(idx);
        }
        return next.size !== prev.size ? next : prev;
      });
      return nextRows;
    });
    setError('');
  };

  const applySampleRows = () => {
    setDraftRows(rows => ensureMinimumDraftRows([
      ...SAMPLE_DRAFT_ROWS,
      ...rows.slice(SAMPLE_DRAFT_ROWS.length),
    ]));
    setPasteHasHeader(false);
    setDraftSource({ sourceType: 'sample', sourceName: '範例資料', sourceRowCount: SAMPLE_DRAFT_ROWS.length });
    setSelectedRows(new Set());
    setError('');
  };

  const toggleRowSelection = useCallback((rowIndex) => {
    setSelectedRows(prev => {
      const next = new Set(prev);
      if (next.has(rowIndex)) {
        next.delete(rowIndex);
      } else {
        next.add(rowIndex);
      }
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    setSelectedRows(prev => {
      if (prev.size === draftRows.length) {
        return new Set();
      }
      return new Set(draftRows.map((_, i) => i));
    });
  }, [draftRows]);

  const deleteSelectedRows = useCallback(() => {
    if (selectedRows.size === 0) return;
    setDraftRows(rows => {
      const nextRows = rows.filter((_, i) => !selectedRows.has(i));
      setSelectedRows(new Set());
      return ensureMinimumDraftRows(nextRows, MIN_GRID_ROWS);
    });
    setError('');
  }, [selectedRows]);

  const handleSpreadsheetPaste = (event) => {
    const pasted = event.clipboardData.getData('text');
    if (!pasted || !shouldHandleStructuredPaste(pasted)) return;

    event.preventDefault();
    const parsed = parsePastedGuestRows(pasted);
    if (parsed.draftRows.length === 0) {
      setError('貼上的內容沒有可辨識的資料列。');
      return;
    }

    setDraftRows(rows => overlayDraftRows(rows, parsed.draftRows, activeRowIndexRef.current));
    setPasteHasHeader(parsed.hasHeader);
    setDraftSource({ sourceType: 'manual-paste', sourceName: '手動貼上', sourceRowCount: parsed.draftRows.length });
    setError('');
  };

  const handleSaveSheetsUrl = () => {
    const url = sheetUrl.trim();
    const urlError = validateSheetsUrl(url);
    if (urlError) {
      setSheetsMessage(urlError);
      return false;
    }

    const saved = persistSheetsUrl(url);
    setSheetsMessage(saved ? '已儲存此網址。' : '此瀏覽器無法儲存網址，但本次仍可用此網址匯入。');
    return true;
  };

  const loadRowsFromText = (text, sourceType, sourceName) => {
    if (looksLikeWebPage(text)) {
      setFileMessage(NOT_A_LIST_MESSAGE);
      return false;
    }
    const parsed = parsePastedGuestRows(text);
    if (parsed.draftRows.length === 0) {
      setFileMessage('找不到可辨識的資料列。');
      return false;
    }

    const rowsToPreview = normalizePastedGuestDraftRows(parsed.draftRows);
    if (rowsToPreview.length === 0) {
      setFileMessage('找不到可匯入的姓名；請確認「姓名」欄有資料。');
      return false;
    }

    setDraftRows(ensureMinimumDraftRows(parsed.draftRows, Math.max(MIN_GRID_ROWS, parsed.draftRows.length + BLANK_ROWS_TO_APPEND)));
    setSelectedRows(new Set());
    setPasteHasHeader(parsed.hasHeader);
    setDraftSource({ sourceType, sourceName, sourceRowCount: parsed.draftRows.length });
    setFileMessage('已載入 ' + rowsToPreview.length + ' 筆可匯入資料，請在右側表格檢查後再匯入。');
    return true;
  };

  const handleSpreadsheetFileChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) readFile(file);
  };

  const readFile = async (file) => {
    setUnreadFile(null);
    setError('');
    setFileMessage('');
    setWorkbook(null);
    setExternalImportBusy(true);
    try {
      const sheets = await readSpreadsheetFile(file);
      if (sheets.length === 0) throw new Error('檔案中沒有工作表。');
      // Prefer the first sheet that has a name column, such as past a cover sheet.
      const selected = sheets.find(sheet => parsePastedGuestRows(sheet.text).hasHeader) ?? sheets[0];
      if (sheets.length > 1) setWorkbook({ fileName: file.name, sheets, selected: selected.name });
      loadRowsFromText(selected.text, 'spreadsheet-file', file.name);
    } catch (error) {
      console.error('[ImportGuestsModal] Spreadsheet file import failed:', error);
      if (error.loadFailed) setUnreadFile(file);
      if (!error.loadFailed) {
        setFileMessage('檔案讀取失敗，請確認是 Excel 或 CSV 檔，或改用複製貼上。');
      } else if (xlsxModule.stillFailing()) {
        setFileMessage('Excel 讀取元件仍無法載入，請重新整理頁面後再選一次檔案；CSV 檔與複製貼上不受影響。');
      } else {
        setFileMessage('Excel 讀取元件載入失敗，請檢查網路後按「重試」；CSV 檔與複製貼上不受影響。');
      }
    } finally {
      setExternalImportBusy(false);
    }
  };

  const handleSheetSelect = (event) => {
    const sheet = workbook.sheets.find(item => item.name === event.target.value);
    if (!sheet) return;
    setWorkbook(current => ({ ...current, selected: sheet.name }));
    setError('');
    if (!loadRowsFromText(sheet.text, 'spreadsheet-file', `${workbook.fileName}（${sheet.name}）`)) {
      // Never leave another sheet's rows on screen under this sheet's name.
      setDraftRows(createBlankDraftRows(MIN_GRID_ROWS));
      setDraftSource(null);
    }
  };

  const handleSavePublicGoogleSheetsUrl = () => {
    const url = csvUrl.trim();
    const urlError = validatePublicGoogleSheetsUrl(url);
    if (urlError) {
      setFileMessage(urlError);
      return false;
    }

    const saved = persistPublicGoogleSheetsUrl(url);
    setFileMessage(saved ? '已儲存此網址。' : '此瀏覽器無法儲存網址，但本次仍可用此網址匯入。');
    return true;
  };

  const handleCsvUrlImport = async () => {
    const url = csvUrl.trim();
    const urlError = validatePublicGoogleSheetsUrl(url);
    if (urlError) {
      setFileMessage(urlError);
      return;
    }

    const urlProblem = describeSheetUrlProblem(url);
    if (urlProblem) {
      setFileMessage(urlProblem);
      return;
    }

    setError('');
    setFileMessage('');
    setWorkbook(null);
    persistPublicGoogleSheetsUrl(url);
    setExternalImportBusy(true);
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error('公開 Google Sheets 讀取失敗（HTTP ' + response.status + '）。');
      loadRowsFromText(await response.text(), 'public-csv-url', url);
    } catch (error) {
      console.error('[ImportGuestsModal] Public Google Sheets URL import failed:', error);
      setFileMessage(toFetchErrorMessage(error));
    } finally {
      setExternalImportBusy(false);
    }
  };

  const handleSheetsImport = async () => {
    setError('');
    const url = sheetUrl.trim();
    const urlError = validateSheetsUrl(url);
    if (urlError) {
      setSheetsMessage(urlError);
      return;
    }

    persistSheetsUrl(url);
    setSheetsMessage('');
    try {
      const rows = await onFetchSheets({ url });
      if (!rows) return;
      if (rows.length === 0) {
        setSheetsMessage('來源試算表沒有可匯入的賓客。');
        return;
      }
      openPreview(rows, { sourceType: 'google-sheets', sourceName: 'Apps Script 名單', sourceRowCount: rows.length });
    } catch (error) {
      setSheetsMessage(error.message);
    }
  };

  const handlePasteImport = () => {
    const filledDraftRows = getFilledDraftRows(draftRows);
    const rowsToImport = normalizePastedGuestDraftRows(filledDraftRows);

    if (filledDraftRows.length === 0) {
      setError('請先在表格貼上資料，或手動填寫至少一列。');
      return;
    }

    if (rowsToImport.length === 0) {
      setError('找不到可匯入的姓名；請確認「姓名」欄有資料。');
      return;
    }

    setError('');
    const source = draftSource ?? { sourceType: 'manual-paste', sourceName: '手動表格', sourceRowCount: filledDraftRows.length };
    openPreview(rowsToImport, {
      sourceRowCount: source.sourceRowCount ?? filledDraftRows.length,
      sourceType: source.sourceType ?? 'manual-paste',
      sourceName: source.sourceName,
    });
  };

  const handleConfirmImport = async () => {
    const previewedState = state;
    setConfirming(true);
    try {
      const success = await onImportPaste(pending.rows, {
        ...pending.options,
        isStale: () => !sameSeatingContent(previewedState, latestStateRef.current),
      });
      if (success) onClose();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="import-guests-modal" role="presentation" data-mobile-modal="true">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,.tsv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={handleSpreadsheetFileChange}
        hidden
      />
      <div
        ref={panelRef}
        className="import-guests-modal__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
      >
        <header className="import-guests-modal__header">
          <div>
            <p className="import-guests-modal__kicker">匯入賓客</p>
            <h2 id={titleId}>貼上、檢查，再匯入。</h2>
            <p id={descId}>支援從 Excel 或 Google Sheets 複製整段表格，直接貼到表格列中後檢查匯入。</p>
          </div>
          <button
            ref={closeButtonRef}
            className="btn btn-ghost"
            type="button"
            onClick={onClose}
            aria-label="關閉匯入賓客窗格"
          >
            關閉
          </button>
        </header>

        {preview ? (
          <div className="import-guests-modal__preview">
            <ImportPreview
              preview={preview}
              sourceName={pending.options.sourceName}
              sourceRows={pending.options.sourceRowCount}
              recalculated={recalculated}
            />
          </div>
        ) : (
        <div className="import-guests-modal__body">
          <section className="import-guests-modal__requirements" aria-label="匯入欄位需求">
            <div className="import-guests-modal__section-head">
              <h3>需要的資料欄位</h3>
            </div>
            <p className="import-guests-modal__field-summary">{REQUIRED_FIELD_SUMMARY}</p>

            <dl className="import-guests-modal__field-list">
              {PASTE_IMPORT_COLUMNS.map(column => (
                <div key={column.key} className={column.required ? 'is-required' : undefined}>
                  <dt>
                    {column.label}
                    {column.required ? <span>必填</span> : <span>可空白</span>}
                  </dt>
                  <dd>{column.description}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="import-guests-modal__sheets" aria-label="Google Sheets 與檔案匯入">
            <div className="import-guests-modal__section-head">
              <h3>Google Sheets 匯入</h3>
              <span>可有標題列</span>
            </div>
            <label className="import-guests-modal__url-field" htmlFor="manual-import-sheets-url">
              <span>Apps Script Web App URL</span>
              <input
                id="manual-import-sheets-url"
                type="url"
                value={sheetUrl}
                onChange={event => {
                  setSheetUrl(event.target.value);
                  setSheetsMessage('');
                }}
                placeholder="https://script.google.com/macros/s/.../exec"
                autoComplete="off"
              />
            </label>
            <p>貼上部署後的 Apps Script Web App URL；一般 Google Sheet 分享網址通常不能直接讀取。</p>
            {sheetsMessage ? <p className="import-guests-modal__sheets-message" role="status">{sheetsMessage}</p> : null}
            <div className="import-guests-modal__sheets-actions">
              <button className="btn btn-secondary" type="button" onClick={handleSaveSheetsUrl}>
                儲存網址
              </button>
              <button className="btn btn-secondary" type="button" onClick={handleSheetsImport} disabled={importLoading || externalImportBusy}>
                {importLoading ? '讀取中…' : '從此網址匯入'}
              </button>
            </div>

            <div className="import-guests-modal__external-import" aria-label="Excel 與公開 Google Sheets 匯入">
              <div className="import-guests-modal__section-head">
                <h3>Excel / CSV</h3>
              </div>
              <button className="btn btn-secondary" type="button" onClick={() => fileInputRef.current?.click()} disabled={importLoading || externalImportBusy}>
                {externalImportBusy ? '讀取中…' : '選擇檔案匯入'}
              </button>
              {workbook ? (
                <label className="import-guests-modal__url-field" htmlFor="manual-import-worksheet">
                  <span>工作表（此檔案有 {workbook.sheets.length} 個）</span>
                  <select id="manual-import-worksheet" value={workbook.selected} onChange={handleSheetSelect}>
                    {workbook.sheets.map(sheet => (
                      <option key={sheet.name} value={sheet.name}>{sheet.name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="import-guests-modal__url-field" htmlFor="manual-import-public-google-sheets-url">
                <span>公開 Google Sheets URL</span>
                <input
                  id="manual-import-public-google-sheets-url"
                  type="url"
                  value={csvUrl}
                  onChange={event => {
                    setCsvUrl(event.target.value);
                    setFileMessage('');
                  }}
                  placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"
                  autoComplete="off"
                />
              </label>
              <div className="import-guests-modal__sheets-actions">
                <button className="btn btn-secondary" type="button" onClick={handleSavePublicGoogleSheetsUrl}>
                  儲存網址
                </button>
                <button className="btn btn-secondary" type="button" onClick={handleCsvUrlImport} disabled={importLoading || externalImportBusy}>
                  從此網址匯入
                </button>
              </div>
              {fileMessage ? <p className="import-guests-modal__sheets-message" role="status">{fileMessage}</p> : null}
              {unreadFile ? (
                <button className="btn btn-secondary" type="button" onClick={() => readFile(unreadFile)} disabled={externalImportBusy}>
                  重試讀取 {unreadFile.name}
                </button>
              ) : null}
              {unreadFile && xlsxModule.stillFailing() ? (
                <button className="btn btn-primary" type="button" onClick={() => window.location.reload()}>
                  重新整理頁面
                </button>
              ) : null}
            </div>
          </section>

          <section className="import-guests-modal__paste" aria-label="手動貼上匯入資料">
            <div className="import-guests-modal__section-head">
              <h3>貼上資料</h3>
              <div className="import-guests-modal__paste-summary" aria-live="polite">
                <span>{stats.validRows > 0 ? `可匯入 ${stats.validRows} 筆` : '尚無可匯入資料'}</span>
                <small>
                  {stats.filledRows > 0 ? `已填 ${stats.filledRows} 列` : `可輸入 ${stats.totalRows} 列`}
                  {pasteHasHeader ? '，已套用標題列' : ''}
                </small>
              </div>
            </div>

            <div className="import-guests-modal__parse-status" aria-live="polite">
              <span>{stats.validRows > 0 ? `已辨識 ${stats.validRows} 筆可匯入資料` : '尚未辨識到可匯入資料'}</span>
              <small>
                {stats.blankNameRows > 0 ? `有 ${stats.blankNameRows} 列缺少姓名，匯入時會略過。` : '姓名欄完整。'}
                {stats.headcountWarningRows > 0 ? ` ${stats.headcountWarningRows} 筆人數會套用安全值。` : ' 人數欄位目前沒有明顯問題。'}
              </small>
            </div>

            <div className="import-guests-modal__row-toolbar">
              <div className="import-guests-modal__row-toolbar-left">
                <button className="btn btn-sm btn-outline" type="button" onClick={appendBlankRows}>
                  ＋ 新增 10 列
                </button>
                <button className="btn btn-sm btn-outline" type="button" onClick={removeBlankRows} disabled={draftRows.length <= MIN_GRID_ROWS}>
                  － 減少10列
                </button>
                <button className="btn btn-sm btn-outline" type="button" onClick={applySampleRows}>
                  範例資料
                </button>
              </div>
              <div className="import-guests-modal__row-toolbar-right">
                {selectedRows.size > 0 && (
                  <button className="btn btn-sm btn-danger" type="button" onClick={deleteSelectedRows}>
                    刪除選取列（{selectedRows.size}）
                  </button>
                )}
              </div>
            </div>

            <div
              className="import-guests-modal__spreadsheet"
              role="region"
              aria-label="可貼上匯入資料表"
              onPaste={handleSpreadsheetPaste}
            >
              <table aria-label="貼上資料表格">
                <colgroup>
                  <col className="import-guests-modal__checkbox-col" />
                  <col className="import-guests-modal__row-number-col" />
                  {PASTE_IMPORT_COLUMNS.map(column => (
                    <col key={column.key} className={`import-guests-modal__column-${column.key}`} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    <th className="import-guests-modal__checkbox-cell">
                      <label className="import-guests-modal__checkbox-target">
                        <input
                          type="checkbox"
                          checked={draftRows.length > 0 && selectedRows.size === draftRows.length}
                          ref={el => { if (el) el.indeterminate = selectedRows.size > 0 && selectedRows.size < draftRows.length; }}
                          onChange={toggleSelectAll}
                          aria-label="全選 / 取消全選"
                        />
                      </label>
                    </th>
                    <th className="import-guests-modal__row-number" aria-label="列號"></th>
                    {PASTE_IMPORT_COLUMNS.map(column => (
                      <th key={column.key}>{column.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {draftRows.map((row, rowIndex) => {
                    const missingName = hasDraftRowContent(row) && !String(row.name ?? '').trim();
                    const isSelected = selectedRows.has(rowIndex);
                    return (
                      <tr key={rowIndex} className={[
                        missingName ? 'is-warning' : '',
                        isSelected ? 'is-selected' : '',
                      ].filter(Boolean).join(' ') || undefined}>
                        <td className="import-guests-modal__checkbox-cell">
                          <label className="import-guests-modal__checkbox-target">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleRowSelection(rowIndex)}
                              aria-label={`選取第 ${rowIndex + 1} 列`}
                            />
                          </label>
                        </td>
                        <td className="import-guests-modal__row-number">{rowIndex + 1}</td>
                        {PASTE_IMPORT_COLUMNS.map(column => (
                          <td key={column.key}>
                            <input
                              value={row[column.key]}
                              onChange={event => updateDraftCell(rowIndex, column.key, event.target.value)}
                              onFocus={() => {
                                activeRowIndexRef.current = rowIndex;
                              }}
                              inputMode={column.key === 'headcount' ? 'numeric' : undefined}
                              aria-label={`第 ${rowIndex + 1} 列${column.label}`}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {error ? <p className="import-guests-modal__error" role="alert">{error}</p> : null}
          </section>
        </div>
        )}

        <footer className="import-guests-modal__footer">
          <button className="btn btn-secondary" type="button" onClick={onClose}>
            取消
          </button>
          {preview ? (
            <>
              <button className="btn btn-secondary" type="button" onClick={() => setPending(null)} disabled={confirming}>
                返回修改
              </button>
              <button className="btn btn-primary" type="button" onClick={handleConfirmImport} disabled={confirming}>
                確認匯入
              </button>
            </>
          ) : (
            <button className="btn btn-primary" type="button" onClick={handlePasteImport} disabled={importLoading}>
              匯入全部表格資料
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

async function readSpreadsheetFile(file) {
  const extension = String(file.name ?? '').split('.').pop()?.toLowerCase();
  const data = await file.arrayBuffer();
  if (extension === 'csv' || extension === 'tsv' || file.type === 'text/csv') {
    return [{ name: file.name, text: decodeDelimitedBytes(data) }];
  }

  let XLSX;
  try {
    XLSX = await xlsxModule.load();
  } catch (error) {
    throw Object.assign(new Error('Excel reader failed to load', { cause: error }), { loadFailed: true });
  }
  return readWorkbookSheets(XLSX, data);
}
