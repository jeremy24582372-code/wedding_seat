/** Reading guest lists from files and links, and saying in Chinese why one cannot be read. */

export const SHARE_URL_GUIDANCE = '這是 Google 試算表的一般分享網址，網頁無法直接讀取。請改用以下任一方式：'
  + '（1）在試算表選「檔案 → 下載」存成 Excel 或 CSV，再按「選擇檔案匯入」；'
  + '（2）直接框選儲存格複製，貼到右側表格；'
  + '（3）在試算表選「檔案 → 共用 → 發布到網路」、格式選 CSV，把產生的網址貼到「公開 Google Sheets URL」。';

export const NOT_A_LIST_MESSAGE = '此網址回傳的是網頁，不是名單資料。請確認網址是否正確、'
  + '是否已發布或部署，以及存取權限是否開放給「任何人」。';

/** Guidance for a link that opens a spreadsheet in the browser instead of returning its data. */
export function describeSheetUrlProblem(url) {
  let parsed;
  try {
    parsed = new URL(String(url ?? '').trim());
  } catch {
    return '';
  }
  if (parsed.hostname !== 'docs.google.com' || !parsed.pathname.startsWith('/spreadsheets/')) return '';
  const returnsData = /\/(pub|export)$/.test(parsed.pathname) || parsed.pathname.includes('/gviz/');
  return returnsData ? '' : SHARE_URL_GUIDANCE;
}

export function looksLikeWebPage(text) {
  return /^\s*<(!doctype|html|head|body|meta)\b/i.test(String(text ?? ''));
}

/** `fetch` rejects with a TypeError for network failures and blocked cross-origin reads. */
export function toFetchErrorMessage(error) {
  if (error instanceof TypeError) {
    return '無法讀取此網址。可能是網路中斷，或該網址不允許網頁直接讀取；可改用下載檔案或複製貼上。';
  }
  return error?.message || '讀取失敗，請改用下載檔案或複製貼上。';
}

/** UTF-8 or UTF-16 when the bytes say so, otherwise Big5 (Excel's CSV default in Taiwan). */
export function decodeDelimitedBytes(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('big5').decode(bytes);
  }
}

/** Every sheet of a workbook as CSV text, so the user can pick one. */
export function readWorkbookSheets(XLSX, data) {
  const workbook = XLSX.read(data, { type: 'array' });
  return workbook.SheetNames.map(name => ({
    name,
    text: XLSX.utils.sheet_to_csv(workbook.Sheets[name], { blankrows: false }),
  }));
}
