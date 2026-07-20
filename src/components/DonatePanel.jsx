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

export default function DonatePanel({ onRequestClose, variant = 'popover' }) {
  const [amount, setAmount] = useState(getInitialDonateAmount);
  const [message, setMessage] = useState('');
  const [orderStatus, setOrderStatus] = useState(null);
  const selectedDonateOption = getDonateOption(amount);
  const mobile = variant === 'mobile';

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
        else setMessage('已返回網站，但暫時查不到贊助訂單狀態。');
      } catch {
        if (active) setMessage('已返回網站，但贊助訂單狀態讀取失敗。');
      }
    }
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  return (
    <section
      className={`donate-panel donate-panel--${mobile ? 'mobile' : 'popover'}`}
      aria-labelledby="donate-panel-title"
    >
      <header className="donate-panel__head">
        <div className="donate-panel__heading">
          <span className="donate-panel__kicker">排座位幫手</span>
          <h2 className="donate-panel__title" id="donate-panel-title">支持開發者</h2>
        </div>
        {onRequestClose ? (
          <button
            className="donate-panel__close"
            type="button"
            onClick={onRequestClose}
            aria-label="關閉支持開發者"
          >
            {mobile ? '關閉' : <span aria-hidden="true">×</span>}
          </button>
        ) : null}
      </header>

      <div className="donate-panel__body">
        <p className="donate-panel__intro" id="donate-panel-intro">
          如果排座位幫手對你有幫助，歡迎用一次性贊助支持後續維護。
        </p>
        <p className="donate-panel__copy" id="donate-panel-description">
          不會讀取或上傳活動、賓客、桌次、座位圖或備份資料。
        </p>

        {orderStatus ? (
          <p
            className={`donate-panel__status donate-panel__status--${getOrderStatusTone(orderStatus.status)}`}
            role="status"
          >
            {formatOrderStatus(orderStatus.status)}
          </p>
        ) : null}
        {message ? <p className="donate-panel__message" role="status">{message}</p> : null}

        <fieldset className="donate-panel__amounts">
          <legend className="donate-panel__amount-label">選擇贊助金額</legend>
          <div className="donate-panel__presets">
            {DONATE_OPTIONS.map(option => {
              const active = option.amount === amount;
              return (
                <button
                  key={option.amount}
                  type="button"
                  className={active ? 'donate-panel__preset donate-panel__preset--active' : 'donate-panel__preset'}
                  data-autofocus={active ? 'true' : undefined}
                  aria-pressed={active}
                  onClick={() => setAmount(option.amount)}
                >
                  <span>NT$ {option.amount}</span>
                  {active ? <small aria-hidden="true">已選</small> : null}
                </button>
              );
            })}
          </div>
        </fieldset>

        {!mobile ? (
          <>
            <p className="donate-panel__qr-note">使用手機付款可以掃描此 QR Code</p>
            <div className="donate-panel__qr" aria-label={`手機付款 QR Code：NT$ ${selectedDonateOption.amount}`}>
              <div className="donate-panel__qr-frame">
                <img
                  src={selectedDonateOption.qrCodeSrc}
                  alt={`手機付款 NT$ ${selectedDonateOption.amount} 贊助 QR Code`}
                  width="152"
                  height="152"
                />
              </div>
              <p className="donate-panel__qr-copy">
                切換金額後，QR Code 與付款連結會同步更新為對應的綠界頁面。
              </p>
            </div>
          </>
        ) : null}

        <small className="donate-panel__contact">
          付款問題：
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </small>
      </div>

      <footer className="donate-panel__actions">
        <a
          className="btn btn-primary donate-panel__checkout-link"
          href={selectedDonateOption.paymentUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`前往綠界付款，金額 NT$ ${selectedDonateOption.amount}`}
        >
          以 NT$ {selectedDonateOption.amount} 前往綠界付款
        </a>
        <small className="donate-panel__checkout-note">將在新分頁開啟綠界安全付款頁</small>
      </footer>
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

function getOrderStatusTone(status) {
  if (status === 'paid') return 'success';
  if (status === 'failed') return 'danger';
  if (status === 'expired') return 'warning';
  return 'neutral';
}

function formatOrderStatus(status) {
  if (status === 'paid') return '付款完成';
  if (status === 'failed') return '付款失敗';
  if (status === 'expired') return '付款已逾期';
  if (status === 'created') return '等待付款';
  return '訂單處理中';
}
