import { buildDonateCheckout, getMissingDonateEnv, jsonResponse } from './_ecpay.js';
import { createDonateOrder, getMissingDonateOrderEnv, publicDonateOrder } from './_orders.js';

export async function onRequestPost(context) {
  const missingEnv = [...getMissingDonateEnv(context.env), ...getMissingDonateOrderEnv(context.env)];
  if (missingEnv.length > 0) {
    return jsonResponse({
      ok: false,
      error: 'donate_not_configured',
      missingEnv,
    }, { status: 503 });
  }

  try {
    const payload = await context.request.json();
    const rawCheckout = await buildDonateCheckout(payload, context.env, context.request.url);
    const order = await createDonateOrder(context.env, rawCheckout);
    const checkout = {
      ...rawCheckout,
      safety: {
        ...rawCheckout.safety,
        storesOrder: true,
      },
    };
    return jsonResponse({ ok: true, checkout, order: publicDonateOrder(order) });
  } catch (error) {
    const status = error.status || 400;
    return jsonResponse({
      ok: false,
      error: 'invalid_donate_request',
      message: error instanceof Error ? error.message : 'Invalid donate request.',
    }, { status });
  }
}

export function onRequest() {
  return jsonResponse({
    ok: false,
    error: 'method_not_allowed',
  }, {
    status: 405,
    headers: {
      allow: 'POST',
    },
  });
}