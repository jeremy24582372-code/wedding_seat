# Taste UI Review Improvement Plan 2026-06-29

## 目標

用 Taste Skill 審視目前 Wedding Seating Helper 的產品介面，整理可落地的 UI/UX 改善建議與執行順序。本文件只規劃設計與驗證，不修改產品程式碼，不回寫知識庫，不使用子代理或子查詢。

## Design Read

Reading this as: 婚禮排座位工具的桌面操作介面，給婚禮籌備者與現場協作人員使用，設計語言應安靜、清楚、可信任，偏向工作台型產品，而不是行銷頁、作品集或高動態視覺頁。

Taste dial:

- DESIGN_VARIANCE: 4
- MOTION_INTENSITY: 2
- VISUAL_DENSITY: 7

判斷理由:

- 這是桌面 Local-first 工具，重點是降低操作風險與提高掃描效率。
- 現有資訊量高，不能套用 landing page 的大片留白、hero、marquee 或高張力構圖。
- 現有互動以拖拉、匯入、備份、匯出為主，動畫只應用於狀態轉換與操作回饋。

## 現況判斷

### 應保留

- 保留目前 React 19 + Vite + Vanilla CSS token 架構，不在這次設計優化中導入新的大型設計系統。
- 保留 Local-first、Google Sheets import-only、Cloudflare Pages、Donate 隔離與 desktop-first 範圍。
- 保留現有資訊架構: 總覽、賓客、群組、座位圖的主流程已符合操作工具邏輯。
- 保留目前 focus-visible、dialog aria、toast、確認視窗與 reduced-motion 的基本方向。
- 保留 OKLCH token 與繁中 UI 文案基礎，但需要收斂用途與命名規則。

### 主要風險

- 色彩目前是 deep rose 加 warm gold 雙重焦點，容易讓操作狀態、婚禮裝飾與真正警示互相競爭。
- Dashboard、Toolbar、座位圖控制與 TableZone 都大量使用卡片、邊框、狀態點與陰影，資訊密度高時掃描成本增加。
- Toolbar 的「安排、設定、資料、輸出」已接近滿載，後續再加功能會破壞一行可讀性。
- 部分控制仍使用文字或符號作為 icon，例如 `⚙`、`↻`、`✓`、`✕`、`拖`、`鎖`、`改`，需要一致策略。
- 字型透過 Google Fonts CSS import 載入，對 Local-first 工具來說有外部依賴、效能與隱私疑慮。
- 多個元件有 pulse、drop glow、modal enter、skeleton shimmer 等動畫。雖然已有全域 reduced-motion，但應將高頻動畫直接 gated，避免依賴全域強制覆寫。
- 現有 mobile breakpoint 是防破版，不是產品承諾。計畫不可把手機完整支援偷渡進來。

## 建議方向

### 1. 設計系統收斂

目前不建議改用 Fluent、Carbon、shadcn 或 Tailwind。更優雅的做法是把既有 `src/design-tokens.css` 變成更嚴格的產品 token contract。

建議:

- 將 rose 設為唯一互動 accent。
- 將 gold 降級為語意色，只用於主桌、婚禮桌面輸出、特定場地視覺，不作為一般 hover 或 CTA 色。
- 明確定義 surface 層級: base、surface、panel、canvas、overlay。
- 明確定義 radius 規則: inputs/buttons 8px，panels 12px，semantic chips 可 pill。
- 明確定義 z-index scale，避免未來 popover、toolbar、canvas overlay 互相壓過。
- 自行託管 Geist/Noto Sans TC，或改用系統字型堆疊，移除 Google Fonts runtime import。

### 2. 操作層級整理

目前不是功能不足，而是命令太多。應先減少並列命令，再調整視覺。

建議:

