# Safari 行動版總覽深度優化任務

**目標：** 依 `@mobile-designer` 契約，改善總覽頁在 iPhone Safari 的首屏密度、觸控尺寸、鍵盤／Visual Viewport、贊助面板及新手引導，同時保持 `761px` 以上桌面介面與所有資料契約不變。

## 已確認設計

- `新手引導` 與 `贊助` 採內容自適應寬度，同列排列，至少 `44px` 高、間距至少 `8px`。
- 手機資訊順序採資料安全優先：主操作 → 精簡統計 → 備份提醒 → 衝突 → 待處理 → 完成度 → 快速操作 → 新人設定 → 更多工具與資料。
- `資料安全`、`活動範本`、`本機資料` 預設收進「更多工具與資料」。
- 已完成待辦預設收合，仍可展開查閱。
- 手機 disclosure 狀態不持久化；桌面永遠展開且維持原有內容。
- 不新增 npm dependencies，不改 IndexedDB、活動、座位、備份、匯出或贊助 API。

## 執行清單

- [x] 新增 `check:overview-mobile` 並取得現況 RED（缺少 compact AppShell 結構，符合預期）。
- [x] 實作 overview 專屬 compact AppShell 與同列 utility actions。
- [x] 修正 Donate、Onboarding、EventManager 的 Safari Visual Viewport 與觸控契約。
- [x] 實作資料安全優先的手機總覽排序及兩個 disclosure。
- [x] 驗證 375、390、430、760、761 與短橫向／桌面視窗。
- [x] 通過 focused gates、lint、build、`git diff --check` 與本機 Reviewer 審查。

## Review Evidence

- RED：`npm run check:overview-mobile` 在 compact AppShell 尚未實作時，因缺少 utility/storage 結構而如預期失敗。
- GREEN：`check:overview-mobile`、Phase 2 entry UX、Phase 4 designer UX、Phase 5 desktop UX、mobile workspace、guest/group mobile 與 Taste UI gates 均通過。
- Browser matrix：Chrome 實測 `375×667`、`390×844`、`430×932`、`760×900`、`761×900`、`844×390`、`932×430`、`1440×900`，各尺寸水平溢出皆為 `0px`。
- Safari 行為代理驗證：以 coarse-pointer iPhone device context 測試 `844×390`，新手引導與贊助按鈕皆為 `44px` 高；贊助 popover 高 `318px`、底部 `378px`，內容可捲動且 sticky 關閉按鈕與付款按鈕可到達。
- Disclosure：手機版資料安全／活動範本／本機資料及已完成待辦預設隱藏，展開時 `aria-expanded` 與 `hidden` 同步；桌面 `761px` 以上內容完整顯示。
- Modal：390px 直向與 844px 短橫向下，新手引導、活動建立 dialog 的欄位為 `16px`，主要控制至少 `44px`；焦點會進入首欄，Escape 後回到新手引導按鈕。
- 最終檢查：`npm run lint`、`npm run build`、`git diff --check` 通過；本機 Reviewer 無剩餘阻擋問題。
- Aggregate QA：除專案既有缺檔 `Plan/wedding-seat-local-first-phase8-cloudflare-pages.md` 導致 Phase 10 gate 失敗外，其餘 gate、lint 與 production build 全部通過。
