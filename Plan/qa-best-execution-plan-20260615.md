# 婚禮排座位幫手 QA 最佳執行計畫

日期：2026-06-15  
來源：

- `Plan/qa-modification-plan-current-worktree-20260615.md`
- `Plan/qa-full-review-plan-20260615.md`

執行限制：

- 每個 Phase 只能使用一個 `.agents/agents.md` 角色。
- 不在同一 Phase 混用 `@qa`、`@engineer`、`@designer`。
- `@qa` 執行 source review 時，一次對話只能讀一個 source batch。
- 每個 Phase 必須通過 Gate 才能進入下一 Phase。
- 不因技術債順手重構；只修改已證明影響正確性、資料完整性或使用者操作的項目。

## 1. 最佳解結論

採用「證據優先、先恢復測試門檻、再修資料與匯出、最後做完整 QA」的執行順序。

第一份計畫對 source-position 匯出問題有實際重現與驗證證據，應作為最高優先級。第二份計畫提供較完整的跨層候選問題與測試案例，但其全面 source review 不符合 `@qa` 一次一批的規範，且部分項目將設計選擇或未來風險直接判定為 Critical，因此必須先經 Phase 0 驗證，不能直接全部實作。

## 2. 兩份計畫取捨

### 直接採用

| 項目 | 理由 |
| --- | --- |
| source-position 匯出幾何不一致 | 已有實際重現；預設 auto spacing 會改變桌位相對位置 |
| pairwise vector 幾何不變式測試 | 現有測試只能證明格式共用同一 layout，不能證明 layout 正確 |
| layout warning 不可靜默忽略 | 使用者必須知道匯出版面已降級 |
| DnD smoke `centerOverlayTransform` 失敗 | 已有可重現的 non-zero gate |
| 統一 `npm run check:qa` | 避免局部測試綠燈掩蓋其他回歸 |
| `toast.warning` 呼叫錯誤 | source 已確認 `App.jsx` 使用不存在的方法 |
| 10/10、四種拖放、匯出一致性、Firebase 重連測試矩陣 | 符合 `@qa` 角色核心契約 |

### 保留為「待驗證候選」

| 項目 | 驗證重點 |
| --- | --- |
| 刪除 companion 後 `partyRow.headcount` 行為 | 先定義刪除代表修改來源人數，還是暫時移除 seat-unit |
| Google Sheets 快速雙擊 concurrent fetch | 以 request count 證明是否真的重複呼叫 |
| `unassignedGuestIds` 與 `guests.tableId` 不同步 | 建立 mutation／Firebase reload 重現案例 |
| JSON backup 直接回傳 state | 驗證是否含暫態欄位、是否需要 schema version／deep clone |
| Firebase timestamp conflict | 必須用雙客戶端情境證明，不以推測修改同步策略 |
| Firebase save 失敗只寫 console | 驗證目前是否已有上層通知或 retry contract |

### 不採用或延後

| 項目 | 決策 |
| --- | --- |
| 刪除賓客後將桌內 `null` 壓到末尾 | 不採用。固定 seat index 與空座位是目前模型的一部分；壓縮會改變物理座位 |
| `importGuests` callback 直接判定為 race condition | 降級為待驗證。現有 custom setter 會同步執行 updater |
| 空座位 swap 一律禁止 | 不直接採用；需先確認 DnD flow 是否以 swap 或 move 表達空座位操作 |
| 合併 `csvExportBuilder`、拆長元件、CSS import 整理 | 延後至 correctness gate 全綠後，另立技術債計畫 |
| 手機／平板 QA | 不執行，除非使用者另行擴大支援範圍 |

## 3. 執行 Pipeline

| Phase | 唯一角色 | 目標 | Gate |
| --- | --- | --- | --- |
| 0 | `@qa` | 建立可信基線、驗證候選問題、先寫 failing tests | findings 有重現證據或正式關閉理由 |
| 1 | `@engineer` | 修復現有測試門檻與確定性小型錯誤 | baseline gate 可完整執行 |
| 2 | `@engineer` | 修復已證明的資料完整性問題 | round-trip 與 10-seat invariants 全綠 |
| 3 | `@engineer` | 修復 source-position 幾何與匯出 warning contract | PDF／SVG／PNG／prompt geometry 一致 |
| 4 | `@designer` | 完成匯出降級、鎖定移動、錯誤恢復的桌機 UX | 使用者可理解並處理風險狀態 |
| 5 | `@engineer` | 強化 Google Sheets／Firebase 可靠性 | import／sync／save failure smoke 全綠 |
| 6 | `@qa` | 分批 source review、桌機 runtime、最終核准 | 完整 QA gate 全綠且無 P0/P1 |

## 4. Phase 0：證據與失敗測試基線

唯一角色：`@qa`

### 目的

把兩份計畫中的「已證明問題」與「推測問題」分開，避免依錯誤前提修改 production code。

### 執行內容

1. 先記錄目前工作樹、現有 failing gates 與測試結果。
2. 依 `@qa` 規範逐批驗證；每次對話只讀一個 source batch。
3. 對已確認問題新增最小 failing test：
   - source-position pairwise vector invariant。
   - 不規則桌位不得被重新置中或等距排列。
   - `toast.warning` 本機模式操作不得 crash。
   - DnD overlay 正式 contract。
