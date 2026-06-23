import {
  getMissingDonateEnv,
  parseFormFields,
  verifyEcpayCheckMacValue,
} from './_ecpay.js';
import { getMissingDonateOrderEnv, updateDonateOrderFromNotification } from './_orders.js';

function textResponse(body, init = {}) {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'text/plain; charset=UTF-8');
  return new Response(body, {
    ...init,
    headers,
  });
}

export async function onRequestPost(context) {
  const missingEnv = [...getMissingDonateEnv(context.env), ...getMissingDonateOrderEnv(context.env)];
  if (missingEnv.length > 0) {
    console.error(JSON.stringify({
      message: 'donate notification rejected: missing env',
      missingEnv,
    }));
    return textResponse('0|SERVER_NOT_CONFIGURED', { status: 503 });
  }

  try {
    const fields = await parseFormFields(context.request);
    const isValid = await verifyEcpayCheckMacValue(
      fields,
      String(context.env.ECPAY_HASH_KEY).trim(),
      String(context.env.ECPAY_HASH_IV).trim(),
    );

    if (!isValid) {
      console.error(JSON.stringify({
        message: 'donate notification rejected: invalid CheckMacValue',
        merchantTradeNo: fields.MerchantTradeNo,
      }));
      return textResponse('0|INVALID_CHECK_MAC_VALUE', { status: 400 });
    }

    const order = await updateDonateOrderFromNotification(context.env, fields);

    console.log(JSON.stringify({
      message: 'donate notification verified',
      merchantTradeNo: fields.MerchantTradeNo,
      orderStatus: order.status,
      rtnCode: fields.RtnCode,
      tradeAmt: fields.TradeAmt,
      paymentType: fields.PaymentType,
    }));

    return textResponse('1|OK');
  } catch (error) {
    console.error(JSON.stringify({
      message: 'donate notification rejected: malformed request',
      error: error instanceof Error ? error.message : String(error),
    }));
    return textResponse('0|BAD_REQUEST', { status: 400 });
  }
}

export function onRequest() {
  return textResponse('0|METHOD_NOT_ALLOWED', {
    status: 405,
    headers: {
      allow: 'POST',
    },
  });
}