- 總覽頁只保留一個 primary action，其他操作改成次要命令區。
- 備份、匯入備份、清除目前活動、清除所有本機資料應分成「資料安全」區，危險操作不要和主要 CTA 同列。
- Toolbar 只放座位圖當下最常用命令: 自動排座、新增賓客、新增桌次、新增物件、畫布設定。
- 匯入與匯出集中成資料選單，避免座位圖工作區同時出現多組匯入/匯出入口。
- 座位圖浮動控制應分成導航、選取、圖層三類，避免所有工具都堆在左右上角。

### 3. 狀態與回饋精簡

Taste 的「裝飾點」規則在這個產品中要轉成語意規則: 只有真正狀態才用強訊號。

建議:

- `app-shell__status-dot` 只保留在真正系統狀態，例如本機儲存錯誤。
- Dashboard 待辦清單改用文字狀態與小型 badge，減少每列彩色 dot。
- Drop target 的 pulse 只在拖曳時啟動，並在 reduced-motion 下完全靜止。
- 滿桌、鎖定、衝突、備份提醒應使用固定語意色，不借用 gold 作裝飾。
- Toast 只處理短暫結果，長期風險留在頁面內 alert 或 panel。

### 4. Icon 與文字控制

目前符號可用，但缺一致規則。第一階段不必急著加 icon library，避免增加依賴與重構面。

建議:

- 先盤點所有符號型控制，建立一張「符號、aria-label、title、可見文字」對照表。
- 若要加 icon library，整個專案只選一套，且一次替換高頻工具列與 canvas 控制。
- 短期內至少避免混用 emoji-like 符號與中文單字控制，例如同一組內不要同時有 `⚙ 畫布`、`拖`、`鎖`、`↻`。
- 重要命令保留可見文字，純 icon 僅用於 undo、redo、zoom、rotate、close 等慣用控制。

### 5. 文案與資訊掃描

產品文案已經清楚，但部分區塊仍偏長，尤其是本機資料提醒、法律資訊與匯入/備份說明。

建議:

- 頁面上的 alert 文案採「風險一句、行動一句」。
- 危險操作確認視窗保留細節，但第一屏要先說清楚後果。
- Dashboard card 的 small copy 控制在一行到兩行，避免每個按鈕都有長說明。
- 禁止在可見 UI 新增 em dash 或 en dash。分隔用逗號、頓號、括號或換行。
- `·` 分隔符可保留在少數 metadata，但不要成為所有摘要的預設格式。

## 分階段計畫

### Phase 0: Taste Baseline Audit

目的: 建立改版前可比較的 UI 基線。

範圍:

- 擷取桌面寬度 1366x768 與 1920x1080 的總覽、賓客、群組、座位圖截圖。
- 掃描可見 UI 文案的 dash、過長按鈕、重複 CTA、危險操作位置。
- 掃描 CSS token 使用: accent、gold、radius、z-index、animation、backdrop-filter。
- 記錄目前主要 flow: 匯入名單、安排座位、備份、匯出桌次圖。

驗收:

- 產出 `Plan/taste-ui-baseline-audit-YYYYMMDD.md`。
- 不修改 `src/`。
- Browser console error/warning 為 0，或明確列入既有已知問題。

### Phase 1: Token And Surface Contract

目的: 先修設計基礎，避免各元件各自美化。

範圍:

- 更新 `design-tokens.css` 的語意註解與使用規則。
- 收斂 accent/gold 用途。
- 定義 radius、shadow、z-index、semantic status 的使用表。
- 移除或改造 Google Fonts runtime import，改為自託管或系統字型策略。

驗收:

- `npm run lint`
- `npm run check:phase5-desktop-ux`
- 機械檢查: 新增或更新 script，防止新的任意 hex、未定義 z-index、過量 gold usage。

### Phase 2: Dashboard Command Hierarchy

目的: 讓總覽頁變成真正的工作台，而不是所有功能的卡片集合。

範圍:

- Primary action 只保留一個，依狀態切換: 匯入賓客、處理未分配、檢查並匯出。
- 將本機資料提醒改成更短的頁面內 alert。
- 將備份與危險操作獨立成資料安全區。
- 待處理項目減少彩色 dot，改成文字狀態與語意 badge。
- 活動範本保持低優先級，不與目前活動與備份提醒競爭。

