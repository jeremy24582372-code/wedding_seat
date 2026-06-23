# Wedding Seat 可行但未納入新版計畫的修改報告

## 文件目的

本報告比對以下兩份文件，整理出「原始計畫中可做，但沒有被新版 Local-first 執行計畫完整納入」的修改項目，並依照 `.agents/agents.md` 的角色拆成後續可執行 Phase。

比對來源：

- `Plan/wedding_seat_current_site_update_plan_local_google_sheet_no_mobile_origin.md`
- `Plan/wedding_seat_current_site_update_plan_local_google_sheet_no_mobile.md`
- `.agents/agents.md`
- `.agents/context.md`

角色來源說明：本專案根目錄沒有 `AGENTS.md` 檔案；此處依實際存在的 `.agents/agents.md` 角色為準：`@pm`、`@engineer`、`@designer`、`@release`、`@qa`。

## 篩選準則

列入本報告的項目必須同時符合：

- 原始計畫已提出。
- 方向上可行，且不必推翻目前 Local-first 公開版架構。
- 沒有被新版主計畫或 Phase 0-10 產物完整納入。
- 可由單一 `.agents/agents.md` 角色在一個 Phase 內負責。

以下不列入本報告：

- 手機版與平板版支援，因新版檔名與專案脈絡已明確是 `no_mobile`。
- 公開版 Firebase persistence、雲端同步、多人協作、Google OAuth / Drive 寫回，因與公開版 Local-first 邊界衝突。
- 付費會員制，因原始計畫也列為可延後，且目前 Donate 已走獨立 spike。
- 依最新範圍決策，不做 G3 賓客欄位擴充、G14 角色式匯出、G15 印刷輸出、G21 Safari 完整相容性。
- Cloudflare Pages 遷移、Local-first persistence、多活動、完整備份、基礎衝突檢查、Donate 技術 spike，因已在新版 Phase 0-10 納入或完成。

## 差異摘要

| 編號 | 原始計畫可行項目 | 新版計畫狀態 | 後續建議 |
| --- | --- | --- | --- |
| G1 | 活動建立欄位深化：活動類型、預估人數、桌數、每桌預設人數、桌型、只排桌號 / 排到座位 | 新版只保留基本 activity metadata | 放入資料模型與入口 UX 後續 Phase |
| G2 | 範例活動、模板中心、新手導覽、操作提示 | 新版有入口與本機提示，但沒有模板 / 導覽系統 | 放入 onboarding Phase |
| G4 | 賓客操作：批次新增、複製、完整搜尋 / 篩選 | 新版保留既有管理，未列完整操作集 | 可做操作 UX，但不新增 G3 欄位 |
| G5 | 群組欄位：顏色、圖示、優先順序、拆桌規則、每桌最少人數、靠近 / 避開區域 | 新版保留既有 `guestGroups`，但未完整產品化 | 拆成群組規則模型與群組 UX |
| G6 | 群組統計：已安排、未安排、分布桌數、是否拆桌、是否違規 | 新版衝突檢查有 same-table 基礎，但沒有完整群組統計面板 | 併入群組 UX |
| G7 | 桌型自訂：長桌、方桌、橢圓桌、主桌、自訂桌、只指定桌號 | 新版目前以 round / 10 seats 作為 legacy default | 需先做 table schema，再做畫布 UI |
| G8 | 每桌容量自由度：每桌 2-16 人、預設容量、最大容量、容量狀態 | 新版仍以 10 人桌作為預設模型 | 升級為 per-table capacity；10 人只作預設值 |
| G9 | 場地元素：舞台、紅毯、入口、收禮桌、拍照背板、投影幕、柱子、走道等 | 新版保留 floor export visual，未做可編輯場地元素 | 可作為 floor planning 模組 |
| G10 | 桌位指派深化：批次移動群組、鎖定完成桌位、顯示該桌餐食 / 備註 | 新版有基本鎖定與拖拉，不含完整桌位工作台 | 與 table / canvas model 一起處理 |
| G11 | 進階自動排座：不可同桌、靠近 / 避開場地區域、群組拆分、每桌混合程度 | 新版 Phase 6 明確只做基礎 conflict checker，不做距離最佳化 | 放在 advanced rules Phase；不依賴 G3 新賓客欄位 |
| G12 | 進階衝突檢查：不可同桌、群組距離、場地區域偏好、空桌過多、人數不足等 | 新版只做 MVP 風險集合 | 放在 advanced conflicts Phase；不依賴 G3 新賓客欄位 |
| G13 | Excel 檔案上傳、欄位對應、匯入預覽、公開 Google Sheets CSV 連結 | 新版保留 SheetJS / 貼上 / CSV 類流程，但未完整列出 import wizard | 做成匯入產品化 Phase |
| G16 | 備份提醒條件：建立活動後、大量匯入後、修改次數、超過 7 天未備份、清除前 | 新版有備份提醒，但未完整定義 trigger engine | 做成 backup safety Phase |
| G17 | 匯出檔加密 | 新版明確延後 | 可做，但必須先定義密碼遺失與相容性 UX |
| G18 | 使用者資料清除：匯出後刪除、清除全部本機資料、二次確認、不可復原提示 | 新版有危險操作提醒，但未完整做資料清除中心 | 併入 backup / privacy Phase |
| G19 | 視覺、可讀性與無障礙基礎清單 | 新版有桌面 UX，但沒有完整 a11y audit phase | 做成 design hardening Phase |
| G20 | Donate 前端產品化、付款完成 / 失敗頁、訂單紀錄、正式金流驗證 | 新版只完成 server-side 技術 spike，未接公開 UI / 真實收款 | 拆 Donate productization / release / QA |

