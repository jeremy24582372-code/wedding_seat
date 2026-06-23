import { jsonResponse } from './_ecpay.js';
import { getMissingDonateOrderEnv, publicDonateOrder, readDonateOrder } from './_orders.js';

export async function onRequestGet(context) {
  const missingEnv = getMissingDonateOrderEnv(context.env);
  if (missingEnv.length > 0) {
    return jsonResponse({
      ok: false,
      error: 'donate_order_storage_not_configured',
      missingEnv,
    }, { status: 503 });
  }

  const url = new URL(context.request.url);
  const merchantTradeNo = url.searchParams.get('merchantTradeNo') || url.searchParams.get('orderId');
  if (!merchantTradeNo) {
    return jsonResponse({
      ok: false,
      error: 'missing_order_id',
    }, { status: 400 });
  }

  const order = await readDonateOrder(context.env, merchantTradeNo);
  if (!order) {
    return jsonResponse({
      ok: false,
      error: 'donate_order_not_found',
    }, { status: 404 });
  }

  return jsonResponse({ ok: true, order: publicDonateOrder(order) });
}

export function onRequest() {
  return jsonResponse({
    ok: false,
    error: 'method_not_allowed',
  }, {
    status: 405,
    headers: {
      allow: 'GET',
    },
  });
}