4. 對待驗證候選建立最小重現：
   - companion 刪除後重新匯入。
   - 快速雙擊匯入 request count。
   - unassigned pool 與 stats 一致性。
   - JSON backup round-trip 與頂層欄位。
   - Firebase save／conflict 行為。
5. 每項 findings 標記為：
   - `confirmed`
   - `rejected`
   - `needs-live-integration`
   - `deferred-technical-debt`

### 必須關閉的錯誤前提

- 固定座位中的 `null` 是空座位，不可直接壓縮。
- 不得只因程式 pattern 看起來脆弱，就在沒有失敗案例時列為資料毀損。
- 不得把 Firebase 同步策略改成另一套架構，除非有重現證據與 migration 計畫。

### 輸出

- `.agents/qa_scratch/qa-best-phase0-evidence.md`
- 可重現 failing tests
- confirmed findings 清單

### Gate

- 每個準備進入實作的項目都有 failing test 或可重現證據。
- 無證據項目已降級、關閉或移至待辦。
- 未修改 production code。

## 5. Phase 1：恢復基線與確定性修復

唯一角色：`@engineer`

### 目的

先恢復可信的測試入口，修掉不需要架構決策的明確錯誤。

### 執行內容

1. 修復 `centerOverlayTransform` production/test contract：
   - 若正式拖曳仍要求 overlay 置中，恢復 export 與行為。
   - 若正式行為已改，更新 smoke 驗證新 contract，不可刪除拖曳驗證。
2. 將 `toast.warning` 改為 `toast.warn`，並加入本機模式手動儲存 smoke。
3. 新增 `npm run check:qa`：
   - phase1 data integrity
   - phase2 Google Sheets sync
   - phase3 auto-seat/groups
   - phase4 export contract
   - phase5 DnD
   - floor design layout/export
   - floor PDF layout/renderer
   - RTDB rules
   - lint
   - build
4. 確保任一子 gate 失敗時整體回傳 non-zero。

### 非目標

- 不在此 Phase 修改 source-position 演算法。
- 不重構長元件或 CSS。
- 不改 Firebase conflict 策略。

### Gate

- `npm run check:qa` 可完整執行。
- 除 Phase 0 新增的預期 failing tests 外，既有 gates 不得失敗。
- 本機模式手動儲存不 crash。

## 6. Phase 2：資料完整性修復

唯一角色：`@engineer`

### 目的

只修 Phase 0 已確認的 state、import、JSON、unassigned 資料問題。

### 優先順序

1. guest count 與 10-seat hard limit。
2. import reconciliation 與 party/headcount 語義。
3. `guestGroups`、`lockedAssignments`、table references 清理。
4. `unassignedGuestIds` 與 `guests.tableId` 一致性。
5. JSON restore-grade round-trip。

### 實作規則

- `Table.guestIds` 維持固定 10 格與 seat index；不可壓縮空座位。
- `partyRow.headcount` 的修改必須先遵守 Phase 0 定義的產品語義。
- JSON backup 不可用硬編碼 allowlist 阻擋未來 schema；若需限制欄位，應有 schema version 或集中定義。
- 所有 mutation 必須通過 `seatingIntegrity` invariants。

### 必跑案例

- 匯入 3 人 party → 刪除 companion → 重新匯入。
- 重複來源姓名。
- headcount 空白、非法、超過 10。
- 刪除賓客／桌次後清理 group、lock、position references。
- JSON export → restore → semantic compare。
- 滿桌 10/10 與第 11 位阻擋。

### Gate

- Phase 0 中所有 confirmed data findings 已修正。
- guest total、assigned、unassigned 在 UI/state/export 一致。
- round-trip 與 data-integrity smoke 全綠。

## 7. Phase 3：source-position 與匯出契約修復

唯一角色：`@engineer`

### 目的

確保正式 PDF／SVG／PNG／prompt 不會以 `source-position` 名義輸出另一套桌位。

### 執行內容

1. default source-position 模式只允許：
   - 單一 uniform scale。
   - 單一 translate。
   - 若需要 breathing，只能是相對同一 centroid 的全域比例。
2. 禁止 default source-position：
   - 逐軸 lane recenter。
   - 各桌局部移位。
   - X／Y 獨立縮放。
   - 靜默改成 grid、等距欄列或斜線。
3. 若保留 aligned layout：
   - 使用明確 opt-in mode，例如 `aligned-grid`。
   - signature 與 UI 文案必須標示不同 mode。
4. 建立共用 warning result：
   - collision count。
   - 實際最小桌距。
   - 無法滿足的限制。
5. PDF／SVG／PNG／prompt 共用同一 geometry、signature 與 warning result。

### 核心不變式

```text
printVector(i, j) ≈ sourceVector(i, j) × uniformScale
```

### 必跑案例

- 三桌不規則且距離足夠。
- 左右不對稱。
- 主桌位於中線上方。
- stored/fallback position 混合。
- 桌號順序與空間順序不同。
- 20 桌實際婚宴版面。
- 長姓名與跨桌 label collision。

### Gate

- pairwise vector tests 全綠。
- 所有匯出格式與互動畫布桌位一致。
- 無法滿足限制時回傳 warning，不靜默重排。

## 8. Phase 4：桌機風險狀態 UX

唯一角色：`@designer`

### 目的

讓使用者能理解匯出降級、鎖定座位覆蓋與錯誤恢復，不再只靠 console 或阻斷式瀏覽器對話框。

### 執行內容

