import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildDonateCheckout,
  buildEcpayCheckMacValue,
  verifyEcpayCheckMacValue,
} from '../functions/api/donate/_ecpay.js';
import { onRequestPost as createDonate } from '../functions/api/donate/create.js';
import { onRequestPost as notifyDonate } from '../functions/api/donate/notify.js';
import { onRequestGet as getDonateStatus } from '../functions/api/donate/status.js';

const projectRoot = process.cwd();

function read(path) {
  return readFileSync(resolve(projectRoot, path), 'utf8');
}

function fail(message) {
  console.error(`Phase 9 Donate spike check failed: ${message}`);
  process.exit(1);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

const officialSampleParams = {
  TradeDesc: '促銷方案',
  PaymentType: 'aio',
  MerchantTradeDate: '2023/03/12 15:30:23',
  MerchantTradeNo: 'ecpay20230312153023',
  MerchantID: '3002607',
  ReturnURL: 'https://www.ecpay.com.tw/receive.php',
  ItemName: 'Apple iphone 15',
  TotalAmount: '30000',
  ChoosePayment: 'ALL',
  EncryptType: '1',
};
const officialSampleMac = await buildEcpayCheckMacValue(
  officialSampleParams,
  'pwFHCqoQZGmho4w6',
  'EkRm7iFT261dpevs',
);
assert(
  officialSampleMac === '6C51C9E6888DE861FD62FB1DD17029FC742634498FD813DC43D4243B5685B840',
  'ECPay CheckMacValue implementation must match the official SHA256 sample.',
);

function createMockKv() {
  const store = new Map();
  return {
    store,
    async get(key) {
      return store.get(key) ?? null;
    },
    async put(key, value) {
      store.set(key, value);
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

const donateOrdersKv = createMockKv();
const env = {
  DONATE_ORDERS: donateOrdersKv,
  ECPAY_MERCHANT_ID: '3002607',
  ECPAY_HASH_KEY: 'pwFHCqoQZGmho4w6',
  ECPAY_HASH_IV: 'EkRm7iFT261dpevs',
  ECPAY_STAGE: 'true',
  PUBLIC_BASE_URL: 'https://wedding-seat.pages.dev',
};
const checkout = await buildDonateCheckout(
  {
    amount: 168,
    paymentMethod: 'Credit',
    resultPath: '/?donate=done',
  },
  env,
  'https://wedding-seat.pages.dev/api/donate/create',
  {
    now: new Date('2026-06-22T10:20:30.000Z'),
    merchantTradeNo: 'WSTEST20260622',
  },
);

assert(checkout.mode === 'stage', 'Donate spike must default to ECPay stage mode.');
assert(
  checkout.action === 'https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5',
  'Donate spike must use the ECPay stage checkout endpoint by default.',
);
assert(checkout.fields.TotalAmount === '168', 'Donate checkout must preserve the validated amount.');
assert(
  checkout.fields.ReturnURL === 'https://wedding-seat.pages.dev/api/donate/notify',
  'Donate checkout must use the server-side notification endpoint as ReturnURL.',
);
assert(
  checkout.fields.OrderResultURL === 'https://wedding-seat.pages.dev/?donate=done',
  'Donate checkout must keep the client result URL on the same public origin.',
);
assert(
  checkout.safety.readsActivityData === false && checkout.safety.storesOrder === false,
  'Low-level Donate checkout builder must remain independent from seating activity data and order storage.',
);
assert(
  !/(appState|guests|tables|indexedDB|localStorage)/i.test(JSON.stringify(checkout)),
  'Donate checkout payload must not contain seating model fields or local persistence references.',
);

const formFields = {
  MerchantID: '3002607',
  MerchantTradeNo: 'WSTEST20260622',
  RtnCode: '1',
  TradeAmt: '168',
  PaymentType: 'Credit_CreditCard',
};
formFields.CheckMacValue = await buildEcpayCheckMacValue(
  formFields,
  env.ECPAY_HASH_KEY,
  env.ECPAY_HASH_IV,
);
assert(
  await verifyEcpayCheckMacValue(formFields, env.ECPAY_HASH_KEY, env.ECPAY_HASH_IV),
  'Valid ECPay notification CheckMacValue must verify.',
);
assert(
  !(await verifyEcpayCheckMacValue({ ...formFields, TradeAmt: '169' }, env.ECPAY_HASH_KEY, env.ECPAY_HASH_IV)),
  'Tampered ECPay notification payload must fail CheckMacValue verification.',
);

const createResponse = await createDonate({
  env,
  request: new Request('https://wedding-seat.pages.dev/api/donate/create', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ amount: 168, paymentMethod: 'ApplePay', resultPath: '/?donate=apple-pay' }),
  }),
});
assert(createResponse.status === 200, 'Donate create function must accept a valid bounded request.');
const createJson = await createResponse.json();
assert(createJson.ok === true, 'Donate create function must return ok=true for a valid request.');
assert(
  createJson.checkout.fields.ChoosePayment === 'ApplePay',
  'Donate create function must support the ApplePay spike path.',
);
assert(createJson.checkout.safety.storesOrder === true, 'Donate create function must mark productized order storage.');
assert(createJson.order.status === 'created', 'Donate create function must store a created order record.');
assert(!/(appState|guests|tables|partyRows|guestGroups|lockedAssignments|seatingRules)/i.test(JSON.stringify(createJson.order)), 'Donate order record must not contain seating data.');

const notifyBody = new URLSearchParams(formFields);
const notifyResponse = await notifyDonate({
  env,
  request: new Request('https://wedding-seat.pages.dev/api/donate/notify', {
    method: 'POST',
    body: notifyBody,
  }),
});
assert(notifyResponse.status === 200, 'Donate notify function must accept a valid ECPay notification.');
assert(await notifyResponse.text() === '1|OK', 'Donate notify function must acknowledge valid notifications with 1|OK.');

const statusResponse = await getDonateStatus({
  env,
  request: new Request('https://wedding-seat.pages.dev/api/donate/status?merchantTradeNo=WSTEST20260622'),
});
assert(statusResponse.status === 200, 'Donate status function must return stored order status.');
const statusJson = await statusResponse.json();
assert(statusJson.order.status === 'paid', 'Donate notification must update order status to paid.');

const functionSources = [
  'functions/api/donate/_ecpay.js',
  'functions/api/donate/create.js',
  'functions/api/donate/notify.js',
  'functions/api/donate/status.js',
  'functions/api/donate/_orders.js',
].map(read).join('\n');

assert(!/from ['"]\.\.\/\.\.\/\.\.\/src|from ['"].*src\//.test(functionSources), 'Donate functions must not import app source or seating state.');
assert(!/(indexedDB|localStorage|appState|guests|tables|partyRows|guestGroups|lockedAssignments|seatingRules)/i.test(functionSources), 'Donate functions must stay decoupled from seating data.');
assert(!/VITE_FIREBASE_|VITE_PASSWORD_HASH|databaseURL/.test(functionSources), 'Donate functions must not depend on legacy Firebase or password env vars.');

const wranglerConfig = read('wrangler.jsonc');
assert(
  !/ECPAY_HASH_KEY|ECPAY_HASH_IV|ECPAY_MERCHANT_ID/.test(wranglerConfig),
  'ECPay merchant secrets must be configured as Cloudflare secrets, not committed in wrangler.jsonc.',
);
assert(
  /DONATE_ORDERS/.test(wranglerConfig),
  'Donate release config must document DONATE_ORDERS Cloudflare Pages binding.',
);

console.log('Phase 9 Donate spike check passed.');
