# 手機全景模式提示移除任務

## 目標

依使用者檢視實際畫面後的修正，完全移除手機座位圖的全景模式提示橫幅與收合膠囊，同時保留 65% 座位編輯門檻。

## 執行清單

- [x] 將原本的收合設計更新為「完全不渲染提示」。
- [x] 先更新 focused gate 並確認舊提示造成 RED。
- [x] 移除提示 state、timer、ref、resolver、JSX 與 CSS。
- [x] 保留 65% 共用門檻與座位 aria 說明。
- [x] 完成 focused gate、瀏覽器、lint、build 與 diff 驗證。
- [x] 寫回使用者修正 lesson。

## Review

### 最終行為

- 55% 手機座位圖不再渲染「目前為全景選取模式」、65% CTA、收合按鈕或「全景 55%」膠囊。
- `MOBILE_FLOOR_PLAN_EDIT_ZOOM` 維持 `0.65`；低於 65% 時座位層級互動仍停用，座位 aria 說明仍由同一常數產生。
- 沒有新增 Toast、替代浮層、持久化欄位或相依套件。

### TDD 證據

- RED：focused gate 改為禁止提示 class、state、文案、CSS 與 resolver 後，因 `floor-plan__edit-zoom-notice` 仍存在而失敗。
- GREEN：刪除提示專用程式後，`npm run check:mobile-workspace` 通過。

### Browser 證據

- Browser：Codex In-app Browser；URL：`http://127.0.0.1:5174/wedding_seat/`；title：`婚禮作戰室`。
- 390×844、55%：提示數 0、提示文案數 0、10 桌維持座位限制、100 個座位 aria 說明顯示 65%、水平溢位 0、Vite overlay 0、console warning/error 0。
- 65%：座位限制桌次 0、65% aria 限制說明 0、提示數仍為 0。
- 761×844：`matchMedia('(width <= 760px)')` 為 false，手機導覽不可見、提示數 0、水平溢位 0。

### 靜態驗證

- 通過：`npm run check:mobile-workspace`、`npm run lint`、`npm run build`、scoped `git diff --check`。
- Build 僅保留既有大於 500kB chunk 警告，無編譯失敗。

### 剩餘邊界

- Browser 證據不是實機 iPhone Safari；本次只刪除提示 UI，沒有更動畫布幾何、觸控手勢或安全區邏輯。
