import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import './DonatePanel.css';

const PRESET_AMOUNTS = [66, 168, 520, 1314];
const DEFAULT_AMOUNT = 168;
const CONTACT_EMAIL = 'jeremy24582372@gmail.com';

export default function DonatePanel({ onRequestClose }) {
  const [initialDonate] = useState(getInitialDonatePreferences);
  const [amount, setAmount] = useState(initialDonate.amount);
  const [paymentMethod, setPaymentMethod] = useState(initialDonate.paymentMethod);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [orderStatus, setOrderStatus] = useState(null);
  const [applePayQr, setApplePayQr] = useState({ src: '', error: '', url: '' });
  const isApplePay = paymentMethod === 'ApplePay';
  const applePayQrUrl = useMemo(() => buildApplePayQrUrl(amount), [amount]);
  const applePayQrReady = applePayQr.url === applePayQrUrl;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const merchantTradeNo = params.get('MerchantTradeNo') || params.get('merchantTradeNo');
    if (!merchantTradeNo) return;

    let active = true;
    async function loadStatus() {
      try {
        const response = await fetch('/api/donate/status?merchantTradeNo=' + encodeURIComponent(merchantTradeNo));
        const data = await response.json();
        if (!active) return;
        if (data.ok) setOrderStatus(data.order);
        else setMessage('已返回網站，但暫時查不到 Donate 訂單狀態。');
      } catch {
        if (active) setMessage('已返回網站，但 Donate 訂單狀態讀取失敗。');
      }
    }
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isApplePay || !applePayQrUrl) return undefined;

    let active = true;
    QRCode.toString(applePayQrUrl, {
      type: 'svg',
      margin: 1,
      width: 152,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#1f2933',
        light: '#ffffff',
      },
    })
      .then(svg => {
        if (!active) return;
        setApplePayQr({
          src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
          error: '',
          url: applePayQrUrl,
        });
      })
      .catch(() => {
        if (active) {
          setApplePayQr({ src: '', error: 'Apple Pay QR Code 暫時無法產生。', url: applePayQrUrl });
        }
      });

    return () => {
      active = false;
    };
  }, [applePayQrUrl, isApplePay]);

  const submitDonate = async () => {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/donate/create', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          amount,
          paymentMethod,
          resultPath: '/?donate=result',
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.message ?? 'Donate 目前尚未啟用。');
      }
      submitCheckoutForm(data.checkout);
    } catch (error) {
      setBusy(false);
      setMessage(error.message ?? 'Donate 建立訂單失敗。');
    }
  };

  return (
    <section className="donate-panel" aria-label="支持開發者">
      <div className="donate-panel__head">
        <h2 className="donate-panel__title">支持開發者</h2>
        <div className="donate-panel__head-actions">
          {orderStatus ? <span className="donate-panel__status">{formatOrderStatus(orderStatus.status)}</span> : null}
          {onRequestClose ? (
            <button className="donate-panel__close" type="button" onClick={onRequestClose} aria-label="關閉支持開發者">
              ×
            </button>
          ) : null}
        </div>
      </div>
      <p className="donate-panel__copy">不會讀取或上傳活動、賓客、桌次、座位圖或備份資料。</p>
      <div className="donate-panel__presets" aria-label="贊助金額">
        {PRESET_AMOUNTS.map(value => (
          <button
            key={value}
            type="button"
            className={value === amount ? 'donate-panel__preset donate-panel__preset--active' : 'donate-panel__preset'}
            data-autofocus={value === amount ? 'true' : undefined}
            aria-pressed={value === amount}
            onClick={() => setAmount(value)}
          >
            NT$ {value}
          </button>
        ))}
      </div>
      <label className="donate-panel__field" htmlFor="donate-payment-method">
        <span>付款方式</span>
        <select id="donate-payment-method" value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)}>
          <option value="Credit">信用卡</option>
          <option value="ApplePay">Apple Pay</option>
        </select>
      </label>
      {isApplePay ? (
        <div className="donate-panel__qr" aria-label="Apple Pay QR Code">
          <div className="donate-panel__qr-frame">
            {applePayQrReady && applePayQr.src ? (
              <img src={applePayQr.src} alt="Apple Pay 贊助 QR Code" width="152" height="152" />
            ) : (
              <span className="donate-panel__qr-placeholder" role="status">
                {applePayQrReady ? applePayQr.error || 'QR Code 產生中' : 'QR Code 產生中'}
              </span>
            )}
          </div>
          <p className="donate-panel__qr-copy">
            用 iPhone 掃描後會開啟同一個贊助視窗，並預選 Apple Pay 與目前金額。
          </p>
        </div>
      ) : null}
      {message ? <p className="donate-panel__message" role="status">{message}</p> : null}
      <button className="btn btn-primary" type="button" onClick={submitDonate} disabled={busy}>
        {busy ? '建立訂單中' : '前往綠界付款'}
      </button>
      <small className="donate-panel__contact">聯絡方式 Gmail：{CONTACT_EMAIL}</small>
    </section>
  );
}

function getInitialDonatePreferences() {
  if (typeof window === 'undefined') {
    return { amount: DEFAULT_AMOUNT, paymentMethod: 'Credit' };
  }

  const params = new URLSearchParams(window.location.search);
  const requestedAmount = Number(params.get('amount'));
  const requestedPaymentMethod = params.get('paymentMethod');
  const donateMode = params.get('donate');

  return {
    amount: PRESET_AMOUNTS.includes(requestedAmount) ? requestedAmount : DEFAULT_AMOUNT,
    paymentMethod: requestedPaymentMethod === 'ApplePay' || donateMode === 'apple-pay' ? 'ApplePay' : 'Credit',
  };
}

function buildApplePayQrUrl(amount) {
  if (typeof window === 'undefined') return '';

  const url = new URL(import.meta.env.BASE_URL || '/', window.location.origin);
  url.searchParams.set('donate', 'apple-pay');
  url.searchParams.set('amount', String(amount));
  url.searchParams.set('paymentMethod', 'ApplePay');
  return url.toString();
}

function submitCheckoutForm(checkout) {
  const form = document.createElement('form');
  form.method = checkout.method || 'POST';
  form.action = checkout.action;
  Object.entries(checkout.fields ?? {}).forEach(([name, value]) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = String(value);
    form.appendChild(input);
  });
  document.body.appendChild(form);
  form.submit();
}

function formatOrderStatus(status) {
  if (status === 'paid') return '付款完成';
  if (status === 'failed') return '付款失敗';
  if (status === 'expired') return '已逾期';
  return '訂單建立';
}
