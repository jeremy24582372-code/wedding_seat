const ORDER_KEY_PREFIX = 'donate-order:';
const ORDER_SCHEMA_VERSION = 1;

export function getMissingDonateOrderEnv(env = {}) {
  return env.DONATE_ORDERS?.get && env.DONATE_ORDERS?.put ? [] : ['DONATE_ORDERS'];
}

export async function createDonateOrder(env, checkout) {
  const store = requireDonateOrderStore(env);
  const now = new Date().toISOString();
  const record = normalizeDonateOrderRecord({
    merchantTradeNo: checkout.fields.MerchantTradeNo,
    amount: Number(checkout.fields.TotalAmount),
    mode: checkout.mode,
    paymentMethod: checkout.fields.ChoosePayment,
    status: 'created',
    createdAt: now,
    updatedAt: now,
  });
  await store.put(buildOrderKey(record.merchantTradeNo), JSON.stringify(record));
  return record;
}

export async function readDonateOrder(env, merchantTradeNo) {
  const store = requireDonateOrderStore(env);
  const raw = await store.get(buildOrderKey(merchantTradeNo));
  return raw ? normalizeDonateOrderRecord(JSON.parse(raw)) : null;
}

export async function updateDonateOrderFromNotification(env, fields) {
  const store = requireDonateOrderStore(env);
  const merchantTradeNo = String(fields.MerchantTradeNo ?? '').trim();
  if (!merchantTradeNo) throw new Error('Donate notification is missing MerchantTradeNo.');

  const existing = await readDonateOrder(env, merchantTradeNo);
  const now = new Date().toISOString();
  const paid = String(fields.RtnCode ?? '') === '1';
  const record = normalizeDonateOrderRecord({
    ...(existing ?? {}),
    merchantTradeNo,
    amount: Number(fields.TradeAmt ?? existing?.amount ?? 0),
    status: paid ? 'paid' : 'failed',
    mode: existing?.mode ?? 'unknown',
    paymentMethod: fields.PaymentType ?? existing?.paymentMethod ?? '',
    ecpayTradeNo: fields.TradeNo ?? existing?.ecpayTradeNo ?? null,
    paidAt: paid ? (fields.PaymentDate || now) : existing?.paidAt ?? null,
    errorMessage: paid ? null : String(fields.RtnMsg ?? 'Donate payment failed.'),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  });

  await store.put(buildOrderKey(merchantTradeNo), JSON.stringify(record));
  return record;
}

export function publicDonateOrder(record) {
  if (!record) return null;
  return {
    merchantTradeNo: record.merchantTradeNo,
    amount: record.amount,
    currency: record.currency,
    status: record.status,
    mode: record.mode,
    paymentMethod: record.paymentMethod,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    paidAt: record.paidAt,
    errorMessage: record.errorMessage,
  };
}

function requireDonateOrderStore(env = {}) {
  if (getMissingDonateOrderEnv(env).length > 0) {
    const error = new Error('Donate order storage is not configured.');
    error.status = 503;
    error.code = 'donate_order_storage_not_configured';
    throw error;
  }
  return env.DONATE_ORDERS;
}

function buildOrderKey(merchantTradeNo) {
  const id = String(merchantTradeNo ?? '').trim();
  if (!id) throw new Error('Missing donate order number.');
  return ORDER_KEY_PREFIX + id;
}

function normalizeDonateOrderRecord(value = {}) {
  const merchantTradeNo = String(value.merchantTradeNo ?? '').trim();
  if (!merchantTradeNo) throw new Error('Donate order record is missing MerchantTradeNo.');
  const amount = Number(value.amount);
  return {
    schemaVersion: ORDER_SCHEMA_VERSION,
    merchantTradeNo,
    amount: Number.isInteger(amount) && amount > 0 ? amount : 0,
    currency: 'TWD',
    status: normalizeDonateStatus(value.status),
    mode: String(value.mode ?? 'stage'),
    paymentMethod: String(value.paymentMethod ?? ''),
    ecpayTradeNo: value.ecpayTradeNo ? String(value.ecpayTradeNo) : null,
    createdAt: String(value.createdAt ?? new Date().toISOString()),
    updatedAt: String(value.updatedAt ?? value.createdAt ?? new Date().toISOString()),
    paidAt: value.paidAt ? String(value.paidAt) : null,
    errorMessage: value.errorMessage ? String(value.errorMessage).slice(0, 240) : null,
  };
}

function normalizeDonateStatus(value) {
  return ['created', 'paid', 'failed', 'expired'].includes(value) ? value : 'created';
}