1. 為 Phase 3 warning result 建立 Traditional Chinese 匯出確認介面：
   - 顯示 collision／桌距問題。
   - 提供「返回調整」與「仍要匯出」。
   - 清楚標示 source-position 與 aligned layout 的差異。
2. 若 Phase 0 證明 `window.confirm` 影響 DnD，改為非阻斷式 React confirm UI。
3. ErrorBoundary 增加可理解的恢復操作。
4. Firebase 儲存失敗提示視覺規格，供 Phase 5 接入。

### 設計限制

- Desktop-only。
- 使用現有 design tokens，不新增 dependency。
- 所有文案使用繁體中文。
- 不在此 Phase 修改資料模型、排座演算法或 Firebase 策略。

### Gate

- 使用者可在不看 console 的情況下理解風險並選擇下一步。
- keyboard focus、取消、確認與錯誤恢復可操作。
- source-position 不會被 UI 預設切換成 aligned layout。

## 9. Phase 5：Google Sheets 與 Firebase 可靠性

唯一角色：`@engineer`

### 目的

依 Phase 0 證據修復 import concurrency、save failure 與同步衝突；不以推測重寫 persistence 架構。

### 執行內容

1. 若快速雙擊匯入可重現 concurrent fetch：
   - 使用同步 guard，例如 ref。
   - 保持 loading UI 與錯誤處理一致。
2. Firebase save failure：
   - 接入 Phase 4 的使用者提示。
   - 保留錯誤證據與可重試路徑。
3. Firebase timestamp/conflict：
   - 只實作 Phase 0 已驗證的最小修復。
   - 若需要 schema/version 變更，另立 migration plan，不在本 Phase 偷渡。
4. 保持 `db === null` 本機模式不 crash。

### 必跑案例

- 快速連按匯入，只允許一個有效 request。
- HTTP 200 但 body 為 failure，不得顯示成功。
- Firebase 斷線編輯 → 重連。
- save failure 顯示提示。
- 雙客戶端 concurrent edit；若環境無法執行，明確記錄為 production integration gate。

### Gate

- import/sync/save failure smoke 全綠。
- 本機模式、斷線與重連不遺失目前 state。
- 未引入未規劃的 Firebase schema 變更。

## 10. Phase 6：最終 QA 核准

唯一角色：`@qa`

### 目的

依 `@qa` 規範完成分批 source review、runtime 驗證與最終合成，不重用未重新驗證的舊結論。

### Source Review 批次

每次對話只能讀一個 batch，findings 寫入 `.agents/qa_scratch/`：

| Batch | 範圍 | 核心風險 |
| --- | --- | --- |
| 1 | State core／seating integrity | guest total、10-seat、reference cleanup |
| 2 | Import／party／Google Sheets | reconciliation、concurrent request、truthful sync |
| 3 | Firebase persistence | load、save、disconnect、conflict |
| 4 | Auto-seat／groups／locks | preview-first、fingerprint、locked move |
| 5 | Guest DnD／TableZone／UnassignedPool | 四種拖放、滿桌、空座位 |
| 6 | FloorPlan／table position | table drag、lock、position persistence |
| 7 | JSON／CSV／PDF／SVG／PNG／prompt | in-memory state parity、round-trip |
| 8 | App shell／Toolbar／Toast／ErrorBoundary | 錯誤回饋、操作入口 |
| 9 | Scripts／rules／package | 完整 regression gate |

### 桌機 Runtime 驗證

- 滿桌 10/10 與第 11 位。
- 同桌 reorder。
- 跨桌 move／swap。
- 桌次 → 未分配。
- 未分配 → 桌次。
- 鎖定 guest 手動覆蓋。
- import duplicate／headcount／re-import。
- JSON round-trip。
- CSV row count。
- PDF／SVG／PNG 與互動畫布桌位一致。
- 匯出 warning。
- Firebase 本機模式、斷線、重連與可執行的 concurrent 情境。
- console 無未處理 error。

### 最終 Gate

以下全部達成才可核准：

1. 無未處理 P0／P1。
2. `npm run check:qa` 全綠。
3. `git diff --check` 通過。
4. production build 通過。
5. guest total 在 UI、state、Firebase payload 與 export 一致。
6. 所有桌次最多 10 人。
7. PDF／SVG／PNG／prompt 與目前 in-memory state 一致。
8. Firebase／Google Sheets 無法 live 驗證的項目已明確列為 release gate，不得假裝完成。

### 輸出

- `.agents/qa_scratch/batch_*.md`
- `.agents/qa_scratch/qa_report.md`
- 最終核准或退回結論

## 11. 延後技術債

以下項目不阻擋 correctness release，待 Phase 6 核准後另立計畫：

- 拆分 `TableZone.jsx`、`FloorPlan.jsx`、`App.jsx`。
- 合併純透傳 export builder。
- 整理 CSS token 與 entry import。
- 進一步 code splitting 與 bundle-size 優化。
- 非阻擋式視覺微調。

## 12. Handoff 規則

每個 Phase 完成時必須留下：

1. 唯一角色名稱。
2. 修改檔案清單。
3. 新增／更新的測試。
4. 執行命令與結果。
5. 未完成或無法驗證項目。
6. 下一 Phase 的精確輸入與 Gate。

任何 Gate 失敗時，停留在當前 Phase 修正，不得提前進入下一 Phase。

## 13. Phase 1 執行 Review

日期：2026-06-16  
唯一角色：`@engineer`