## 建議後續 Phase

### Phase P0：`@pm` 後續範圍鎖定

目標：把本報告轉成可排程的 post-MVP roadmap，避免一次塞回新版主計畫。

工作內容：

- 讀 `.agents/context.md`、本報告與兩份來源計畫。
- 將剩餘 G 項目分成 `Must / Should / Later`，並明確標示 G3、G14、G15、G21 不做。
- 決定是否優先做「活動 / 桌位資料模型深化」或「匯入產品化」。
- 明確保留 Local-first、desktop-only、Google Sheets import-only 邊界。
- 建立每個後續 Phase 的 stop condition。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-scope-lock.md`

驗收：

- artifact 明確標示不做 mobile / cloud sync / Google write-back。
- 每個後續 Phase 都只有一個 owner role。
- 沒有把 Donate、匯入、場地元素混進同一個工程 Phase。
### Phase P1：`@engineer` 活動資料模型深化

目標：先讓資料結構能承載原始計畫的活動設定，不新增 G3 賓客欄位，不先改大 UI。

工作內容：

- 擴充 `EventRecord`：活動類型、預估人數、桌數、每桌預設人數、桌型預設值、排桌號 / 排座位模式。
- 保留既有 guest / party row schema，不加入 G3 的稱謂、過敏、行動不便、兒童等新欄位。
- 加入 migration helper，舊活動載入時安全補 default。
- 保持 portable snapshot restore-grade。
- 不新增雲端同步欄位。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase1-data-schema.md`

驗收：

- 舊備份可匯入。
- 新活動欄位可 export -> import -> compare。
- `npm run check:portable-snapshot`
- `npm run check:qa`
- `npm run build`

Gate：

- 若 schema 擴充造成舊活動或 current event 載入失敗，不得進 P2。
### Phase P2：`@designer` 活動 / 賓客操作 UX

目標：將 P1 的活動欄位與 G4 賓客操作補成可理解、可維護的桌面 UI，不新增 G3 賓客欄位。

工作內容：

