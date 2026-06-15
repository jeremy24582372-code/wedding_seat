# 婚禮排座位幫手 Taste 產品介面改善計畫書

日期：2026-06-15  
狀態：已完成主要 Taste 介面改善與驗證  
使用 Skill：Taste Skill  
限制：本次不使用子代理、不回寫知識庫

## 1. Design Read

Reading this as：給新人內部使用的桌面端婚禮排座產品，核心是高密度資料管理與拖放工作區；視覺語言應是沉穩、清楚、帶少量婚禮紙品氣質，採既有 Vanilla CSS token 系統做精準演進，不套用行銷頁或展示型網站模式。

## 2. Taste Skill 適用判斷

Taste Skill 明確指出它不以 dashboard、資料表、多步驟產品 UI 為主要適用範圍，因此本計畫不直接套用高變化行銷頁版型、動態 Hero、Bento 或展示型區塊。

本次只採用與產品介面重設計相符的原則：

1. 先稽核再調整，保留既有資訊架構與產品契約。
2. 優先改善排版、間距、色彩與操作層級。
3. 卡片只用於真正需要分層的內容。
4. 鎖定單一主題、單一品牌 accent 與一致圓角規則。
5. 每個畫面只保留一個明確的主要操作。
6. 動效只服務回饋、狀態轉換與拖放，不做展示性動畫。
7. 補齊 loading、empty、error、disabled、focus 等完整狀態。

## 3. 設計模式與三個 Dial

### 3.1 重設計模式

採用 **Targeted Evolution**，不做全面重寫。

原因：

- 現有分頁、資料模型、拖放、Firebase、Google Sheets 與匯出契約已成熟。
- 目前主要問題是資訊層級與視覺一致性，不是資訊架構失效。
- 全面導入 Fluent、Carbon 或其他大型設計系統會增加回歸風險，且會削弱既有婚禮品牌語言。

### 3.2 Dial 設定

| Dial | 現況判讀 | 目標 | 說明 |
| --- | ---: | ---: | --- |
| `DESIGN_VARIANCE` | 4 | 5 | 保持產品介面穩定，但用不對稱重點區與較少卡片建立層級 |
| `MOTION_INTENSITY` | 4 | 3 | 保留拖放與狀態回饋，降低裝飾性脈衝、漂浮與重複動畫 |
| `VISUAL_DENSITY` | 7 | 6 | 維持桌面工作效率，透過漸進揭露降低同時可見的操作量 |

## 4. 現況稽核

### 4.1 現有品牌與設計基礎

目前已建立可延續的基礎：

- 淺色單一主題，暖白背景、深玫瑰 accent、金色婚禮裝飾。
- `Geist + Noto Sans TC` 字體組合，繁體中文 fallback 完整。
- OKLCH 色彩 token、間距 token、圓角 token、陰影與 transition token。
- 分類色、成功、警告、危險、拖放狀態已有語意區分。
- `prefers-reduced-motion` 已有全域降級規則。
- AppShell、分頁、總覽、賓客、群組、座位畫布與匯出流程已形成完整產品架構。

### 4.2 必須保留的模式

以下屬於產品辨識與行為契約，不應在視覺改善時靜默改動：

1. `總覽 / 賓客 / 群組 / 座位圖` 四個主要分頁與名稱。
2. AppShell 的 Firebase 狀態、最後儲存時間與手動儲存入口。
3. 座位圖的拖放、桌位自由移動、格線吸附、智慧輔助線與桌子鎖定。
4. 未分配賓客池、10 人桌限制、群組與鎖定語意。
5. 匯出項目、匯出契約與現有按鈕 ID。
6. Google Sheets 匯入與同步的成功／失敗真實回饋。
7. 桌面端為主要支援範圍，不主動擴大為手機產品。
8. 婚禮品牌語言與目前匯出設計圖的花卉、金色與暖白方向。

### 4.3 主要問題

#### P0：全域與頁面操作層級重複

- AppShell 已顯示品牌、Firebase、儲存狀態，座位圖 Toolbar 又重複品牌、統計與最後儲存。
- 總覽頁頁首同時出現匯入、座位圖、座位表、桌次圖、設計圖五個操作，快速處理區又重複同類操作。
- 座位圖 Toolbar 同時放置匯入、新增賓客、新增桌次、自動排座、同步、匯出，視覺權重接近。