### 前置狀態

- Phase 0 證據基線已完成，輸出為 `.agents/qa_scratch/qa-best-phase0-evidence.md`。
- Phase 0 新增的專用 failing-contract scripts（P0-E／P0-F／P0-G）是後續 Phase 的輸入，不納入 Phase 1 `check:qa` 聚合範圍。
- `check:floor-design-layout` 與 `check:floor-design-export` 仍保留 P0-A／P0-B failing contracts，因它們屬原 Phase 1 聚合清單中的 floor export gates，必須讓統一入口持續暴露匯出風險。

### 執行結果

- DnD overlay 正式 contract 維持 `createCenterOnPointerModifier()`；更新 Phase 5 smoke，驗證 overlay 使用最新 live pointer 並置中，不恢復已淘汰的 `centerOverlayTransform`。
- 手動儲存流程抽為可測試的 `performManualSave()`；本機模式改用既有 `toast.warn()` 契約，不呼叫 Firebase，也不會因不存在的 `toast.warning()` crash。
- 新增手動儲存 smoke，涵蓋本機模式、Firebase 成功與 Firebase 失敗三條路徑。
- 新增 `npm run check:qa` 聚合 runner；會完整執行 Phase 1 清單中的子 gate，最後只要任一子 gate 失敗就統一回傳 non-zero。
- `check:qa` 不再納入 Phase 0 專用 evidence scripts，避免把後續 Phase confirmed findings 誤判為 Phase 1 baseline 失敗。
- Windows runner 不從 Node 直接 `spawnSync('npm.cmd')`；lint 與 Vite build 直接使用已安裝 CLI，避免 `EINVAL`。

### 修改檔案

- `src/App.jsx`
- `src/utils/manualSave.js`
- `scripts/check-manual-save.mjs`
- `scripts/check-phase5-dnd-refactor.mjs`
- `scripts/check-qa.mjs`
- `package.json`
- `Plan/qa-best-execution-plan-20260615.md`

### 驗證結果

| Gate | 結果 |
| --- | --- |
| `npm run check:phase5-dnd-refactor` | Passed |
| `npm run check:manual-save` | Passed |
| `npm run lint` | Passed |
| `git diff --check` | Passed；僅既有 LF／CRLF 提示 |
| `npm run check:qa`（沙箱內） | 完整執行並回傳 non-zero；P0-A／P0-B 預期失敗，production build 因已知 `spawn EPERM` 失敗 |
| `npm run check:qa`（沙箱外） | 完整執行；production build passed，唯一失敗為 P0-A source-position vector 與 P0-B export warning guard |

### Gate 結論

- Phase 1 確定性修復已完成。
- DnD smoke、手動儲存 smoke、既有資料／同步／自動排座／匯出契約／PDF／rules／lint／build gate 均通過。
- `check:qa` 已證明可完整執行 Phase 1 聚合範圍，且任一子 gate 失敗時整體回傳 non-zero。
- `check:qa` 目前仍回傳 non-zero，但剩餘失敗只對應 Phase 0 已確認、非 Phase 1 目標的 P0-A／P0-B 匯出問題；依 pipeline 交付 Phase 3 `@engineer`。
- 不在 Phase 1 修 source-position、layout warning UI、DnD active identity、import concurrency、dashboard stale state 或 Firebase autosave failure。

### 下一 Phase 精確輸入

依 pipeline 進入 Phase 2 `@engineer`，只處理 Phase 0 已確認的資料完整性問題：

- P0-C-01：同桌交換後下一次拖曳 active identity 可能移動舊賓客。
- P0-F-01：Guest Dashboard 相信 stale `guest.tableId`，與 table seats／unassigned pool 不一致。

Phase 3 `@engineer` 再處理：

- P0-A-01／P0-A-02：default source-position 改寫 pairwise vector。
- P0-B-01／P0-B-02：匯出格式共用錯誤 geometry，且 layout warning 在正式入口被靜默忽略。

## 14. Phase 2 執行 Review

日期：2026-06-16  
唯一角色：`@engineer`

### 前置狀態

- Phase 1 已完成 baseline gate 修復，`check:qa` 可完整執行。
- 本 Phase 只處理 Phase 0 confirmed data findings：
  - P0-C-01：同桌交換後下一次拖曳 active identity 可能移動舊賓客。
  - P0-F-01：Guest Dashboard 相信 stale `guest.tableId`，與 table seats／unassigned pool 不一致。
- 不處理 Phase 3 匯出幾何／warning、Phase 5 import concurrency／Firebase autosave failure。

### 執行結果

- 新增 `resolveActiveGuestId()` / `findGuestIdAtSeat()`，drag start/end 會用目前 `tables[].guestIds` 與 seat index 解析當下座位上的實際賓客；unassigned guest card 仍 fallback 使用自己的 draggable guest id。
- `TableZone` 的 `SeatSlot` key 改為包含 `table.id`、`seatIndex`、目前 `guestId`，讓 occupied seat 在交換後重新掛載 dnd-kit draggable hook，避免保留舊 active identity。
- `GuestDashboard` 先透過 `deriveGuestTableState(state.guests, state.tables)` 建 model，賓客頁以桌內 seat map 作為分配真相，不再直接相信 stale `guest.tableId`。
- `useSeatingState` 的 `stats.assignedSeats` / `stats.unassignedSeats` 同步改用同一個 table-derived guest state，避免 dashboard rows 與 MetricRail 統計口徑不同。
- 保留 `Table.guestIds` 固定 10 格與 `null` 空座位；沒有壓縮座位、沒有改 Firebase schema、沒有改 JSON backup schema。

