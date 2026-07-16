# Safari 手機座位圖介面改版任務

**目標：** 以 iOS Safari 16.4+ 為最低支援版本，將現有手機座位圖優化成「畫布優先」工作區，解決虛擬鍵盤遮擋、底部導覽與安全區衝突、面板焦點層級，以及加入主畫面後的外觀完整性。

**設計判讀：** 這是一個給婚禮籌備者在 iPhone Safari 使用的高密度觸控編輯器；主畫布必須永遠是視覺主角，工具採底部停靠列與聚焦式面板，不改成行銷頁或卡片儀表板。

**設計旋鈕：** 視覺變化 4/10、動態 3/10、資訊密度 6/10。沿用現有暖白、深綠與金色 token、字體、圓角與元件，不新增套件或第二套設計系統。

## 範圍與限制

- 手機模式為 `width <= 760px`；`761px` 起保留桌面介面。
- Safari 分頁與「加入主畫面」standalone 都要可用；僅加入 manifest、Apple metadata 與圖示，不加入 Service Worker 或離線快取。
- 虛擬鍵盤開啟時隱藏底部導覽，作用中的面板依 Visual Viewport 填滿可見區域，標題與關閉按鈕保持可見。
- 同一時間仍只有一個 `Toolbar`、`UnassignedPool`、`FloorPlan`，不複製資料來源或行為。
- 不改 IndexedDB、LocalStorage、活動、排座、可攜備份或匯出資料結構。
- 所有手機互動目標至少 44×44px，相鄰目標至少 8px；表單字級至少 16px。
- 必須處理上、右、下、左四個 safe-area inset，並避免水平溢位。
- 保留單指平移、雙指縮放、選取後編輯、賓客長按拖曳與批次安排。

## 實作契約

### 1. Safari 可視視窗

- 新增獨立 hook 監聽 `window.visualViewport` 的 `resize` 與 `scroll`，同步 CSS 變數與鍵盤開啟狀態。
- 所有監聽、`requestAnimationFrame` 與 root 樣式必須完整清理。
- Visual Viewport 不存在時，以 `window.innerHeight` 與 `100dvh` 回退。
- 聚焦面板內欄位時，只做必要的 `scrollIntoView({ block: 'nearest' })`，避免欄位被鍵盤遮住。

### 2. 畫布優先手機殼層

- 底部四項導覽保留「畫布、賓客、物件、更多」，改為安全區感知的浮動停靠列。
- 賓客、物件、更多面板以工作區上下界定位，不再用相對整個 viewport 的 `72dvh/78dvh` 上限。
- 面板標題列 sticky，包含可見拖曳提示與 44px 關閉按鈕。
- 鍵盤開啟時停靠列淡出且不可互動，工作區釋放其預留空間。

### 3. 焦點與層級

- 手機工具面板使用 `role="region"`，保持底部導覽可操作；只有真正阻斷背景操作的對話框使用 `role="dialog" aria-modal="true"`。
- 五個表單對話框共用同一套初始焦點、Tab／Shift+Tab 循環、最上層 Escape 與 return-focus 契約。
- 子層 `aria-modal="true"` 開啟時，手機面板不可攔截其 Escape 或 Tab。
- 關閉子層 modal 後焦點回到觸發控制；關閉手機面板後回到底部導覽觸發項。
- 從 760px 切換到 761px 時，立即把手機面板狀態重設為畫布，避免回到手機寬度時殘留舊面板。

### 4. Standalone 外觀

- `html lang` 改為 `zh-Hant`。
- 加入 theme color、Apple mobile web app metadata、manifest 與品牌圖示。
- manifest 使用相對於 Vite base 的路徑，`display` 為 `standalone`；不註冊 Service Worker。

## 測試先行與驗證清單

- [x] 擴充 `check:mobile-workspace`，先觀察新契約失敗（缺少 `useMobileVisualViewport.js`，符合預期 RED）。
- [x] 實作 Visual Viewport hook、鍵盤狀態與完整清理。
- [x] 實作四向安全區、全高面板、sticky header 與鍵盤時隱藏導覽。
- [x] 修正子 modal 焦點衝突與 760/761 狀態重設。
- [x] 加入 manifest、iOS metadata 與應用程式圖示，不加入 Service Worker。
- [x] 在 375×667、390×844、430×932、760×900、761×900、844×390、932×430 與 1440×900 驗證。
- [x] 驗證鍵盤幾何契約、Escape/Tab、面板切換、既有 pan/pinch 與賓客拖曳門檻，以及無水平溢位。
- [x] 比對已接受概念圖與實作截圖，記錄至少五項 fidelity ledger。
- [x] 執行 focused checks、lint、build 與既有 QA；區分本次回歸與既有基線問題。
- [x] 完成獨立程式碼與無障礙審查，修正所有 Critical/Important 發現。