影響：

- 使用者無法快速判斷當下最重要的下一步。
- 主要操作與工具操作混在同一列，增加錯按與搜尋成本。
- 頁首垂直高度增加，壓縮座位畫布可用空間。

#### P0：產品頁面使用過大的展示型標題

- 總覽標題最大可達 `4.25rem`。
- 賓客與群組頁標題最大可達 `3.6rem`。
- 每個區塊大量重複 kicker，小標籤未提供足夠新資訊。

影響：

- 桌面工作台首屏被標題占用，關鍵資料與操作下移。
- 畫面更像行銷頁，而不是高效率內部工具。

#### P0：卡片與指標過度重複

- 總覽有六張 metric 卡、進度卡、快速操作卡、待辦卡、狀態卡。
- 賓客頁有四張 metric 卡，群組頁有五張 metric 卡。
- 多數卡片只承載一組數字與一句補充文字，並未形成必要的層級。

影響：

- 視覺密度高但資訊辨識速度不佳。
- 所有內容都被框住後，真正需要注意的警告、衝突與未分配項目不突出。

#### P0：色彩角色未完全鎖定

- 深玫瑰為品牌 accent，但同步按鈕與畫布模式使用青色，金色也同時出現在裝飾與進度資料。
- 分類色、狀態色、拖放色與品牌色都有合理用途，但目前部分一般操作也使用語意色。

影響：

- 使用者較難從顏色判斷「主要操作」、「系統狀態」、「拖放狀態」與「賓客分類」。

#### P1：圓角與膠囊使用缺少明確規則

- 分頁、狀態、統計、圖例、群組標記與多種標籤大量使用 full pill。
- 面板與卡片同時使用 `radius-sm`、`radius-lg`、`radius-xl`。
- 圓形座位本身已是強烈形狀語言，其他介面再大量使用膠囊會分散焦點。

#### P1：座位畫布控制與狀態重複

- 右側控制列已有格線、輔助線、鎖定按鈕。
- 左上 mode chips 再次顯示同一組開關狀態。
- 下方 legend 長期占用畫布，內容主要是操作提示。
- 控制按鈕使用 `＋ / － / ⌂ / 格 / 線 / 鎖 / 加桌`，辨識方式不一致。

#### P1：可及性與完整狀態仍可加強

- 多處 input 使用 `outline: none`，但未在同一元件補上清楚的 `:focus-visible`。
- 全域 focus 規則只保留 reduced-motion 的 transition，不等於可見 focus 樣式。
- 初始 Firebase loading 使用單一 spinner，未預示最終工作台結構。
- 部分操作依賴 hover 才顯示，鍵盤操作的可見性需要逐項驗證。
- Google Fonts 透過遠端 `@import` 載入，對內部工具雖可用，但離線或網路不穩時會造成字體切換。

#### P2：共用產品模式有重複實作

- 總覽、賓客、群組各自實作相似的 page header、kicker、title、actions 與 metric grid。
- Status、badge、panel、field、section header 的視覺規則分散於多個 CSS 檔案。
- 若直接逐頁調整，容易再次產生尺寸、間距與顏色漂移。

## 5. 目標設計系統規則

### 5.1 Design System 決策

保留既有 Vanilla CSS + custom properties，不導入 Fluent、Carbon、Material 或 shadcn。

理由：

- 現有產品已具備清楚 token 與完整元件。
- 大型設計系統遷移會影響拖放、表格、Modal、匯出與 CSS 隔離。
- 此產品需要保留婚禮紙品氣質，不適合全面轉為企業設計系統外觀。

可選擇性新增單一 icon family，但必須先經使用者同意：

- 建議：`@phosphor-icons/react`
- 使用範圍：AppShell 儲存、畫布縮放／重置／格線／輔助線／鎖定、編輯、刪除、匯出。
- 不允許同時混用手繪 SVG、文字符號與第二套 icon family。

### 5.2 Theme Lock

- 全產品維持 light theme。
- 不在 Modal、座位圖或特定頁面切換深色區塊。
- 匯出設計圖可維持獨立的婚禮紙品輸出視覺，不與產品 UI token 強制完全一致。

