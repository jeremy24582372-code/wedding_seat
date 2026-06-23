import { useEffect, useState } from 'react';
import './DonatePanel.css';

const PRESET_AMOUNTS = [66, 168, 520];

export default function DonatePanel({ onRequestClose }) {
  const [amount, setAmount] = useState(168);
  const [paymentMethod, setPaymentMethod] = useState('Credit');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [orderStatus, setOrderStatus] = useState(null);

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
    <section className="donate-panel" aria-label="自願贊助">
      <div className="donate-panel__head">
        <h2 className="donate-panel__title">自願贊助</h2>
        <div className="donate-panel__head-actions">
          {orderStatus ? <span className="donate-panel__status">{formatOrderStatus(orderStatus.status)}</span> : null}
          {onRequestClose ? (
            <button className="donate-panel__close" type="button" onClick={onRequestClose} aria-label="關閉自願贊助">
              ×
            </button>
          ) : null}
        </div>
      </div>
      <p className="donate-panel__copy">Donate 只建立金流訂單，不會讀取或上傳活動、賓客、桌次、座位圖或備份資料。</p>
      <div className="donate-panel__presets" aria-label="贊助金額">
        {PRESET_AMOUNTS.map(value => (
          <button
            key={value}
            type="button"
            className={value === amount ? 'donate-panel__preset donate-panel__preset--active' : 'donate-panel__preset'}
            data-autofocus={value === amount ? 'true' : undefined}
            onClick={() => setAmount(value)}
          >
            NT$ {value}
          </button>
        ))}
      </div>
      <label className="donate-panel__field" htmlFor="donate-custom-amount">
        <span>自訂金額</span>
        <input
          id="donate-custom-amount"
          type="number"
          min="10"
          max="10000"
          value={amount}
          onChange={event => setAmount(Number(event.target.value))}
        />
      </label>
      <label className="donate-panel__field" htmlFor="donate-payment-method">
        <span>付款方式</span>
        <select id="donate-payment-method" value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)}>
          <option value="Credit">信用卡</option>
          <option value="ApplePay">Apple Pay</option>
        </select>
      </label>
      {message ? <p className="donate-panel__message" role="status">{message}</p> : null}
      <button className="btn btn-primary" type="button" onClick={submitDonate} disabled={busy}>
        {busy ? '建立訂單中' : '前往綠界付款'}
      </button>
    </section>
  );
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