## Review Evidence

### RED / GREEN

- RED：擴充 `scripts/check-mobile-workspace.mjs` 後，第一次執行因缺少 `src/hooks/useMobileVisualViewport.js` 失敗，證明 Safari viewport 契約會先攔截未實作狀態。
- GREEN：完成 viewport hook、純幾何函式、safe-area CSS、焦點層級與 standalone metadata 後，`npm run check:mobile-workspace` 通過。
- 最終靜態複核抓到 `check-custom-table-shape` 的假陽性：測試原本誤匹配容量欄位的 disabled 條件。收緊成「編輯桌型」按鈕局部契約後先產生 RED，再以 `disabled={tableLocked || seatInteractionDisabled}` 修正並轉為 GREEN。
- 巢狀 dialog 測試先證明父 modal 只比較 shared scope 會攔截全域確認框的 Tab；最上層判定改為所有 `[role="dialog"][aria-modal="true"]` 後，Node 假 DOM 與瀏覽器 nested Tab 都通過。
- 獨立 `@mobile-designer` 複核在 844×390、932×430 重現畫布首屏可見高度為 0。新增可見高度 gate 後確認根因是 mobile-only object inspector 在桌面模式仍佔固定 180px：844 的 layout 餘高 `181−180=1px`，932 為 `221−180=41px`。桌面預設隱藏該 surface、短高度改回左右欄並收合控制列後，實測分別恢復為 181px 與 221px。
- 瀏覽器 QA 曾發現抽屜聚焦後 `.seating-workspace` 被程式性捲動 `337.33px`，造成抽屜與 dock 整體上移；新增回歸契約後以行動斷點的 `overflow: clip` 修正。修正後 `scrollTop=0`，390×844 的抽屜為 y=98–764、dock 為 y=772–836。

### 瀏覽器尺寸矩陣

| Viewport | 模式 | 面板 | 結果 |
| --- | --- | --- | --- |
| 375×667 | mobile | more | 抽屜與 dock 皆在工作區內；水平溢位 0；最小 dock 目標 50.67px |
| 390×844 | mobile | more | 抽屜與 dock 皆在工作區內；水平溢位 0；工作區 `scrollTop=0` |
| 430×932 | mobile | more | 抽屜與 dock 皆在工作區內；水平溢位 0 |
| 760×900 | mobile | more | 760px 邊界仍使用手機殼層；面板完整可見 |
| 761×900 | desktop | canvas | 手機面板重設、dock 隱藏、活動抽屜數為 0 |
| 844×390 | desktop landscape | canvas | 維持桌面殼層且 dock 隱藏；24px header 留白；畫布首屏可見 181px；進階控制預設收合；水平溢位 0 |
| 932×430 | desktop landscape | canvas | 維持桌面殼層且 dock 隱藏；24px header 留白；畫布首屏可見 221px；進階控制預設收合；水平溢位 0 |
| 1440×900 | desktop | canvas | 桌面工具列與側欄保留；dock 隱藏；水平溢位 0 |

### 互動與無障礙證據

- 子層「畫布大小設定」開啟時，第一次 Escape 只關閉子 modal，`mobilePanel` 仍為 `more`；焦點回到「畫布大小設定」觸發按鈕，下一次 Escape 才關閉手機面板並回到「更多」。
- Shift+Tab／Tab 在最上層對話框內循環；關閉對話框後，手機 `region` 仍可透過底部導覽直接切換，不會被錯誤的 modal 語意隔離。
- 匯出 modal 上方再出現全域確認 dialog 時，父層 focus scope 會讓出 Tab／Escape；瀏覽器動態插入第二層 `aria-modal` 後，Tab 由第一個控制正確移至第二個控制，未跳回父 modal。
- 390px 實際量測：dock 目標最小 50.67px、收合畫布控制 `102.125×44px`；75% 時座位不可編輯且可用 `141.125×44px` 按鈕升至 85%，85% 時座位約 `44.2×44.2px` 並恢復編輯。
- AddGuest、ImportGuests 與 AutoSeatRules 的文字、URL、select、number 欄位 computed font-size 均為 16px。
- 以 mock VisualViewport 模擬 Safari 鍵盤後，root 與 modal 實測 `top=80px`、`height=480px`、`width=390px`，焦點仍位於 modal 內，底部內容可捲入。
- 橫向短視窗仍以 761px 桌面邊界為準，不顯示 mobile dock；僅啟用短高度 shell、左右 sidebar 與收合式畫布控制，不改資料或 workspace mode。
- in-app Browser 無法喚起 iOS 軟體鍵盤或產生真實 Safari pinch；以純函式覆蓋 844→480px 鍵盤縮減、offset/inset 計算與「pinch scale 不得誤判鍵盤」，並以既有 DnD／canvas gates 覆蓋 pan、pinch、取消路徑與長按拖曳契約。實機 Safari 仍屬發布前 smoke 項目。