### 5.3 Color Lock

| 顏色角色 | 規則 |
| --- | --- |
| 深玫瑰 accent | 唯一主要操作、active tab、選取與品牌焦點 |
| 金色 | 婚禮裝飾、桌面圖形與次要品牌細節，不作一般操作狀態 |
| 青色 drop active | 只在拖放目標、拖放過程與短暫互動提示使用 |
| 綠／黃／紅 | 只作成功、注意、錯誤／危險語意 |
| 分類色 | 只標示賓客分類與座位，不用於一般按鈕 |

規則：同一畫面最多一個實心深玫瑰主要按鈕。同步、匯出與一般新增預設使用次要按鈕或選單。

### 5.4 Shape Lock

建立固定形狀語言：

- Button、input、select：`8px`。
- Panel、modal、主要容器：`12px`。
- Badge、狀態點、計數標記：只有真正標籤才使用 full pill。
- 座位、桌次與分類點可保留圓形，因為具有真實語意。
- Metric 不再預設使用獨立圓角卡片。

### 5.5 Typography Lock

- App title：`24-28px`。
- Page title：`28-36px`，最多兩行。
- Section title：`18-24px`。
- Body：`14-16px`。
- Meta／helper：`12px`。
- 移除不提供資訊的 kicker，只保留必要的頁面情境或警告分類。
- 數字使用 tabular numbers，但避免每頁都用超大型展示數字。

### 5.6 Elevation 與卡片規則

- 陰影只用在 Modal、dropdown、drag overlay、浮動控制列。
- 一般頁面 panel 使用 border 或留白，不使用 card shadow。
- Metric 使用同一條 metric rail，以分隔線取代六張／五張／四張卡片。
- 真正需要使用者處理的警告與衝突，才使用有色邊框 panel。

### 5.7 Motion 規則

- 互動回饋使用 `160-240ms`。
- 保留拖放、按壓、展開選單、Modal 進出。
- 移除或降低 PasswordGate 背景 ring 脈衝與 icon 漂浮。
- 移除會持續脈衝的危險確認動畫，改為清楚的色彩、文字與二次確認狀態。
- 所有動畫持續遵守 `prefers-reduced-motion`。

## 6. 頁面級改善建議

### 6.1 AppShell 與全域導覽

目標：讓 AppShell 成為唯一全域品牌、分頁、連線與儲存狀態層。

建議：

1. Header 高度控制在約 `64-72px`。
2. 保留品牌名、手動儲存、Firebase 狀態、最後儲存。
3. 將 Firebase 正常連線狀態降為安靜文字與小狀態點；只有斷線／本機模式使用較明顯標示。
4. 分頁 active state 改為底線或低彩度底色，不使用四個大型膠囊。
5. 分頁 meta 保留，但降低對比，避免與 tab label 競爭。

驗收：

- 使用者可在 2 秒內辨識目前頁面、同步狀態與主要工作區。
- AppShell 與座位圖 Toolbar 不再重複品牌與儲存資訊。

### 6.2 總覽

目標：從「所有功能入口」改為「下一步決策頁」。

建議版面：

```text
Page title + 一個主要下一步 CTA
------------------------------------------------
進度摘要：已分配 / 未分配 / 桌次容量 / 待處理
------------------------------------------------
左：需要處理的例外與衝突
右：近期狀態與次要操作
```

建議：

1. 主要 CTA 根據狀態決定：
   - 有未分配賓客：`處理未分配座位`
   - 尚未匯入：`匯入名單`
   - 已完成：`檢查並匯出`
2. 將六張 metric card 合併為一條 metric rail。
3. 移除與頁首重複的快速操作。
4. 將「待處理項目」置於最醒目位置，完成項目預設收合或降低對比。
5. 匯出入口收斂為一個 `匯出` 次要按鈕或選單，不在頁首同時放三個匯出按鈕。
6. 將頁面標題從展示型標語調整為直接任務語言，例如 `排座進度`。

驗收：

- 首屏只出現一個主要 CTA。
- 使用者不需閱讀全部卡片即可找到未分配、衝突與匯出入口。

### 6.3 賓客管理

目標：讓搜尋、篩選與資料表成為主體，避免頁首與指標擠壓可視列數。

