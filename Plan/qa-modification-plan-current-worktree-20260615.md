# 婚禮排座位幫手 QA 修改計畫書

日期：2026-06-15  
角色：`.agents/agents.md` 的 `@qa`  
範圍：目前工作樹與桌次圖 source-position 匯出契約  
限制：本次不使用子代理、不回寫知識庫；依 `@qa` 規範，本輪只審查一個 source batch。

## 1. QA 結論

目前不建議核准合併。

最主要的阻擋項是：桌次圖 layout model 雖標示為 `source-position`，但預設 `autoSpacing = true` 會把來源桌位依 X/Y 軸分組、重新置中並改成等距欄列。這會讓 PDF／SVG／PNG／prompt 匯出的桌位不再符合互動畫布，違反「匯出必須與目前記憶體／畫面狀態一致」及既有最佳解規格。

目前 floor-design 聚焦測試全部通過，但測試沒有檢查輸出桌位是否仍為同一套 uniform scale + translate，因此未攔截此回歸。

## 2. 本輪審查批次

### 已審查

Batch 15：桌次圖 source-position layout model 與匯出契約

- `src/utils/floorDesignLayoutModel.js`
- `src/utils/floorDesignSvgBuilder.js`
- `scripts/check-floor-design-layout.mjs`
- `scripts/check-floor-design-export.mjs`
- `scripts/check-phase4-export-contract.mjs`
- 相關既有 Plan 與 QA scratch findings

### 未在本輪讀取

- Auto-seat preview 新 UI source
- 其他 state、Firebase、import、DnD、一般 UI source batches
- 正式 Firebase／Google Sheets live integration
- mobile／tablet viewport

## 3. 修改建議

### P0：預設匯出會破壞互動畫布桌位

#### 問題

`src/utils/floorDesignLayoutModel.js` 的預設流程：

1. `autoSpacing` 預設為 `true`。
2. `enforceAxisLaneSpacing()` 將來源 X/Y 座標分別分組。
3. `resolveCenteredLanePositions()` 將所有 lane 重新置中、等距排列。
4. `solveTableCenters()` 將重算後的 X/Y 組合成新的桌心。
5. model 仍宣告 `layoutMode: 'source-position'`。

此流程不是全域 uniform scale／translate／proportional breathing，而是逐軸重新排版。

#### 已證明的失敗案例

使用三桌、彼此距離足夠且位置不規則的 state：

| 桌次 | `autoSpacing: false` 桌心 | 預設 auto spacing 桌心 |
| --- | --- | --- |
| a | `(50.558, 96.017)` | `(84.08, 151.08)` |
| b | `(93.641, 144.583)` | `(105, 172)` |
| c | `(156.308, 229.183)` | `(125.92, 192.92)` |

原本寬廣、不等距的相對位置被壓縮成等距斜線；`warnings` 仍為空陣列。

#### 修改方案

1. 正式匯出的預設模式改為嚴格 source-position：
   - 只允許同一套 uniform scale + translate。
   - 若需要 breathing，只允許所有桌心相對同一 centroid 使用單一全域比例。
   - 不可獨立修改單桌或分別重算 X/Y lane。
2. 若確實需要「整齊欄列」版本，建立明確不同的 opt-in 模式，例如 `layoutMode: 'aligned-grid'`：
   - UI 必須明示會調整桌位。
   - layout signature 必須包含不同 mode。
   - 不得以 `source-position` 名義輸出。
3. source-position 模式無法消除碰撞時：
   - 保留原相對位置。
   - 顯示 warning 或要求使用者回互動畫布調整。
   - 不可靜默重排。

#### 驗收條件

- 預設 PDF／SVG／PNG／prompt 的任兩桌 print vector，皆等於 source vector 乘上同一 scale。
- 任兩桌的方向、排序、距離比例不得改變。
- 缺少 `tablePositions` 的桌次才可使用 fallback。
- 不得將不規則桌位改為 grid、對角線或等距欄列。

### P1：現有測試驗證錯誤不變式

#### 問題

現有測試主要確認：

- `sourcePosition` metadata 未被修改。
- table ID／陣列順序未改變。
- 間距數值達標。
- PDF／SVG／prompt 共用同一 signature。

這些條件無法證明 `printPosition` 仍符合來源桌位。即使所有匯出格式一起輸出錯誤的新排列，測試仍會通過。

#### 修改方案