- 調整活動建立 / 編輯表單。
- 調整既有賓客新增 / 編輯表單的操作流程，但不新增 G3 欄位。
- 增加搜尋、篩選、批次新增、複製賓客等操作入口。
- 操作很多時使用分段、摺疊或 tabs，避免表單變成長清單。
- 所有 user-facing copy 使用繁體中文。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase2-guest-ux.md`

驗收：

- 桌面 1366x768 可完成建立活動、建立賓客、編輯活動欄位、搜尋 / 篩選賓客。
- 不產生橫向 overflow。
- `npm run lint`
- `npm run build`
- 桌面 Browser smoke。
### Phase P3：`@engineer` 群組規則與統計模型

目標：將原始計畫的群組規則升級為 pure state utility，而不是先做 UI。

工作內容：

- 擴充 `guestGroups`：顏色、圖示、優先順序、備註、必須同桌、允許拆桌、拆桌最少人數、希望靠近 / 避開區域。
- 建立 group stats utility：總人數、已安排、未安排、分布桌數、是否被拆桌、是否違反規則。
- 保持 existing same-table / nearby / separate semantics 相容。
- 加入 focused smoke tests。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase3-group-model.md`

驗收：

- group stats 與實際 table state 一致。
- 舊 `guestGroups` 可 migration。
- `npm run check:qa`
- `npm run build`

### Phase P4：`@designer` 群組規則與統計 UX

目標：讓使用者能看懂群組規則與群組違規狀態。

工作內容：

- 強化群組管理頁。
- 顯示群組統計、拆桌狀態、違規提示。
- 設計顏色 / 圖示 / 優先順序控制。
- 避免把群組規則塞進座位圖主要操作區造成干擾。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase4-group-ux.md`

驗收：

- 桌面 Browser smoke 覆蓋群組建立、規則修改、統計更新。
- 規則狀態不只靠顏色表示。
- `npm run lint`
- `npm run build`

### Phase P5：`@engineer` 桌型、容量與場地元素模型

目標：先建立 table / venue element 的資料模型，將桌位容量從固定 10 人升級為每桌可設定 2-16 人，並為可編輯場地元素與多桌型做基礎。

工作內容：

- 定義 table type：round、long、square、oval、head、custom、table-only。
- 定義 per-table capacity：允許 2-16 人，10 人作為預設值；載入舊桌位時補 `capacity: 10`。
- 更新 seating integrity、capacity checker、auto-seat candidate selection 與 export 派生邏輯，改用每桌 capacity 判斷。
- 新增 venue elements schema：stage、aisle、entrance、exit、gift table、photo backdrop、screen、pillar 等。
- 支援桌位鎖定、桌位複製、桌位刪除與容量狀態 utility。
- 不改 floor export visual language，除非 schema 必須銜接。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase5-floor-model.md`

驗收：

- 舊桌位資料 migration 後仍是 round / capacity 10。
- 每桌 capacity 可設定 2、10、16 並正確阻擋超收。
- capacity checker 不會破壞 unique guest location。
- `npm run check:qa`
- `npm run build`

Gate：

- 若 per-table capacity 造成座位狀態、匯出或 auto-seat 與實際桌位容量不一致，不得進 P6。
### Phase P6：`@designer` 桌型與場地元素畫布 UX

目標：把 P5 模型變成可操作的桌面場地配置體驗。

工作內容：

- 新增桌型選擇、容量狀態、場地元素工具列。
- 支援新增、拖拉、鎖定、刪除、複製場地元素。
- 顯示桌內名單與容量摘要。
- 支援批次移動群組的入口設計，但不在本 Phase 實作複雜 auto-seat。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase6-floor-ux.md`

驗收：

- 桌面 1366x768 可操作桌型與場地元素。
- 不阻斷既有拖拉排座。
- `npm run lint`
- `npm run build`
- 桌面 Browser smoke。

### Phase P7：`@engineer` 進階自動排座與衝突檢查

目標：在既有 preview-first auto-seat 上加入原始計畫的進階規則，但仍保持先預覽、後套用。

工作內容：

- 新增不可同桌、希望靠近 / 避開場地區域、群組拆分、每桌混合程度等規則。
- 新增空桌過多、人數不足、群組距離或場地區域偏好未滿足等 conflicts。
- 若 P5/P6 尚未提供可靠座標，距離型規則只能列為 manual review，不得假裝已自動判斷。
- 衝突結果分 severity：嚴重問題、建議調整、提醒事項、已完成項目。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase7-advanced-conflicts.md`

