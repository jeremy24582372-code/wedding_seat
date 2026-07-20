# Safari 行動版新手引導優化任務

**目標：** 依 `@mobile-designer` 契約，將既有 15 步新手引導改為適合 iPhone Safari Visual Viewport 的底部教練面板，修正 inert／hidden 目標、Modal 焦點圈與卡片遮擋，同時維持 `761px` 以上桌面介面及所有資料契約。

## 已確認設計

- 保留 15 步順序，分為「建立活動」、「熟悉工作區」、「輸出桌次圖」、「保護資料」四章。
- `760px` 以下與短版粗指標橫向畫面使用不透明底部教練面板；`761px` 以上保留桌面浮動卡。
- 第 2 至 15 步只顯示高亮框，不加入 dim mask；第 1 步使用透明互動阻擋層與底部表單 Sheet。
- 教練面板與高亮目標共用既有 handler，不以 DOM `.click()` 或固定延遲驅動流程。
- 「結束引導」與 Escape 都永久完成；不新增續看進度 key。
- 不新增 npm dependencies，不改 IndexedDB、活動、座位、備份、Snapshot 或匯出 schema。

## 執行清單

- [x] 建立 App onboarding 協調器與單次 action/result 契約。
- [x] 重構 15 步資料、成功判定、目標解析與錯誤重試。
- [x] 完成手機底部 coach、章節進度、safe-area 與 VisualViewport 版型。
- [x] 在活動、匯出選項、桌次圖 Modal 加入 coach dock 與焦點整合。
- [x] 保留導覽第一步新人名稱，不被範例匯入覆寫。
- [x] 新增 `check:onboarding-mobile`，完成 focused gates、lint、build 與 QA。
- [x] 驗證 375、390、430、760、761、短橫向及桌面視窗；短橫向 coarse 分支由 source gate 覆蓋，實際 Browser runtime 僅提供 pointer:fine。
- [x] 補上 Review Evidence 與最終差異檢查。

## 實作摘要

- `App` 成為唯一的 onboarding coordinator，使用 `runId + commandId + stepId`、單次 claim、過期結果忽略與 cancel cleanup。
- EventManager、Toolbar、FloorDesignExportModal 以 imperative intent 直接沿用既有 handler，保留 Safari 使用者啟用鏈。
- Overlay 改為 VisualViewport-aware bottom coach／desktop floating card，加入 5 秒目標等待、可視候選篩選、Retry、章節進度與單一 polite live region。
- Modal 內目標會把 coach portal 到 `data-onboarding-coach-host`；活動表單聚焦活動名稱輸入，其餘步驟聚焦導覽標題。
- MobileWorkspace Dock 在座位圖導覽期間同時 `hidden`、`inert`、`aria-hidden`，並以 `--onboarding-coach-height` 保留工作區底部空間。
- 範例匯入沿用既有 settings 儲存流程，僅在 onboarding 選項中合併第一步新人名稱。
- PNG 與完整備份只在既有成功事件後前進；取消／錯誤保留原步並允許重試。

## Review Evidence

### Reviewer 收斂

- 邏輯 reviewer 找到重新啟動時 `commandId` 撞號，以及已解析目標消失後未重啟 5 秒計時兩項問題。
- command claim 已改為 `runId:commandId` 複合鍵，focused gate 會實際驗證同 run 拒絕重複、不同 run 接受相同 command ID。
- 目標消失後會返回 `finding`、重啟 5 秒計時，執行前也再次驗證目標；EventManager 另加表單已關閉時拒絕建立的防線。
- UI／a11y reviewer 確認 polite live region 只播報步數、不重複已聚焦標題；桌面活動 Modal 的 docked coach 也加入 VisualViewport 高度上限與表單捲動列。
- 兩位 reviewer 完成針對性復核，以上項目均已關閉，無新增 blocker。

### 基準與幾何