建議：

1. Page header 壓縮為單列或緊湊雙列。
2. 四個 metric 合併為表格上方的 compact summary rail。
3. 搜尋、分類、結果數量與新增賓客整合為 table command bar。
4. `匯入名單` 放在 command bar 的次要操作區。
5. `座位圖` 改為清楚的頁面切換入口，不與新增／匯入同權重。
6. 表格 row action 保留文字，鍵盤 focus 時必須顯示。
7. Empty state 明確提供 `清除篩選` 或 `新增賓客` 下一步。

驗收：

- 1440px 寬度下，表格首屏可多顯示至少 2-3 列。
- 搜尋、篩選、結果數與新增操作位於同一視覺群組。

### 6.4 群組與鎖定

目標：以衝突和群組管理為主，不讓統計與建立表單搶走視線。

建議：

1. 五個 metric 合併為 compact summary rail。
2. 若有群組衝突，衝突 panel 固定在建立表單之前。
3. 手動建立群組改為可展開區塊，預設只顯示摘要與 `建立群組`。
4. 現有群組卡降低外框與陰影，使用標題、狀態列與成員清單建立層級。
5. 鎖定、刪除、拆分等高風險操作維持清楚文字，不只依賴 icon。
6. 自動建立群組與手動群組使用低彩度來源標記，不新增更多 accent 色。

驗收：

- 有衝突時，使用者進入頁面即可先看見衝突。
- 無建立需求時，表單不占據大量垂直空間。

### 6.5 座位圖工作區

目標：最大化畫布，讓操作依「安排賓客」與「編輯場地」分組。

建議：

1. 移除 Toolbar 中重複的品牌、統計與最後儲存。
2. 將座位圖 command bar 分成：
   - 主要：`自動排座` 或當下最重要操作。
   - 新增：`新增賓客`、`新增桌次`。
   - 資料：`匯入`、`同步`。
   - 輸出：單一 `匯出` menu。
3. 保留 statusbar，但只顯示未分配、滿桌與一條簡短操作提示。
4. 畫布右側 controls 改用單一 icon family 或一致文字按鈕。
5. 移除左上重複 mode chips；開關狀態直接在控制按鈕呈現。
6. 下方 legend 改為可展開的 `操作說明`，不長期占用畫布。
7. `加桌` 移入 command bar，或與畫布編輯工具同組，不在兩處重複。
8. 畫布模式以 `安排座位` 與 `編輯場地` 作清楚分組；桌子鎖定可成為模式切換的一部分。
9. 未分配池保留分類色與群組標記，但計數標籤減為一個主計數與一行補充。

驗收：

- 1366x768 下畫布可用高度增加。
- 格線、輔助線、鎖定狀態不再重複顯示。
- 匯入、同步、匯出與新增操作可被清楚分組。
- Guest DnD、table drag、table lock 與匯出 ID 不回歸。

### 6.6 Modal、Loading、Empty、Error

建議：

1. Modal header 使用標題、簡短說明、關閉；減少重複 kicker。
2. Modal footer 固定主要與次要動作順序，主要按鈕永遠位於最右側。
3. 自動排座預覽維持 preview-first，不改契約。
4. Firebase loading 改為 AppShell + 內容骨架，避免單一 spinner 造成空白等待感。
5. Empty state 都要提供可執行的下一步。
6. Error 使用內容區 inline panel；Toast 只處理短暫事件。
7. Disabled state 除降低 opacity 外，需保留可讀文字與原因 tooltip。

## 7. 建議共用元件

只在能消除實際重複時新增，不做大規模設計系統重寫。

| 共用元件／模式 | 目的 | 建議套用頁面 |
| --- | --- | --- |
| `PageHeader` | 統一 page title、說明、主要／次要操作 | 總覽、賓客、群組 |
| `MetricRail` | 以分隔線取代多張 metric cards | 總覽、賓客、群組、自動排座預覽 |
| `CommandBar` | 分組主要、次要、更多操作 | 賓客、座位圖 |
| `StatusBadge` | 統一狀態點、文字與顏色語意 | AppShell、群組、同步、畫布 |
| `Field` 規則 | 統一 label、helper、error、focus | 搜尋、篩選、Modal、群組表單 |
| `EmptyState` | 統一空狀態與下一步 | 賓客、群組、未分配池、桌次 |