驗收：

- focused smoke tests 覆蓋每個新 conflict type。
- auto-seat preview 關閉不改 state。
- `npm run check:phase6-conflicts`
- `npm run check:qa`
- `npm run build`

### Phase P8：`@engineer` 匯入產品化

目標：補上原始計畫的完整 import wizard，而不是只依賴目前貼上與既有匯入。

工作內容：

- 支援 `.xlsx` 檔案上傳。
- 支援公開 Google Sheets CSV link。
- 新增欄位對應、匯入預覽、重複姓名、空白資料、格式錯誤檢查。
- 保持 Google Sheets import-only，不增加 OAuth 或 write-back。
- 匯入大量資料後觸發備份提醒事件。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase8-import-wizard.md`

驗收：

- `.xlsx` / CSV / pasted table / Google Sheets URL 都走同一 normalization contract。
- 錯誤檔案有明確錯誤訊息。
- `npm run check:qa`
- `npm run build`

### Phase P9：`@engineer` 備份安全、加密匯出與本機資料清除

目標：把 Local-first 的資料風險處理完整化。

工作內容：

- 新增備份提醒 trigger engine：建立活動後、大量匯入後、修改次數、超過 7 天未備份、清除前。
- 新增加密 JSON 匯出。
- 新增匯出後刪除、清除全部本機資料。
- 二次確認與不可復原狀態由資料層提供可測 contract。
- 不把加密密碼存進 app state。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase9-backup-safety.md`

驗收：

- 加密檔可用正確密碼還原，錯誤密碼不改 current activity。
- 清除全部本機資料前後狀態可驗證。
- `npm run check:portable-snapshot`
- `npm run check:qa`
- `npm run build`

### Phase P10：`@designer` 模板、新手導覽、操作提示與無障礙硬化

目標：降低第一次使用門檻，並補齊原始計畫的可讀性與無障礙項目。

工作內容：

- 新增模板中心：小型 / 一般 / 大型婚宴、公司尾牙、家族聚餐、餐廳包場、只排桌號。
- 新增第一次使用導覽：建立活動、匯入賓客、建立群組、排座、衝突檢查、匯出備份。
- 新增操作提示：匯入、群組規則、座位圖拖拉、自動排座、衝突結果、匯出。
- a11y hardening：label、focus state、鍵盤可操作、狀態不只靠顏色、圖示輔助文字。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase10-onboarding-a11y.md`

驗收：

- 桌面 Browser smoke 覆蓋第一次使用路徑。
- 表單欄位都有 label。
- 主要鍵盤操作可達。
- `npm run lint`
- `npm run build`

### Phase P11：`@engineer` Donate 訂單生命週期產品化

目標：在既有 Donate spike 上補上正式產品化所需的後端狀態，不接觸排座資料。

工作內容：

- 選擇 KV 或 D1 儲存 Donate order。
- 儲存訂單編號、金額、建立時間、付款狀態、綠界交易編號、付款方式、錯誤訊息。
- ReturnURL / notification / status 查詢流程完整化。
- 保持 Donate functions 不 import `src/`，不讀取 IndexedDB 或 AppState。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase11-donate-orders.md`

驗收：

- stage notification 可更新 order status。
- HashKey / HashIV 不在前端 bundle。
- order record 不含 guest / table / activity data。
- Donate API focused smoke 通過。

### Phase P12：`@designer` Donate 前端產品化

目標：把 Donate 從技術 spike 變成公開版可理解的自願贊助流程。

工作內容：