### 修改檔案

- `src/utils/dndDrop.js`
- `src/hooks/useGuestDragAndDrop.js`
- `src/components/TableZone.jsx`
- `src/utils/guestDashboard.js`
- `src/hooks/useSeatingState.js`
- `scripts/check-phase5-dnd-refactor.mjs`
- `scripts/check-phase1-data-integrity.mjs`
- `Plan/qa-best-execution-plan-20260615.md`

### 新增／更新測試

- `scripts/check-phase5-dnd-refactor.mjs`
  - 新增同桌交換後 chained drag regression：即使 stale active id 是交換前舊賓客，也必須解析成 seat 上目前賓客。
  - 新增 unassigned guest fallback regression。
  - 保留 live-pointer overlay 與四種基本 drop resolver smoke。
  - 加入 `SeatSlot` 不可使用 `key={i}` 的 contract，避免 occupied swap 後 stale draggable identity。
- `scripts/check-phase1-data-integrity.mjs`
  - 納入 Guest Dashboard stale `guest.tableId` regression，確認 table seat map 為 assignment truth。

### 驗證結果

| Gate | 結果 |
| --- | --- |
| `npm run check:phase0-state-json` | Passed；P0-F failing contract 已修正 |
| `npm run check:phase1-data-integrity` | Passed |
| `npm run check:phase5-dnd-refactor` | Passed；P0-C chained drag regression 已覆蓋 |
| `npm run check:phase3-auto-seat-groups` | Passed |
| `npm run lint` | Passed |
| `git diff --check` | Passed；僅既有 LF／CRLF 提示 |
| `npm run check:qa`（沙箱內） | 完整執行；資料／同步／自動排座／匯出契約／DnD／manual save／PDF／rules／lint 通過；P0-A／P0-B 預期失敗，production build 因已知 `spawn EPERM` 失敗 |
| `npm run check:qa`（沙箱外） | Production build passed；唯一失敗為 P0-A source-position vector 與 P0-B export warning guard |
| Browser desktop local-mode DnD | Passed；`P2甲` / `P2乙` 放入 1桌 seat 0/1，同桌交換後 `P2甲` 從 1桌 seat 1 拖到 2桌 seat 0，實際移動的是 `P2甲`；console 只有預期 Firebase 本機模式 warning |

### Browser 驗證限制

- Browser screenshot capture 逾時，符合既有 Browser 截圖限制；本輪以 DOM seat state、console log、互動後狀態作證據。
- Guest Dashboard stale state 是人工 constructed invariant，無法在不污染 runtime state 的情況下由 UI 直接重現；已用 Node regression 覆蓋。

### Gate 結論

- Phase 2 confirmed data findings 已修正。
- guest total、assigned、unassigned 的 dashboard/stat 口徑改由 table seat map 統一推導。
- DnD occupied-seat swap 後的下一次拖曳不再依賴舊 `active.id`。
- `check:qa` 仍回傳 non-zero，但剩餘失敗只對應 Phase 3 `@engineer` 的 P0-A／P0-B 匯出幾何與 warning contract；不屬 Phase 2。

### 下一 Phase 精確輸入

依 pipeline 進入 Phase 3 `@engineer`：

- P0-A-01／P0-A-02：default source-position 不得改寫 pairwise vector。
- P0-B-01／P0-B-02：PDF／SVG／PNG／prompt 必須共用正確 geometry，且正式匯出入口不可靜默忽略 layout warnings。

## 15. Phase 3 執行 Review

日期：2026-06-16  
唯一角色：`@engineer`

### 前置狀態

- Phase 2 已完成資料完整性修復，`check:qa` 僅剩 Phase 3 的 P0-A／P0-B 匯出問題。
- 本 Phase 只處理：
  - P0-A-01／P0-A-02：default `source-position` 不得改寫 pairwise vector。
  - P0-B-01／P0-B-02：PDF／SVG／PNG／prompt 必須共用正確 geometry，正式匯出入口不可靜默忽略 layout warnings。
- 不處理 Phase 4 的完整非阻斷式 warning UX，也不處理 Phase 5 Google Sheets／Firebase reliable save。

### 執行結果

- `buildFloorDesignLayoutModel()` 預設模式改為嚴格 `source-position`：只使用同一個 uniform scale 與 translate，保留互動畫布桌位 pairwise vector；不再預設呼叫 lane recenter／axis spacing solver。
- 保留既有 lane spacing 與 center aisle 行為，但必須明確 opt-in `layoutMode: 'aligned-grid'` 或 `autoSpacing: true`；layout signature 會標示 `mode:aligned-grid`，避免以 `source-position` 名義輸出重排後桌位。
- `source-position` 仍會計算共用 warning result：姓名碰撞、最小桌距、水平／垂直實際間距與未滿足限制，且不會為了滿足間距偷偷移動桌子。
- `useExport()` 的正式 `exportFloorPDF`、`exportFloorDesignSVG`、`exportFloorDesignPNG`、`exportFloorDesignPrompt` 都會先檢查 layout warnings；有 warning 時用繁中確認訊息讓使用者取消或繼續，不再靜默下載／列印。
- PDF 快速匯出會把已檢查的 `floorDesignLayoutModel` 傳入 `buildWeddingFloorPrintHTML()`，避免 warning guard 與實際列印 HTML 各自重算不同 geometry。
- `FloorDesignExportModal` 的 PDF 匯出同樣沿用 preview 產生的 layout model；預覽文案改為明確說明桌位依互動畫布等比例輸出，間距設定是警示門檻，不會重新排列桌位。
- AI prompt 文案移除「依桌間距設定拉開」語意，改為要求只依附件整體比例重畫，不可固定網格化或局部移動單一桌次。