不建議建立：

- 通用 Card 元件，因為目標是減少卡片。
- 全功能 Button 抽象層，除非現有 `.btn` 已不足以支援一致狀態。
- 新的全域 state 或 router。

## 8. 執行 Phase

### Phase 0：設計基線與回歸保護

目的：在修改前建立可比較證據與不可退讓契約。

必讀：

- `.agents/context.md`
- `src/design-tokens.css`
- `src/App.css`
- `src/App.jsx`
- `src/components/AppShell.*`
- `src/components/DashboardHome.*`
- `src/components/GuestDashboard.*`
- `src/components/GroupManager.*`
- `src/components/Toolbar.*`
- `src/components/FloorPlan.*`

必做：

1. 擷取 1366x768 與 1440x900 的總覽、賓客、群組、座位圖基線。
2. 記錄 AppShell、頁首、command bar 與畫布可用高度。
3. 記錄主要操作數量、metric card 數量、膠囊數量。
4. 凍結 DnD、Firebase、Google Sheets、匯出與按鈕 ID 契約。

驗證：

- `npm run lint`
- `npm run build`
- 現有 focused smoke scripts
- Desktop Browser runtime baseline

### Phase 1：Token 與共用基礎

目的：先鎖定色彩、形狀、字級、focus 與 elevation，再調整頁面。

主要檔案：

- `src/design-tokens.css`
- `src/App.css`
- 建議新增少量共用元件與 CSS

必做：

1. 建立 color、shape、typography、shadow 的明確使用規則。
2. 新增完整 `:focus-visible` 樣式。
3. 限制一般 panel shadow，保留 overlay／drag shadow。
4. 建立 `PageHeader`、`MetricRail`、`CommandBar`，前提是確實消除重複。
5. 評估自託管字體；若不執行，至少保留可靠 system fallback。

驗收：

- 所有 button、input、select、tab 以鍵盤操作時有清楚 focus。
- 一般頁面不再大量使用陰影卡片。
- 無新增第二套 accent 或圓角規則。

### Phase 2：AppShell 與全域操作層級

目的：清除全域資訊與座位圖 Toolbar 的重複。

主要檔案：

- `src/components/AppShell.jsx`
- `src/components/AppShell.css`
- `src/components/PlannerTabs.jsx`
- `src/components/Toolbar.jsx`
- `src/components/Toolbar.css`
- `src/App.jsx`

必做：

1. AppShell 成為唯一品牌、連線、儲存狀態層。
2. 分頁改為更安靜、緊湊的 active state。
3. 座位圖 Toolbar 轉為分組 command bar。
4. 同一上下文最多一個實心主要按鈕。
5. 保留現有按鈕 ID 與 handler。

驗收：

- 不改變 Firebase、同步、匯入、匯出功能。
- 座位圖首屏可用高度增加。
- Toolbar 不再重複品牌、統計與最後儲存。

### Phase 3：總覽、賓客、群組重組

目的：減少 card grid 與展示型標題，提升任務辨識速度。

主要檔案：

- `src/components/DashboardHome.*`
- `src/components/ProgressSummary.jsx`
- `src/components/GuestDashboard.*`
- `src/components/GuestTable.jsx`
- `src/components/GroupManager.*`
- `src/components/GroupCard.jsx`

必做：

1. 三頁統一 PageHeader 與 MetricRail。
2. 總覽改為 exception-first 與單一主要 CTA。
3. 賓客頁將搜尋、篩選、結果數與新增整合為 command bar。
4. 群組頁優先顯示衝突，建立表單改為漸進揭露。
5. 降低標題尺寸、kicker 數量、卡片與陰影。

驗收：

- 總覽頁只有一個主要 CTA。
- 賓客表格首屏可見列數增加。
- 群組衝突優先於建立表單。
- 不更動資料 selector、刪除確認與群組語意。

### Phase 4：座位畫布控制精簡

目的：最大化畫布並統一控制辨識。

主要檔案：

- `src/components/FloorPlan.jsx`
- `src/components/FloorPlan.css`
- `src/components/UnassignedPool.*`
- `src/components/TableZone.*`

必做：

