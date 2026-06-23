const ENCRYPTED_SNAPSHOT_FORMAT = 'wedding-seating-encrypted-snapshot';
export const ENCRYPTED_PORTABLE_SNAPSHOT_EXTENSION = '.encrypted';
const ENCRYPTED_SNAPSHOT_VERSION = 1;
const KDF_ITERATIONS = 200000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export function buildEncryptedPortableSnapshotFileName(plainFileName) {
  const value = String(plainFileName ?? '').trim();
  if (!value) return `snapshot${ENCRYPTED_PORTABLE_SNAPSHOT_EXTENSION}`;
  return value.replace(/\.json$/i, '') + ENCRYPTED_PORTABLE_SNAPSHOT_EXTENSION;
}

export function isEncryptedPortableSnapshotFileName(fileName) {
  return String(fileName ?? '').toLowerCase().endsWith(ENCRYPTED_PORTABLE_SNAPSHOT_EXTENSION);
}

export async function encryptPortableSnapshot(snapshot, passphrase) {
  assertWebCryptoAvailable();
  const cleanPassphrase = normalizePassphrase(passphrase);
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveEncryptionKey(cleanPassphrase, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(snapshot));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);

  return {
    format: ENCRYPTED_SNAPSHOT_FORMAT,
    version: ENCRYPTED_SNAPSHOT_VERSION,
    algorithm: 'AES-GCM',
    kdf: 'PBKDF2-SHA-256',
    iterations: KDF_ITERATIONS,
    createdAt: new Date().toISOString(),
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

export async function decryptPortableSnapshot(envelope, passphrase) {
  assertWebCryptoAvailable();
  if (envelope?.format !== ENCRYPTED_SNAPSHOT_FORMAT) {
    throw new Error('這不是加密完整快照檔案。');
  }

  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const iterations = Number.isInteger(envelope.iterations) ? envelope.iterations : KDF_ITERATIONS;
  const key = await deriveEncryptionKey(normalizePassphrase(passphrase), salt, iterations);

  try {
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return JSON.parse(new TextDecoder().decode(plaintext));
  } catch (error) {
    throw new Error('解密失敗，請確認密碼與檔案是否正確。', { cause: error });
  }
}

function assertWebCryptoAvailable() {
  if (!globalThis.crypto?.subtle) {
    throw new Error('此瀏覽器不支援安全加密匯出。');
  }
}

function normalizePassphrase(passphrase) {
  const value = String(passphrase ?? '');
  if (!value) throw new Error('加密密碼不可為空。');
  return value;
}

async function deriveEncryptionKey(passphrase, salt, iterations = KDF_ITERATIONS) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function bytesToBase64(bytes) {
  let binary = '';
  bytes.forEach(byte => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(String(value ?? ''));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}
