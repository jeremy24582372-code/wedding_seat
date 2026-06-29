import { useEffect, useState } from 'react';
import qrCode66 from '../../ecpay/66/QRCODE_66.png';
import url66 from '../../ecpay/66/URL_66.txt?raw';
import qrCode168 from '../../ecpay/168/QRCODE_168.png';
import url168 from '../../ecpay/168/URL_168.txt?raw';
import qrCode520 from '../../ecpay/520/QRCODE_520.png';
import url520 from '../../ecpay/520/URL_520.txt?raw';
import qrCode1314 from '../../ecpay/1314/QRCODE_1314.png';
import url1314 from '../../ecpay/1314/URL_1314.txt?raw';
import './DonatePanel.css';

const DONATE_OPTIONS = [
  { amount: 66, paymentUrl: normalizeEcpayUrl(url66), qrCodeSrc: qrCode66 },
  { amount: 168, paymentUrl: normalizeEcpayUrl(url168), qrCodeSrc: qrCode168 },
  { amount: 520, paymentUrl: normalizeEcpayUrl(url520), qrCodeSrc: qrCode520 },
  { amount: 1314, paymentUrl: normalizeEcpayUrl(url1314), qrCodeSrc: qrCode1314 },
];
const PRESET_AMOUNTS = DONATE_OPTIONS.map(option => option.amount);
const DEFAULT_AMOUNT = 168;
const CONTACT_EMAIL = 'jeremy24582372@gmail.com';

export default function DonatePanel({ onRequestClose }) {
  const [amount, setAmount] = useState(getInitialDonateAmount);
  const [message, setMessage] = useState('');
  const [orderStatus, setOrderStatus] = useState(null);
  const selectedDonateOption = getDonateOption(amount);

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
        {DONATE_OPTIONS.map(option => (
          <button
            key={option.amount}
            type="button"
            className={option.amount === amount ? 'donate-panel__preset donate-panel__preset--active' : 'donate-panel__preset'}
            data-autofocus={option.amount === amount ? 'true' : undefined}
            aria-pressed={option.amount === amount}
            onClick={() => setAmount(option.amount)}
          >
            NT$ {option.amount}
          </button>
        ))}
      </div>
      <p className="donate-panel__qr-note">使用手機付款可以掃描此 QR Code</p>
      <div className="donate-panel__qr" aria-label={`Apple Pay QR Code：NT$ ${selectedDonateOption.amount}`}>
        <div className="donate-panel__qr-frame">
          <img
            src={selectedDonateOption.qrCodeSrc}
            alt={`Apple Pay NT$ ${selectedDonateOption.amount} 贊助 QR Code`}
            width="152"
            height="152"
          />
        </div>
        <p className="donate-panel__qr-copy">
          切換金額後，QR Code 與付款連結會同步更新為對應的綠界頁面。
        </p>
      </div>
      {message ? <p className="donate-panel__message" role="status">{message}</p> : null}
      <a
        className="btn btn-primary donate-panel__checkout-link"
        href={selectedDonateOption.paymentUrl}
        target="_blank"
        rel="noreferrer"
        aria-label={`前往綠界付款，金額 NT$ ${selectedDonateOption.amount}`}
      >
        前往綠界付款
      </a>
      <small className="donate-panel__contact">聯絡方式 Gmail：{CONTACT_EMAIL}</small>
    </section>
  );
}

function getInitialDonateAmount() {
  if (typeof window === 'undefined') {
    return DEFAULT_AMOUNT;
  }

  const params = new URLSearchParams(window.location.search);
  const requestedAmount = Number(params.get('amount'));

  return PRESET_AMOUNTS.includes(requestedAmount) ? requestedAmount : DEFAULT_AMOUNT;
}

function getDonateOption(amount) {
  return DONATE_OPTIONS.find(option => option.amount === amount) ?? DONATE_OPTIONS.find(option => option.amount === DEFAULT_AMOUNT);
}

function normalizeEcpayUrl(value) {
  return String(value ?? '').trim();
}

function formatOrderStatus(status) {
  if (status === 'paid') return '付款完成';
  if (status === 'failed') return '付款失敗';
  if (status === 'expired') return '已逾期';
  return '訂單建立';
}