1. 移除重複 mode chips。
2. 操作說明改為可展開。
3. 將畫布控制依「視角」、「排列」、「安全」分組。
4. 若導入 icon，只使用一套 icon family。
5. 保留文字 tooltip、aria-label 與清楚 active state。
6. 精簡未分配池計數與 badge。

驗收：

- table drag、guest DnD、swap、move-out、lock、delete confirmation 全部通過。
- 控制狀態在單一位置即可辨識。
- 1366x768 下無控制重疊。

### Phase 5：完整狀態、可及性與最終驗證

目的：完成 product UI，而非只完成成功狀態。

主要檔案：

- Loading、Empty、Error、Modal、Toast 相關元件與 CSS
- 相關 focused smoke scripts

必做：

1. Loading 使用結構化 skeleton 或可預期版面。
2. Empty state 提供下一步。
3. Error 優先 inline，Toast 保留短暫事件。
4. 驗證按鈕對比、focus、disabled 原因、鍵盤順序。
5. 驗證 reduced-motion。
6. 比較 Phase 0 前後畫面與行為。

驗證命令：

- `npm run lint`
- `npm run build`
- `npm run rules:check`
- `npm run check:floor-design-layout`
- `npm run check:floor-design-export`
- `npm run check:phase4-export-contract`
- `npm run check:floor-pdf-renderer`
- 其他受影響的 focused smoke scripts
- Desktop Browser runtime verification

## 9. 回歸不可退讓條件

1. 不改 Firebase schema、Google Sheets payload 與 Apps Script 契約。
2. 不改 10-seat hard limit。
3. 不改 import reconciliation、partyRows、guestGroups 與 lockedAssignments 語意。
4. 不改 preview-first 自動排座。
5. 不改 DndContext、guest DnD、table drag 與 table lock 行為。
6. 不改匯出 layout model、source-position、PDF／PNG／SVG／prompt 契約。
7. 不移除按鈕 ID、aria-label 或既有錯誤回饋。
8. 不將桌面產品改造成手機優先版面。
9. 不導入大型設計系統或多套 icon library。
10. 不以純視覺理由重寫已通過驗證的核心狀態邏輯。

## 10. 驗收矩陣

| 類別 | 驗收條件 |
| --- | --- |
| 資訊層級 | 每個頁面只有一個主要 CTA；主要、次要、危險操作可快速區分 |
| 導覽 | AppShell 為唯一全域品牌／儲存／連線狀態層 |
| 密度 | 總覽、賓客、群組不再以大量獨立 metric cards 作主要版面 |
| 畫布 | 控制狀態不重複，畫布高度增加，拖放與鎖定不回歸 |
| 色彩 | 深玫瑰只作主要操作／active；青色只作拖放；金色只作裝飾 |
| 形狀 | Button/input 8px、panel 12px、badge 才用 pill |
| 動效 | 每個動畫都能解釋為回饋或狀態轉換；無不必要持續動畫 |
| 可及性 | Keyboard focus 清楚、按鈕對比合格、disabled 原因可理解 |
| 狀態 | Loading、empty、error、success、disabled、confirm 都有完整呈現 |
| 技術 | lint、build、focused smoke、Desktop Browser runtime 全部通過 |

## 11. 建議優先順序

### 立即執行

1. AppShell 與座位圖 Toolbar 去重。
2. 每頁只留一個主要 CTA。
3. 縮小 page title，移除無資訊 kicker。
4. Metric cards 改為 MetricRail。
5. 色彩、圓角、陰影與 focus 規則鎖定。

### 第二波

1. 總覽改為 exception-first。
2. 賓客 table command bar。
3. 群組建立表單漸進揭露。
4. 畫布 mode chips 與 legend 精簡。

### 最後完善

1. Loading skeleton 與 empty/error state。
2. Icon family 統一評估。
3. 自託管字體與離線穩定性。
4. 全面鍵盤、對比、reduced-motion 驗證。

## 12. Taste Pre-flight 自檢結論

