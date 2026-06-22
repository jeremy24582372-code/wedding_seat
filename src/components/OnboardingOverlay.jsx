import { useState, useCallback } from 'react';
import './OnboardingOverlay.css';

const STORAGE_KEY = 'wedding-seat-onboarding-done';

const STEPS = [
  {
    kicker: '公開版桌面工具',
    title: 'Wedding Seating 本機版',
    body: '不用登入，也不會把賓客資料上傳到開發者雲端。這份活動資料會自動保存在目前瀏覽器中。',
  },
  {
    kicker: '匯入名單',
    title: '從試算表開始',
    body: '使用「匯入清單」貼上 Google Sheets / Excel 資料，或先手動新增賓客。Google Sheets 在公開版只作為匯入來源。',
  },
  {
    kicker: '排座工作區',
    title: '桌面拖曳排座',
    body: '進入座位圖後，把左側賓客拖曳到桌位。桌子位置、格線吸附、輔助線與鎖定都適合桌面瀏覽器操作。',
  },
  {
    kicker: '資料安全',
    title: '定期匯出完整快照',
    body: '清除瀏覽器資料、換裝置或使用無痕視窗時，可能看不到本機資料。完成重要調整後，請匯出完整快照。',
  },
];

export default function OnboardingOverlay({ hasExistingData = false, onImportBackup }) {
  const [visible, setVisible] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) !== 'true';
    } catch {
      return false;
    }
  });
  const [step, setStep] = useState(0);

  const finish = useCallback(() => {
    try { localStorage.setItem(STORAGE_KEY, 'true'); } catch { /* optional preference only */ }
    setVisible(false);
  }, []);

  const handleNext = useCallback(() => {
    if (step < STEPS.length - 1) {
      setStep(s => s + 1);
      return;
    }
    finish();
  }, [finish, step]);

  const handleImportBackup = useCallback(() => {
    finish();
    onImportBackup?.();
  }, [finish, onImportBackup]);

  const handlePrev = useCallback(() => {
    setStep(s => Math.max(0, s - 1));
  }, []);

  if (!visible) return null;

  const current = STEPS[step];
  const isFirst = step === 0;
  const isLast = step === STEPS.length - 1;

  return (
    <div className="onboarding-overlay" role="dialog" aria-modal="true" aria-label="公開版歡迎頁">
      <div className="onboarding-overlay__backdrop" />
      <div className="onboarding-overlay__card">
        <div className="onboarding-overlay__step-mark" aria-hidden="true">{String(step + 1).padStart(2, '0')}</div>
        <p className="onboarding-overlay__kicker">{current.kicker}</p>
        <h2 className="onboarding-overlay__title">{current.title}</h2>
        <p className="onboarding-overlay__body">{current.body}</p>

        {isFirst ? (
          <div className="onboarding-overlay__entry-actions" aria-label="公開版入口">
            <button className="btn btn-primary onboarding-overlay__entry-btn" type="button" onClick={finish}>
              建立活動
            </button>
            <button className="btn btn-secondary onboarding-overlay__entry-btn" type="button" onClick={finish}>
              {hasExistingData ? '開啟目前活動' : '開啟空白活動'}
            </button>
            <button className="btn btn-secondary onboarding-overlay__entry-btn" type="button" onClick={handleImportBackup}>
              匯入備份
            </button>
          </div>
        ) : null}

        <div className="onboarding-overlay__dots" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={`onboarding-overlay__dot${i === step ? ' onboarding-overlay__dot--active' : ''}`}
            />
          ))}
        </div>

        <div className="onboarding-overlay__actions">
          <button
            className="btn btn-ghost onboarding-overlay__btn"
            type="button"
            onClick={finish}
          >
            跳過
          </button>
          <div className="onboarding-overlay__nav">
            {step > 0 && (
              <button
                className="btn btn-secondary onboarding-overlay__btn"
                type="button"
                onClick={handlePrev}
              >
                上一步
              </button>
            )}
            <button
              className="btn btn-primary onboarding-overlay__btn"
              type="button"
              onClick={handleNext}
            >
              {isLast ? '開始使用' : '下一步'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