### Fidelity ledger

| 概念 A 要素 | 實作結果 | 判讀 |
| --- | --- | --- |
| 暖白紙張、金色桌框、酒紅重點色與方格畫布 | 完整沿用既有 token 與畫布視覺 | 忠實保留 |
| 畫布為主體、工具浮於畫布上 | 桌次畫布持續佔主要可見區，控制列與 dock 採 overlay | 忠實保留 |
| 底部四個主要目的地 | 實作「畫布、賓客、物件、更多」，並加入未分配／選取摘要 | 忠實且補強資訊 |
| 半高 inspector 與拖曳提示 | 改為工作區全高抽屜、sticky 標題與 44px 關閉鍵 | 為鍵盤可見性與密集表單做的必要調整 |
| 概念圖的極簡頂部 editor toolbar | 保留產品既有品牌 header 與「總覽／賓客／群組／座位圖」分頁 | 為跨工作區導覽與最小回歸面積的刻意差異 |
| 概念圖僅顯示少量縮放控制 | 手機預設只顯示 `畫布控制 85%` 的 44px 收合鍵，需要時才展開完整視角、格線、輔助、對齊與鎖定功能 | 忠實保留極簡畫布，同時不移除進階能力 |
| 低倍率全景與可點擊座位 | 75% 以下採桌次全景選取，顯示「放大至 85% 編輯座位」；85% 起座位恢復至少 44px 的拖放／點擊目標 | 避免縮小後重疊的隱形 hitbox，維持正確命中 |

視覺證據：

- `.agents/qa_scratch/wedding-seat-safari-mobile-390-final.png`
- `.agents/qa_scratch/wedding-seat-safari-mobile-more-390-final.png`
- `.agents/qa_scratch/wedding-seat-safari-landscape-844-final.png`
- `.agents/qa_scratch/wedding-seat-desktop-1440-final.png`

### 自動驗證

通過：

- `npm run check:mobile-workspace`
- `npm run check:phase5-desktop-ux`
- `npm run check:phase4-designer-ux`
- `npm run check:phase5-dnd-refactor`
- `npm run check:canvas-undo-redo`
- `npm run check:canvas-layer-order`
- `node scripts/check-custom-table-shape.mjs`
- `node .agents/qa_scratch/safari-mobile-runtime-qa.mjs`
- `npm run lint`
- `npm run build`
- `git diff --check`（僅換行格式提示，無 whitespace error）
- production `dist/index.html` 正確產生 `/wedding_seat/site.webmanifest` 與 `/wedding_seat/app-icon.png`；本機 HTTP 回應皆為 200，未註冊 Service Worker。

完整 `npm run check:qa` 仍被既有基線問題擋住；本次相關 gate、lint 與 build 在同一輪皆通過，且下列失敗涉及的來源／測試不在本次修改檔案中：

1. Phase 10 缺少既有 `Plan/wedding-seat-local-first-phase8-cloudflare-pages.md`。
2. Phase 4 export contract、portable snapshot 與 state JSON 測試的預期值尚未納入既有 `contentOffsetY`、`centerAisleGap`。
3. Floor design export 與 PDF renderer 仍使用既有標題字串斷言。

Build 另有既有主 JS chunk 大於 500kB 的非阻塞警告。

### 最終獨立複核

- `@mobile-designer` 對最新工作樹進行唯讀複核後，確認無可重現的 Critical／Important，先前五項發現全部解除。
- 844×390、932×430 仍維持 desktop workspace：mobile nav 隱藏、header 左右 24px；初始畫布可見高度分別為 181px、221px。
- 短橫向畫布控制為 44px 收合鍵；隱藏進階控制的 rendered focusable 數量為 0，連續 24 次 Tab 均未進入。
- VisualViewport/modal、巢狀 dialog、semantic zoom、venue handles、safe-area、Designer UX、DnD 與 custom-shape gates 未回歸。