- Brief inference：已完成。
- Dial values：已明確設定並依產品用途調整。
- Design system：保留單一既有 custom design system。
- Redesign mode：採 Targeted Evolution。
- Theme lock：維持 light theme。
- Color lock：建議鎖定深玫瑰／金色／拖放青色／狀態色的角色。
- Shape lock：建議建立 8px／12px／pill 明確規則。
- Button contrast：列入 Phase 5 驗證。
- CTA wrap：所有 command bar action 必須維持單行。
- Motion：降低為產品回饋導向。
- Reduced motion：保留並納入驗證。
- Empty／loading／error：列入 Phase 5。
- Cards：建議大幅減少。
- Icons：若導入，只允許單一 family。
- 資料表與產品 UI：不套用 Taste 的行銷頁 block library。
- Core Web Vitals：不新增大型依賴，避免視覺改善造成效能回歸。

## 13. 本次文件驗證

- 已依 Taste Skill 先完成現況稽核，再提出改善方向。
- 已比對既有設計 token、AppShell、總覽、賓客、群組、座位圖與匯出設計圖。
- 已明確標示 Taste Skill 對 dashboard／產品 UI 的適用邊界。
- 已保留既有資料、拖放、同步與匯出契約。
- 本次不使用子代理，不回寫知識庫。

## 14. 執行紀錄（2026-06-15）

### 14.1 已完成項目

1. 建立共用 `PageHeader` 與 `MetricRail`，統一總覽、賓客與群組頁的標題、狀態、操作與摘要統計。
2. 鎖定 8px／12px 圓角、一般面板低陰影與全域 `:focus-visible` 規則。
3. AppShell 壓縮高度，Firebase 正常狀態降為安靜顯示，分頁改為底線 active state。
4. 座位圖 Toolbar 移除重複品牌、統計與最後儲存，依「安排／資料／輸出」分組，保留原有按鈕 ID 與 handler。
5. 總覽改為單一動態主要 CTA、compact metric rail 與次要操作區。
6. 賓客頁將搜尋、分類、結果數、匯入與新增整合為 command bar。
7. 群組頁優先顯示衝突，建立群組表單改為按需展開。
8. 座位圖移除重複 mode chips 與常駐 legend，新增可展開操作說明；保留既有多桌水平／垂直對齊功能。
9. 未分配池收斂為單一主計數，同行組數移入補充說明。
10. Firebase 初始載入改為 AppShell、分頁、摘要與內容面板骨架。

### 14.2 瀏覽器驗證

- 驗證環境：本機 Vite、1366×768、四個主要分頁。
- 總覽：單一主要 CTA，無水平溢位。
- 賓客：command bar 與表格正常，無水平溢位。
- 群組：衝突優先顯示，建立表單可展開／收合。
- 座位圖：Toolbar、未分配池、畫布控制正常；操作說明與匯出選單可正常開關。
- 四頁瀏覽器主控台皆無 warning／error。

### 14.3 驗證結果

| 驗證 | 結果 |
| --- | --- |
| `npm run build` | 通過；僅既有大型 bundle 警告 |
| `npm run rules:check` | 通過 |
| `npm run check:floor-pdf-layout` | 通過 |
| 變更檔案 focused ESLint | 通過 |
| `git diff --check` | 通過；僅 Git 換行提示 |
| `npm run lint` | 未通過；既有 `floorDesignLayoutModel.js:367` 未使用變數 |
| `node scripts/check-phase5-dnd-refactor.mjs` | 未通過；既有 `centerOverlayTransform` 匯出名稱不一致 |
| `npm run check:floor-design-layout` | 未通過；既有垂直間距中心展開斷言 |
| `npm run check:floor-design-export` | 未通過；既有匯出標題字級契約 |
| `npm run check:phase4-export-contract` | 未通過；既有 `WEDDING SEATING CHART` 文案契約 |
| `npm run check:floor-pdf-renderer` | 未通過；既有 `WEDDING SEATING CHART` 文案契約 |

上述未通過項目在本次 Taste 介面修改前即存在，且涉及匯出／版面核心契約，本次未混入修正。

### 14.4 執行結論

- 本次核定的主要 Taste 改善已完成；Phase 5 完成載入骨架、focus 與桌面瀏覽器驗證，既有 empty／error 行為維持不變。
- 未更動 Firebase schema、Google Sheets payload、匯出 layout model、10-seat hard limit、DndContext 與核心拖放邏輯。
- 本次不使用子代理，不回寫知識庫。
