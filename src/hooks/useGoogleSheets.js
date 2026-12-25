import { useState, useCallback, useRef } from 'react';
import { normalizeSheetGuestRows } from '../utils/googleSheetsRows.js';
import { describeSheetUrlProblem, NOT_A_LIST_MESSAGE, toFetchErrorMessage } from '../utils/importSources.js';

/**
 * Fetches guest data from Google Apps Script Web App.
 *
 * Expected Google Sheets columns (order independent, matched by header name):
 *   姓名 | 關係分類 | 桌次 | 人數
 * 飲食 is optional; a blank or missing value keeps what the activity already has.
 * 關係分類 accepts built-in values and guest-provided custom labels.
 *
 * Expected JSON shape from Apps Script:
 *   [{ name: string, category: string, tableLabel?: string, headcount?: number, diet?: string }, ...]
 */
export function useGoogleSheets() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const requestInFlightRef = useRef(false);

  const fetchGuests = useCallback(async (options = {}) => {
    const url = String(options.url ?? '').trim();

    if (!url) {
      const msg = '尚未設定 Google Apps Script 網址，請在匯入窗格填入網址。';
      setError(msg);
      console.error('[useGoogleSheets]', msg);
      throw new Error(msg);
    }

    const urlProblem = describeSheetUrlProblem(url);
    if (urlProblem) {
      setError(urlProblem);
      throw new Error(urlProblem);
    }

    // React state is a render snapshot; use a ref for same-render double-click guards.
    if (requestInFlightRef.current) return null;

    requestInFlightRef.current = true;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`讀取失敗（HTTP ${res.status}），請確認網址與存取權限。`);
      const data = await res.json().catch(() => { throw new Error(NOT_A_LIST_MESSAGE); });

      if (!Array.isArray(data)) throw new Error('回傳資料格式錯誤，預期為名單陣列。');

      return normalizeSheetGuestRows(data);

    } catch (err) {
      const msg = toFetchErrorMessage(err);
      setError(msg);
      console.error('[useGoogleSheets]', err);
      throw new Error(msg, { cause: err });
    } finally {
      requestInFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  return { fetchGuests, loading, error };
}