驗收:

- `npm run check:phase2-entry-ux`
- `npm run check:phase5-desktop-ux`
- Browser 檢查 1366x768: 首屏能看見 primary action、活動摘要與備份狀態。

### Phase 3: Seating Workspace Command Cleanup

目的: 降低座位圖工作區的操作壓力。

範圍:

- Toolbar 只保留座位圖當下必要操作。
- 匯入、匯出、完整快照移入單一資料選單。
- Canvas 浮動控制拆成導航、選取、圖層三組，並限制同時展開的 panel。
- 檢查所有 hover-only 操作，確保鍵盤與觸控板使用者能找到。
- 優化未分配側欄 collapsed 狀態，不讓垂直文字成為唯一辨識。

驗收:

- `npm run check:phase4-designer-ux`
- `npm run check:phase5-dnd-refactor`
- Browser smoke: 新增桌次、拖曳賓客、圖層 panel、undo/redo、匯出入口仍可用。

### Phase 4: Interaction States And Motion

目的: 補齊 loading、empty、error、disabled、reduced-motion 的一致性。

範圍:

- 每個 modal 建立 loading、empty、error、disabled 的狀態清單。
- Drop pulse、confirm pulse、skeleton shimmer 改成 component-local reduced-motion gate。
- 檢查所有 disabled tooltip 與 aria-label，避免只能靠 hover 理解。
- 統一 confirmation tone: 一般、warning、danger 三種即可。
- 檢查按鈕文字是否會在桌面寬度換行。

驗收:

- `npm run lint`
- `npm run check:qa`
- Browser reduced-motion 模式 smoke。
- 無新增 `window.addEventListener('scroll')` 類型的高頻重繪行為。

### Phase 5: Visual QA Gate

目的: 把 Taste 規則變成未來可重複驗證的 release gate。

範圍:

- 增加 focused UI copy/style 檢查腳本。
- 檢查可見 UI 是否含 em dash 或 en dash。
- 檢查主要 CTA 重複、button contrast、button wrap、focus ring。
- 檢查桌面首屏與座位圖工作區截圖。
- 更新 `Plan/` review section，記錄實際驗證結果。

驗收:

- `npm run lint`
- `npm run check:qa`
- 新增或更新的 focused UI gate 通過。
- Browser 截圖與 console evidence 附在對應 Phase artifact。

## 不做清單

- 不做 landing page hero、marquee、Awwwards 風格、GSAP scrolltelling。
- 不做完整手機版或平板版支援，只維持不嚴重破版。
- 不導入第二套設計系統。
- 不把 Donate、Cloudflare、Google Sheets 或 Local-first 資料邊界納入本次 UI refactor。
- 不重寫座位演算法、匯入模型、portable snapshot schema。
- 不使用子代理或子查詢。
- 不回寫 `D:\AI知識庫\`。

## 最優先建議

1. 先做 Phase 0 與 Phase 1。原因是色彩、字型、radius、狀態語意一旦收斂，後續 Dashboard 和座位圖改動會更小。
2. 不要先重排座位圖。座位圖牽涉 DnD、圖層、輸出與選取狀態，沒有 baseline 前直接改很容易破壞工作流。
3. 不要先導入 icon library。先定義命令與符號策略，確認真正需要後再一次導入一套。
4. 不要追求更婚禮感。這個工具的設計品質應來自清楚、安全、可掃描，而不是更多玫瑰金或裝飾。

## Review

- 已讀取 Taste Skill 並套用 redesign preserve 與 final pre-flight 的相關規則。
- 已讀取專案 README、`.agents/context.md`、`package.json`、主要 UI component 與 CSS token。
- 已掃描現有 `Plan/`，確認此文件補的是 Taste UI review，不取代既有 Local-first 或 post-MVP 計畫。
- 本次只新增計畫文件，未修改產品程式碼，未執行瀏覽器 UI 驗證，未回寫知識庫。