- 新增贊助開發者入口。
- 新增金額選擇與自訂金額。
- 新增付款完成 / 失敗 / 查詢中頁面。
- 新增 Donate 隱私說明。
- 避免公益捐款、捐款抵稅、公益收據等文案。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase12-donate-ux.md`

驗收：

- Donate UI 不要求登入。
- 不暗示付款會影響排座功能。
- `npm run lint`
- `npm run build`
- 桌面 Browser smoke。

### Phase P13：`@release` Donate Release Hardening

目標：處理正式上線前的 deployment、secrets 與實際金流驗證。

工作內容：

- 設定 Cloudflare Pages secrets。
- 驗證 ECPay stage merchant 實際導轉。
- 規劃 prod merchant 切換與 rollback。
- 驗證前端 bundle 不含 secrets。
- 記錄 source branch、commit、target URL、verification result。

輸出 artifact：

- `Plan/wedding-seat-post-mvp-phase13-release-hardening.md`

驗收：

- stage Donate 實際付款導轉可完成。
- Cloudflare production / preview env 安全。
- `npm run check:qa`
- production URL smoke。

### Phase P14：`@qa` Post-MVP Final QA

目標：對 P1-P13 的後續功能做最終 QA，不把原 MVP gate 當成足夠證據。

工作內容：

- 依 source-review batch 檢查資料模型、匯入、衝突、Donate、release env。
- 驗證 export -> import -> compare。
- 驗證新欄位 migration。
- 驗證 Donate 不讀取排座資料。

輸出 artifact：

- `.agents/qa_scratch/post_mvp_final_qa.md`
- `Plan/wedding-seat-post-mvp-phase14-final-qa.md`

驗收：

- 無 P0 / P1 才能公開宣稱 post-MVP 功能完成。
- P2 必須列 release note。
- `npm run lint`
- `npm run check:qa`
- `npm run build`
- `git diff --check`

## 建議優先順序

建議不要一次執行 P1-P14。下一輪最有價值的排序是：

1. P0：先由 `@pm` 鎖定後續 scope。
2. P1-P4：先補活動資料模型、賓客操作、群組規則與 UX，因為這些會影響匯入與衝突檢查。
3. P8：再做 import wizard，直接提高名單整理效率。
4. P10：補模板、新手導覽與 a11y，降低一般使用者門檻。
5. P5-P7：桌型、2-16 人容量、場地元素與 advanced conflicts 較大，應在活動 / 群組模型穩定後再做。
6. P9：加密備份與清除中心有資料風險，應等 schema 穩定後做。
7. P11-P13：Donate 產品化與正式金流上線必須獨立於排座主線。
8. P14：最後由 `@qa` 做 post-MVP final gate。

## Review

本報告只整理「可做但未完整納入新版計畫」且仍在最新範圍內的後續項目。新版 Local-first 主計畫已覆蓋免登入、IndexedDB、多活動、完整備份、基礎衝突檢查、Cloudflare Pages、Donate spike 與公開版 final QA，因此不重複列為缺口。G3、G14、G15、G21 依最新決策不做；G8 改為每桌 2-16 人的 per-table capacity。後續若要執行，應先從 P0 scope lock 開始，並維持一個 Phase 只由一種角色負責。

## Execution Status 2026-06-23

依使用者要求，本報告 P0-P14 已在同一主流程中完整執行；未使用子代理或子查詢，各 Phase 依 `.agents/agents.md` 的對應角色職責切換執行。

- P0-P12：本機產品實作、對應 phase artifact 與 focused / aggregate QA 已完成。
- P13：release hardening 的 repo-local 與 config gate 已完成；實際 ECPay stage 付款導轉與 Cloudflare production smoke 仍需部署環境的 secrets、`DONATE_ORDERS` binding 與 ECPay merchant 才能執行。
- P14：Post-MVP final QA artifact 已建立於 `.agents/qa_scratch/post_mvp_final_qa.md`，本機 gate 通過。

最終驗證：

- `npm run check:phase9-donate-spike`
- `npm run lint`
- `npm run check:qa`
- `git diff --check`

所有上述命令已通過；`npm run check:qa` 的 production build 僅保留既有 Vite chunk size warning。