新增幾何契約 helper，對 default source-position mode 驗證：

```text
printVector(i, j) ≈ sourceVector(i, j) * uniformScale
```

至少涵蓋：

- 三桌不規則、已相隔很遠。
- 左右不對稱桌位。
- 主桌位於中線上方。
- 有 stored position 與 fallback position 混合。
- 桌號順序與空間順序不同。
- 20 桌實際婚宴版面。

另新增 negative test：任何 axis lane recenter、局部位移或獨立 X/Y scale 都必須失敗。

### P1：layout warning 會被靜默忽略

#### 問題

layout model 會產生 `floor-design-spacing-limit` warning，但目前匯出 hook 直接下載／開啟列印文件，沒有向使用者顯示：

- 無法滿足的間距。
- label collision 數量。
- 實際達成的最小間距。

因此使用者可能拿到姓名重疊或桌位被調整的檔案，卻不知道匯出已降級。

#### 修改方案

1. 匯出前檢查 `layoutModel.warnings` 與 `spacingMetrics`。
2. source-position 模式若仍有 collision：
   - 顯示 Traditional Chinese warning。
   - 提供「返回調整」與「仍要匯出」。
3. PDF／SVG／PNG／prompt 使用同一個 warning 決策。
4. 新增 smoke，證明 warning 不會被靜默忽略。

### P1：整體回歸門檻仍有失敗

#### 問題

`node scripts/check-phase5-dnd-refactor.mjs` 目前直接失敗：

```text
SyntaxError: ../src/utils/dndOverlay.js does not provide
an export named 'centerOverlayTransform'
```

此項不屬於本輪 source batch，但代表目前工作樹尚未達到可核准狀態。

#### 修改方案

1. 確認 `centerOverlayTransform` 是應恢復的 production contract，或 smoke 已過時。
2. 若 production behavior 仍需要置中 DragOverlay，恢復 export 與對應測試。
3. 若 behavior 已更改，更新 smoke 以驗證新的正式 contract，不可直接刪除驗證。
4. 納入統一 QA gate，避免只跑 floor-design checks 時漏掉此回歸。

### P2：缺少單一可執行的完整 QA gate

#### 問題

目前聚焦 scripts 分散執行。floor-design、phase4、lint、build 可通過，但 DnD smoke 同時失敗，容易造成「局部綠燈即誤判完成」。

#### 修改方案

新增 `npm run check:qa`，至少串接：

- `check:phase1-data-integrity`
- `check:phase2-google-sheets-sync`
- `check:phase3-auto-seat-groups`
- `check:phase4-export-contract`
- `check:phase5-dnd-refactor`
- `check:floor-design-layout`
- `check:floor-design-export`
- `check:floor-pdf-layout`
- `check:floor-pdf-renderer`
- `rules:check`
- `lint`
- `build`

失敗時必須回傳 non-zero exit code。

## 4. 建議實作順序

### Phase 1：凍結 source-position 幾何契約

負責角色：`@qa` + `@engineer`

1. 先新增會重現 P0 的 failing tests。
2. 定義 default source-position 的 pairwise vector invariant。
3. 決定 aligned-grid 是否為正式產品需求；若需要，必須是不同模式。

完成條件：測試可穩定攔截目前的 axis lane recenter 行為。

### Phase 2：修正 layout model

負責角色：`@engineer`

1. default source-position 移除逐軸 lane 重排。
2. 只保留 uniform transform 與可選全域 proportional breathing。
3. 保留 stored/fallback position source metadata。
4. 更新 layout signature version 與 mode。

完成條件：P0 重現案例回到來源相對位置，且所有匯出格式共用相同正確 geometry。

### Phase 3：建立明確的降級與 warning UX

負責角色：`@engineer` + `@designer`

1. 匯出前顯示 collision／spacing warning。
2. 顯示實際達成數值，不使用模糊成功訊息。
3. 使用者仍要匯出時，所有格式遵守同一決策。

完成條件：不可再靜默輸出降級版面。

### Phase 4：修復跨功能回歸門檻

負責角色：`@engineer`

1. 修復或更新 `check-phase5-dnd-refactor.mjs` 的正式 contract。
2. 新增 `check:qa`。
3. 確保每個 script 可獨立與整體執行。

完成條件：完整 QA gate 全綠。

### Phase 5：桌機 Browser 驗證

負責角色：`@qa`