### 修改檔案

- `src/utils/floorDesignLayoutModel.js`
- `src/hooks/useExport.js`
- `src/components/FloorDesignExportModal.jsx`
- `src/utils/floorDesignPromptBuilder.js`
- `src/utils/weddingFloorPrintRenderer.js`
- `scripts/check-floor-design-layout.mjs`
- `scripts/check-floor-design-export.mjs`
- `Plan/qa-best-execution-plan-20260615.md`

### 新增／更新測試

- `scripts/check-floor-design-layout.mjs`
  - 新增 default irregular `source-position` pairwise vector invariant。
  - 既有 axis spacing、center aisle、dynamic spacing 測試改為明確 `layoutMode: 'aligned-grid'`，保留 opt-in 行為。
- `scripts/check-floor-design-export.mjs`
  - dynamic spacing contract 改為明確 `aligned-grid`。
  - 新增 warning geometry parity 與正式 export guard 檢查：SVG／prompt／PDF 共用同一 signature／warnings，PNG 必須 rasterize 同一 SVG artifact，四個正式 floor export callbacks 都必須有 warning guard。

### 驗證結果

| Gate | 結果 |
| --- | --- |
| `npm run check:floor-design-layout` | Passed；default `source-position` pairwise vector invariant 全綠 |
| `npm run check:floor-design-export` | Passed；warning parity 與 export guard 全綠 |
| `npm run check:phase4-export-contract` | Passed |
| `npm run check:floor-pdf-renderer` | Passed |
| `npm run check:floor-pdf-layout` | Passed |
| `npm run lint` | Passed |
| `git diff --check` | Passed；僅既有 LF／CRLF 提示 |
| `npm run check:qa`（沙箱內） | 所有 Node／lint gates 通過；production build 因既有 Vite/Rolldown `spawn EPERM` 失敗 |
| `npm run check:qa`（沙箱外） | Passed；production build 通過，僅既有 chunk size warning |

### Subagent 限制

