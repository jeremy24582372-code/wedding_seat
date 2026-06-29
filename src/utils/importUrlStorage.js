export const SHEETS_URL_STORAGE_KEY = 'wedding-seating.googleSheetsUrl';
export const PUBLIC_GOOGLE_SHEETS_URL_STORAGE_KEY = 'wedding-seating.publicGoogleSheetsUrl';

export const IMPORT_URL_STORAGE_KEYS = [
  SHEETS_URL_STORAGE_KEY,
  PUBLIC_GOOGLE_SHEETS_URL_STORAGE_KEY,
];

export function clearImportUrlStorage(storage = getBrowserStorage()) {
  try {
    if (!storage?.removeItem) return false;
    IMPORT_URL_STORAGE_KEYS.forEach(key => storage.removeItem(key));
    return true;
  } catch {
    return false;
  }
}

function getBrowserStorage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