1. 建立不規則桌位、左右不對稱與主桌案例。
2. 比對互動畫布與 PDF／SVG／PNG。
3. 驗證匯出前 warning。
4. 驗證 full table 10/10、姓名長字串與跨桌 collision。

完成條件：畫面與匯出桌位一致，console 無未預期 error。

## 5. 完整 QA Source Review 批次

依 `@qa` 規範，一次對話只讀一個 batch。

| Batch | 範圍 | 主要風險 |
| --- | --- | --- |
| 1 | `useSeatingState`、`seatingStateCore`、`seatingHelpers` | guest count、10-seat、state mutation |
| 2 | `usePersistedSeatingStore`、`useFirebase`、`firebase`、`seatingIntegrity` | reload、repair、concurrent sync |
| 3 | import flow、`useGoogleSheets`、`googleSheetsRows`、`importGuests`、`partyRows` | 重複匯入、headcount、reconciliation |
| 4 | Sheets payload／response、Apps Script | HTTP 200 false success、欄位契約 |
| 5 | `autoSeatPlanner` | preview fingerprint、capacity、group rules |
| 6 | auto-seat flow／modal／preview／canvas preview | preview 不得先改 state、套用一致性 |
| 7 | guest groups／lock hooks／group UI | stale reference、locked move |
| 8 | guest DnD、`dndDrop`、`dndOverlay`、DragGuestToken | 四種拖拉路徑、full table |
| 9 | FloorPlan selection／drag／viewport hooks | table position corruption |
| 10 | `FloorPlan.jsx` | canvas interaction、table lock |
| 11 | `TableZone`、GuestCard、UnassignedPool | seat target、capacity、guest disappear |
| 12 | guest dashboard／table／selectors | party vs seat-unit 統計 |
| 13 | AppShell／Dashboard／Tabs／Progress | metrics 與狀態顯示 |
| 14 | Toolbar／modals／toast／password／error boundary | destructive actions、錯誤回饋 |
| 15 | floor-design layout model | source-position、spacing、labels |
| 16 | floor-design SVG／image／prompt export | format parity、escape、warnings |
| 17 | wedding floor print layout／renderer／annotations | PDF pagination、10-seat、姓名 |
| 18 | App／main／CSS／design tokens | orchestration、desktop runtime |
| 19 | scripts／rules／package／final synthesis | regression gate、build、QA report |

## 6. 驗證矩陣

| Gate | 本輪結果 | 備註 |
| --- | --- | --- |
| `npm run check:floor-design-layout` | Passed | 未攔截 P0 幾何回歸 |
| `npm run check:floor-design-export` | Passed | 未攔截 P0 幾何回歸 |
| `npm run check:phase4-export-contract` | Passed | 證明格式一致，但可能一致地錯 |
| `npm run check:floor-pdf-layout` | Passed | 聚焦 PDF layout |
| `npm run check:floor-pdf-renderer` | Passed | 聚焦 renderer |
| `node scripts/check-phase1-data-integrity.mjs` | Passed | 基礎資料完整性 |
| `node scripts/check-phase5-dnd-refactor.mjs` | Failed | 缺少 `centerOverlayTransform` export |
| `npm run rules:check` | Passed | RTDB 規則仍為既有無 Auth 架構 |
| `npm run lint` | Passed | 本輪較早工作樹結果 |
| `npm run build` | Passed with escalation | sandbox 內 `spawn EPERM`；沙箱外成功，僅既有 chunk warning |
| `git diff --check` | Passed | 僅 LF/CRLF warning |

## 7. 核准門檻

以下條件全部達成後才可核准：

1. P0 source-position 匯出不一致已修正。
2. 新增 pairwise vector invariant tests，並證明目前失敗案例已通過。
3. layout warning 不再被靜默忽略。
4. `check-phase5-dnd-refactor.mjs` 通過。
5. `npm run check:qa` 全綠。
6. 桌機 Browser 比對互動畫布與 PDF／SVG／PNG 桌位一致。
7. full table 10/10、長姓名、碰撞案例均有證據。

## 8. Review

本次依 `@qa` 規範完成 Phase 0 盤點與一個 source batch 審查，未修改 production code。

本輪最重要的結論是：目前測試會證明所有匯出格式「共用同一 layout」，但沒有證明該 layout 仍符合互動畫布。後續修正必須先把幾何不變式寫成 failing test，再調整實作；否則容易再次出現測試全綠但匯出錯位的情況。

