# 婚禮排座位幫手 — QA 全面審查修改計畫書

日期：2026-06-15
角色：`.agents/agents.md` 的 `@qa`
範圍：全源碼跨層審查（State / Firebase / Import / DnD / Export / UI）
前置閱讀：`.agents/context.md`、既有 `qa-modification-plan-current-worktree-20260615.md`

---

## 0. 審查摘要

本次以 @qa 角色一次走讀全部關鍵源碼（hooks×13、utils×28、components×22、App/main/firebase），交叉比對 `context.md` 各項契約。以下列出所有發現，按嚴重度排序（🔴 Critical / 🟡 Warning / 🔵 Info），並在每項後附修改建議與驗收條件。

> [!IMPORTANT]
> 已知項目：`Plan/qa-modification-plan-current-worktree-20260615.md` 中 P0（source-position 匯出幾何不一致）、P1（測試不驗不變式、warning 被吞、DnD smoke 失敗）、P2（缺統一 QA gate）仍有效，本計畫不重複但引用之。

---

## 1. 🔴 Critical — 資料完整性與正確性

### C-1：`removeGuest` 在桌上留下 `null` 洞而非壓縮座位

**檔案**：[useSeatingState.js](file:///d:/Wedding/排座位/src/hooks/useSeatingState.js#L66-L69)

**問題**：
```js
guestIds: t.guestIds.map(id => (id === guestId ? null : id)),
```
刪除賓客後，桌次 `guestIds` 陣列中留下 `null` 佔位。這本身不算 bug（座位是固定位置概念），但會造成：
- 桌次看起來只坐了 8 人卻顯示「剩 1 位」（因為 null 佔了 slot）
- `filledCount` 計算正確（filter Boolean），但 seat index 混亂
- 後續匯入同一桌的新賓客會被塞到第一個 null slot，而不是連續排列

**影響**：視覺混亂 + 匯入自動桌次安排會散佈到非連續座位。

**修改建議**：
1. 刪除賓客後將 `null` 壓到陣列末尾（保持已坐賓客的相對順序不變）
2. 或者，如果「座位有固定位置」是設計意圖（即 seat index = 物理座位），則此行為正確但需在 UI 明確標示空座位，不應計入容量問題

**驗收條件**：
- 刪除中間座位賓客 → 其餘賓客相對順序不變
- `filledCount` 與 UI 顯示一致
- 匯入自動安排只用空位，不跳過中間 null

---

### C-2：`importGuests()` 的 `setState` callback 內讀 `importResult` 有 race condition

**檔案**：[useSeatingState.js](file:///d:/Wedding/排座位/src/hooks/useSeatingState.js#L235-L253)

**問題**：
```js
const importGuests = useCallback((guestList) => {
    let importResult = { ... };
    setState(prev => {
      const { nextState, result } = applyGuestImport(prev, guestList);
      importResult = result;  // mutation inside setState callback
      return nextState;
    });
    return importResult;  // reads mutated value synchronously
}, [setState]);
```

`usePersistedSeatingStore` 的 `setState` 是同步執行 updater 並立即 commit（`stateRef.current = next; setStateRaw(next)`），所以 `importResult` 實際上在 `return` 前就被正確賦值了。**但**這個 pattern 依賴實作細節——如果未來改用 React 18 的 batched `setState` 或任何非同步 scheduler，此處就會 break。

**影響**：目前正常運作，但脆弱的時序依賴。

**修改建議**：
把 `applyGuestImport` 的呼叫拉到 `setState` 外面，先計算 nextState 和 result，再 `setState(nextState)`：

```js
const importGuests = useCallback((guestList) => {
  const prev = stateRef.current;
  const { nextState, result } = applyGuestImport(prev, guestList);
  setState(nextState);
  return result;
}, [setState, stateRef]);
```

**驗收條件**：
- 匯入後 toast 顯示正確的 added / updated / skipped 數字
- 不再依賴 setState callback 內的 side-effect mutation

---

### C-3：`jsonExportBuilder` 未篩選或深拷貝 state，可匯出內部實作細節

**檔案**：[jsonExportBuilder.js](file:///d:/Wedding/排座位/src/utils/jsonExportBuilder.js)

**問題**：
```js
export function buildJsonBackup(state) {
  return state ?? {};
}
```

直接回傳整個 state 物件引用。JSON export 的定義是「restore-grade AppState backup」（context.md），但：
1. 序列化會包含任何未來新增的內部欄位（例如 `_sourceHeadcountStatus` diagnostic 資料）
2. 沒有過濾掉不需要持久化的暫態
3. 直接引用 → 如果下游修改了回傳值，會直接 mutate state

**影響**：JSON 備份可能包含多餘或內部資料；潛在的 state mutation 風險。

**修改建議**：
只選擇 context.md 列出的 AppState 欄位做 structured clone：
```js
export function buildJsonBackup(state) {
  if (!state) return {};
  return {
    guests: state.guests,
    tables: state.tables,
    tablePositions: state.tablePositions ?? {},
    unassignedGuestIds: state.unassignedGuestIds ?? [],
    partyRows: state.partyRows ?? [],
    guestGroups: state.guestGroups ?? [],
    seatingRules: state.seatingRules ?? {},
    lockedAssignments: state.lockedAssignments ?? {},
    lastSaved: state.lastSaved,
  };
}
```

**驗收條件**：
- JSON export 只包含 context.md 定義的 9 個頂層 key
- 匯出 → 匯入 round-trip 後 state 語義相同

---

### C-4：`removeGuest` 不更新 `partyRow.headcount` 至實際值

**檔案**：[useSeatingState.js](file:///d:/Wedding/排座位/src/hooks/useSeatingState.js#L71-L76)

**問題**：
```js
partyRows: (prev.partyRows ?? [])
  .map(row => {
    const guestIds = row.guestIds.filter(id => id !== guestId);
    return { ...row, guestIds, headcount: guestIds.length };
  })
  .filter(row => row.guestIds.length > 0),
```

這裡把 `headcount` 設為 `guestIds.length`，但 `partyRow.headcount` 原本的語義是「來源列代表的座位數」（context.md 的原始匯入值）。刪除一個 companion 後，headcount 被改成剩餘數量，會導致：
- 重新匯入同一來源時，因 headcount 已被降低，reconciliation 不會補回被刪的 companion
- `GuestQualityPanel` 的人數不符警告可能誤判

**影響**：刪除 companion → 重新匯入 → 人數不正確的連鎖問題。

**修改建議**：
1. `removeGuest` 時保留原始 `headcount` 不改（讓重新匯入能正確 reconcile）
2. 或者，分離「source headcount」和「current count」為兩個欄位
3. `guestIds` 過濾仍照做，但 headcount 保持來源值

**驗收條件**：
- 刪除 companion → 重新匯入同一來源 → companion 被補回
- `partyRow.headcount` 保持與來源匯入時一致
- Quality panel 的人數不符警告正確反映差異

---

## 2. 🟡 Warning — 邊界案例與穩定性

### W-1：`useGoogleSheets` 的 `fetchGuests` dependency 包含 `loading` 會造成 stale closure

**檔案**：[useGoogleSheets.js](file:///d:/Wedding/排座位/src/hooks/useGoogleSheets.js#L30-L52)

**問題**：
```js
const fetchGuests = useCallback(async () => {
    // ...
    if (loading) return null;  // guard
    setLoading(true);
    // ...
}, [loading]);  // ← loading 是 dependency
```

`loading` 作為 `useCallback` 的 dependency，每次 loading 狀態改變都會重建 `fetchGuests`。但更嚴重的是：防重複請求的 guard `if (loading) return null` 可能因為 stale closure 而失效——快速雙擊時，兩次呼叫可能都看到 `loading = false`（因為 `setLoading(true)` 是非同步批次的）。

**修改建議**：
使用 `useRef` 追蹤 loading 狀態來防 concurrent：
```js
const loadingRef = useRef(false);
const fetchGuests = useCallback(async () => {
  if (loadingRef.current) return null;
  loadingRef.current = true;
  setLoading(true);
  try { /* ... */ }
  finally { loadingRef.current = false; setLoading(false); }
}, []);  // no loading dependency
```

**驗收條件**：快速連按匯入 → 只觸發一次 fetch → 無 concurrent 請求

---

### W-2：Firebase 即時監聽的 timestamp 比對不夠精確

**檔案**：[usePersistedSeatingStore.js](file:///d:/Wedding/排座位/src/hooks/usePersistedSeatingStore.js#L73-L82)

**問題**：
```js
const localLastSaved = stateRef.current.lastSaved;
const remoteLastSaved = fbData.lastSaved ?? null;
if (
  localLastSaved &&
  remoteLastSaved &&
  new Date(remoteLastSaved) < new Date(localLastSaved)
) {
  setFbReady(true);
  return;  // skip stale remote data
}
```

用 `lastSaved` ISO 字串比對 local vs remote：
1. 如果兩台裝置的系統時鐘有偏差，可能永遠拒絕較新的遠端資料
2. 如果同一毫秒內 local 和 remote 同時更新，`<` 比較結果不確定
3. 沒有處理「remote 有新增欄位但 timestamp 較舊」的 schema migration 情境

**影響**：跨裝置同步時可能遺失更新。

**修改建議**：
1. 加入 save counter / version number 搭配 timestamp 做雙重確認
2. 若 timestamp 差距在 2 秒內，以遠端資料為準（「最後寫入勝出」）
3. 或者，移除 timestamp 比對，改用 Firebase transaction / ETag
4. 至少加一段 `console.warn` 在 skip 時記錄，幫助除錯

**驗收條件**：兩台裝置同時編輯 → 不會互相覆蓋 → 最後儲存的完整狀態勝出

---

### W-3：`swapGuestsBetweenSeats` 不更新 guest.tableId 於同桌交換時

**檔案**：[useSeatingState.js](file:///d:/Wedding/排座位/src/hooks/useSeatingState.js#L158-L182)

**問題**：
```js
let guests = prev.guests;
if (fromTableId !== toTableId) {
  guests = prev.guests.map(g => { ... });
}
```

同桌交換（`fromTableId === toTableId`）時，`guest.tableId` 不會被更新。這本身沒問題（因為兩人都在同一桌），但：
- 如果 seat 的一方是 `null`（空位），`fromGuestId` 或 `toGuestId` 會是 `undefined`
- `seats[fromSeatIndex] = toGuestId` 會把 `undefined` 寫進 guestIds
- 但 `undefined` 經過 JSON 序列化到 Firebase 會變成 `null`，所以不會造成資料腐敗

**影響**：低風險，但 `undefined` 和 `null` 混用不夠乾淨。

**修改建議**：
加入前置檢查，確保 `fromGuestId` 和 `toGuestId` 都存在且非 null：
```js
if (!fromGuestId || !toGuestId) return prev;
```

---

### W-4：`handleManualSave` 使用 `toast.warning` 但 Toast hook 沒有 `warning` 方法

**檔案**：[App.jsx](file:///d:/Wedding/排座位/src/App.jsx#L138-L141)

**問題**：
```js
if (firebaseStatus === 'unconfigured') {
  toast.warning('本機模式，無法儲存至 Firebase');
  return;
}
```

但 `useToast.js` 的 toast 物件只暴露 `success / error / info / warn / dismiss`，沒有 `warning`。呼叫 `toast.warning()` 會靜默失敗（`undefined` 不是函數會 throw）。

**修改建議**：改為 `toast.warn('本機模式，無法儲存至 Firebase')`。

**驗收條件**：本機模式按手動儲存 → 顯示 warning toast → 無 console error

---

### W-5：`unassignedGuestIds` 與 `guests` 陣列可能不同步

**檔案**：[useSeatingState.js](file:///d:/Wedding/排座位/src/hooks/useSeatingState.js#L458-L468)

**問題**：
stats 計算中有註解：
```js
// Derive unassigned from guests array (same source as `assigned`) to stay consistent
// during Firebase sync. unassignedGuestIds may lag one tick behind guests in edge cases.
```

`stats.unassigned` 是從 `guests.filter(g => g.tableId == null)` 計算的，但 `UnassignedPool` 使用的是 `state.unassignedGuestIds`。如果兩者不一致：
- stats 顯示 5 人未分配，但 UnassignedPool 只顯示 4 張卡
- 或者 UnassignedPool 有一個 stale guest ID 指向已刪除的賓客

**影響**：使用者可能看到統計與 UI 不一致。

**修改建議**：
1. `UnassignedPool` 渲染時二次過濾：只顯示 `unassignedGuestIds` 中在 `guests` 陣列存在且 `tableId == null` 的賓客
2. 或在每次 state mutation 後加一步 `normalizeUnassignedGuestIds`
3. 考慮從 `stats` 直接計算 unassigned pool，不依賴 `unassignedGuestIds` 陣列的順序

---

### W-6：`addGuest` 沒有設定 `nameEdited` 欄位

**檔案**：[useSeatingState.js](file:///d:/Wedding/排座位/src/hooks/useSeatingState.js#L35-L51)

**問題**：新增賓客時沒有設定 `nameEdited` 屬性，依賴 Firebase/seatingIntegrity 的 `normalizeGuestRecords` 做 fallback（`guest?.nameEdited === true` → `false`）。但如果手動新增的賓客之後被加進 party 作為 companion，重新匯入時可能會覆蓋其名稱。

**修改建議**：明確設定 `nameEdited: false`。

---

### W-7：`computeGuestMove` 不用 setState callback 而是讀 stateRef

**檔案**：[useSeatingState.js](file:///d:/Wedding/排座位/src/hooks/useSeatingState.js#L130-L140)

**問題**：
```js
const { nextState, result } = computeGuestMove(stateRef.current, ...);
if (result.success) setState(nextState);
```

直接從 `stateRef.current` 讀取目前 state 做計算，然後 `setState(nextState)` 設定結果。如果在快速連續操作（例如拖放多個賓客），`stateRef.current` 可能已被中間操作更新但 `nextState` 是基於舊 state 計算的。

**影響**：快速連續拖放可能導致覆蓋中間操作的 state。但因為 `setState` 會同步更新 `stateRef.current`（在 `usePersistedSeatingStore` 中），實際上 `stateRef.current` 在任何時候都是最新的。低風險。

**修改建議**：改用 `setState(prev => ...)` pattern 更安全，但目前因為需要回傳 `result` 所以有限制。可保持現狀但加註解說明為什麼安全。

---

## 3. 🔵 Info — 改善建議與技術債

### I-1：`csvExportBuilder.js` 是純透傳，建議併入 `exportShared.js`

**檔案**：[csvExportBuilder.js](file:///d:/Wedding/排座位/src/utils/csvExportBuilder.js)

```js
export function buildCsvExportRows(state) {
  return buildGuestExportRows(state);
}
```

6 行檔案只做一層 re-export。如果沒有計畫讓 CSV 格式獨立演進，可併入 `exportShared.js`。

---

### I-2：`TableZone.jsx` 超過 150 行限制（399 行）

**檔案**：[TableZone.jsx](file:///d:/Wedding/排座位/src/components/TableZone.jsx)

`context.md` 的 `@engineer` 約束為「keep component files focused (under 150 lines)」。`TableZone` 有 399 行，其中 `SeatSlot` 子元件佔了近半。建議拆分 `SeatSlot` 為獨立檔案。

---

### I-3：`FloorPlan.jsx`（16,779 bytes）和 `App.jsx`（13,231 bytes）也超標

建議進一步拆分 FloorPlan 的 toolbar、grid-snap 邏輯與 canvas controls 為子元件 / custom hooks。

---

### I-4：`design-tokens.css` 與 `App.css` 的 token 定義重複

**問題**：`design-tokens.css` 存在但 `App.css` 也定義了設計 token。應統一 token 位置。

---

### I-5：`main.jsx` 匯入 `App.css` 而非 `index.css`

**檔案**：[main.jsx](file:///d:/Wedding/排座位/src/main.jsx#L3)

```js
import './App.css'
```

`main.jsx` 是 entry point，慣例上匯入 `index.css`（reset + font）。`App.css` 應由 `App.jsx` 匯入。目前 `App.jsx` 也匯入了 `App.css`（line 9），造成雙重匯入。Vite 會 dedup，但語義不清。

---

### I-6：`useLockedSeatMoves` 使用 `window.confirm` 阻斷 UI

**檔案**：[useLockedSeatMoves.js](file:///d:/Wedding/排座位/src/hooks/useLockedSeatMoves.js#L17)

**問題**：`window.confirm()` 會阻斷整個 JS 主執行緒，在拖放操作中可能導致 dnd-kit 的內部 timer 和 pointer tracking 產生非預期行為。

**修改建議**：改用非阻斷式的 React modal confirm dialog。

---

### I-7：ErrorBoundary 缺 recovery 機制

**問題**：目前 `ErrorBoundary.jsx` 只顯示錯誤訊息，沒有提供重試或重新載入按鈕。白屏後使用者只能手動重新整理。

**修改建議**：加入「重新載入」按鈕（`window.location.reload()`）。

---

### I-8：Firebase 寫入沒有 error recovery

**檔案**：[usePersistedSeatingStore.js](file:///d:/Wedding/排座位/src/hooks/usePersistedSeatingStore.js#L28-L38)

**問題**：`saveStateToFirebase` 失敗時只做 `console.error`，不會通知使用者資料未保存。

**修改建議**：在 debounced save 失敗時顯示 toast warning，讓使用者知道資料可能未同步。可考慮指數退避重試。

---

### I-9：`exportShared.js` 中的 `guestDot` 函數未做 HTML escape

**檔案**：[exportShared.js](file:///d:/Wedding/排座位/src/utils/exportShared.js#L81-L84)

```js
export function guestDot(category) {
  const color = getCategoryVisual(category).printColor;
  return `<span class="dot" style="background:${color}"></span>`;
}
```

`printColor` 目前是硬編碼的安全值，但如果未來支援自訂分類顏色（使用者輸入），需要 escape。

---

## 4. 既有計畫 P0–P2 狀態確認

| 項目 | 嚴重度 | 狀態 | 備註 |
|------|--------|------|------|
| P0 source-position 幾何不一致 | 🔴 | 未修 | layout model autoSpacing 仍預設 true |
| P1 測試不驗幾何不變式 | 🟡 | 未修 | 需新增 pairwise vector invariant tests |
| P1 layout warning 被吞 | 🟡 | 未修 | 匯出流程不顯示 warnings |
| P1 DnD smoke `centerOverlayTransform` 缺失 | 🟡 | 未修 | check-phase5-dnd-refactor.mjs 仍失敗 |
| P2 缺統一 `check:qa` | 🟡 | 未修 | 分散 scripts 無統一 gate |

---

## 5. 建議實作優先順序

### Phase 1：Critical 資料完整性修復（估計 2–3 小時）

| 項目 | 負責 |
|------|------|
| C-2 `importGuests` state mutation 改寫 | `@engineer` |
| C-3 `jsonExportBuilder` 改為結構化匯出 | `@engineer` |
| C-4 `removeGuest` 不改 partyRow.headcount | `@engineer` |
| W-4 `toast.warning` → `toast.warn` | `@engineer` |
| W-6 `addGuest` 明確設定 `nameEdited: false` | `@engineer` |

### Phase 2：邊界案例防護（估計 2–3 小時）

| 項目 | 負責 |
|------|------|
| W-1 `useGoogleSheets` concurrent guard 改用 ref | `@engineer` |
| W-3 `swapGuestsBetweenSeats` null guard | `@engineer` |
| W-5 `unassignedGuestIds` 一致性保護 | `@engineer` |
| C-1 `removeGuest` seat null 洞的處理策略 | `@engineer` + `@designer` |

### Phase 3：穩定性與 UX（估計 3–4 小時）

| 項目 | 負責 |
|------|------|
| W-2 Firebase timestamp sync 加強 | `@engineer` |
| I-6 `window.confirm` 改 modal | `@engineer` + `@designer` |
| I-7 ErrorBoundary 加重新載入按鈕 | `@engineer` |
| I-8 Firebase save 失敗通知 | `@engineer` |

### Phase 4：既有 P0–P2 修復（估計 4–6 小時）

參見 `Plan/qa-modification-plan-current-worktree-20260615.md` Phase 1–4。

### Phase 5：重構與技術債（估計 2 小時）

| 項目 | 負責 |
|------|------|
| I-2/I-3 拆分超長元件 | `@engineer` |
| I-4/I-5 統一 CSS token 匯入 | `@designer` |
| I-1 合併 csvExportBuilder | `@engineer` |

---

## 6. 驗收門檻

以下條件全部達成後，QA 才核准目前的工作樹：

1. ✅ Phase 1 所有 Critical 修復完成
2. ✅ 匯入 → 刪除 companion → 重新匯入 round-trip 正確
3. ✅ JSON export 只包含 context.md 定義的 9 個 AppState 欄位
4. ✅ 快速連按匯入不會觸發 concurrent fetch
5. ✅ 本機模式手動儲存顯示正確 toast（不 crash）
6. ✅ 既有 P0 source-position 幾何問題修復
7. ✅ `npm run check:qa` 統一 gate 全綠
8. ✅ 桌機瀏覽器驗證：
   - 滿桌 10/10 邊界
   - 拖放四種路徑（同桌、跨桌、桌→未分配、未分配→桌）
   - 匯出 JSON/CSV/PDF 與畫面一致
   - Firebase 斷線 → 重連 → 資料不遺失
9. ✅ 沒有未處理的 console error

---

## 7. QA 測試案例清單

### 資料完整性測試

| # | 測試案例 | 預期結果 |
|---|---------|---------|
| T-1 | 匯入 3 人 party → 刪除第 2 個 companion → 重新匯入同來源 | companion 被補回，partyRow headcount 正確 |
| T-2 | 匯入重複來源名稱 | skipped count 正確，不產生重複賓客 |
| T-3 | 匯入空白人數欄 | 預設 1，toast 顯示 warning |
| T-4 | 匯入人數 > 10 | 截斷為 10，toast 顯示 warning |
| T-5 | JSON export → 手動檢查 key | 只有 9 個頂層 key |
| T-6 | 拖 11th guest 到滿桌 | toast 顯示「已滿」，不放入 |

### 拖放操作測試

| # | 測試案例 | 預期結果 |
|---|---------|---------|
| T-7 | 未分配 → 空座位 | guest 出現在正確座位，stats 更新 |
| T-8 | 桌 A 座位 → 桌 B 空座位 | guest 移動，兩桌 count 更新 |
| T-9 | 桌 A 座位 → 桌 B 已坐座位 | 交換兩位賓客 |
| T-10 | 已坐座位 → 點擊移回未分配 | guest 回到未分配 pool |
| T-11 | 鎖定 guest 拖放 | 彈出確認對話框 |
| T-12 | 快速連續拖放 3 位 | 全部正確安排，無 state 衝突 |

### 匯出測試

| # | 測試案例 | 預期結果 |
|---|---------|---------|
| T-13 | CSV export 列數 = 賓客總數 | 每位賓客一列 |
| T-14 | PDF 座位表包含群組/鎖定資訊 | 有群組名稱和鎖定狀態 |
| T-15 | JSON export → JSON import round-trip | 還原後 state 語義一致 |

### Firebase 同步測試

| # | 測試案例 | 預期結果 |
|---|---------|---------|
| T-16 | 斷網編輯 → 恢復網路 | debounce save 成功 |
| T-17 | 關閉分頁 | beforeunload flush 觸發 |
| T-18 | 兩裝置同時編輯 | 最後儲存的完整 state 勝出 |

---

## 8. 附註

- 本次審查未包含 mobile/tablet viewport 驗證（依 context.md desktop-only scope）
- 未測試 GitHub Actions CI/CD pipeline
- 未驗證 Google Apps Script 端的 doPost 實際行為
- 建議婚禮前至少完成 Phase 1–3，Phase 4–5 為理想目標