- 本輪依 orchestration 規則啟動兩個唯讀 explorer，但兩者都因 Codex usage limit／credits 額度失敗。
- 已先搜尋 `D:\AI知識庫\lessons\`，沒有既有 subagent quota lesson；因此改由主線完成 Phase 3，不阻塞 gate。

### Gate 結論

- Phase 3 confirmed export findings 已修正。
- default `source-position` 不再改寫桌位 pairwise vector。
- PDF／SVG／PNG／prompt builder 可共用同一 geometry、signature 與 warning result；正式快速匯出入口不再靜默忽略 warnings。
- `npm run check:qa` 已在沙箱外全綠，Phase 3 可交付。

### 下一 Phase 精確輸入

依 pipeline 進入 Phase 4 `@designer`：

- 將 Phase 3 的 warning result 做成完整桌機 UX，而不是暫時性的 blocking confirm。
- 顯示 collision／桌距問題，提供「返回調整」與「仍要匯出」。
- 清楚區分 `source-position` 與 opt-in `aligned-grid` 的語意。
- 不修改資料模型、排座演算法或 Firebase 策略。

## 16. Phase 4 執行 Review

日期：2026-06-16  
唯一角色：`@designer`

### 前置狀態

- Phase 3 已完成 `source-position` geometry 與共用 warning result；正式快速匯出入口仍使用暫時性的阻斷式確認。
- 本 Phase 只處理桌機風險狀態 UX：
  - floor export warning 的 React 確認介面。
  - 鎖定座位手動覆蓋確認。
  - ErrorBoundary 恢復路徑。
  - Firebase 儲存失敗的 visual surface。
- 不修改資料模型、floor layout 演算法、Firebase sync 策略或新增 dependency。

### 執行結果

- 新增共用 `ConfirmDialog` 與 `useConfirmDialog`，由 App 統一掛載，floor export warning 與鎖定座位覆蓋都改成非阻斷式 React confirm UI。
- `useExport()` 的 floor export warning 不再呼叫 `window.confirm`；warning dialog 顯示 `source-position`、姓名碰撞、最小桌距、未滿足限制與 `aligned-grid` 不會自動切換的說明。
- `FloorDesignExportModal` 的 warning 區塊升級成可閱讀的風險 panel；footer 在有 warning 時提供「返回調整」與「仍要列印 / 存成 PDF」或「仍要下載提示詞」。
- `useLockedSeatMoves()` 的鎖定座位手動移動改用同一套 confirm UI；取消會保留目前座位，確認才覆蓋這次手動操作。
- `dndDrop` 與 `useGuestDragAndDrop` 改為 await async move/swap，讓非阻斷式確認可正確控制 DnD 結果。
- ErrorBoundary 增加「重試畫面」與「重新整理」，移除不必要的裝飾 icon，文案不再暗示 Firebase 一定已保存。
- AppShell 增加 header-level save failure alert，包含風險說明、重試儲存與暫時關閉，供 Phase 5 接 autosave failure。
- 新增 `Plan/qa-best-phase4-designer-ux-20260616.md` 作為 Phase 4 詳細設計與驗證紀錄。

### 修改檔案

- `src/components/ConfirmDialog.jsx`
- `src/components/ConfirmDialog.css`
- `src/hooks/useConfirmDialog.js`
- `src/hooks/useExport.js`
- `src/hooks/useLockedSeatMoves.js`
- `src/utils/dndDrop.js`
- `src/hooks/useGuestDragAndDrop.js`
- `src/App.jsx`
- `src/App.css`
- `src/components/AppShell.jsx`
- `src/components/AppShell.css`
- `src/components/FloorDesignExportModal.jsx`
- `src/components/FloorDesignExportModal.css`
- `src/components/ErrorBoundary.jsx`
- `scripts/check-phase4-designer-ux.mjs`
- `scripts/check-phase5-dnd-refactor.mjs`
- `scripts/check-qa.mjs`
- `package.json`
- `Plan/qa-best-phase4-designer-ux-20260616.md`
- `Plan/qa-best-execution-plan-20260615.md`

### 新增／更新測試

- `scripts/check-phase4-designer-ux.mjs`
  - 驗證 no `window.confirm` contract。
  - 驗證 floor warning 使用 React confirm dialog、含 `source-position` / `aligned-grid` 文案與「仍要」確認語意。
  - 驗證鎖定座位覆蓋走 `requestConfirm`，不走 blocking confirm。
  - 驗證 AppShell save failure visual surface 與 ErrorBoundary recovery controls。
- `scripts/check-phase5-dnd-refactor.mjs`
  - 改為 async smoke，確保 DnD move/swap 可等待鎖定覆蓋確認結果。
- `scripts/check-qa.mjs`
  - 納入 `Phase 4 designer UX` gate。

### 驗證結果

| Gate | 結果 |
| --- | --- |
| `npm run check:phase4-designer-ux` | Passed |
| `npm run check:floor-design-export` | Passed |
| `npm run check:phase5-dnd-refactor` | Passed |
| `npm run check:manual-save` | Passed |
| `npm run check:phase4-export-contract` | Passed |
| `npm run lint` | Passed |
| `git diff --check` | Passed；僅既有 LF／CRLF 提示 |
| `npm run check:qa`（沙箱內） | Node／lint gates 通過；production build 因既有 Vite/Rolldown `spawn EPERM` 失敗 |
| `npm run check:qa`（沙箱外） | Passed；production build 通過，僅既有 chunk size warning |

### Browser 驗證結果

- 使用隔離 Vite config 啟動 `http://127.0.0.1:5184/wedding_seat/`，envDir 只有 `VITE_PASSWORD_HASH`，不載入 Firebase secrets；頁面進入本機模式且無 overlay。
- 桌次圖 PDF warning modal 顯示 warning message、`source-position`、姓名碰撞、最小桌距與 `aligned-grid` 不會自動切換；「返回調整」會 focus `floor-preview-min-gap-x`。
- AI 生圖提示詞 preview 同樣顯示 warning 決策與「仍要下載提示詞」路徑。
- 建立 `Phase4測試`，自動排座到 10 桌第 1 席，建立群組並鎖定後，以座位鍵盤 Enter 觸發「鎖定座位覆蓋」dialog；dialog 顯示「保留鎖定」與「仍要移動」。
- 點「保留鎖定」後，dialog 關閉，賓客仍在 10 桌且鎖定標記保留。
- Console 只有 Vite debug、React DevTools info 與預期 Firebase 本機模式 warning，沒有 app error。
- 測試分頁已關閉，5173／5184 dev server ports 已釋放。

### Gate 結論

- Phase 4 `@designer` 已完成。
- 使用者可在不看 console 的情況下理解匯出風險，並選擇返回調整或仍要匯出。
- `source-position` 保持預設語意，UI 不會在 warning 時自動切換成 `aligned-grid`。
- 鎖定座位覆蓋、取消與焦點路徑已驗證可操作。
- Firebase 儲存失敗只有視覺 surface，本 Phase 未修改 sync 策略；Phase 5 可接入 retry/autosave failure。

### 下一 Phase 精確輸入

依 pipeline 進入 Phase 5 `@engineer`：

- 將 AppShell save failure surface 接入 Firebase autosave failure。
- 依 Phase 0 證據處理 Google Sheets import/sync reliability。
- 保持本機模式、斷線與重連不遺失目前 state。
- 不引入未規劃的 Firebase schema 變更。

## 17. Phase 5 執行 Review

日期：2026-06-16  
唯一角色：`@engineer`

### 前置狀態

- Phase 4 已提供 AppShell 儲存失敗 visual surface，但尚未接入 Firebase autosave／flush failure。
- 本 Phase 只處理 Phase 0 confirmed reliability findings：
  - P0-E-02：快速連按匯入會觸發 concurrent fetch。
  - P0-G-01：Firebase autosave／flush failure 只寫 console，沒有使用者可見恢復路徑。
- Google Sheets sync body truthfulness 已由 Phase 2 gate 覆蓋；本 Phase 不重寫 sync parser。
- P0-G-03 RTDB 雙客戶端 conflict 維持 `needs-live-integration`；不以本機 source review 宣稱完成，也不加入 schema／revision migration。

### 執行結果