- 舊版 390×844 活動 Modal 與導覽卡重疊約 90,216 px²，卡片超出可視範圍。
- 新版 390×844：
  - 第 2 步 coach：366×214.8，VisualViewport 內，目標交集 0，水平溢位 0。
  - 第 4 步活動 Modal：coach portal 到 panel，名稱欄交集 0，panel 四邊位於 viewport 內。
  - 第 7 步 More Sheet：coach／匯入範例目標交集 0；Dock 的 hidden、inert、aria-hidden 均由實際 DOM 確認。
  - 第 10 步桌次圖 Modal：只有 1 個可見 `floor-preview-generate`，coach／目標交集 0。

| 視窗 | Layout | Coach 在 VisualViewport | 水平溢位 | 目標交集 | 最小按鈕高度 |
|---|---|---:|---:|---:|---:|
| 375×667 | bottom | 是 | 0 | 0 | 44px |
| 390×844 | bottom | 是 | 0 | 0 | 44px |
| 430×932 | bottom | 是 | 0 | 0 | 44px |
| 760×900 | bottom | 是 | 0 | 0 | 44px |
| 761×900 | floating | 是 | 0 | 0 | 44px |
| 1440×900 | floating | 是 | 0 | 0 | 44px |
| 844×390、932×430 | Browser 回報 pointer:fine | 是 | 0 | 不作 coarse 分支判定 | 44px |

### 完整互動流程

- 390×844 從第 1 步走完 15 步，完成活動建立、範例匯入、Mobile More Sheet、匯出 chooser、桌次圖預覽、PNG 下載、備份取消重試與最終備份成功。
- 範例預覽實際顯示 `Jeremy and Yuri`，回到總覽仍顯示 `Jeremy & Yuri`，確認新人名稱保留。
- 第 15 步取消備份後仍停在 15/15 並重開匯出選項；不加密匯出成功後 Overlay 才關閉。
- 完成後重新整理不再自動顯示；Escape 會清除 Overlay／Modal／coach CSS 變數並把焦點返回「新手引導」按鈕。
- 活動表單聚焦 `#event-details-name`；匯出及桌次圖 Modal 的導覽標題位於 modal focus scope 內。
- 重新載入後瀏覽器 console 無新增 warning／error。

### 自動化驗證

| 驗證 | 結果 |
|---|---|
| `npm run lint` | PASS |
| `npm run build` | PASS（完整 QA 內 production build） |
| `npm run check:onboarding-mobile` | PASS |
| `npm run check:phase2-entry-ux` | PASS |
| `npm run check:overview-mobile` | PASS |
| `npm run check:mobile-workspace` | PASS |
| `npm run check:mobile-floor-export` | PASS |
| `npm run check:phase4-designer-ux` | PASS |
| `npm run check:taste-ui` | PASS |
| `git diff --check` | PASS |
| `npm run check:qa` | 本次所有 gates、lint、production build PASS；aggregate 最後仍被既有缺檔 `Plan/wedding-seat-local-first-phase8-cloudflare-pages.md` 阻擋 |

### 尚需真實裝置驗收

- 需由真實 iPhone Safari 補跑直向／橫向、軟鍵盤開關、地址列收合、瀏海 safe-area 與主畫面模式。
- 目前 in-app Browser 無法把 viewport capability 切成 `pointer: coarse`，因此短橫向 compact 分支已由 media-query/source gate 驗證，但未冒充真機結果。
- 建立活動失敗、預覽失敗、PNG 失敗與備份失敗的停留／重試路徑已有 coordinator contract 與 source gate；本輪 runtime 實際演練備份取消，未注入其餘三種人工故障。

## Final Review

- 實作未新增依賴、未更動資料格式、未改單一 Toolbar／畫布資料路徑。
- 桌面版只共用可靠目標解析、結果判定、焦點與錯誤處理；761px 分界已由 rendered geometry 驗證。
- 使用者原有 FloorDesignExportModal 文案與 floorDesignSvgBuilder 變更均保留。
- 最終 reviewer 修正後已重跑完整 `check:qa`；所有功能 gates、lint 與 production build 仍通過，僅保留既有 Phase 10 缺檔阻擋。
