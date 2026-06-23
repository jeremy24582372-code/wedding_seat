const CHECKOUT_ENDPOINTS = {
  stage: 'https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5',
  production: 'https://payment.ecpay.com.tw/Cashier/AioCheckOut/V5',
};

const ALLOWED_PAYMENT_METHODS = new Set(['Credit', 'ApplePay']);
const DEFAULT_MIN_AMOUNT = 10;
const DEFAULT_MAX_AMOUNT = 10000;

export function jsonResponse(body, init = {}) {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=UTF-8');
  return new Response(JSON.stringify(body), {
    ...init,
    headers,
  });
}

export function getMissingDonateEnv(env = {}) {
  return ['ECPAY_MERCHANT_ID', 'ECPAY_HASH_KEY', 'ECPAY_HASH_IV']
    .filter(key => !String(env[key] ?? '').trim());
}

export function isDonateStageMode(env = {}) {
  const raw = String(env.ECPAY_STAGE ?? 'true').trim().toLowerCase();
  return raw !== 'false' && raw !== '0' && raw !== 'production';
}

export function resolveBaseUrl(env = {}, requestUrl) {
  const configured = String(env.PUBLIC_BASE_URL ?? '').trim();
  const fallbackOrigin = new URL(requestUrl).origin;
  const base = new URL(configured || fallbackOrigin);

  if (!['https:', 'http:'].includes(base.protocol)) {
    throw new Error('PUBLIC_BASE_URL must be an HTTP(S) URL.');
  }

  return base.href.replace(/\/+$/, '');
}

export function resolveCheckoutEndpoint(env = {}) {
  const customUrl = String(env.ECPAY_CHECKOUT_URL ?? '').trim();
  if (customUrl) {
    const url = new URL(customUrl);
    if (url.protocol !== 'https:') {
      throw new Error('ECPAY_CHECKOUT_URL must use HTTPS.');
    }
    return url.href;
  }

  return isDonateStageMode(env) ? CHECKOUT_ENDPOINTS.stage : CHECKOUT_ENDPOINTS.production;
}

export function sanitizeDonateAmount(input, env = {}) {
  const amount = Number(input);
  const minAmount = Number(env.ECPAY_MIN_AMOUNT ?? DEFAULT_MIN_AMOUNT);
  const maxAmount = Number(env.ECPAY_MAX_AMOUNT ?? DEFAULT_MAX_AMOUNT);

  if (!Number.isInteger(amount) || amount < minAmount || amount > maxAmount) {
    throw new Error(`Donate amount must be an integer between ${minAmount} and ${maxAmount}.`);
  }

  return amount;
}

export function sanitizePaymentMethod(input) {
  const paymentMethod = String(input || 'Credit').trim();
  if (!ALLOWED_PAYMENT_METHODS.has(paymentMethod)) {
    throw new Error('Unsupported donate payment method.');
  }
  return paymentMethod;
}

export function resolveOrderResultUrl(input, baseUrl) {
  const fallbackPath = '/?donate=result';
  const raw = String(input || fallbackPath).trim();
  const base = new URL(baseUrl);
  const resultUrl = raw.startsWith('/') ? new URL(raw, base) : new URL(raw);

  if (resultUrl.origin !== base.origin) {
    throw new Error('Donate result URL must stay on the public site origin.');
  }

  return resultUrl.href;
}