- `useGoogleSheets()` 改用 `requestInFlightRef` 作為同步 in-flight guard；同一 render／同一 tick 快速連按時，第二次 `fetchGuests()` 會直接回傳 `null`，不再依賴 React `loading` state snapshot。
- `usePersistedSeatingStore()` 新增 `saveFailure`、`recordFirebaseSaveFailure()`、`commitFirebaseSave()`、`retryFailedSave()` 與 `dismissSaveFailure()`。
- debounced autosave 與 visibility／unload flush 失敗會進入可觀測 `saveFailure` state，並保留目前瀏覽器 state 供使用者重試，不再只有 `console.error()`。
- `saveNow()` 仍會 await Firebase write 並 rethrow error，保留 Phase 1 manual-save promise contract；成功時清除 save failure。
- `useSeatingState()` 將 `saveFailure`、`retryFailedSave`、`dismissSaveFailure` 暴露給 `App.jsx`。
- `App.jsx` 將 Firebase autosave failure 接入 Phase 4 AppShell alert；重試會優先呼叫 `retryFailedSave()`，成功後清除 alert 並顯示成功 toast。
- 未修改 Firebase payload schema、RTDB rules、Google Sheets sync payload schema，也未連線寫入正式 Google Sheets 或 production Firebase。

### 修改檔案

- `src/hooks/useGoogleSheets.js`
- `src/hooks/usePersistedSeatingStore.js`
- `src/hooks/useSeatingState.js`
- `src/App.jsx`
- `scripts/check-phase0-import-party.mjs`
- `scripts/check-phase0-firebase.mjs`
- `scripts/check-qa.mjs`
- `Plan/qa-best-execution-plan-20260615.md`

### 新增／更新測試

- `scripts/check-phase0-import-party.mjs`
  - 從「偵測舊 closure pattern 才執行 failing assertion」改成正向 contract。
  - 驗證 `useGoogleSheets` 使用 ref-backed in-flight guard，fetch 前同步設為 `true`，完成時清回 `false`。
  - 模擬同一 render 連呼兩次 `fetchGuests()`，確認底層 fetch 只執行一次，第二次回傳 `null`。
- `scripts/check-phase0-firebase.mjs`
  - 移除舊 `.catch(console.error)` positive-control 期待。
  - 驗證 autosave／flush failure 會進入 observable `saveFailure` state，且有 retry／dismiss contract。
  - 驗證 `useSeatingState` 與 `App.jsx` 將 save failure 接到 AppShell retry surface。
  - 保留 RTDB concurrent conflict 的 `needs-live-integration` 訊息。
- `scripts/check-qa.mjs`
  - 納入 `Phase 5 import concurrency` 與 `Phase 5 Firebase failure recovery` gates。

### 驗證結果

| Gate | 結果 |
| --- | --- |
| `npm run check:phase0-import-party` | Passed；快速連按匯入只允許一個有效 request |
| `npm run check:phase0-firebase` | Passed；autosave／flush failure recovery contract 全綠，RTDB concurrent conflict 仍標記 live integration |
| `npm run check:manual-save` | Passed |
| `npm run check:phase2-google-sheets-sync` | Passed；HTTP 200 failure body 不會顯示成功 |
| `npm run lint` | Passed |
| `npm run check:qa`（沙箱內） | Node／lint gates 通過；production build 因既有 Vite/Rolldown `spawn EPERM` 失敗 |
| `npm run check:qa`（沙箱外） | Passed；production build 通過，僅既有 chunk size warning |

### Browser 驗證限制

- 已用隔離 Vite config 啟動 `http://127.0.0.1:5185/wedding_seat/`，envDir 只含 `VITE_PASSWORD_HASH`；HTTP 檢查確認 transformed `import.meta.env` 沒有 Firebase／Sheets secrets，因此不會寫入 production Firebase。
- Playwright bundled Chromium 缺少本機 browser binary；改用系統 Chrome headless 時，沙箱內 `spawn EPERM`，升級權限後兩次 smoke 仍逾時，未取得可用 DOM 結果。
- 已清理兩次 Playwright 暫存 Chrome 子行程與 5185 Vite server；最後 HTTP 探測確認 5185 已關閉。
- 本 Phase 的可採信驗證證據為 focused Node contracts、`npm run check:qa`、lint、build 與 `git diff --check`；Phase 6 `@qa` 需重新做桌機 runtime 驗證。

### Gate 結論

- Phase 5 `@engineer` 已完成 confirmed import／Firebase reliability findings。
- import concurrency 已由同步 ref guard 修正，並進入完整 QA gate。
- Firebase autosave／flush failure 已從 console-only 升級為 AppShell 可見 alert 與 retry／dismiss path。
- 本機模式仍維持 `db === null` no-op，不 crash；手動儲存本機模式仍使用既有 `toast.warn()` contract。
- 未引入未規劃的 Firebase schema 變更。
- RTDB 雙客戶端 concurrent edit 仍是 production integration gate，需在 live／emulator 雙客戶端環境另行驗證。

### 下一 Phase 精確輸入

依 pipeline 進入 Phase 6 `@qa`：

- 重新分批 source review，不重用舊結論。
- 驗證 `npm run check:qa`、`git diff --check`、production build、桌機 runtime。
- 將 RTDB 雙客戶端 concurrent edit 列為 live／emulator integration gate，不得以本輪 source smoke 當作完成證據。