export function formatTaipeiTradeDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date).reduce((acc, part) => {
    acc[part.type] = part.value;
    return acc;
  }, {});

  return `${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

export function createMerchantTradeNo(now = new Date(), randomUUID = () => crypto.randomUUID()) {
  const timestamp = now.getTime().toString(36).toUpperCase();
  const suffix = randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
  return `WS${timestamp}${suffix}`.slice(0, 20);
}

export function encodeEcpayString(raw) {
  return encodeURIComponent(raw)
    .replace(/%20/g, '+')
    .replace(/%2d/gi, '-')
    .replace(/%5f/gi, '_')
    .replace(/%2e/gi, '.')
    .replace(/%21/gi, '!')
    .replace(/%2a/gi, '*')
    .replace(/%28/gi, '(')
    .replace(/%29/gi, ')')
    .toLowerCase();
}

function sortEcpayEntries(params) {
  return Object.entries(params)
    .filter(([key, value]) => key !== 'CheckMacValue' && value !== undefined && value !== null)
    .map(([key, value]) => [key, String(value)])
    .sort(([left], [right]) => {
      const a = left.toLowerCase();
      const b = right.toLowerCase();
      if (a < b) return -1;
      if (a > b) return 1;
      return 0;
    });
}

async function sha256Hex(raw) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function buildEcpayCheckMacValue(params, hashKey, hashIV) {
  const query = sortEcpayEntries(params)
    .map(([key, value]) => `${key}=${value}`)
    .join('&');
  const raw = `HashKey=${hashKey}&${query}&HashIV=${hashIV}`;
  const encoded = encodeEcpayString(raw);
  return (await sha256Hex(encoded)).toUpperCase();
}

function constantTimeEqual(left, right) {
  const leftBytes = new TextEncoder().encode(String(left ?? '').toUpperCase());
  const rightBytes = new TextEncoder().encode(String(right ?? '').toUpperCase());
  const maxLength = Math.max(leftBytes.length, rightBytes.length);
  let diff = leftBytes.length ^ rightBytes.length;

  for (let index = 0; index < maxLength; index += 1) {
    diff |= (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0);
  }

  return diff === 0;
}

export async function verifyEcpayCheckMacValue(params, hashKey, hashIV) {
  const expected = await buildEcpayCheckMacValue(params, hashKey, hashIV);
  return constantTimeEqual(params.CheckMacValue, expected);
}

export async function parseFormFields(request) {
  const formData = await request.formData();
  const fields = {};

  for (const [key, value] of formData.entries()) {
    fields[key] = String(value);
  }

  return fields;
}

export async function buildDonateCheckout(payload, env, requestUrl, options = {}) {
  const missingEnv = getMissingDonateEnv(env);
  if (missingEnv.length > 0) {
    const error = new Error(`Missing ECPay server environment: ${missingEnv.join(', ')}`);
    error.status = 503;
    throw error;
  }

  const baseUrl = resolveBaseUrl(env, requestUrl);
  const amount = sanitizeDonateAmount(payload.amount, env);
  const paymentMethod = sanitizePaymentMethod(payload.paymentMethod);
  const orderResultUrl = resolveOrderResultUrl(payload.resultUrl || payload.resultPath, baseUrl);
  const now = options.now || new Date();
  const merchantTradeNo = options.merchantTradeNo || createMerchantTradeNo(now, options.randomUUID);
  const fields = {
    MerchantID: String(env.ECPAY_MERCHANT_ID).trim(),
    MerchantTradeNo: merchantTradeNo,
    MerchantTradeDate: formatTaipeiTradeDate(now),
    PaymentType: 'aio',
    TotalAmount: String(amount),
    TradeDesc: 'Wedding Seat Donate',
    ItemName: 'Wedding Seating Helper Sponsor x 1',
    ReturnURL: `${baseUrl}/api/donate/notify`,
    ChoosePayment: paymentMethod,
    EncryptType: '1',
    OrderResultURL: orderResultUrl,
    NeedExtraPaidInfo: 'N',
    CustomField1: 'wedding-seat-donate-spike',
  };

  fields.CheckMacValue = await buildEcpayCheckMacValue(
    fields,
    String(env.ECPAY_HASH_KEY).trim(),
    String(env.ECPAY_HASH_IV).trim(),
  );

  return {
    mode: isDonateStageMode(env) ? 'stage' : 'production',
    action: resolveCheckoutEndpoint(env),
    method: 'POST',
    fields,
    safety: {
      readsActivityData: false,
      storesOrder: false,
      publicBundleSecrets: false,
    },
  };
}